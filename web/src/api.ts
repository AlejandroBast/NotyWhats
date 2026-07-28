// Cliente HTTP simple para la API. Todas las rutas van bajo /api.

export interface User {
  id: number;
  username: string;
}

export interface Agenda {
  id: number;
  nombre: string;
  creada_at: string;
  total: number;
}

export interface Patient {
  id: number;
  agenda_id: number;
  codigo_cita: string;
  nombre: string;
  identificacion: string;
  telefono: string;
  telefono2: string;
  email: string;
  fecha: string;
  hora: string;
  medico: string;
  especialidad: string;
  estado: string;
  comentarios: string;
  premium: number;
  telefono_valido: number;
  estado_envio: string;
  error_envio: string | null;
}

// Etiquetas visibles de los estados de envío (vocabulario de la clínica).
export const ESTADO_LABEL: Record<string, string> = {
  pendiente: "pendiente",
  wasap: "wasap",
  no_wasap: "no wasap",
  no_num: "no num",
  fallido: "error",
  enviando: "enviando…",
};
export function estadoLabel(e: string): string {
  return ESTADO_LABEL[e] ?? e;
}

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  // Solo declara JSON cuando realmente hay cuerpo (Fastify rechaza body vacío con este header).
  if (options?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = body.error ?? msg;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  me: () => req<{ user: User | null; setupNeeded: boolean }>("/api/me"),
  setup: (username: string, password: string) =>
    req<{ user: User }>("/api/setup", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  login: (username: string, password: string) =>
    req<{ user: User }>("/api/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  logout: () => req<{ ok: true }>("/api/logout", { method: "POST" }),

  // Agendas
  listAgendas: () => req<Agenda[]>("/api/agendas"),
  deleteAgenda: (id: number) =>
    req<{ ok: true }>(`/api/agendas/${id}`, { method: "DELETE" }),

  // Pacientes
  listPatients: (agendaId?: number) =>
    req<Patient[]>(
      agendaId ? `/api/patients?agenda_id=${agendaId}` : "/api/patients"
    ),
  createPatient: (data: Partial<Patient>) =>
    req<Patient>("/api/patients", { method: "POST", body: JSON.stringify(data) }),
  updatePatient: (id: number, data: Partial<Patient>) =>
    req<Patient>(`/api/patients/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deletePatient: (id: number) =>
    req<{ ok: true }>(`/api/patients/${id}`, { method: "DELETE" }),
  clearPatients: () => req<{ ok: true }>("/api/patients", { method: "DELETE" }),
  importExcel: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/patients/import", { method: "POST", body: fd });
    if (!res.ok) throw new Error((await res.json()).error ?? "Error al importar");
    return res.json() as Promise<{
      agendaId: number;
      agendaNombre: string;
      total: number;
      insertados: number;
      invalidos: number;
      columnasDetectadas: Record<string, string | null>;
      columnasArchivo: string[];
    }>;
  },

  // WhatsApp
  waStatus: () =>
    req<{ estado: string; qr: string | null; numero: string | null }>(
      "/api/wa/status"
    ),
  waInit: () => req("/api/wa/init", { method: "POST" }),
  waLogout: () => req("/api/wa/logout", { method: "POST" }),

  // Envío individual
  sendOne: (id: number) =>
    req<{ id: number; estado: string; error: string | null }>(`/api/send/${id}`, {
      method: "POST",
    }),

  // Settings
  getSettings: () => req<Record<string, string>>("/api/settings"),
  saveSettings: (data: Record<string, string>) =>
    req<Record<string, string>>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  preview: (settings: Record<string, string>) =>
    req<{ mensaje: string }>("/api/settings/preview", {
      method: "POST",
      body: JSON.stringify({ settings }),
    }),
};
