import { EventEmitter } from "node:events";
import { rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import QRCode from "qrcode";
import pkg from "whatsapp-web.js";
import { chatId } from "./phone.js";

// whatsapp-web.js es CommonJS: se importa el default y se desestructura.
const { Client, LocalAuth } = pkg as any;

const AUTH_PATH = ".wwebjs_auth";

/** Borra los archivos de bloqueo que deja un Chromium que no cerró bien; si no,
 *  el siguiente arranque se queda "cargando" para siempre esperando el perfil. */
function limpiarLockChromium() {
  const profile = join(AUTH_PATH, "session");
  for (const f of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
    try {
      rmSync(join(profile, f), { force: true });
    } catch {
      /* ignora */
    }
  }
}

/** Borra toda la caché de sesión de WhatsApp. Reintenta porque en Windows
 *  Chromium tarda en soltar los archivos (EBUSY) tras cerrarse. */
async function borrarCacheSesion() {
  try {
    await rm(AUTH_PATH, {
      recursive: true,
      force: true,
      maxRetries: 20,
      retryDelay: 250,
    });
    await rm(".wwebjs_cache", { recursive: true, force: true, maxRetries: 10 });
    console.log("[wa] caché de sesión borrada");
  } catch (err) {
    console.log("[wa] no se pudo borrar toda la caché:", (err as Error).message);
  }
}

export type EstadoWA =
  | "iniciando" // arrancando el cliente
  | "qr" // esperando escaneo del QR
  | "autenticando" // QR escaneado, cargando sesión
  | "listo" // vinculado y operativo
  | "desconectado"; // cerró sesión o cayó

interface EstadoPublico {
  estado: EstadoWA;
  qr: string | null; // data URL de la imagen del QR (si estado === "qr")
  numero: string | null; // número vinculado, si se conoce
}

class WhatsAppService extends EventEmitter {
  private client: any = null;
  private estado: EstadoWA = "desconectado";
  private qrDataUrl: string | null = null;
  private numero: string | null = null;
  private iniciando = false;
  private limpiando = false;
  private watchdog: NodeJS.Timeout | null = null;

  getEstado(): EstadoPublico {
    return { estado: this.estado, qr: this.qrDataUrl, numero: this.numero };
  }

  isListo(): boolean {
    return this.estado === "listo";
  }

  private setEstado(estado: EstadoWA) {
    this.estado = estado;
    if (estado !== "qr") this.qrDataUrl = null;
    // Si ya mostró QR o quedó listo/desconectado, el arranque terminó: cancela el watchdog.
    if (estado === "qr" || estado === "listo" || estado === "desconectado") {
      if (this.watchdog) {
        clearTimeout(this.watchdog);
        this.watchdog = null;
      }
    }
    this.emit("estado", this.getEstado());
  }

  /** Arranca el cliente (headless, en segundo plano). Idempotente. */
  async iniciar(): Promise<void> {
    if (this.client || this.iniciando) return;
    this.iniciando = true;
    this.setEstado("iniciando");

    // Watchdog: si en 90s no llegó a QR ni a listo (p. ej. Chromium colgado por un
    // perfil bloqueado), corta y vuelve a "desconectado" para poder reintentar.
    this.watchdog = setTimeout(() => {
      if (this.estado === "iniciando" || this.estado === "autenticando") {
        console.log("[wa] watchdog: el arranque se colgó, reiniciando…");
        void this.detener();
        this.setEstado("desconectado");
      }
    }, 90_000);

    limpiarLockChromium();

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: AUTH_PATH }),
      puppeteer: {
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
        ],
      },
    });

    const log = (...a: unknown[]) => console.log("[wa]", ...a);

    this.client.on("qr", async (qr: string) => {
      log("evento qr recibido");
      this.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
      this.setEstado("qr");
    });

    this.client.on("loading_screen", (percent: number, message: string) =>
      log("cargando", percent + "%", message)
    );
    this.client.on("change_state", (state: string) => log("estado wweb:", state));

    this.client.on("authenticated", () => {
      log("autenticado");
      this.setEstado("autenticando");
    });

    this.client.on("ready", () => {
      log("listo");
      this.numero = this.client?.info?.wid?.user ?? null;
      this.setEstado("listo");
    });

    this.client.on("auth_failure", (m: string) => {
      log("auth_failure:", m);
      this.setEstado("desconectado");
    });

    this.client.on("disconnected", (r: string) => {
      log("desconectado:", r);
      this.numero = null;
      // La sesión murió (p. ej. LOGOUT por bloqueo/desvinculación): limpia todo
      // para arrancar en limpio la próxima vez y evitar errores de sesión rota.
      void this.resetLimpio();
    });

    try {
      log("initialize() ...");
      await this.client.initialize();
      log("initialize() resuelto");
    } catch (err) {
      log("initialize() ERROR:", (err as Error).message);
      this.setEstado("desconectado");
      throw err;
    } finally {
      this.iniciando = false;
    }
  }

  /** Cierra el navegador SIN desvincular la sesión (para apagar el servidor limpio). */
  async detener(): Promise<void> {
    if (this.watchdog) {
      clearTimeout(this.watchdog);
      this.watchdog = null;
    }
    const client = this.client;
    this.client = null;
    this.iniciando = false;
    if (client) {
      try {
        await client.destroy();
      } catch {
        /* ignora */
      }
    }
  }

  /** Cierra el navegador y BORRA la caché de sesión, para arrancar en limpio.
   *  Reintenta el borrado porque Windows tarda en soltar los archivos (EBUSY). */
  private async resetLimpio(): Promise<void> {
    if (this.limpiando) return;
    this.limpiando = true;
    try {
      await this.detener(); // cierra el navegador y suelta los archivos
      await borrarCacheSesion(); // borra la sesión (rota/bloqueada)
    } finally {
      this.limpiando = false;
      this.numero = null;
      this.setEstado("desconectado");
    }
  }

  /** Desvincular: avisa a WhatsApp (best-effort), cierra y borra la caché de sesión. */
  async cerrarSesion(): Promise<void> {
    const client = this.client;
    if (client) {
      try {
        await client.logout();
      } catch {
        /* ignora */
      }
    }
    await this.resetLimpio();
  }

  /**
   * ¿El número está registrado en WhatsApp?
   * `false` = no tiene WhatsApp; si getNumberId falla (error interno), se relanza el error
   * para que el envío quede como "error" (reintentable) y no como "no wasap".
   */
  async estaRegistrado(e164: string): Promise<boolean> {
    if (!this.isListo()) throw new Error("WhatsApp no está vinculado");
    const id = await this.client.getNumberId(e164.replace(/\D/g, ""));
    return !!id;
  }

  /**
   * Envía un mensaje y espera la confirmación de que llegó al servidor de WhatsApp.
   * Asume que el número ya fue validado con estaRegistrado(). Devuelve true si se envió.
   */
  async enviar(e164: string, mensaje: string): Promise<boolean> {
    if (!this.isListo()) throw new Error("WhatsApp no está vinculado");

    const msg = await this.client.sendMessage(chatId(e164), mensaje);
    // sendMessage resuelve cuando el mensaje se entregó al servidor de WhatsApp
    // (ack >= 1). Es una confirmación real, a diferencia del "Enter a ciegas".
    return !!msg;
  }
}

export const whatsapp = new WhatsAppService();
