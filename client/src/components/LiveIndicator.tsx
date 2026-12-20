import { reconnectNow, useFleet } from '../store/fleetStore';
import { cx } from '../lib/format';

export function LiveIndicator() {
  const connection = useFleet((s) => s.connection);

  const styles = {
    connected: { dot: 'bg-emerald-400', ping: 'bg-emerald-400', text: 'text-emerald-300', label: 'Live' },
    connecting: { dot: 'bg-amber-400', ping: 'bg-amber-400', text: 'text-amber-300', label: 'Connecting…' },
    disconnected: { dot: 'bg-red-500', ping: '', text: 'text-red-300', label: 'Disconnected' },
  }[connection];

  return (
    <button
      type="button"
      onClick={connection === 'disconnected' ? reconnectNow : undefined}
      title={connection === 'disconnected' ? 'Click to reconnect' : `WebSocket ${connection}`}
      className={cx(
        'inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium',
        styles.text,
        connection === 'disconnected' ? 'cursor-pointer hover:border-zinc-700' : 'cursor-default',
      )}
      aria-live="polite"
    >
      <span className="relative flex h-2 w-2">
        {styles.ping && (
          <span className={cx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', styles.ping)} />
        )}
        <span className={cx('relative inline-flex h-2 w-2 rounded-full', styles.dot)} />
      </span>
      {styles.label}
    </button>
  );
}
