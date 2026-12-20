import { NavLink, Outlet } from 'react-router-dom';
import { useFleet } from '../store/fleetStore';
import { cx } from '../lib/format';
import { LiveIndicator } from './LiveIndicator';

function NavItem({ to, children, end }: { to: string; children: React.ReactNode; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'relative inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
          isActive ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200',
        )
      }
    >
      {children}
    </NavLink>
  );
}

export function Layout() {
  const stats = useFleet((s) => s.stats);
  const activeAlerts = stats?.active_alerts ?? 0;
  const critical = stats?.critical_alerts ?? 0;
  const error = useFleet((s) => s.error);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
          <NavLink to="/" className="flex items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
              <rect width="32" height="32" rx="7" className="fill-zinc-900" />
              <path
                d="M5 19h5l3-8 4 13 3-7h7"
                fill="none"
                stroke="var(--color-series)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden text-sm font-semibold tracking-tight text-zinc-100 sm:inline">
              Fleet Telemetry
            </span>
          </NavLink>

          <nav className="flex items-center gap-1">
            <NavItem to="/" end>
              Overview
            </NavItem>
            <NavItem to="/alerts">
              Alerts
              {activeAlerts > 0 && (
                <span
                  className={cx(
                    'min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold tabular-nums leading-5 transition-colors',
                    critical > 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-400/20 text-amber-300',
                  )}
                >
                  {activeAlerts}
                </span>
              )}
            </NavItem>
          </nav>

          <div className="ml-auto">
            <LiveIndicator />
          </div>
        </div>
      </header>

      {error && (
        <div className="border-b border-red-900/60 bg-red-950/40 px-6 py-2 text-center text-sm text-red-300">{error}</div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
