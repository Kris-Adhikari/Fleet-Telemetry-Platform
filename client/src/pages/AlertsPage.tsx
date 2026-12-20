import { useMemo, useState } from 'react';
import { AlertsTable } from '../components/AlertsTable';
import { useLiveAlerts } from '../lib/useLiveAlerts';
import { cx } from '../lib/format';
import type { AlertSeverity, AlertStatus } from '../types';

type SeverityFilter = 'all' | AlertSeverity;
type StatusFilter = 'open' | 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'all';

const STATUS_MAP: Record<StatusFilter, AlertStatus[]> = {
  open: ['ACTIVE', 'ACKNOWLEDGED'],
  ACTIVE: ['ACTIVE'],
  ACKNOWLEDGED: ['ACKNOWLEDGED'],
  RESOLVED: ['RESOLVED'],
  all: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'],
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; dot?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="text-xs text-zinc-500">{label}</span>
      <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              value === o.value ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            {o.dot && <span className={cx('h-1.5 w-1.5 rounded-full', o.dot)} />}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AlertsPage() {
  const [severity, setSeverity] = useState<SeverityFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [query, setQuery] = useState('');

  const { alerts, loading, error, fresh, pending, acknowledge } = useLiveAlerts({
    severity: severity === 'all' ? undefined : severity,
    status: STATUS_MAP[status],
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter(
      (a) =>
        a.vehicle_id.toLowerCase().includes(q) ||
        a.vehicle_name.toLowerCase().includes(q) ||
        a.metric_name.toLowerCase().includes(q),
    );
  }, [alerts, query]);

  const activeCount = visible.filter((a) => a.status === 'ACTIVE').length;

  const acknowledgeAll = async () => {
    for (const a of visible.filter((x) => x.status === 'ACTIVE')) await acknowledge(a.id);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">Alerts</h1>
        </div>
        {activeCount > 1 && (
          <button
            type="button"
            onClick={acknowledgeAll}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-700"
          >
            Acknowledge all {activeCount} shown
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Segmented<SeverityFilter>
          label="Severity"
          value={severity}
          onChange={setSeverity}
          options={[
            { value: 'all', label: 'All' },
            { value: 'CRITICAL', label: 'Critical', dot: 'bg-red-500' },
            { value: 'WARNING', label: 'Warning', dot: 'bg-amber-400' },
          ]}
        />
        <Segmented<StatusFilter>
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
            { value: 'RESOLVED', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ]}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by vehicle or metric…"
          className="h-8 w-56 rounded-md border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none sm:ml-auto"
        />
      </div>

      {error && <div className="rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</div>}

      <div className="text-xs text-zinc-500">
        Showing <span className="tabular-nums text-zinc-300">{visible.length}</span> alert{visible.length === 1 ? '' : 's'}
        {activeCount > 0 && (
          <>
            {' '}· <span className="tabular-nums text-zinc-300">{activeCount}</span> awaiting acknowledgement
          </>
        )}
      </div>

      <AlertsTable
        alerts={visible}
        fresh={fresh}
        pending={pending}
        onAcknowledge={acknowledge}
        loading={loading}
        emptyMessage="No alerts"
      />
    </div>
  );
}
