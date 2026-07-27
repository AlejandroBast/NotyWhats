import { useEffect, useState } from "react";
import { api } from "../api";

export default function MessagePreview({ settings }: { settings: Record<string, string> }) {
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .preview(settings)
        .then((r) => setMensaje(r.mensaje))
        .catch(() => setMensaje("(no se pudo generar la vista previa)"));
    }, 300);
    return () => clearTimeout(t);
  }, [settings]);

  return (
    <div>
      <label className="field" style={{ display: "block" }}>
        Vista previa (paciente de ejemplo, no premium)
      </label>
      <div className="preview">
        <div className="bubble">{mensaje}</div>
      </div>
    </div>
  );
}
