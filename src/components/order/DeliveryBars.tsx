import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtNum, fmtTime } from "@/lib/format";
import type { StudioRun } from "@/lib/order-plan";

export function DeliveryBars({ rows, durationMin, startMs, color, tz }: { rows: StudioRun[]; durationMin: number; startMs: number; color: string; tz: string }) {
  const n = Math.max(8, Math.min(48, Math.round(durationMin / 30)));
  const step = durationMin / n;
  const data = Array.from({ length: n }, (_, i) => ({ t: startMs + i * step * 60000, v: 0 }));
  for (const r of rows) {
    const b = data[Math.min(n - 1, Math.max(0, Math.floor(r.offsetMin / step)))];
    if (b) b.v += r.quantity;
  }
  return (
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickFormatter={(v: number) => fmtTime(v, tz).slice(-5)} minTickGap={40} />
          <YAxis width={48} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} allowDecimals={false} tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))} />
          <Tooltip labelFormatter={(v) => fmtTime(Number(v), tz)} formatter={(v) => [fmtNum(Number(v)), "Arriving"]} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
          <Bar dataKey="v" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
