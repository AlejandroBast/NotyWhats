import type { FastifyInstance } from "fastify";
import { getAllSettings, setSetting } from "../db.js";
import { requireAuth } from "../auth.js";
import { construirMensaje } from "../message.js";

const CLAVES_EDITABLES = [
  "plantilla",
  "bloque_documentos",
  "direccion",
  "telefono_consultorio",
  "delay_min_seg",
  "delay_max_seg",
];

export default async function settingsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  app.get("/api/settings", async () => {
    return getAllSettings();
  });

  app.put("/api/settings", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    for (const clave of CLAVES_EDITABLES) {
      if (clave in body) setSetting(clave, String(body[clave] ?? ""));
    }
    return getAllSettings();
  });

  // Vista previa del mensaje con un paciente de ejemplo (para el editor de plantilla).
  app.post("/api/settings/preview", async (req) => {
    const { datos, settings } = (req.body ?? {}) as {
      datos?: Record<string, unknown>;
      settings?: Record<string, string>;
    };
    const ejemplo = {
      nombre: "Juan Pérez",
      fecha: "5 de mayo",
      hora: "08:00 AM",
      medico: "Dr. Ramírez",
      especialidad: "Medicina Interna",
      ...(datos ?? {}),
    };
    const mezcla = settings ? { ...getAllSettings(), ...settings } : undefined;
    return { mensaje: construirMensaje(ejemplo, mezcla) };
  });
}
