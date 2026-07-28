import * as XLSX from "xlsx";
import { db, transaction } from "./db.js";
import { detectarColumnas } from "./columns.js";
import { normalizarTelefono } from "./phone.js";

export interface ResultadoImport {
  agendaId: number;
  agendaNombre: string;
  total: number;
  insertados: number;
  invalidos: number;
  columnasDetectadas: Record<string, string | null>;
  columnasArchivo: string[];
}

/** Nombre de agenda a partir del archivo: quita la extensión; si viene vacío, usa un genérico. */
function nombreAgenda(nombreArchivo: string): string {
  const base = String(nombreArchivo || "")
    .replace(/\.[^.]+$/, "")
    .trim();
  return base || `Agenda ${new Date().toLocaleDateString("es-CO")}`;
}

/**
 * Lee un Excel (buffer), detecta columnas, normaliza teléfonos y crea una NUEVA
 * agenda con esos pacientes (sin borrar las agendas ya cargadas).
 */
export function importarExcel(buffer: Buffer, nombreArchivo: string): ResultadoImport {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const hoja = wb.Sheets[wb.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json<Record<string, unknown>>(hoja, {
    defval: "",
    raw: false,
  });

  const columnasArchivo = filas.length > 0 ? Object.keys(filas[0]) : [];
  const mapeo = detectarColumnas(columnasArchivo);

  const get = (fila: Record<string, unknown>, campo: string): string => {
    const col = mapeo[campo];
    if (!col) return "";
    return String(fila[col] ?? "").trim();
  };

  const esGuion = (v: string) => v === "" || v === "-";

  const insert = db.prepare(`
    INSERT INTO patients
      (agenda_id, codigo_cita, nombre, identificacion, telefono, telefono2, email, fecha, hora,
       medico, especialidad, estado, comentarios, premium, telefono_valido, estado_envio)
    VALUES
      (@agenda_id, @codigo_cita, @nombre, @identificacion, @telefono, @telefono2, @email, @fecha, @hora,
       @medico, @especialidad, @estado, @comentarios, @premium, @telefono_valido, @estado_envio)
  `);

  let insertados = 0;
  let invalidos = 0;
  let agendaId = 0;
  const agendaNombre = nombreAgenda(nombreArchivo);

  transaction(() => {
    // Crea la agenda de este Excel (no se borran las demás).
    const info = db
      .prepare("INSERT INTO agendas (nombre) VALUES (?)")
      .run(agendaNombre);
    agendaId = Number(info.lastInsertRowid);

    for (const fila of filas) {
      const nombre = get(fila, "nombre");
      if (!nombre) continue; // fila vacía / sin paciente

      // Teléfono principal con fallback al secundario.
      const tel1raw = get(fila, "telefono");
      const tel2raw = get(fila, "telefono2");
      let telFuente = esGuion(tel1raw) ? "" : tel1raw;
      if (!telFuente && !esGuion(tel2raw)) telFuente = tel2raw;

      const tel = normalizarTelefono(telFuente);
      if (!tel.valido) invalidos++;

      const especialidad = get(fila, "especialidad");
      const categoria = get(fila, "categoria");
      const tipo = get(fila, "tipo_atencion");
      const premium = [especialidad, categoria, tipo].some((c) =>
        c.toLowerCase().includes("premium")
      )
        ? 1
        : 0;

      insert.run({
        agenda_id: agendaId,
        codigo_cita: get(fila, "codigo_cita"),
        nombre,
        identificacion: get(fila, "identificacion"),
        telefono: tel.e164 ? `+${tel.e164}` : "",
        telefono2: esGuion(tel2raw) ? "" : tel2raw,
        email: get(fila, "email"),
        fecha: get(fila, "fecha"),
        hora: get(fila, "hora"),
        medico: get(fila, "medico"),
        especialidad,
        estado: get(fila, "estado"),
        comentarios: get(fila, "comentarios"),
        premium,
        telefono_valido: tel.valido ? 1 : 0,
        // Si el número es inválido ya se marca 'no_num'; si es válido, queda 'pendiente'.
        estado_envio: tel.valido ? "pendiente" : "no_num",
      });
      insertados++;
    }
  });

  return {
    agendaId,
    agendaNombre,
    total: filas.length,
    insertados,
    invalidos,
    columnasDetectadas: mapeo,
    columnasArchivo,
  };
}

// Traduce el estado interno al texto que usa la clínica en la columna de resultados.
const ESTADO_TEXTO: Record<string, string> = {
  pendiente: "pendiente",
  wasap: "wasap",
  no_wasap: "no wasap",
  no_num: "no num",
  fallido: "error",
};

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** Convierte "28-07-2026" (o "28/07/2026") en "28 de julio". Si no puede, devuelve el texto tal cual. */
function fechaLarga(fecha: string): string {
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(String(fecha ?? "").trim());
  if (!m) return String(fecha ?? "").trim();
  const dia = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10);
  if (mes < 1 || mes > 12) return String(fecha).trim();
  return `${dia} de ${MESES[mes - 1]}`;
}

const ENCABEZADOS = [
  "Hora", "Nombre", "Identificación", "Teléfono 1",
  "Especialidad", "Orden o control", "Comentarios",
];

/** Nombre de hoja de Excel válido: máx. 31 chars, sin caracteres prohibidos. */
function nombreHoja(nombre: string, usados: Set<string>): string {
  let n = String(nombre || "Agenda").replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Agenda";
  let base = n;
  let i = 2;
  while (usados.has(n.toLowerCase())) {
    const sufijo = ` (${i++})`;
    n = base.slice(0, 31 - sufijo.length) + sufijo;
  }
  usados.add(n.toLowerCase());
  return n;
}

/** Construye una hoja (con título + encabezados + datos) para una agenda. */
function hojaDeAgenda(agendaId: number): XLSX.WorkSheet {
  const filas = db
    .prepare(
      `SELECT hora, nombre, identificacion, telefono, especialidad, fecha, medico, estado_envio
       FROM patients WHERE agenda_id = ? ORDER BY id`
    )
    .all(agendaId) as Record<string, unknown>[];

  const fechaFuente = filas.find((f) => String(f.fecha ?? "").trim())?.fecha ?? "";
  const doctor = filas.find((f) => String(f.medico ?? "").trim())?.medico ?? "";
  const titulo = [fechaLarga(String(fechaFuente)), String(doctor).trim()]
    .filter(Boolean)
    .join(" - ");

  const aoa: unknown[][] = [
    [titulo],
    ENCABEZADOS,
    ...filas.map((f) => [
      f.hora,
      f.nombre,
      f.identificacion,
      f.telefono,
      f.especialidad,
      "",
      ESTADO_TEXTO[f.estado_envio as string] ?? f.estado_envio,
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: ENCABEZADOS.length - 1 } }];
  ws["!cols"] = [
    { wch: 10 }, { wch: 32 }, { wch: 14 }, { wch: 15 },
    { wch: 18 }, { wch: 16 }, { wch: 12 },
  ];
  return ws;
}

/**
 * Genera UN Excel (buffer) con una hoja por cada agenda cargada.
 * Cada hoja: título (fecha + doctor), encabezados y datos con el estado en "Comentarios".
 */
export function exportarResultados(): Buffer {
  const agendas = db
    .prepare("SELECT id, nombre FROM agendas ORDER BY id")
    .all() as { id: number; nombre: string }[];

  const wb = XLSX.utils.book_new();
  const usados = new Set<string>();

  if (agendas.length === 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([[ENCABEZADOS]]),
      "Agenda"
    );
  } else {
    for (const ag of agendas) {
      XLSX.utils.book_append_sheet(
        wb,
        hojaDeAgenda(ag.id),
        nombreHoja(ag.nombre, usados)
      );
    }
  }

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
