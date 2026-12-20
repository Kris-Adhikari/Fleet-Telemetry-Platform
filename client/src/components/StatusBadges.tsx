import type { AlertSeverity, AlertStatus, Health, VehicleStatus } from '../types';
import { cx } from '../lib/format';

export const HEALTH_STYLES: Record<Health | 'offline', { dot: string; text: string; ring: string; bg: string; label: string }> = {
  normal: { dot: 'bg-emerald-400', text: 'text-emerald-300', ring: 'ring-emerald-400/30', bg: 'bg-emerald-400/10', label: 'Normal' },
  warning: { dot: 'bg-amber-400', text: 'text-amber-300', ring: 'ring-amber-400/30', bg: 'bg-amber-400/10', label: 'Warning' },
  critical: { dot: 'bg-red-500', text: 'text-red-300', ring: 'ring-red-500/40', bg: 'bg-red-500/10', label: 'Critical' },
  offline: { dot: 'bg-zinc-500', text: 'text-zinc-400', ring: 'ring-zinc-500/30', bg: 'bg-zinc-500/10', label: 'Offline' },
};

export function vehicleTone(health: Health, status: VehicleStatus): Health | 'offline' {
  return status === 'inactive' ? 'offline' : health;
}

function Glyph({ tone }: { tone: Health | 'offline' }) {
  const common = 'h-3 w-3 shrink-0';
  switch (tone) {
    case 'critical':
      return (
        <svg viewBox="0 0 12 12" className={common} aria-hidden>
          <path d="M6 1 11 10.5H1z" className="fill-red-500" />
          <path d="M6 4.5v2.6M6 8.6v.1" stroke="#18181b" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'warning':
      return (
        <svg viewBox="0 0 12 12" className={common} aria-hidden>
          <rect x="2" y="2" width="8" height="8" rx="1" transform="rotate(45 6 6)" className="fill-amber-400" />
        </svg>
      );
    case 'offline':
      return (
        <svg viewBox="0 0 12 12" className={common} aria-hidden>
          <circle cx="6" cy="6" r="4" fill="none" strokeWidth="1.6" className="stroke-zinc-500" />
        </svg>
      );
    default:
      return (
        <span className="relative flex h-3 w-3 items-center justify-center" aria-hidden>
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
        </span>
      );
  }
}

export function HealthBadge({ tone, className }: { tone: Health | 'offline'; className?: string }) {
  const s = HEALTH_STYLES[tone];
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition-colors duration-500',
        s.bg,
        s.text,
        s.ring,
        className,
      )}
    >
      <Glyph tone={tone} />
      {s.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return <HealthBadge tone={severity === 'CRITICAL' ? 'critical' : 'warning'} />;
}

const STATUS_STYLES: Record<AlertStatus, string> = {
  ACTIVE: 'text-zinc-100 bg-zinc-700/60 ring-zinc-500/40',
  ACKNOWLEDGED: 'text-sky-300 bg-sky-500/10 ring-sky-400/30',
  RESOLVED: 'text-zinc-400 bg-zinc-800 ring-zinc-700',
};

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset',
        STATUS_STYLES[status],
      )}
    >
      {status}
    </span>
  );
}
