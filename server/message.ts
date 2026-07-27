import { getAllSettings } from "./db.js";

export interface DatosMensaje {
  nombre?: string | null;
  fecha?: string | null;
  hora?: string | null;
  medico?: string | null;
  especialidad?: string | null;
  categoria?: string | null;
  tipo_atencion?: string | null;
  premium?: number | boolean | null;
}

/** Determina si el paciente es premium (portado de es_premium, ampliado a más columnas). */
export function esPremium(datos: DatosMensaje): boolean {
  if (datos.premium === 1 || datos.premium === true) return true;
  const campos = [datos.especialidad, datos.categoria, datos.tipo_atencion];
  return campos.some((c) => String(c ?? "").toLowerCase().includes("premium"));
}

function formatearHora(hora: unknown): string {
  const s = String(hora ?? "").trim();
  return s === "" || s === "nan" || s === "NaT" ? "N/A" : s;
}

/**
 * Construye el mensaje final reemplazando las variables de la plantilla.
 * Variables soportadas: {nombre} {fecha} {hora} {doctor} {direccion}
 *                       {telefono_consultorio} {bloque_documentos}
 * La sección de documentos solo se incluye si el paciente NO es premium.
 */
export function construirMensaje(
  datos: DatosMensaje,
  settings?: Record<string, string>
): string {
  const s = settings ?? getAllSettings();
  const premium = esPremium(datos);

  const reemplazos: Record<string, string> = {
    nombre: String(datos.nombre ?? "").trim(),
    fecha: String(datos.fecha ?? "").trim() || "N/A",
    hora: formatearHora(datos.hora),
    doctor: String(datos.medico ?? "").trim(),
    direccion: s.direccion ?? "",
    telefono_consultorio: s.telefono_consultorio ?? "",
    bloque_documentos: premium ? "" : (s.bloque_documentos ?? ""),
  };

  let mensaje = s.plantilla ?? "";
  for (const [clave, valor] of Object.entries(reemplazos)) {
    mensaje = mensaje.replaceAll(`{${clave}}`, valor);
  }

  // Limpia líneas en blanco de más que deja el bloque de documentos vacío (premium).
  return mensaje.replace(/\n{3,}/g, "\n\n").trim();
}
