import { useEffect, useState, createContext, useContext } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { api, type User } from "./api";
import Login from "./pages/Login";
import Patients from "./pages/Patients";
import LinkWhatsApp from "./pages/LinkWhatsApp";
import Template from "./pages/Template";

export interface WaStatus {
  estado: string;
  qr: string | null;
  numero: string | null;
}

const WaContext = createContext<WaStatus>({ estado: "desconectado", qr: null, numero: null });
export const useWa = () => useContext(WaContext);

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [wa, setWa] = useState<WaStatus>({ estado: "desconectado", qr: null, numero: null });

  useEffect(() => {
    api
      .me()
      .then((r) => {
        setUser(r.user);
        setSetupNeeded(r.setupNeeded);
      })
      .finally(() => setLoading(false));
  }, []);

  // Stream de estado de WhatsApp (SSE) mientras haya sesión.
  useEffect(() => {
    if (!user) return;
    const es = new EventSource("/api/wa/stream");
    es.onmessage = (e) => setWa(JSON.parse(e.data));
    es.onerror = () => {}; // el navegador reintenta solo
    return () => es.close();
  }, [user]);

  if (loading) return <div className="center" style={{ marginTop: 80 }}>Cargando…</div>;

  if (!user) {
    return (
      <Login
        setupNeeded={setupNeeded}
        onAuth={(u) => {
          setUser(u);
          setSetupNeeded(false);
        }}
      />
    );
  }

  return (
    <WaContext.Provider value={wa}>
      <Shell user={user} wa={wa} onLogout={() => setUser(null)} />
    </WaContext.Provider>
  );
}

function Shell({
  user,
  wa,
  onLogout,
}: {
  user: User;
  wa: WaStatus;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const listo = wa.estado === "listo";

  async function handleLogout() {
    await api.logout();
    onLogout();
    navigate("/");
  }

  return (
    <>
      <header className="topbar">
        <span className="brand">📲 NotyWhats</span>
        <nav>
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Pacientes
          </NavLink>
          <NavLink to="/whatsapp" className={({ isActive }) => (isActive ? "active" : "")}>
            WhatsApp
          </NavLink>
          <NavLink to="/plantilla" className={({ isActive }) => (isActive ? "active" : "")}>
            Plantilla
          </NavLink>
        </nav>
        <span className={`wa-chip ${listo ? "listo" : ""}`}>
          {listo ? `● ${wa.numero ?? "vinculado"}` : "○ WhatsApp sin vincular"}
        </span>
        <span className="muted" style={{ color: "#cfe8e2" }}>
          {user.username}
        </span>
        <button className="btn secondary small" onClick={handleLogout}>
          Salir
        </button>
      </header>
      <div className="container">
        <Routes>
          <Route path="/" element={<Patients />} />
          <Route path="/whatsapp" element={<LinkWhatsApp />} />
          <Route path="/plantilla" element={<Template />} />
        </Routes>
      </div>
    </>
  );
}
