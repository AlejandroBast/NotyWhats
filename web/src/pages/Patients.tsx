import { useEffect, useState } from "react";
import { api, type Patient } from "../api";
import { useWa } from "../app";
import ExcelUpload from "../components/ExcelUpload";
import PatientTable from "../components/PatientTable";
import SendProgress from "../components/SendProgress";

export default function Patients() {
  const wa = useWa();
  const waReady = wa.estado === "listo";
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function cargar() {
    setPatients(await api.listPatients());
  }
  useEffect(() => {
    cargar();
  }, []);

  function reemplazar(p: Patient) {
    setPatients((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }

  async function eliminar(id: number) {
    await api.deletePatient(id);
    setPatients((prev) => prev.filter((x) => x.id !== id));
  }

  async function enviarUno(id: number) {
    setSendingId(id);
    try {
      await api.sendOne(id);
    } finally {
      setSendingId(null);
      cargar();
    }
  }

  async function limpiar() {
    if (!confirm("¿Borrar todos los pacientes de la lista?")) return;
    await api.clearPatients();
    setPatients([]);
  }

  // Pendientes = número válido y aún no enviado (o que falló y se puede reintentar).
  const pendientes = patients.filter(
    (p) =>
      p.telefono_valido &&
      (p.estado_envio === "pendiente" || p.estado_envio === "fallido")
  ).length;

  return (
    <>
      <div className="card">
        <div className="row">
          <ExcelUpload onImported={cargar} />
          <div className="spacer" />
          <button className="btn secondary" onClick={() => setShowAdd((s) => !s)}>
            ＋ Agregar
          </button>
          <a className="btn secondary" href="/api/patients/export">
            ⬇ Exportar
          </a>
          <button className="btn secondary" onClick={limpiar} disabled={patients.length === 0}>
            Limpiar
          </button>
        </div>
        {showAdd && <AddForm onAdded={(p) => { setPatients((prev) => [...prev, p]); setShowAdd(false); }} />}
      </div>

      <SendProgress waReady={waReady} pendientes={pendientes} onDone={cargar} />

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Pacientes ({patients.length})</h3>
          {!waReady && <span className="muted">· WhatsApp sin vincular</span>}
        </div>
        <PatientTable
          patients={patients}
          onChange={reemplazar}
          onDelete={eliminar}
          onSend={enviarUno}
          sendingId={sendingId}
          waReady={waReady}
        />
      </div>
    </>
  );
}

function AddForm({ onAdded }: { onAdded: (p: Patient) => void }) {
  const [form, setForm] = useState({ nombre: "", telefono: "", fecha: "", hora: "", medico: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function set(campo: string, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const p = await api.createPatient(form);
      onAdded(p);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
      {error && <div className="msg error">{error}</div>}
      <div className="row">
        <div className="field" style={{ flex: 2, marginBottom: 0 }}>
          <label>Nombre *</label>
          <input value={form.nombre} onChange={(e) => set("nombre", e.target.value)} required />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Teléfono</label>
          <input value={form.telefono} onChange={(e) => set("telefono", e.target.value)} placeholder="3001234567" />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Fecha</label>
          <input value={form.fecha} onChange={(e) => set("fecha", e.target.value)} />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Hora</label>
          <input value={form.hora} onChange={(e) => set("hora", e.target.value)} />
        </div>
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Médico</label>
          <input value={form.medico} onChange={(e) => set("medico", e.target.value)} />
        </div>
        <button className="btn" disabled={busy} style={{ alignSelf: "flex-end" }}>
          {busy ? "…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
