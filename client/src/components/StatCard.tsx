import type { ReactNode } from 'react';
import { cx } from '../lib/format';
import { useFlash } from '../lib/hooks';

interface Props {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'critical' | 'warning' | 'normal';
  icon?: ReactNode;
}

const TONE: Record<NonNullable<Props['tone']>, string> = {
  default: 'before:bg-zinc-700',
  normal: 'before:bg-emerald-400',
  warning: 'before:bg-amber-400',
  critical: 'before:bg-red-500',
};

export function StatCard({ label, value, sub, tone = 'default', icon }: Props) {
  const flash = useFlash(value);
  return (
    <div
      className={cx(
        'relative overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/70 px-4 py-3',
        "before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-['']",
        TONE[tone],
        flash && 'animate-flash',
      )}
    >
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums text-zinc-50">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}
