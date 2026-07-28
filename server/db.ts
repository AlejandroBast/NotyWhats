// Usa el SQLite integrado de Node (node:sqlite, Node >= 22.5 / estable en Node 24).
// Evita dependencias nativas que requieran compilador de C++ en Windows.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DB_PATH = process.env.DB_PATH || "./data/notywhats.db";

const dbFile = resolve(DB_PATH);
const dir = dirname(dbFile);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

export const db = new DatabaseSync(dbFile);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

/** Ejecuta una función dentro de una transacción (node:sqlite no trae helper propio). */
export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// ── Esquema (idempotente) ─────────────────────────────────────────────
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agendas (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre    TEXT NOT NULL,
  creada_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS patients (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  agenda_id        INTEGER,
  codigo_cita      TEXT,
  nombre           TEXT NOT NULL DEFAULT '',
  identificacion   TEXT,
  telefono         TEXT,
  telefono2        TEXT,
  email            TEXT,
  fecha            TEXT,
  hora             TEXT,
  medico           TEXT,
  especialidad     TEXT,
  estado           TEXT,
  comentarios      TEXT,
  premium          INTEGER NOT NULL DEFAULT 0,
  telefono_valido  INTEGER NOT NULL DEFAULT 1,
  estado_envio     TEXT NOT NULL DEFAULT 'pendiente',
  error_envio      TEXT,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS send_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  telefono   TEXT,
  estado     TEXT NOT NULL,
  error      TEXT,
  sent_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`);

// ── Migración: agrega agenda_id a bases de datos creadas antes de las agendas ──
const colsPatients = db.prepare("PRAGMA table_info(patients)").all() as {
  name: string;
}[];
if (!colsPatients.some((c) => c.name === "agenda_id")) {
  db.exec("ALTER TABLE patients ADD COLUMN agenda_id INTEGER");
}

// ── Valores por defecto de settings (portados del script Python) ──────
const PLANTILLA_DEFECTO = `{nombre}: su cita ha sido programada para el {fecha} a las {hora} con {doctor}, especialista en medicina interna, en el {direccion}.
{bloque_documentos}
⏰ Se recomienda llegar 25 minutos antes para realizar el proceso de facturación.
📞 Si no puede asistir, por favor comunicarse al {telefono_consultorio} para reprogramar su cita.
✅ Si va a asistir, por favor responder con un ok para confirmar su asistencia.

*Nota: Si usted es paciente de un municipio, debe traer la orden médica y la autorización.* *Por favor, verifique que todos los datos de la orden médica coincidan con los de la autorización.* *Si su orden de control ya venció, debe solicitar una nueva en su centro de salud. La orden debe indicar consulta de control o consulta de seguimiento por medicina interna.* Finalmente, recuerde que esta orden debe estar autorizada por el representante de Sanitas en su municipio antes de asistir a la cita.*

Que tenga un excelente día. 😊

*Señor(a) usuario(a): Si su atención corresponde a un municipio y requiere ser atendido(a) en MEDFAM, tenga en cuenta que la autorización debe coincidir con la orden médica.Es decir, si la orden médica es de primera vez, la autorización también debe estar registrada como primera vez. Si la orden médica es de control o seguimiento, la autorización también debe corresponder a control o seguimiento. En caso de presentar alguna inconsistencia, por favor realizar el cambio correspondiente con el médico tratante o directamente con su EPS, según corresponda. Recuerde que, si la orden médica y la autorización no coinciden, o si la autorización no se encuentra vigente, no será posible realizar la atención. Evite inconvenientes y revise sus documentos antes de asistir a la cita.*`;

const BLOQUE_DOCUMENTOS_DEFECTO = `
📌 Por favor traer:
✔ Orden médica o remisión
✔ Historia clínica
✔ Reporte de exámenes
`;

const SETTINGS_DEFECTO: Record<string, string> = {
  plantilla: PLANTILLA_DEFECTO,
  bloque_documentos: BLOQUE_DOCUMENTOS_DEFECTO,
  direccion: "Centro Médico Medfam Aurora (Calle 12 No. 32-58, sexto piso)",
  telefono_consultorio: "6027244304",
  delay_min_seg: "4",
  delay_max_seg: "8",
};

const insertSetting = db.prepare(
  "INSERT OR IGNORE INTO settings (clave, valor) VALUES (?, ?)"
);
for (const [clave, valor] of Object.entries(SETTINGS_DEFECTO)) {
  insertSetting.run(clave, valor);
}

// ── Helpers de settings ───────────────────────────────────────────────
export function getSetting(clave: string): string {
  const row = db.prepare("SELECT valor FROM settings WHERE clave = ?").get(clave) as
    | { valor: string }
    | undefined;
  return row?.valor ?? "";
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare("SELECT clave, valor FROM settings").all() as {
    clave: string;
    valor: string;
  }[];
  return Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
}

export function setSetting(clave: string, valor: string): void {
  db.prepare(
    "INSERT INTO settings (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor"
  ).run(clave, valor);
}
