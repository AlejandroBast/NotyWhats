import "dotenv/config";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";

import "./db.js"; // inicializa esquema + settings por defecto
import { whatsapp } from "./whatsapp.js";
import authRoutes from "./routes/auth.js";
import patientsRoutes from "./routes/patients.js";
import whatsappRoutes from "./routes/whatsapp.js";
import sendRoutes from "./routes/send.js";
import settingsRoutes from "./routes/settings.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const app = Fastify({ logger: { level: "info" }, bodyLimit: 20 * 1024 * 1024 });

// whatsapp-web.js/puppeteer a veces lanza errores internos en promesas no capturadas
// (p. ej. "Execution context was destroyed" cuando WhatsApp Web navega tras quedar listo).
// No deben tumbar el servidor: se registran y la app sigue viva.
process.on("unhandledRejection", (reason) => {
  app.log.warn({ reason: String(reason) }, "Promesa rechazada sin capturar (ignorada)");
});
process.on("uncaughtException", (err) => {
  app.log.warn({ err: String(err) }, "Excepción sin capturar (ignorada)");
});

// Trata un cuerpo JSON vacío como {} (varios POST no envían cuerpo).
app.addContentTypeParser(
  "application/json",
  { parseAs: "string" },
  (_req, body, done) => {
    const s = String(body).trim();
    if (!s) return done(null, {});
    try {
      done(null, JSON.parse(s));
    } catch (err) {
      done(err as Error);
    }
  }
);

await app.register(cookie, {
  secret: process.env.SESSION_SECRET || "notywhats-dev-secret-cambiar",
});
await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024 } });

// Rutas de la API.
await app.register(authRoutes);
await app.register(patientsRoutes);
await app.register(whatsappRoutes);
await app.register(sendRoutes);
await app.register(settingsRoutes);

// En producción sirve la SPA compilada (web/dist) con fallback a index.html.
const webDist = join(__dirname, "..", "web", "dist");
if (existsSync(webDist)) {
  await app.register(fastifyStatic, { root: webDist });
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url && req.raw.url.startsWith("/api")) {
      return reply.code(404).send({ error: "No encontrado" });
    }
    return reply.sendFile("index.html");
  });
} else {
  app.log.warn(
    "web/dist no existe. Ejecuta 'npm run build' para servir la interfaz. En desarrollo usa 'npm run dev'."
  );
}

// Cierre ordenado: cierra Chromium limpiamente para no dejar procesos huérfanos
// que bloqueen el perfil (la causa de que el próximo arranque se quede "cargando").
let cerrando = false;
async function apagar() {
  if (cerrando) return;
  cerrando = true;
  app.log.info("Cerrando NotyWhats…");
  try {
    await whatsapp.detener();
  } catch {
    /* ignora */
  }
  try {
    await app.close();
  } catch {
    /* ignora */
  }
  process.exit(0);
}
process.on("SIGINT", apagar);
process.on("SIGTERM", apagar);
process.on("SIGHUP", apagar);

app
  .listen({ port: PORT, host: "0.0.0.0" })
  .then(() => {
    app.log.info(`NotyWhats en http://localhost:${PORT}`);
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
