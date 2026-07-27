import * as XLSX from "xlsx";
import { db, transaction } from "./db.js";
import { detectarColumnas } from "./columns.js";
import { normalizarTelefono } from "./phone.js";

export interface ResultadoImport {
  total: number;
  insertados: number;
  invalidos: number;
  columnasDetectadas: Record<string, string | null>;
  columnasArchivo: string[];
}

/**
 * Lee un Excel (buffer), detecta columnas, normaliza teléfonos y reemplaza
 * la tabla de pacientes con el contenido del archivo.
 */
export function importarExcel(buffer: Buffer): ResultadoImport {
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
      (codigo_cita, nombre, identificacion, telefono, telefono2, email, fecha, hora,
       medico, especialidad, estado, comentarios, premium, telefono_valido, estado_envio)
    VALUES
      (@codigo_cita, @nombre, @identificacion, @telefono, @telefono2, @email, @fecha, @hora,
       @medico, @especialidad, @estado, @comentarios, @premium, @telefono_valido, @estado_envio)
  `);

  let insertados = 0;
  let invalidos = 0;

  transaction(() => {
    db.prepare("DELETE FROM patients").run();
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

/**
 * Genera un Excel (buffer) con el formato de la clínica:
 *   Fila 1: título con la fecha de la agenda y el nombre del doctor.
 *   Fila 2: encabezados.
 *   Datos : "Orden o control" vacía; "Comentarios" con el estado del envío.
 */
export function exportarResultados(): Buffer {
  const filas = db
    .prepare(
      `SELECT hora, nombre, identificacion, telefono, especialidad, fecha, medico, estado_envio
       FROM patients ORDER BY id`
    )
    .all() as Record<string, unknown>[];

  // Fecha y doctor para el título: primer registro que los tenga.
  const fechaFuente = filas.find((f) => String(f.fecha ?? "").trim())?.fecha ?? "";
  const doctor = filas.find((f) => String(f.medico ?? "").trim())?.medico ?? "";
  const titulo = [fechaLarga(String(fechaFuente)), String(doctor).trim()]
    .filter(Boolean)
    .join(" - ");

  const encabezados = [
    "Hora", "Nombre", "Identificación", "Teléfono 1",
    "Especialidad", "Orden o control", "Comentarios",
  ];

  const aoa: unknown[][] = [
    [titulo], // fila 1: título
    encabezados, // fila 2: encabezados
    ...filas.map((f) => [
      f.hora,
      f.nombre,
      f.identificacion,
      f.telefono,
      f.especialidad,
      "", // Orden o control: vacío
      ESTADO_TEXTO[f.estado_envio as string] ?? f.estado_envio, // Comentarios: estado del envío
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // Combina el título a lo ancho de las 7 columnas.
  ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: encabezados.length - 1 } }];
  ws["!cols"] = [
    { wch: 10 }, { wch: 32 }, { wch: 14 }, { wch: 15 },
    { wch: 18 }, { wch: 16 }, { wch: 12 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Agenda");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
