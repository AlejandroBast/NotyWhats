import { useRef, useState } from "react";
import { api } from "../api";

export default function ExcelUpload({
  onImported,
}: {
  onImported: (agendaId: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function handleFile(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.importExcel(file);
      setMsg({
        tipo: "ok",
        texto: `"${r.agendaNombre}": ${r.insertados} pacientes (${r.invalidos} con teléfono inválido).`,
      });
      onImported(r.agendaId);
    } catch (err) {
      setMsg({ tipo: "error", texto: (err as Error).message });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="row">
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        style={{ display: "none" }}
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      <button className="btn" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? "Importando…" : "📁 Subir Excel"}
      </button>
      {msg && (
        <span className={`msg ${msg.tipo}`} style={{ margin: 0 }}>
          {msg.texto}
        </span>
      )}
    </div>
  );
}
