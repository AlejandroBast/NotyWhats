import { useEffect, useState } from "react";
import { api, type Agenda, type Patient } from "../api";
import { useWa } from "../app";
import ExcelUpload from "../components/ExcelUpload";
import PatientTable from "../components/PatientTable";
import SendProgress from "../components/SendProgress";

export default function Patients() {
  const wa = useWa();
  const waReady = wa.estado === "listo";
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function cargarAgendas(seleccionar?: number) {
    const ags = await api.listAgendas();
    setAgendas(ags);
    setActiveId((prev) => {
      const deseado = seleccionar ?? prev;
      if (deseado && ags.some((a) => a.id === deseado)) return deseado;
      return ags[0]?.id ?? null;
    });
  }

  useEffect(() => {
    cargarAgendas();
  }, []);

  // Carga los pacientes cada vez que cambia la agenda activa.
  useEffect(() => {
    if (activeId) api.listPatients(activeId).then(setPatients);
    else setPatients([]);
  }, [activeId]);

  async function recargar() {
    await cargarAgendas();
    if (activeId) setPatients(await api.listPatients(activeId));
  }

  function reemplazar(p: Patient) {
    setPatients((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }

  async function eliminar(id: number) {
    await api.deletePatient(id);
    setPatients((prev) => prev.filter((x) => x.id !== id));
    cargarAgendas();
  }

  async function enviarUno(id: number) {
    setSendingId(id);
    try {
      await api.sendOne(id);
    } finally {
      setSendingId(null);
      recargar();
    }
  }

  async function eliminarAgenda(a: Agenda) {
    if (!confirm(`¿Eliminar la agenda "${a.nombre}" y sus ${a.total} pacientes?`)) return;
    await api.deleteAgenda(a.id);
    if (activeId === a.id) setActiveId(null);
    await cargarAgendas();
  }

  const pendientes = patients.filter(
    (p) =>
      p.telefono_valido &&
      (p.estado_envio === "pendiente" || p.estado_envio === "fallido")
  ).length;

  return (
    <>
      <div className="card">
        <div className="row">
          <ExcelUpload onImported={(id) => cargarAgendas(id)} />
          <span className="muted">Cada Excel es una agenda (una pestaña).</span>
          <div className="spacer" />
          <a className="btn secondary" href="/api/patients/export">
            ⬇ Exportar todo
          </a>
        </div>
      </div>

      {agendas.length === 0 ? (
        <div className="card center muted">
          No hay agendas todavía. Sube un Excel para crear la primera.
        </div>
      ) : (
        <>
          {/* Pestañas de agendas */}
          <div className="tabs">
            {agendas.map((a) => (
              <div
                key={a.id}
                className={`tab ${a.id === activeId ? "active" : ""}`}
                onClick={() => setActiveId(a.id)}
              >
                <span className="tab-nombre">{a.nombre}</span>
                <span className="tab-count">{a.total}</span>
                <span
                  className="tab-x"
                  title="Eliminar agenda"
                  onClick={(e) => {
                    e.stopPropagation();
                    eliminarAgenda(a);
                  }}
                >
                  ×
                </span>
              </div>
            ))}
          </div>

          <SendProgress
            waReady={waReady}
            pendientes={pendientes}
            agendaId={activeId ?? 0}
            onDone={recargar}
          />

          <div className="card">
            <div className="row" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Pacientes ({patients.length})</h3>
              <div className="spacer" />
              <button className="btn secondary" onClick={() => setShowAdd((s) => !s)}>
                ＋ Agregar
              </button>
            </div>
            {showAdd && activeId && (
              <AddForm
                agendaId={activeId}
                onAdded={(p) => {
                  setPatients((prev) => [...prev, p]);
                  setShowAdd(false);
                  cargarAgendas();
                }}
              />
            )}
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
      )}
    </>
  );
}

function AddForm({
  agendaId,
  onAdded,
}: {
  agendaId: number;
  onAdded: (p: Patient) => void;
}) {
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
      const p = await api.createPatient({ ...form, agenda_id: agendaId });
      onAdded(p);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ marginBottom: 14, borderBottom: "1px solid var(--border)", paddingBottom: 14 }}>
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
