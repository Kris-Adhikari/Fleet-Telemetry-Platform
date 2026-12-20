import { memo, useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import type { MetricKey, TelemetryReading, Threshold } from '../types';
import { formatClock, formatTime } from '../lib/format';
import { METRICS, formatMetric } from '../lib/metrics';

interface Props {
  metric: MetricKey;
  readings: TelemetryReading[];
  threshold?: Threshold;
  windowMinutes: number;
  now: number;
}

const SERIES = 'var(--color-series)';
const AXIS = '#71717a';
const WARN = '#fbbf24';
const CRIT = '#ef4444';

function ChartTooltip({ active, payload, metric }: TooltipProps<number, string> & { metric: MetricKey }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as { t: number; v: number };
  return (
    <div className="rounded-md border border-zinc-700 bg-zinc-900/95 px-2.5 py-1.5 text-xs shadow-lg">
      <div className="text-zinc-500">{formatTime(new Date(p.t).toISOString())}</div>
      <div className="font-mono tabular-nums text-zinc-100">{formatMetric(metric, p.v)}</div>
    </div>
  );
}

export const TelemetryChart = memo(function TelemetryChart({ metric, readings, threshold, windowMinutes, now }: Props) {
  const meta = METRICS[metric];
  const data = useMemo(
    () => readings.map((r) => ({ t: new Date(r.timestamp).getTime(), v: r[metric] })),
    [readings, metric],
  );

  const domainStart = now - windowMinutes * 60_000;

  const xTicks = useMemo(() => {
    const step = Math.max(1, Math.round(windowMinutes / 6)) * 60_000;
    const ticks: number[] = [];
    for (let t = Math.ceil(domainStart / step) * step; t <= now; t += step) ticks.push(t);
    return ticks;
  }, [domainStart, now, windowMinutes]);

  const yDomain = useMemo<[number, number]>(() => {
    const values = data.map((d) => d.v);
    if (threshold) values.push(threshold.warning, threshold.critical);
    if (values.length === 0) return [meta.min, meta.max];
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.1, 1);
    return [Math.floor(Math.max(0, lo - pad)), Math.ceil(hi + pad)];
  }, [data, threshold, meta.min, meta.max]);

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-sm font-medium text-zinc-200">
          {meta.label} <span className="text-zinc-500">({meta.unit})</span>
        </h3>
        <span className="text-xs text-zinc-500">last {windowMinutes} min</span>
      </div>
      <div className="h-56">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-zinc-600">No data</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 12, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} strokeDasharray="0" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={[domainStart, now]}
                ticks={xTicks}
                interval={0}
                tickFormatter={formatClock}
                tick={{ fill: AXIS, fontSize: 11 }}
                axisLine={{ stroke: '#3f3f46' }}
                tickLine={false}
                minTickGap={40}
                allowDataOverflow
              />
              <YAxis
                domain={yDomain}
                tick={{ fill: AXIS, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={44}
                allowDecimals={metric === 'battery_voltage'}
              />
              {threshold && (
                <>
                  <ReferenceLine
                    y={threshold.warning}
                    stroke={WARN}
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                    label={{ value: `warn ${threshold.warning}`, position: 'insideTopRight', fill: '#a1a1aa', fontSize: 10 }}
                  />
                  <ReferenceLine
                    y={threshold.critical}
                    stroke={CRIT}
                    strokeDasharray="4 4"
                    strokeOpacity={0.8}
                    label={{ value: `crit ${threshold.critical}`, position: 'insideTopRight', fill: '#a1a1aa', fontSize: 10 }}
                  />
                </>
              )}
              <Tooltip
                content={<ChartTooltip metric={metric} />}
                cursor={{ stroke: '#52525b', strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="v"
                stroke={SERIES}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, stroke: '#18181b', strokeWidth: 2, fill: SERIES }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
});
