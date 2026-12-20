import { useMemo, useState } from 'react';
import { useFleet } from '../store/fleetStore';
import { StatCard } from '../components/StatCard';
import { VehicleCard } from '../components/VehicleCard';
import { vehicleTone } from '../components/StatusBadges';
import { useNow } from '../lib/hooks';
import { cx } from '../lib/format';
import type { VehicleSnapshot } from '../types';

type Filter = 'all' | 'critical' | 'warning' | 'normal' | 'offline';
type Sort = 'id' | 'severity' | 'speed';

const SEVERITY_RANK = { critical: 0, warning: 1, normal: 2, offline: 3 } as const;

const FILTERS: { key: Filter; label: string; dot?: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'critical', label: 'Critical', dot: 'bg-red-500' },
  { key: 'warning', label: 'Warning', dot: 'bg-amber-400' },
  { key: 'normal', label: 'Normal', dot: 'bg-emerald-400' },
  { key: 'offline', label: 'Offline', dot: 'bg-zinc-500' },
];

function toneOf(v: VehicleSnapshot) {
  return vehicleTone(v.health, v.status);
}

export function FleetOverview() {
  const vehiclesMap = useFleet((s) => s.vehicles);
  const loaded = useFleet((s) => s.vehiclesLoaded);
  const stats = useFleet((s) => s.stats);
  const thresholds = useFleet((s) => s.thresholds);
  const now = useNow(5000);

  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('id');
  const [query, setQuery] = useState('');

  const vehicles = useMemo(() => Object.values(vehiclesMap), [vehiclesMap]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: vehicles.length, critical: 0, warning: 0, normal: 0, offline: 0 };
    for (const v of vehicles) c[toneOf(v)]++;
    return c;
  }, [vehicles]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vehicles.filter(
      (v) =>
        (filter === 'all' || toneOf(v) === filter) &&
        (!q || v.vehicle_id.toLowerCase().includes(q) || v.name.toLowerCase().includes(q)),
    );
    list.sort((a, b) => {
      if (sort === 'severity') {
        const d = SEVERITY_RANK[toneOf(a)] - SEVERITY_RANK[toneOf(b)];
        if (d !== 0) return d;
      } else if (sort === 'speed') {
        const d = (b.latest?.speed ?? -1) - (a.latest?.speed ?? -1);
        if (d !== 0) return d;
      }
      return a.vehicle_id.localeCompare(b.vehicle_id, undefined, { numeric: true });
    });
    return list;
  }, [vehicles, filter, sort, query]);

  const activeCount = stats?.active_vehicles ?? vehicles.filter((v) => v.status === 'active').length;
  const total = stats?.total_vehicles ?? vehicles.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">Fleet overview</h1>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-label="Fleet statistics">
        <StatCard label="Total vehicles" value={total} sub={`${stats?.vehicles_with_anomalies ?? 0} with open anomalies`} />
        <StatCard
          label="Active vehicles"
          value={activeCount}
          tone="normal"
          sub={`${Math.max(0, total - activeCount)} offline`}
        />
        <StatCard
          label="Critical alerts"
          value={stats?.critical_alerts ?? '—'}
          tone={stats && stats.critical_alerts > 0 ? 'critical' : 'default'}
        />
        <StatCard
          label="Warning alerts"
          value={stats?.warning_alerts ?? '—'}
          tone={stats && stats.warning_alerts > 0 ? 'warning' : 'default'}
          sub={`${stats?.acknowledged_alerts ?? 0} acknowledged`}
        />
        <StatCard
          label="Avg speed"
          value={
            stats?.average_speed != null ? (
              <>
                {stats.average_speed.toFixed(0)}
                <span className="ml-1 text-sm font-normal text-zinc-500">km/h</span>
              </>
            ) : (
              '—'
            )
          }
        />
        <StatCard
          label="Ingest rate"
          value={
            stats ? (
              <>
                {(stats.readings_last_minute / 60).toFixed(1)}
                <span className="ml-1 text-sm font-normal text-zinc-500">msg/s</span>
              </>
            ) : (
              '—'
            )
          }
          sub={`${stats?.readings_last_minute ?? 0} readings last minute`}
        />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-1" role="tablist">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  filter === f.key ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                {f.dot && <span className={cx('h-1.5 w-1.5 rounded-full', f.dot)} />}
                {f.label}
                <span className="tabular-nums text-zinc-500">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vehicles…"
              className="h-8 w-48 rounded-md border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
            />
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="h-8 rounded-md border border-zinc-800 bg-zinc-900 px-2 text-sm text-zinc-200 focus:border-zinc-600 focus:outline-none"
              >
                <option value="id">Vehicle ID</option>
                <option value="severity">Severity</option>
                <option value="speed">Speed</option>
              </select>
            </label>
          </div>
        </div>

        {!loaded ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-[178px] animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/50" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 py-16 text-center text-sm text-zinc-500">
            No vehicles
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {visible.map((v) => (
              <VehicleCard key={v.vehicle_id} vehicle={v} thresholds={thresholds} now={now} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
