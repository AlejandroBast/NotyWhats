import type { FastifyInstance } from "fastify";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import { normalizarTelefono } from "../phone.js";
import { importarExcel, exportarResultados } from "../excel.js";

interface PatientInput {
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

  app.get("/api/patients", async () => {
    return db.prepare("SELECT * FROM patients ORDER BY id").all();
  });

  app.post("/api/patients", async (req, reply) => {
    const b = (req.body ?? {}) as PatientInput;
    if (!b.nombre?.trim()) {
      return reply.code(400).send({ error: "El nombre es requerido" });
    }
    const tel = normalizarTelefono(b.telefono ?? "");
    const premium = b.premium ? 1 : 0;
    const info = db
      .prepare(
        `INSERT INTO patients
          (nombre, telefono, telefono2, identificacion, email, fecha, hora, medico,
           especialidad, estado, comentarios, premium, telefono_valido, estado_envio)
         VALUES (@nombre, @telefono, @telefono2, @identificacion, @email, @fecha, @hora,
           @medico, @especialidad, @estado, @comentarios, @premium, @telefono_valido, @estado_envio)`
      )
      .run({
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

  app.delete("/api/patients", async () => {
    db.prepare("DELETE FROM patients").run();
    return { ok: true };
  });

  // Importar Excel (multipart/form-data, campo "file").
  app.post("/api/patients/import", async (req, reply) => {
    const data = await req.file();
    if (!data) return reply.code(400).send({ error: "No se recibió ningún archivo" });
    const buffer = await data.toBuffer();
    try {
      const resultado = importarExcel(buffer);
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
