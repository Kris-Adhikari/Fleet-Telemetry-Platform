import { memo } from 'react';
import { Link } from 'react-router-dom';
import type { Health, Threshold, VehicleSnapshot } from '../types';
import { cx, timeAgo } from '../lib/format';
import { useFlash } from '../lib/hooks';
import { METRICS, formatMetric, readingHealth } from '../lib/metrics';
import { HEALTH_STYLES, HealthBadge, vehicleTone } from './StatusBadges';

const VALUE_TONE: Record<Health, string> = {
  normal: 'text-zinc-100',
  warning: 'text-amber-300',
  critical: 'text-red-400',
};

const BORDER_TONE: Record<Health | 'offline', string> = {
  normal: 'border-zinc-800 hover:border-zinc-700',
  warning: 'border-amber-500/40 hover:border-amber-400/60',
  critical: 'border-red-500/50 hover:border-red-400/70 shadow-[0_0_0_1px_rgba(239,68,68,0.15),0_0_24px_-8px_rgba(239,68,68,0.5)]',
  offline: 'border-zinc-800/70 hover:border-zinc-700',
};

function Metric({ label, value, tone }: { label: string; value: string; tone: Health }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={cx('truncate font-mono text-sm tabular-nums transition-colors duration-500', VALUE_TONE[tone])}>
        {value}
      </div>
    </div>
  );
}

function FuelBar({ value }: { value: number | undefined }) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={cx(
            'h-full rounded-full transition-[width,background-color] duration-700 ease-out',
            pct < 10 ? 'bg-amber-400' : 'bg-zinc-400',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-14 text-right font-mono text-[11px] tabular-nums text-zinc-400">
        {value === undefined ? '—' : `${pct.toFixed(0)}% fuel`}
      </span>
    </div>
  );
}

interface Props {
  vehicle: VehicleSnapshot;
  thresholds: Threshold[];
  now: number;
}

export const VehicleCard = memo(function VehicleCard({ vehicle, thresholds, now }: Props) {
  const r = vehicle.latest;
  const tone = vehicleTone(vehicle.health, vehicle.status);
  const metricTone = readingHealth(r, thresholds);
  const flash = useFlash(r?.id);
  const offline = vehicle.status === 'inactive';

  return (
    <Link
      to={`/vehicles/${vehicle.vehicle_id}`}
      className={cx(
        'group block rounded-lg border bg-zinc-900/70 p-4 transition-[border-color,box-shadow,opacity] duration-500',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60',
        BORDER_TONE[tone],
        offline && 'opacity-60',
        flash && !offline && tone === 'normal' && 'animate-flash',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={cx('h-2 w-2 shrink-0 rounded-full transition-colors duration-500', HEALTH_STYLES[tone].dot)} />
            <span className="font-mono text-sm font-semibold text-zinc-100">{vehicle.vehicle_id}</span>
          </div>
          <div className="mt-0.5 truncate text-xs text-zinc-500">{vehicle.name}</div>
        </div>
        <HealthBadge tone={tone} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Metric label="Speed" value={formatMetric('speed', r?.speed)} tone={metricTone.speed} />
        <Metric label={METRICS.engine_temp.short} value={formatMetric('engine_temp', r?.engine_temp)} tone={metricTone.engine_temp} />
        <Metric
          label={METRICS.battery_voltage.short}
          value={formatMetric('battery_voltage', r?.battery_voltage)}
          tone={metricTone.battery_voltage}
        />
      </div>

      <div className="mt-3">
        <FuelBar value={r?.fuel_level} />
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
        <span>
          Tires{' '}
          <span className={cx('font-mono tabular-nums', VALUE_TONE[metricTone.tire_pressure])}>
            {formatMetric('tire_pressure', r?.tire_pressure)}
          </span>
        </span>
        <span title={vehicle.last_seen_at ?? undefined}>{offline ? 'last seen ' : ''}{timeAgo(vehicle.last_seen_at, now)}</span>
      </div>
    </Link>
  );
});
