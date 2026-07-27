// Normalización de números telefónicos (portado de preparar_telefono del script Python).
// Regla Colombia (+57): 10 dígitos -> +57XXXXXXXXXX; conserva internacionales; limpia ".0" de Excel.

export interface TelefonoNormalizado {
  /** Número en formato E.164 sin el "+" (lo que espera whatsapp-web.js: "573001234567"). */
  e164: string;
  /** Solo dígitos, para validar longitud. */
  digitos: string;
  /** true si tiene al menos 10 dígitos (mismo criterio que el script original). */
  valido: boolean;
}

export function normalizarTelefono(entrada: unknown): TelefonoNormalizado {
  let str = String(entrada ?? "").trim();

  // Corrige números que Excel lee como decimal: "3001234567.0"
  if (str.endsWith(".0")) str = str.slice(0, -2);

  const teniaMas = str.startsWith("+");
  const soloDigitos = str.replace(/\D/g, "");

  if (!soloDigitos) {
    return { e164: "", digitos: "", valido: false };
  }

  let e164: string;
  if (soloDigitos.startsWith("57") && soloDigitos.length >= 12) {
    e164 = soloDigitos;
  } else if (soloDigitos.length === 10) {
    e164 = `57${soloDigitos}`;
  } else if (teniaMas) {
    e164 = soloDigitos;
  } else {
    e164 = soloDigitos;
  }

  const digitos = e164.replace(/\D/g, "");
  return { e164, digitos, valido: digitos.length >= 10 };
}

/** ID de chat que espera whatsapp-web.js para un número individual. */
export function chatId(e164: string): string {
  return `${e164.replace(/\D/g, "")}@c.us`;
}
