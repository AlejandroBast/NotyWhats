import type { FastifyInstance } from "fastify";
import {
  crearSesion,
  crearUsuario,
  eliminarSesion,
  getTokenSesion,
  hayUsuarios,
  limpiarCookieSesion,
  ponerCookieSesion,
  usuarioActual,
  verificarCredenciales,
} from "../auth.js";

export default async function authRoutes(app: FastifyInstance) {
  // Estado de sesión + si ya existe algún usuario (para elegir login vs. registro inicial).
  app.get("/api/me", async (req) => {
    return { user: usuarioActual(req), setupNeeded: !hayUsuarios() };
  });

  // Crea el primer usuario (solo si aún no hay ninguno).
  app.post("/api/setup", async (req, reply) => {
    if (hayUsuarios()) {
      return reply.code(409).send({ error: "Ya existe un usuario" });
    }
    const { username, password } = (req.body ?? {}) as {
      username?: string;
      password?: string;
    };
    if (!username?.trim() || !password || password.length < 4) {
      return reply
        .code(400)
        .send({ error: "Usuario y contraseña (mín. 4 caracteres) requeridos" });
    }
    const user = crearUsuario(username, password);
    const token = crearSesion(user.id);
    ponerCookieSesion(reply, token);
    return { user };
  });

  app.post("/api/login", async (req, reply) => {
    const { username, password } = (req.body ?? {}) as {
      username?: string;
      password?: string;
    };
    if (!username?.trim() || !password) {
      return reply.code(400).send({ error: "Usuario y contraseña requeridos" });
    }
    const user = verificarCredenciales(username, password);
    if (!user) {
      return reply.code(401).send({ error: "Credenciales inválidas" });
    }
    const token = crearSesion(user.id);
    ponerCookieSesion(reply, token);
    return { user };
  });

  app.post("/api/logout", async (req, reply) => {
    const token = getTokenSesion(req);
    if (token) eliminarSesion(token);
    limpiarCookieSesion(reply);
    return { ok: true };
  });
}
