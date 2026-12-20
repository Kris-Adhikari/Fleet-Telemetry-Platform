import type { Health, MetricKey, Threshold } from '../types';
import { cx } from '../lib/format';
import { METRICS, formatMetric, metricHealth } from '../lib/metrics';
import { HEALTH_STYLES } from './StatusBadges';

const VALUE_TONE: Record<Health, string> = {
  normal: 'text-zinc-50',
  warning: 'text-amber-300',
  critical: 'text-red-400',
};

const FILL_TONE: Record<Health, string> = {
  normal: 'bg-zinc-300',
  warning: 'bg-amber-400',
  critical: 'bg-red-500',
};

interface Props {
  metric: MetricKey;
  value: number | null | undefined;
  threshold?: Threshold;
}

export function MetricGauge({ metric, value, threshold }: Props) {
  const meta = METRICS[metric];
  const health = metricHealth(value, threshold);
  const span = meta.max - meta.min;
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - meta.min) / span) * 100));
  const pct = value == null ? 0 : pos(value);

  let warnBand: [number, number] | null = null;
  let critBand: [number, number] | null = null;
  if (threshold) {
    if (threshold.direction === 'above') {
      warnBand = [pos(threshold.warning), pos(threshold.critical)];
      critBand = [pos(threshold.critical), 100];
    } else {
      critBand = [0, pos(threshold.critical)];
      warnBand = [pos(threshold.critical), pos(threshold.warning)];
    }
  }

  return (
    <div
      className={cx(
        'rounded-lg border bg-zinc-900/70 p-4 transition-colors duration-500',
        health === 'critical' ? 'border-red-500/50' : health === 'warning' ? 'border-amber-500/40' : 'border-zinc-800',
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">{meta.label}</span>
        {health !== 'normal' && (
          <span className={cx('text-[11px] font-semibold uppercase', HEALTH_STYLES[health].text)}>{health}</span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className={cx('font-mono text-3xl font-semibold tabular-nums transition-colors duration-500', VALUE_TONE[health])}>
          {formatMetric(metric, value, false)}
        </span>
        <span className="text-sm text-zinc-500">{meta.unit}</span>
      </div>

      <div className="relative mt-4 h-2 rounded-full bg-zinc-800" role="meter" aria-valuemin={meta.min} aria-valuemax={meta.max} aria-valuenow={value ?? undefined} aria-label={meta.label}>
        {warnBand && (
          <div className="absolute inset-y-0 bg-amber-400/20" style={{ left: `${warnBand[0]}%`, width: `${warnBand[1] - warnBand[0]}%` }} />
        )}
        {critBand && (
          <div
            className={cx('absolute inset-y-0 bg-red-500/25', critBand[0] === 0 ? 'rounded-l-full' : 'rounded-r-full')}
            style={{ left: `${critBand[0]}%`, width: `${critBand[1] - critBand[0]}%` }}
          />
        )}
        <div
          className={cx('absolute left-0 top-0 h-full rounded-full transition-[width,background-color] duration-700 ease-out', FILL_TONE[health])}
          style={{ width: `${pct}%`, opacity: 0.85 }}
        />
        <div
          className="absolute -top-1 h-4 w-0.5 rounded bg-zinc-50 transition-[left] duration-700 ease-out"
          style={{ left: `calc(${pct}% - 1px)` }}
        />
      </div>

      <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-zinc-600">
        <span>{meta.min}</span>
        {threshold && (
          <span className="text-zinc-500">
            warn {threshold.direction === 'above' ? '>' : '<'} {threshold.warning} · crit {threshold.direction === 'above' ? '>' : '<'}{' '}
            {threshold.critical}
          </span>
        )}
        <span>{meta.max}</span>
      </div>
    </div>
  );
}
