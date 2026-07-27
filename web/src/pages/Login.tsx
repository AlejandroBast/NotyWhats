import { useState } from "react";
import { api, type User } from "../api";

export default function Login({
  setupNeeded,
  onAuth,
}: {
  setupNeeded: boolean;
  onAuth: (u: User) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = setupNeeded
        ? await api.setup(username, password)
        : await api.login(username, password);
      onAuth(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <h1>📲 NotyWhats</h1>
        <p className="sub">
          {setupNeeded
            ? "Crea el primer usuario para empezar."
            : "Ingresa para gestionar los recordatorios."}
        </p>
        {error && <div className="msg error">{error}</div>}
        <div className="field">
          <label>Usuario</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            autoComplete="username"
          />
        </div>
        <div className="field">
          <label>Contraseña</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={setupNeeded ? "new-password" : "current-password"}
          />
        </div>
        <button className="btn" style={{ width: "100%" }} disabled={busy}>
          {busy ? "…" : setupNeeded ? "Crear usuario" : "Ingresar"}
        </button>
      </form>
    </div>
  );
}
