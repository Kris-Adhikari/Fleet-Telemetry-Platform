import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Alert } from '../types';
import { cx, formatDateTime, timeAgo } from '../lib/format';
import { formatMetric, metricLabel } from '../lib/metrics';
import { useNow } from '../lib/hooks';
import { AlertStatusBadge, SeverityBadge } from './StatusBadges';

type SortKey = 'time' | 'severity' | 'vehicle' | 'metric';
type SortDir = 'asc' | 'desc';

interface Props {
  alerts: Alert[];
  fresh?: Set<number>;
  pending?: Set<number>;
  onAcknowledge?: (id: number) => void;
  showVehicle?: boolean;
  loading?: boolean;
  emptyMessage?: string;
}

const SEVERITY_RANK = { CRITICAL: 0, WARNING: 1 } as const;

function compare(a: Alert, b: Alert, key: SortKey): number {
  switch (key) {
    case 'severity':
      return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    case 'vehicle':
      return a.vehicle_id.localeCompare(b.vehicle_id, undefined, { numeric: true });
    case 'metric':
      return metricLabel(a.metric_name).localeCompare(metricLabel(b.metric_name));
    default:
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  }
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === k;
  return (
    <th scope="col" className={cx('px-3 py-2 text-left font-medium', className)} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cx('inline-flex items-center gap-1 uppercase tracking-wider hover:text-zinc-200', active && 'text-zinc-200')}
      >
        {label}
        <span className={cx('text-[10px]', active ? 'opacity-100' : 'opacity-30')}>
          {active && sort.dir === 'asc' ? '▲' : '▼'}
        </span>
      </button>
    </th>
  );
}

export function AlertsTable({ alerts, fresh, pending, onAcknowledge, showVehicle = true, loading, emptyMessage }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'time', dir: 'desc' });
  const now = useNow(5000);

  const sorted = useMemo(() => {
    const list = alerts.slice();
    const sign = sort.dir === 'desc' ? 1 : -1;
    list.sort((a, b) => sign * compare(a, b, sort.key) || compare(a, b, 'time'));
    return list;
  }, [alerts, sort]);

  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900/60">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="border-b border-zinc-800 bg-zinc-900 text-[11px] text-zinc-500">
          <tr>
            <SortHeader label="Time" k="time" sort={sort} onSort={onSort} />
            <SortHeader label="Severity" k="severity" sort={sort} onSort={onSort} />
            {showVehicle && <SortHeader label="Vehicle" k="vehicle" sort={sort} onSort={onSort} />}
            <SortHeader label="Metric" k="metric" sort={sort} onSort={onSort} />
            <th scope="col" className="px-3 py-2 text-right font-medium uppercase tracking-wider">Value</th>
            <th scope="col" className="px-3 py-2 text-right font-medium uppercase tracking-wider">Threshold</th>
            <th scope="col" className="px-3 py-2 text-left font-medium uppercase tracking-wider">Status</th>
            <th scope="col" className="px-3 py-2 text-right font-medium uppercase tracking-wider">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/70">
          {sorted.map((a) => (
            <tr
              key={a.id}
              className={cx(
                'transition-colors hover:bg-zinc-800/40',
                fresh?.has(a.id) && 'animate-row-in',
                a.status === 'RESOLVED' && 'text-zinc-500',
              )}
            >
              <td className="whitespace-nowrap px-3 py-2.5">
                <div className="font-mono text-xs tabular-nums text-zinc-300">{formatDateTime(a.created_at)}</div>
                <div className="text-[11px] text-zinc-500">{timeAgo(a.created_at, now)}</div>
              </td>
              <td className="px-3 py-2.5">
                <SeverityBadge severity={a.severity} />
              </td>
              {showVehicle && (
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Link to={`/vehicles/${a.vehicle_id}`} className="font-mono text-xs font-semibold text-sky-400 hover:text-sky-300">
                    {a.vehicle_id}
                  </Link>
                  <div className="text-[11px] text-zinc-500">{a.vehicle_name}</div>
                </td>
              )}
              <td className="px-3 py-2.5 text-zinc-300">{metricLabel(a.metric_name)}</td>
              <td
                className={cx(
                  'whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums',
                  a.status === 'RESOLVED' ? '' : a.severity === 'CRITICAL' ? 'text-red-400' : 'text-amber-300',
                )}
              >
                {formatMetric(a.metric_name, a.value)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-zinc-500">
                {formatMetric(a.metric_name, a.threshold)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                <AlertStatusBadge status={a.status} />
                {a.status === 'ACKNOWLEDGED' && a.acknowledged_by && (
                  <div className="mt-0.5 text-[11px] text-zinc-500">
                    by {a.acknowledged_by} · {timeAgo(a.acknowledged_at, now)}
                  </div>
                )}
                {a.status === 'RESOLVED' && (
                  <div className="mt-0.5 text-[11px] text-zinc-600">{timeAgo(a.resolved_at, now)}</div>
                )}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                {a.status === 'ACTIVE' && onAcknowledge && (
                  <button
                    type="button"
                    disabled={pending?.has(a.id)}
                    onClick={() => onAcknowledge(a.id)}
                    className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-50"
                  >
                    {pending?.has(a.id) ? 'Acknowledging…' : 'Acknowledge'}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={showVehicle ? 8 : 7} className="px-3 py-12 text-center text-sm text-zinc-500">
                {loading ? 'Loading alerts…' : (emptyMessage ?? 'No alerts')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
