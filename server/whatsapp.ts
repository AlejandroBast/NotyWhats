import { EventEmitter } from "node:events";
import QRCode from "qrcode";
import pkg from "whatsapp-web.js";
import { chatId } from "./phone.js";

// whatsapp-web.js es CommonJS: se importa el default y se desestructura.
const { Client, LocalAuth } = pkg as any;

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

  getEstado(): EstadoPublico {
    return { estado: this.estado, qr: this.qrDataUrl, numero: this.numero };
  }

  isListo(): boolean {
    return this.estado === "listo";
  }

  private setEstado(estado: EstadoWA) {
    this.estado = estado;
    if (estado !== "qr") this.qrDataUrl = null;
    this.emit("estado", this.getEstado());
  }

  /** Arranca el cliente (headless, en segundo plano). Idempotente. */
  async iniciar(): Promise<void> {
    if (this.client || this.iniciando) return;
    this.iniciando = true;
    this.setEstado("iniciando");

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: ".wwebjs_auth" }),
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

    this.client.on("qr", async (qr: string) => {
      this.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
      this.setEstado("qr");
    });

    this.client.on("authenticated", () => this.setEstado("autenticando"));

    this.client.on("ready", () => {
      this.numero = this.client?.info?.wid?.user ?? null;
      this.setEstado("listo");
    });

    this.client.on("auth_failure", () => this.setEstado("desconectado"));

    this.client.on("disconnected", () => {
      this.numero = null;
      this.setEstado("desconectado");
    });

    try {
      await this.client.initialize();
    } catch (err) {
      this.setEstado("desconectado");
      throw err;
    } finally {
      this.iniciando = false;
    }
  }

  /** Cierra la sesión vinculada (obliga a re-escanear el QR). */
  async cerrarSesion(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.logout();
    } catch {
      /* ignora */
    }
    try {
      await this.client.destroy();
    } catch {
      /* ignora */
    }
    this.client = null;
    this.numero = null;
    this.setEstado("desconectado");
  }

  /** ¿El número está registrado en WhatsApp? */
  async estaRegistrado(e164: string): Promise<boolean> {
    if (!this.isListo()) throw new Error("WhatsApp no está vinculado");
    try {
      const id = await this.client.getNumberId(e164.replace(/\D/g, ""));
      return !!id;
    } catch {
      return false;
    }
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
