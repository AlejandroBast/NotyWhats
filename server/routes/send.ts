import type { FastifyInstance } from "fastify";
import { db, getAllSettings } from "../db.js";
import { requireAuth } from "../auth.js";
import { whatsapp } from "../whatsapp.js";
import { construirMensaje } from "../message.js";

interface PatientRow {
  id: number;
  nombre: string;
  telefono: string;
  fecha: string;
  hora: string;
  medico: string;
  especialidad: string;
  premium: number;
  telefono_valido: number;
}

// Estados de envío:
//   wasap    -> mensaje enviado
//   no_wasap -> el número es válido pero no tiene cuenta de WhatsApp
//   no_num   -> número inválido (dígitos de más o de menos)
//   fallido  -> error inesperado al enviar (sesión caída, red, etc.)
type Estado = "wasap" | "no_wasap" | "no_num" | "fallido";

function registrar(p: PatientRow, estado: Estado, error: string | null) {
  db.prepare(
    "UPDATE patients SET estado_envio = ?, error_envio = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(estado, error, p.id);
  db.prepare(
    "INSERT INTO send_log (patient_id, telefono, estado, error) VALUES (?, ?, ?, ?)"
  ).run(p.id, p.telefono, estado, error);
}

async function enviarPaciente(
  p: PatientRow,
  settings: Record<string, string>
): Promise<{ estado: Estado; error: string | null }> {
  // 1. Número inválido (mal formado) -> no num
  if (!p.telefono_valido || !p.telefono) {
    registrar(p, "no_num", "Número inválido");
    return { estado: "no_num", error: "Número inválido" };
  }
  try {
    // 2. Número válido pero sin cuenta de WhatsApp -> no wasap
    const registrado = await whatsapp.estaRegistrado(p.telefono);
    if (!registrado) {
      registrar(p, "no_wasap", "El número no tiene WhatsApp");
      return { estado: "no_wasap", error: "El número no tiene WhatsApp" };
    }
    // 3. Envío -> wasap
    const mensaje = construirMensaje(p, settings);
    await whatsapp.enviar(p.telefono, mensaje);
    registrar(p, "wasap", null);
    return { estado: "wasap", error: null };
  } catch (err) {
    const msg = (err as Error).message;
    registrar(p, "fallido", msg);
    return { estado: "fallido", error: msg };
  }
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default async function sendRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  // Envío individual.
  app.post("/api/send/:id", async (req, reply) => {
    if (!whatsapp.isListo()) {
      return reply.code(409).send({ error: "WhatsApp no está vinculado" });
    }
    const id = Number((req.params as { id: string }).id);
    const p = db.prepare("SELECT * FROM patients WHERE id = ?").get(id) as
      | PatientRow
      | undefined;
    if (!p) return reply.code(404).send({ error: "Paciente no encontrado" });

    const resultado = await enviarPaciente(p, getAllSettings());
    return { id, ...resultado };
  });

  // Envío masivo con progreso en vivo (SSE).
  app.get("/api/send-all", async (req, reply) => {
    reply.hijack(); // gestionamos la respuesta manualmente (SSE)
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    const emitir = (evento: string, data: unknown) => {
      reply.raw.write(`event: ${evento}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    if (!whatsapp.isListo()) {
      emitir("error", { error: "WhatsApp no está vinculado" });
      return reply.raw.end();
    }

    const settings = getAllSettings();
    const delayMin = Math.max(0, Number(settings.delay_min_seg) || 4);
    const delayMax = Math.max(delayMin, Number(settings.delay_max_seg) || 8);

    // Solo números válidos que aún no se enviaron (pendientes) o que fallaron (reintentables).
    // Se excluyen 'wasap' (ya enviados), 'no_wasap' (sin cuenta) y los de número inválido.
    // Si viene ?agenda_id, se limita a esa agenda (la pestaña activa).
    const agendaId = Number((req.query as { agenda_id?: string }).agenda_id) || 0;
    const pendientes = (
      agendaId
        ? db
            .prepare(
              `SELECT * FROM patients
               WHERE telefono_valido = 1 AND estado_envio IN ('pendiente', 'fallido')
                 AND agenda_id = ?
               ORDER BY id`
            )
            .all(agendaId)
        : db
            .prepare(
              `SELECT * FROM patients
               WHERE telefono_valido = 1 AND estado_envio IN ('pendiente', 'fallido')
               ORDER BY id`
            )
            .all()
    ) as PatientRow[];

    let cancelado = false;
    req.raw.on("close", () => (cancelado = true));

    const resumen = {
      total: pendientes.length,
      wasap: 0,
      no_wasap: 0,
      no_num: 0,
      fallido: 0,
    };
    emitir("inicio", resumen);

    for (let i = 0; i < pendientes.length; i++) {
      if (cancelado) break;
      const p = pendientes[i];
      emitir("progreso", {
        indice: i + 1,
        total: pendientes.length,
        id: p.id,
        nombre: p.nombre,
        estado: "enviando",
      });

      const r = await enviarPaciente(p, settings);
      resumen[r.estado]++;
      emitir("resultado", {
        indice: i + 1,
        total: pendientes.length,
        id: p.id,
        nombre: p.nombre,
        telefono: p.telefono,
        estado: r.estado,
        error: r.error,
      });

      // Delay aleatorio entre envíos (solo si quedan más).
      if (i < pendientes.length - 1 && !cancelado) {
        const ms = (delayMin + Math.random() * (delayMax - delayMin)) * 1000;
        await espera(ms);
      }
    }

    emitir("fin", resumen);
    reply.raw.end();
  });
}
