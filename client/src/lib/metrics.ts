import type { AlertSeverity, Health, MetricKey, TelemetryReading, Threshold } from '../types';

export interface MetricMeta {
  key: MetricKey;
  label: string;
  short: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
}

export const METRICS: Record<MetricKey, MetricMeta> = {
  speed: { key: 'speed', label: 'Speed', short: 'Speed', unit: 'km/h', decimals: 0, min: 0, max: 240 },
  engine_temp: { key: 'engine_temp', label: 'Engine temperature', short: 'Engine', unit: '°C', decimals: 1, min: 60, max: 130 },
  battery_voltage: { key: 'battery_voltage', label: 'Battery voltage', short: 'Battery', unit: 'V', decimals: 2, min: 9.5, max: 15 },
  fuel_level: { key: 'fuel_level', label: 'Fuel level', short: 'Fuel', unit: '%', decimals: 0, min: 0, max: 100 },
  tire_pressure: { key: 'tire_pressure', label: 'Tire pressure', short: 'Tires', unit: 'PSI', decimals: 1, min: 18, max: 40 },
};

export const METRIC_ORDER: MetricKey[] = ['speed', 'engine_temp', 'battery_voltage', 'fuel_level', 'tire_pressure'];

export function metricLabel(metric: string): string {
  return (METRICS as Record<string, MetricMeta>)[metric]?.label ?? metric;
}

export function formatMetric(metric: string, value: number | null | undefined, withUnit = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const meta = (METRICS as Record<string, MetricMeta>)[metric];
  const num = value.toFixed(meta?.decimals ?? 1);
  return withUnit && meta ? `${num} ${meta.unit}` : num;
}

export function metricHealth(value: number | null | undefined, t: Threshold | undefined): Health {
  if (value === null || value === undefined || !t) return 'normal';
  const past = (limit: number) => (t.direction === 'above' ? value > limit : value < limit);
  if (past(t.critical)) return 'critical';
  if (past(t.warning)) return 'warning';
  return 'normal';
}

export function thresholdFor(thresholds: Threshold[], metric: string): Threshold | undefined {
  return thresholds.find((t) => t.metric === metric);
}

export function readingHealth(r: TelemetryReading | null, thresholds: Threshold[]): Record<MetricKey, Health> {
  const out = {} as Record<MetricKey, Health>;
  for (const key of METRIC_ORDER) out[key] = metricHealth(r?.[key], thresholdFor(thresholds, key));
  return out;
}

export function severityToHealth(s: AlertSeverity): Health {
  return s === 'CRITICAL' ? 'critical' : 'warning';
}
