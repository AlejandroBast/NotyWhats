import type { FastifyInstance } from "fastify";
import { requireAuth } from "../auth.js";
import { whatsapp } from "../whatsapp.js";

export default async function whatsappRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  app.get("/api/wa/status", async () => whatsapp.getEstado());

  app.post("/api/wa/init", async () => {
    // Arranca el cliente en segundo plano (no bloquea la respuesta).
    whatsapp.iniciar().catch((err) => app.log.error(err));
    return whatsapp.getEstado();
  });

  app.post("/api/wa/logout", async () => {
    await whatsapp.cerrarSesion();
    return whatsapp.getEstado();
  });

  // Stream SSE con los cambios de estado (incluye el QR como data URL).
  app.get("/api/wa/stream", async (req, reply) => {
    reply.hijack(); // gestionamos la respuesta manualmente (SSE)
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    const enviar = (estado: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(estado)}\n\n`);
    };

    enviar(whatsapp.getEstado()); // estado inicial
    whatsapp.on("estado", enviar);

    const keepalive = setInterval(() => reply.raw.write(": ping\n\n"), 25000);

    req.raw.on("close", () => {
      clearInterval(keepalive);
      whatsapp.off("estado", enviar);
    });
  });
}
