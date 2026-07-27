import { api, estadoLabel, type Patient } from "../api";

const EDITABLES: { campo: keyof Patient; label: string }[] = [
  { campo: "nombre", label: "Nombre" },
  { campo: "telefono", label: "Teléfono" },
  { campo: "fecha", label: "Fecha" },
  { campo: "hora", label: "Hora" },
  { campo: "medico", label: "Médico" },
];

export default function PatientTable({
  patients,
  onChange,
  onDelete,
  onSend,
  sendingId,
  waReady,
}: {
  patients: Patient[];
  onChange: (p: Patient) => void;
  onDelete: (id: number) => void;
  onSend: (id: number) => void;
  sendingId: number | null;
  waReady: boolean;
}) {
  async function guardarCampo(p: Patient, campo: keyof Patient, valor: string) {
    if (String(p[campo] ?? "") === valor) return;
    const actualizado = await api.updatePatient(p.id, { [campo]: valor });
    onChange(actualizado);
  }

  async function togglePremium(p: Patient) {
    const actualizado = await api.updatePatient(p.id, { premium: p.premium ? 0 : 1 });
    onChange(actualizado);
  }

  if (patients.length === 0) {
    return <p className="muted center">No hay pacientes. Sube un Excel o agrega uno manualmente.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="patients">
        <thead>
          <tr>
            {EDITABLES.map((c) => (
              <th key={c.campo}>{c.label}</th>
            ))}
            <th>Premium</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {patients.map((p) => (
            <tr key={p.id} className={p.telefono_valido ? "" : "invalid"}>
              {EDITABLES.map((c) => (
                <td key={c.campo}>
                  <input
                    defaultValue={String(p[c.campo] ?? "")}
                    onBlur={(e) => guardarCampo(p, c.campo, e.target.value)}
                  />
                </td>
              ))}
              <td className="center">
                <input
                  type="checkbox"
                  checked={!!p.premium}
                  onChange={() => togglePremium(p)}
                />
              </td>
              <td>
                <span className={`badge ${p.estado_envio}`}>{estadoLabel(p.estado_envio)}</span>
                {p.error_envio && (
                  <div className="muted" style={{ fontSize: 11 }} title={p.error_envio}>
                    {p.error_envio.slice(0, 30)}
                  </div>
                )}
              </td>
              <td>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <button
                    className="btn small"
                    disabled={!waReady || !p.telefono_valido || sendingId === p.id}
                    onClick={() => onSend(p.id)}
                    title={!waReady ? "Vincula WhatsApp primero" : "Enviar a este paciente"}
                  >
                    {sendingId === p.id ? "…" : "Enviar"}
                  </button>
                  <button
                    className="btn small secondary"
                    onClick={() => onDelete(p.id)}
                    title="Eliminar"
                  >
                    🗑
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
