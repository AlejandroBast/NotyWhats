import { useEffect, useState } from "react";
import { api } from "../api";
import MessagePreview from "../components/MessagePreview";

const VARIABLES = [
  "{nombre}",
  "{fecha}",
  "{hora}",
  "{doctor}",
  "{direccion}",
  "{telefono_consultorio}",
  "{bloque_documentos}",
];

export default function Template() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api.getSettings().then(setSettings);
  }, []);

  if (!settings) return <div className="center muted">Cargando…</div>;

  function set(clave: string, valor: string) {
    setSettings((s) => ({ ...(s as Record<string, string>), [clave]: valor }));
    setMsg("");
  }

  async function guardar() {
    setBusy(true);
    try {
      const s = await api.saveSettings(settings!);
      setSettings(s);
      setMsg("Guardado ✔");
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid2">
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Plantilla del mensaje</h2>
        <p className="muted">
          Variables disponibles: {VARIABLES.map((v) => <code key={v} style={{ marginRight: 6 }}>{v}</code>)}
        </p>
        <div className="field">
          <label>Mensaje</label>
          <textarea
            value={settings.plantilla ?? ""}
            onChange={(e) => set("plantilla", e.target.value)}
            style={{ minHeight: 220 }}
          />
        </div>
        <div className="field">
          <label>Bloque de documentos (solo pacientes NO premium)</label>
          <textarea
            value={settings.bloque_documentos ?? ""}
            onChange={(e) => set("bloque_documentos", e.target.value)}
          />
        </div>
        <div className="row">
          <div className="field" style={{ flex: 2, marginBottom: 0 }}>
            <label>Dirección</label>
            <input value={settings.direccion ?? ""} onChange={(e) => set("direccion", e.target.value)} />
          </div>
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label>Tel. consultorio</label>
            <input
              value={settings.telefono_consultorio ?? ""}
              onChange={(e) => set("telefono_consultorio", e.target.value)}
            />
          </div>
        </div>
        <div className="row">
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label>Pausa mín. entre envíos (seg)</label>
            <input
              type="number"
              value={settings.delay_min_seg ?? "4"}
              onChange={(e) => set("delay_min_seg", e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label>Pausa máx. entre envíos (seg)</label>
            <input
              type="number"
              value={settings.delay_max_seg ?? "8"}
              onChange={(e) => set("delay_max_seg", e.target.value)}
            />
          </div>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn" onClick={guardar} disabled={busy}>
            {busy ? "…" : "Guardar plantilla"}
          </button>
          {msg && <span className="muted">{msg}</span>}
        </div>
      </div>

      <div className="card">
        <MessagePreview settings={settings} />
      </div>
    </div>
  );
}
