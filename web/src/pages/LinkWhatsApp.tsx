import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useWa } from "../app";

const TEXTOS: Record<string, string> = {
  desconectado: "No hay ninguna sesión de WhatsApp activa.",
  iniciando: "Iniciando el navegador en segundo plano…",
  qr: "Escanea el código con WhatsApp de tu teléfono.",
  autenticando: "Cargando la sesión…",
  listo: "WhatsApp está vinculado y listo para enviar.",
};

export default function LinkWhatsApp() {
  const wa = useWa();
  const [busy, setBusy] = useState(false);
  const [tardando, setTardando] = useState(false);
  const timer = useRef<number | null>(null);

  const arrancando = wa.estado === "iniciando" || wa.estado === "autenticando";

  // Si lleva más de 40s "arrancando", probablemente se colgó: ofrece reintentar.
  useEffect(() => {
    if (arrancando) {
      timer.current = window.setTimeout(() => setTardando(true), 40_000);
    } else {
      setTardando(false);
      if (timer.current) window.clearTimeout(timer.current);
    }
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [arrancando]);

  async function iniciar() {
    setBusy(true);
    setTardando(false);
    try {
      await api.waInit();
    } finally {
      setBusy(false);
    }
  }

  async function reintentar() {
    setBusy(true);
    setTardando(false);
    try {
      await api.waLogout(); // cierra el navegador colgado
      await api.waInit(); // y arranca de nuevo
    } finally {
      setBusy(false);
    }
  }

  async function desvincular() {
    if (!confirm("¿Cerrar la sesión de WhatsApp? Tendrás que escanear el QR de nuevo.")) return;
    setBusy(true);
    try {
      await api.waLogout();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 480, margin: "0 auto" }}>
      <h2 style={{ marginTop: 0 }}>Conexión con WhatsApp</h2>
      <p className="muted">{TEXTOS[wa.estado] ?? wa.estado}</p>

      {wa.estado === "listo" && (
        <>
          <div className="msg ok">
            ● Vinculado{wa.numero ? ` como +${wa.numero}` : ""}. Puedes cerrar esta pestaña y usar tu
            PC normalmente; los envíos ocurren en segundo plano.
          </div>
          <button className="btn danger" onClick={desvincular} disabled={busy}>
            Desvincular
          </button>
        </>
      )}

      {wa.estado === "qr" && wa.qr && (
        <div className="center">
          <img className="qr" src={wa.qr} alt="Código QR de WhatsApp" width={320} height={320} />
          <p className="muted">
            WhatsApp → Dispositivos vinculados → Vincular un dispositivo
          </p>
        </div>
      )}

      {arrancando && (
        <div className="center">
          <p className="muted">⏳ Un momento…</p>
          {tardando && (
            <>
              <div className="msg info">
                Está tardando más de lo normal. Puede que el navegador se haya quedado
                colgado; intenta reiniciar la conexión.
              </div>
              <button className="btn" onClick={reintentar} disabled={busy}>
                {busy ? "…" : "Reiniciar conexión"}
              </button>
            </>
          )}
        </div>
      )}

      {wa.estado === "desconectado" && (
        <button className="btn" onClick={iniciar} disabled={busy}>
          {busy ? "…" : "Vincular WhatsApp"}
        </button>
      )}
    </div>
  );
}
