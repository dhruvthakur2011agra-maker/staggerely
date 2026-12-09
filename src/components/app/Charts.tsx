import { useNow } from "@/hooks/use-now";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CURVES, METRICS, cumulativeAt, type CurveId, type MetricId } from "@/lib/curves";
import { fmtNum, fmtTime } from "@/lib/format";

export function CurveSpark({ curve, className = "" }: { curve: CurveId; className?: string }) {
  const pts = Array.from({ length: 41 }, (_, i) => CURVES[curve].f(i / 40));
  const max = Math.max(...pts);
  const d = pts.map((v, i) => `${i === 0 ? "M" : "L"}${(i / 40) * 100},${38 - (v / max) * 34}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d={`${d} L100,40 L0,40 Z`} fill="currentColor" opacity="0.12" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export type ChartRun = { plannedMs: number; quantity: number; sent: boolean };
export type ChartMetric = { metric: MetricId; total: number; runs: ChartRun[] };

export function MetricSmallMultiples({ metrics, startMs, endMs, tz }: { metrics: ChartMetric[]; startMs: number; endMs: number; tz: string }) {
  const N = 120;
  const now = useNow();
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
      {metrics.map((m) => {
        const color = METRICS[m.metric].color;
        const sentRuns = m.runs.filter((r) => r.sent);
        const data = Array.from({ length: N + 1 }, (_, i) => {
          const t = startMs + ((endMs - startMs) * i) / N;
          return { t, planned: Math.round(cumulativeAt(m.runs, t)), ...(t <= now ? { sent: Math.round(cumulativeAt(sentRuns, t)) } : {}) };
        });
        const id = `g-${m.metric}`;
        return (
          <figure key={m.metric} className="rounded-2xl border bg-card p-4">
            <figcaption className="flex items-baseline justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold"><span className="size-2.5 rounded-full" style={{ background: color }} />{METRICS[m.metric].label}</span>
              <span className="num text-sm"><span className="text-muted-foreground">{fmtNum(sentRuns.reduce((a, r) => a + r.quantity, 0))} / </span>{fmtNum(m.total)}</span>
            </figcaption>
            <div className="mt-2 h-36">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -8 }}>
                  <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.35} /><stop offset="100%" stopColor={color} stopOpacity={0.02} /></linearGradient></defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="t" type="number" domain={[startMs, endMs]} hide />
                  <YAxis width={44} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))} domain={[0, m.total]} allowDecimals={false} />
                  <Tooltip labelFormatter={(v) => fmtTime(Number(v), tz)} formatter={(v, n) => [fmtNum(Number(v)), n === "sent" ? "Sent" : "Planned"]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Area type="monotone" dataKey="planned" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
                  <Area type="monotone" dataKey="sent" stroke="var(--foreground)" strokeDasharray="4 3" strokeWidth={1.5} fill="none" isAnimationActive={false} connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{m.runs.length} runs · smallest {fmtNum(Math.min(...m.runs.map((r) => r.quantity)))} · largest {fmtNum(Math.max(...m.runs.map((r) => r.quantity)))}</p>
          </figure>
        );
      })}
    </div>
  );
}

export function PerHourSpark({ runs, startMs, endMs, tz }: { runs: { plannedMs: number; quantity: number }[]; startMs: number; endMs: number; tz: string }) {
  const hours = Math.max(1, Math.ceil((endMs - startMs) / 3600000));
  const step = hours > 96 ? Math.ceil(hours / 96) : 1;
  const buckets = Array.from({ length: Math.ceil(hours / step) }, (_, i) => ({ t: startMs + i * step * 3600000, v: 0 }));
  for (const r of runs) {
    const i = Math.floor((r.plannedMs - startMs) / (step * 3600000));
    const b = buckets[Math.min(buckets.length - 1, Math.max(0, i))];
    if (b) b.v += r.quantity;
  }
  return (
    <div className="h-20">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={buckets} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <XAxis dataKey="t" hide />
          <Tooltip labelFormatter={(v) => fmtTime(Number(v), tz)} formatter={(v) => [fmtNum(Number(v)), step > 1 ? `Views per ${step}h` : "Views per hour"]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
          <Bar dataKey="v" fill="var(--metric-views)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
