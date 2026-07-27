// Auto-detección de columnas del Excel (portado de normalizar/buscar_columna del script Python).

export function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, ""); // elimina tildes/diacríticos
}

/** Devuelve el nombre real de la primera columna cuyo encabezado (normalizado)
 *  contenga alguna de las palabras clave. */
export function buscarColumna(
  columnas: string[],
  ...palabrasClave: string[]
): string | null {
  for (const col of columnas) {
    const colNorm = normalizar(col);
    if (palabrasClave.some((kw) => colNorm.includes(kw))) return col;
  }
  return null;
}

/** Mapa de campo interno -> palabras clave para detectarlo en el Excel. */
export const MAPEO_COLUMNAS: Record<string, string[]> = {
  codigo_cita: ["codigo de cita", "codigo cita", "cita"],
  nombre: ["nombre", "paciente"],
  identificacion: ["identificacion", "documento", "cedula"],
  telefono: ["telefono 1", "telefono", "tel", "celular", "movil"],
  telefono2: ["telefono 2"],
  email: ["email", "correo"],
  fecha: ["fecha"],
  hora: ["hora"],
  medico: ["medico", "doctor"],
  especialidad: ["especialidad"],
  estado: ["estado"],
  comentarios: ["comentarios", "comentario", "observaciones"],
  categoria: ["categoria"],
  tipo_atencion: ["tipo de atencion", "tipo atencion"],
};

export interface MapeoDetectado {
  [campo: string]: string | null;
}

/** Detecta, para cada campo interno, qué columna real del Excel le corresponde. */
export function detectarColumnas(columnas: string[]): MapeoDetectado {
  const mapeo: MapeoDetectado = {};
  for (const [campo, claves] of Object.entries(MAPEO_COLUMNAS)) {
    mapeo[campo] = buscarColumna(columnas, ...claves);
  }
  // "telefono 1" y "telefono" comparten keyword; si telefono2 quedó igual que telefono, sepáralos.
  if (mapeo.telefono && mapeo.telefono === mapeo.telefono2) {
    mapeo.telefono2 = null;
  }
  return mapeo;
}
