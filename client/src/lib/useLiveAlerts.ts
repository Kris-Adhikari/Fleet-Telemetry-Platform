import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { onMessage, useFleet } from '../store/fleetStore';
import type { Alert, AlertSeverity, AlertStatus } from '../types';

export interface AlertFilter {
  severity?: AlertSeverity;
  status: AlertStatus[];
  vehicleId?: string;
}

function matches(a: Alert, f: AlertFilter): boolean {
  return (
    (!f.severity || a.severity === f.severity) &&
    f.status.includes(a.status) &&
    (!f.vehicleId || a.vehicle_id === f.vehicleId)
  );
}

const FRESH_MS = 2000;

export function useLiveAlerts(filter: AlertFilter) {
  const epoch = useFleet((s) => s.epoch);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<Set<number>>(new Set());

  const filterKey = `${filter.severity ?? ''}|${[...filter.status].sort().join(',')}|${filter.vehicleId ?? ''}`;
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const markFresh = useCallback((id: number) => {
    setFresh((s) => new Set(s).add(id));
    setTimeout(() => {
      setFresh((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }, FRESH_MS);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const f = filterRef.current;
    api
      .alerts({ severity: f.severity, status: f.status, vehicleId: f.vehicleId })
      .then((list) => {
        if (cancelled) return;
        setAlerts(list);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filterKey, epoch]);

  useEffect(
    () =>
      onMessage((msg) => {
        if (msg.type !== 'alert_created' && msg.type !== 'alert_updated') return;
        const alert = msg.data;
        const f = filterRef.current;
        setAlerts((list) => {
          const idx = list.findIndex((a) => a.id === alert.id);
          if (!matches(alert, f)) return idx === -1 ? list : list.filter((a) => a.id !== alert.id);
          if (idx === -1) return [alert, ...list];
          const next = list.slice();
          next[idx] = alert;
          return next;
        });
        if (msg.type === 'alert_created' && matches(alert, f)) markFresh(alert.id);
      }),
    [markFresh],
  );

  const acknowledge = useCallback(async (id: number) => {
    setPending((s) => new Set(s).add(id));
    try {
      const updated = await api.acknowledge(id);
      const f = filterRef.current;
      setAlerts((list) =>
        matches(updated, f) ? list.map((a) => (a.id === id ? updated : a)) : list.filter((a) => a.id !== id),
      );
    } catch (e) {
      setError(`Acknowledge failed: ${(e as Error).message}`);
    } finally {
      setPending((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  }, []);

  return { alerts, loading, error, fresh, pending, acknowledge };
}
