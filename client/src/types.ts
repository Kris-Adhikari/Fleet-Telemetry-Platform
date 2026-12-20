export type Health = 'normal' | 'warning' | 'critical';
export type VehicleStatus = 'active' | 'inactive';
export type AlertSeverity = 'CRITICAL' | 'WARNING';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

export type MetricKey = 'speed' | 'engine_temp' | 'battery_voltage' | 'fuel_level' | 'tire_pressure';

export interface TelemetryReading {
  id: number;
  vehicle_id: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  speed: number;
  engine_temp: number;
  battery_voltage: number;
  fuel_level: number;
  tire_pressure: number;
}

export interface VehicleSnapshot {
  id: number;
  vehicle_id: string;
  name: string;
  status: VehicleStatus;
  created_at: string;
  last_seen_at: string | null;
  health: Health;
  latest: TelemetryReading | null;
}

export interface VehicleDetail extends VehicleSnapshot {
  recent_readings: TelemetryReading[];
  open_alerts: Alert[];
}

export interface Alert {
  id: number;
  vehicle_id: string;
  vehicle_name: string;
  metric_name: MetricKey | string;
  value: number;
  threshold: number;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  resolved_at: string | null;
}

export interface FleetStats {
  total_vehicles: number;
  active_vehicles: number;
  inactive_vehicles: number;
  active_alerts: number;
  critical_alerts: number;
  warning_alerts: number;
  acknowledged_alerts: number;
  average_speed: number | null;
  vehicles_with_anomalies: number;
  readings_last_minute: number;
}

export interface Threshold {
  metric: MetricKey;
  label: string;
  unit: string;
  direction: 'above' | 'below';
  warning: number;
  critical: number;
}

export interface LiveTelemetry {
  vehicle_id: string;
  name: string;
  status: VehicleStatus;
  last_seen_at: string | null;
  health: Health;
  reading: TelemetryReading;
}

export interface VehicleStatusEvent {
  vehicle_id: string;
  status: VehicleStatus;
  last_seen_at: string | null;
}

export type ServerMessage =
  | { type: 'hello'; data: { clients: number }; ts: string }
  | { type: 'pong'; data: Record<string, never>; ts: string }
  | { type: 'telemetry'; data: LiveTelemetry; ts: string }
  | { type: 'alert_created'; data: Alert; ts: string }
  | { type: 'alert_updated'; data: Alert; ts: string }
  | { type: 'vehicle_status'; data: VehicleStatusEvent; ts: string };

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';
