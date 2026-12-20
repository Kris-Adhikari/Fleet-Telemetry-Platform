import { useSyncExternalStore } from 'react';
import { api, websocketUrl } from '../api';
import type {
  ConnectionState,
  FleetStats,
  LiveTelemetry,
  ServerMessage,
  Threshold,
  VehicleSnapshot,
} from '../types';


export interface FleetState {
  connection: ConnectionState;
  epoch: number;
  vehicles: Record<string, VehicleSnapshot>;
  vehiclesLoaded: boolean;
  stats: FleetStats | null;
  thresholds: Threshold[];
  error: string | null;
}

type Listener = () => void;
type MessageHandler = (msg: ServerMessage) => void;

const FLUSH_MS = 400;
const STATS_REFRESH_MS = 10_000;
const STATS_THROTTLE_MS = 1_000;
const PING_MS = 20_000;

let state: FleetState = {
  connection: 'connecting',
  epoch: 0,
  vehicles: {},
  vehiclesLoaded: false,
  stats: null,
  thresholds: [],
  error: null,
};

const listeners = new Set<Listener>();
const messageHandlers = new Set<MessageHandler>();

function setState(patch: Partial<FleetState> | ((s: FleetState) => Partial<FleetState>)) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function getState(): FleetState {
  return state;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFleet<T>(selector: (s: FleetState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

export function onMessage(handler: MessageHandler): () => void {
  messageHandlers.add(handler);
  return () => messageHandlers.delete(handler);
}


export async function loadVehicles() {
  try {
    const list = await api.vehicles();
    setState((s) => {
      const vehicles: Record<string, VehicleSnapshot> = {};
      for (const v of list) {
        const existing = s.vehicles[v.vehicle_id];
        const keepLive =
          existing?.latest && v.latest && new Date(existing.latest.timestamp) > new Date(v.latest.timestamp);
        vehicles[v.vehicle_id] = keepLive ? existing : v;
      }
      return { vehicles, vehiclesLoaded: true, error: null };
    });
  } catch (e) {
    setState({ error: `Could not load vehicles: ${(e as Error).message}` });
  }
}

let statsInFlight = false;
let statsTimer: ReturnType<typeof setTimeout> | null = null;
let lastStatsAt = 0;

export async function refreshStats() {
  if (statsInFlight) return;
  statsInFlight = true;
  lastStatsAt = Date.now();
  try {
    setState({ stats: await api.stats() });
  } catch {
  } finally {
    statsInFlight = false;
  }
}

function scheduleStatsRefresh() {
  if (statsTimer) return;
  const wait = Math.max(0, STATS_THROTTLE_MS - (Date.now() - lastStatsAt));
  statsTimer = setTimeout(() => {
    statsTimer = null;
    void refreshStats();
  }, wait);
}

async function loadThresholds() {
  try {
    setState({ thresholds: await api.thresholds() });
  } catch {
    setTimeout(loadThresholds, 3000);
  }
}


const pending = new Map<string, LiveTelemetry>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function queueTelemetry(t: LiveTelemetry) {
  pending.set(t.vehicle_id, t);
  if (!flushTimer) flushTimer = setTimeout(flushTelemetry, FLUSH_MS);
}

function flushTelemetry() {
  flushTimer = null;
  if (pending.size === 0) return;
  const updates = [...pending.values()];
  pending.clear();
  setState((s) => {
    const vehicles = { ...s.vehicles };
    for (const t of updates) {
      const prev = vehicles[t.vehicle_id];
      vehicles[t.vehicle_id] = {
        id: prev?.id ?? 0,
        created_at: prev?.created_at ?? t.reading.timestamp,
        vehicle_id: t.vehicle_id,
        name: t.name,
        status: t.status,
        last_seen_at: t.last_seen_at,
        health: t.health,
        latest: t.reading,
      };
    }
    return { vehicles };
  });
}


let socket: WebSocket | null = null;
let reconnectDelay = 1000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let started = false;

function handleMessage(msg: ServerMessage) {
  switch (msg.type) {
    case 'telemetry':
      queueTelemetry(msg.data);
      break;
    case 'vehicle_status': {
      const { vehicle_id, status, last_seen_at } = msg.data;
      setState((s) => {
        const v = s.vehicles[vehicle_id];
        if (!v) return {};
        return { vehicles: { ...s.vehicles, [vehicle_id]: { ...v, status, last_seen_at } } };
      });
      scheduleStatsRefresh();
      break;
    }
    case 'alert_created':
    case 'alert_updated':
      scheduleStatsRefresh();
      break;
  }
  messageHandlers.forEach((h) => {
    try {
      h(msg);
    } catch (e) {
      console.error('message handler failed', e);
    }
  });
}

function connect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  setState({ connection: 'connecting' });
  const ws = new WebSocket(websocketUrl());
  socket = ws;

  ws.onopen = () => {
    reconnectDelay = 1000;
    setState((s) => ({ connection: 'connected', epoch: s.epoch + 1 }));
    void loadVehicles();
    void refreshStats();
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, PING_MS);
  };

  ws.onmessage = (ev) => {
    try {
      handleMessage(JSON.parse(ev.data) as ServerMessage);
    } catch (e) {
      console.error('bad websocket message', e);
    }
  };

  ws.onclose = () => {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = null;
    if (socket !== ws) return;
    socket = null;
    setState({ connection: 'disconnected' });
    reconnectTimer = setTimeout(connect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 15_000);
  };

  ws.onerror = () => {
    ws.close();
  };
}

export function startFleetStore() {
  if (started) return;
  started = true;
  void loadThresholds();
  void loadVehicles();
  void refreshStats();
  setInterval(() => void refreshStats(), STATS_REFRESH_MS);
  connect();
}

export function reconnectNow() {
  if (socket && socket.readyState <= WebSocket.OPEN) return;
  reconnectDelay = 1000;
  connect();
}
