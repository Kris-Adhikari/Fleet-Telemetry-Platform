import type {
  Alert,
  AlertSeverity,
  AlertStatus,
  FleetStats,
  TelemetryReading,
  Threshold,
  VehicleDetail,
  VehicleSnapshot,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export function websocketUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit) return explicit;
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws`;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export interface AlertQuery {
  severity?: AlertSeverity;
  status?: AlertStatus[];
  vehicleId?: string;
  limit?: number;
}

export const api = {
  vehicles: () => request<VehicleSnapshot[]>('/vehicles'),
  vehicle: (id: string) => request<VehicleDetail>(`/vehicles/${encodeURIComponent(id)}`),
  history: (id: string, minutes = 30) =>
    request<TelemetryReading[]>(`/vehicles/${encodeURIComponent(id)}/history?minutes=${minutes}`),
  stats: () => request<FleetStats>('/stats'),
  thresholds: () => request<Threshold[]>('/thresholds'),
  alerts: (q: AlertQuery = {}) => {
    const params = new URLSearchParams();
    if (q.severity) params.set('severity', q.severity);
    q.status?.forEach((s) => params.append('status', s));
    if (q.vehicleId) params.set('vehicle_id', q.vehicleId);
    params.set('limit', String(q.limit ?? 500));
    return request<Alert[]>(`/alerts?${params.toString()}`);
  },
  acknowledge: (id: number, acknowledgedBy = 'operator') =>
    request<Alert>(`/alerts/${id}/acknowledge`, {
      method: 'PATCH',
      body: JSON.stringify({ acknowledged_by: acknowledgedBy }),
    }),
};
