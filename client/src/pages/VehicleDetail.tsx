import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { onMessage, useFleet } from '../store/fleetStore';
import { MetricGauge } from '../components/MetricGauge';
import { TelemetryChart } from '../components/TelemetryChart';
import { AlertsTable } from '../components/AlertsTable';
import { HealthBadge, vehicleTone } from '../components/StatusBadges';
import { useLiveAlerts } from '../lib/useLiveAlerts';
import { useNow } from '../lib/hooks';
import { cx, formatDateTime, timeAgo } from '../lib/format';
import { METRIC_ORDER, thresholdFor } from '../lib/metrics';
import type { MetricKey, TelemetryReading, VehicleDetail as VehicleDetailT } from '../types';

const WINDOWS = [15, 30, 60] as const;
const CHART_METRICS: MetricKey[] = ['speed', 'engine_temp', 'battery_voltage', 'tire_pressure'];
const ALL_STATUSES = ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'] as const;

export function VehicleDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const epoch = useFleet((s) => s.epoch);
  const live = useFleet((s) => s.vehicles[id]);
  const thresholds = useFleet((s) => s.thresholds);
  const now = useNow(2000);

  const [detail, setDetail] = useState<VehicleDetailT | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [history, setHistory] = useState<TelemetryReading[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [windowMin, setWindowMin] = useState<(typeof WINDOWS)[number]>(30);

  useEffect(() => {
    let cancelled = false;
    setNotFound(false);
    api
      .vehicle(id)
      .then((d) => !cancelled && setDetail(d))
      .catch((e) => {
        if (!cancelled && e instanceof ApiError && e.status === 404) setNotFound(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, epoch]);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    api
      .history(id, windowMin)
      .then((rows) => !cancelled && setHistory(rows))
      .catch(() => !cancelled && setHistory([]))
      .finally(() => !cancelled && setHistoryLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, windowMin, epoch]);

  useEffect(
    () =>
      onMessage((msg) => {
        if (msg.type !== 'telemetry' || msg.data.vehicle_id !== id) return;
        const reading = msg.data.reading;
        setHistory((rows) => {
          if (rows.length && rows[rows.length - 1].id >= reading.id) return rows;
          const cutoff = Date.now() - windowMin * 60_000;
          const next = rows.length && new Date(rows[0].timestamp).getTime() < cutoff
            ? rows.filter((r) => new Date(r.timestamp).getTime() >= cutoff)
            : rows.slice();
          next.push(reading);
          return next;
        });
      }),
    [id, windowMin],
  );

  const alertFilter = useMemo(() => ({ status: [...ALL_STATUSES], vehicleId: id }), [id]);
  const { alerts, loading: alertsLoading, fresh, pending, acknowledge } = useLiveAlerts(alertFilter);

  if (notFound) {
    return (
      <div className="py-24 text-center">
        <p className="text-lg text-zinc-300">Vehicle {id} not found</p>
        <Link to="/" className="mt-3 inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Back
        </Link>
      </div>
    );
  }

  const vehicle = live ?? detail;
  const reading = live?.latest ?? detail?.latest ?? null;
  const tone = vehicle ? vehicleTone(vehicle.health, vehicle.status) : 'offline';
  const openCount = alerts.filter((a) => a.status !== 'RESOLVED').length;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/" className="text-xs text-zinc-500 hover:text-zinc-300">
          ← Fleet overview
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-zinc-50">{id}</h1>
          {vehicle && <HealthBadge tone={tone} />}
          <span className="text-sm text-zinc-400">{vehicle?.name}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-500">
          <span>
            Status: <span className="text-zinc-300">{vehicle?.status ?? '—'}</span>
          </span>
          <span title={vehicle?.last_seen_at ?? undefined}>
            Last seen: <span className="text-zinc-300">{timeAgo(vehicle?.last_seen_at, now)}</span>
          </span>
          {reading && (
            <span>
              Position:{' '}
              <span className="font-mono tabular-nums text-zinc-300">
                {reading.latitude.toFixed(5)}, {reading.longitude.toFixed(5)}
              </span>
            </span>
          )}
          {reading && (
            <span>
              Reading at: <span className="font-mono tabular-nums text-zinc-300">{formatDateTime(reading.timestamp)}</span>
            </span>
          )}
        </div>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-label="Live telemetry">
        {METRIC_ORDER.map((m) => (
          <MetricGauge key={m} metric={m} value={reading?.[m]} threshold={thresholdFor(thresholds, m)} />
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Telemetry history</h2>
          <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-1">
            {WINDOWS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWindowMin(w)}
                className={cx(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  windowMin === w ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                {w}m
              </button>
            ))}
          </div>
        </div>
        <div className={cx('grid grid-cols-1 gap-3 lg:grid-cols-2 transition-opacity', historyLoading && 'opacity-60')}>
          {CHART_METRICS.map((m) => (
            <TelemetryChart
              key={m}
              metric={m}
              readings={history}
              threshold={thresholdFor(thresholds, m)}
              windowMinutes={windowMin}
              now={now}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          Alert history{' '}
          {openCount > 0 && <span className="ml-1 normal-case tracking-normal text-zinc-500">· {openCount} open</span>}
        </h2>
        <AlertsTable
          alerts={alerts}
          fresh={fresh}
          pending={pending}
          onAcknowledge={acknowledge}
          showVehicle={false}
          loading={alertsLoading}
        />
      </section>
    </div>
  );
}
