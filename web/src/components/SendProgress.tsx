import { useRef, useState } from "react";
import { estadoLabel } from "../api";

interface ResultadoEvento {
  indice: number;
  total: number;
  nombre: string;
  telefono?: string;
  estado: "wasap" | "no_wasap" | "no_num" | "fallido" | "enviando";
  error?: string | null;
}
interface Resumen {
  total: number;
  wasap: number;
  no_wasap: number;
  no_num: number;
  fallido: number;
}

export default function SendProgress({
  waReady,
  pendientes,
  agendaId,
  onDone,
}: {
  waReady: boolean;
  pendientes: number;
  agendaId: number;
  onDone: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<ResultadoEvento[]>([]);
  const [actual, setActual] = useState<ResultadoEvento | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [error, setError] = useState("");
  const esRef = useRef<EventSource | null>(null);

  function start() {
    setLog([]);
    setResumen(null);
    setError("");
    setActual(null);
    setRunning(true);

    const es = new EventSource(
      agendaId ? `/api/send-all?agenda_id=${agendaId}` : "/api/send-all"
    );
    esRef.current = es;

    es.addEventListener("progreso", (e) => setActual(JSON.parse((e as MessageEvent).data)));
    es.addEventListener("resultado", (e) => {
      const r = JSON.parse((e as MessageEvent).data) as ResultadoEvento;
      setLog((prev) => [r, ...prev]);
      setActual(null);
    });
    es.addEventListener("fin", (e) => {
      setResumen(JSON.parse((e as MessageEvent).data));
      finalizar();
      onDone();
    });
    es.addEventListener("error", (e) => {
      const data = (e as MessageEvent).data;
      if (data) {
        try {
          setError(JSON.parse(data).error);
        } catch {
          /* reconexión normal del navegador */
        }
      }
    });
  }

  function finalizar() {
    esRef.current?.close();
    esRef.current = null;
    setRunning(false);
  }

  function detener() {
    finalizar();
    onDone();
  }

  return (
    <div className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}>Envío masivo</h3>
        <span className="muted">{pendientes} pendientes</span>
        <div className="spacer" />
        {!running ? (
          <button className="btn" onClick={start} disabled={!waReady || pendientes === 0}>
            🚀 Enviar a todos
          </button>
        ) : (
          <button className="btn danger" onClick={detener}>
            Detener
          </button>
        )}
      </div>

      {!waReady && <div className="msg info">Vincula WhatsApp para poder enviar.</div>}
      {error && <div className="msg error">{error}</div>}

      {actual && (
        <div className="msg info">
          Enviando {actual.indice}/{actual.total}: {actual.nombre}…
        </div>
      )}

      {resumen && (
        <div className="msg ok">
          Listo — wasap: {resumen.wasap} · no wasap: {resumen.no_wasap} · error:{" "}
          {resumen.fallido} (de {resumen.total})
        </div>
      )}

      {log.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: 240, overflowY: "auto" }}>
          <table className="patients">
            <tbody>
              {log.map((r, i) => (
                <tr key={i}>
                  <td>
                    {r.indice}/{r.total}
                  </td>
                  <td>{r.nombre}</td>
                  <td>
                    <span className={`badge ${r.estado}`}>{estadoLabel(r.estado)}</span>
                  </td>
                  <td className="muted">{r.error ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
