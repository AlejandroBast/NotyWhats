import type { FastifyInstance } from "fastify";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import { normalizarTelefono } from "../phone.js";
import { importarExcel, exportarResultados } from "../excel.js";

interface PatientInput {
  agenda_id?: number;
  nombre?: string;
  telefono?: string;
  telefono2?: string;
  identificacion?: string;
  email?: string;
  fecha?: string;
  hora?: string;
  medico?: string;
  especialidad?: string;
  estado?: string;
  comentarios?: string;
  premium?: boolean | number;
}

const CAMPOS = [
  "nombre",
  "telefono2",
  "identificacion",
  "email",
  "fecha",
  "hora",
  "medico",
  "especialidad",
  "estado",
  "comentarios",
] as const;

export default async function patientsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  // Lista de agendas con su conteo de pacientes (para las pestañas).
  app.get("/api/agendas", async () => {
    return db
      .prepare(
        `SELECT a.id, a.nombre, a.creada_at,
                (SELECT COUNT(*) FROM patients p WHERE p.agenda_id = a.id) AS total
         FROM agendas a ORDER BY a.id`
      )
      .all();
  });

  // Elimina una agenda y todos sus pacientes.
  app.delete("/api/agendas/:id", async (req) => {
    const id = Number((req.params as { id: string }).id);
    db.prepare("DELETE FROM patients WHERE agenda_id = ?").run(id);
    db.prepare("DELETE FROM agendas WHERE id = ?").run(id);
    return { ok: true };
  });

  app.get("/api/patients", async (req) => {
    const q = req.query as { agenda_id?: string };
    if (q.agenda_id) {
      return db
        .prepare("SELECT * FROM patients WHERE agenda_id = ? ORDER BY id")
        .all(Number(q.agenda_id));
    }
    return db.prepare("SELECT * FROM patients ORDER BY id").all();
  });

  app.post("/api/patients", async (req, reply) => {
    const b = (req.body ?? {}) as PatientInput;
    if (!b.nombre?.trim()) {
      return reply.code(400).send({ error: "El nombre es requerido" });
    }
    if (!b.agenda_id) {
      return reply.code(400).send({ error: "Falta la agenda" });
    }
    const tel = normalizarTelefono(b.telefono ?? "");
    const premium = b.premium ? 1 : 0;
    const info = db
      .prepare(
        `INSERT INTO patients
          (agenda_id, nombre, telefono, telefono2, identificacion, email, fecha, hora, medico,
           especialidad, estado, comentarios, premium, telefono_valido, estado_envio)
         VALUES (@agenda_id, @nombre, @telefono, @telefono2, @identificacion, @email, @fecha, @hora,
           @medico, @especialidad, @estado, @comentarios, @premium, @telefono_valido, @estado_envio)`
      )
      .run({
        agenda_id: b.agenda_id,
        nombre: b.nombre.trim(),
        telefono: tel.e164 ? `+${tel.e164}` : "",
        telefono2: b.telefono2 ?? "",
        identificacion: b.identificacion ?? "",
        email: b.email ?? "",
        fecha: b.fecha ?? "",
        hora: b.hora ?? "",
        medico: b.medico ?? "",
        especialidad: b.especialidad ?? "",
        estado: b.estado ?? "",
        comentarios: b.comentarios ?? "",
        premium,
        telefono_valido: tel.valido ? 1 : 0,
        estado_envio: tel.valido ? "pendiente" : "no_num",
      });
    return db
      .prepare("SELECT * FROM patients WHERE id = ?")
      .get(Number(info.lastInsertRowid));
  });

  app.put("/api/patients/:id", async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existente = db.prepare("SELECT id FROM patients WHERE id = ?").get(id);
    if (!existente) return reply.code(404).send({ error: "Paciente no encontrado" });

    const b = (req.body ?? {}) as PatientInput;
    const sets: string[] = [];
    const params: Record<string, unknown> = { id };

    for (const campo of CAMPOS) {
      if (campo in b) {
        sets.push(`${campo} = @${campo}`);
        params[campo] = (b as Record<string, unknown>)[campo] ?? "";
      }
    }
    if ("premium" in b) {
      sets.push("premium = @premium");
      params.premium = b.premium ? 1 : 0;
    }
    if ("telefono" in b) {
      const tel = normalizarTelefono(b.telefono ?? "");
      // Al cambiar el número se recalcula validez y se reinicia el estado de envío:
      // válido -> 'pendiente' (listo para reenviar), inválido -> 'no_num'.
      sets.push(
        "telefono = @telefono",
        "telefono_valido = @telefono_valido",
        "estado_envio = @estado_envio",
        "error_envio = NULL"
      );
      params.telefono = tel.e164 ? `+${tel.e164}` : "";
      params.telefono_valido = tel.valido ? 1 : 0;
      params.estado_envio = tel.valido ? "pendiente" : "no_num";
    }
    if (sets.length === 0) {
      return db.prepare("SELECT * FROM patients WHERE id = ?").get(id);
    }
    sets.push("updated_at = datetime('now')");
    db.prepare(`UPDATE patients SET ${sets.join(", ")} WHERE id = @id`).run(params);
    return db.prepare("SELECT * FROM patients WHERE id = ?").get(id);
  });

  app.delete("/api/patients/:id", async (req) => {
    const id = Number((req.params as { id: string }).id);
    db.prepare("DELETE FROM patients WHERE id = ?").run(id);
    return { ok: true };
  });

  // Borra TODO: pacientes y agendas.
  app.delete("/api/patients", async () => {
    db.prepare("DELETE FROM patients").run();
    db.prepare("DELETE FROM agendas").run();
    return { ok: true };
  });

  // Importar Excel (multipart/form-data, campo "file"). Crea una agenda nueva.
  app.post("/api/patients/import", async (req, reply) => {
    const data = await req.file();
    if (!data) return reply.code(400).send({ error: "No se recibió ningún archivo" });
    const buffer = await data.toBuffer();
    try {
      const resultado = importarExcel(buffer, data.filename ?? "");
      return resultado;
    } catch (err) {
      return reply
        .code(400)
        .send({ error: `No se pudo leer el Excel: ${(err as Error).message}` });
    }
  });

  // Exportar resultados a Excel.
  app.get("/api/patients/export", async (_req, reply) => {
    const buffer = exportarResultados();
    reply
      .header(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      )
      .header("Content-Disposition", 'attachment; filename="resultado_envios.xlsx"');
    return reply.send(buffer);
  });
}
