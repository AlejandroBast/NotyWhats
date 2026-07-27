import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { db } from "./db.js";

const COOKIE = "notywhats_session";
const SESSION_DAYS = 7;

export interface User {
  id: number;
  username: string;
}

export function hayUsuarios(): boolean {
  const row = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
  return row.n > 0;
}

export function crearUsuario(username: string, password: string): User {
  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)")
    .run(username.trim(), hash);
  return { id: Number(info.lastInsertRowid), username: username.trim() };
}

export function verificarCredenciales(username: string, password: string): User | null {
  const row = db
    .prepare("SELECT id, username, password_hash FROM users WHERE username = ?")
    .get(username.trim()) as
    | { id: number; username: string; password_hash: string }
    | undefined;
  if (!row) return null;
  if (!bcrypt.compareSync(password, row.password_hash)) return null;
  return { id: row.id, username: row.username };
}

export function crearSesion(userId: number): string {
  const token = randomBytes(32).toString("hex");
  const expira = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
  ).run(token, userId, expira);
  return token;
}

export function eliminarSesion(token: string): void {
  db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

function usuarioDeToken(token: string): User | null {
  const row = db
    .prepare(
      `SELECT u.id, u.username FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now')`
    )
    .get(token) as User | undefined;
  return row ?? null;
}

export function ponerCookieSesion(reply: FastifyReply, token: string): void {
  reply.setCookie(COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 86400,
  });
}

export function limpiarCookieSesion(reply: FastifyReply): void {
  reply.clearCookie(COOKIE, { path: "/" });
}

export function getTokenSesion(req: FastifyRequest): string | undefined {
  return req.cookies?.[COOKIE];
}

/** Hook: exige sesión válida y adjunta req.user. Responde 401 si no. */
export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const token = getTokenSesion(req);
  const user = token ? usuarioDeToken(token) : null;
  if (!user) {
    reply.code(401).send({ error: "No autenticado" });
    return;
  }
  (req as FastifyRequest & { user: User }).user = user;
}

export function usuarioActual(req: FastifyRequest): User | null {
  const token = getTokenSesion(req);
  return token ? usuarioDeToken(token) : null;
}
