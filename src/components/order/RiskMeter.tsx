import { ShieldCheck } from "lucide-react";

const TONE = {
  low: { label: "Looks natural", color: "var(--metric-reposts)" },
  medium: { label: "Somewhat artificial", color: "var(--metric-shares)" },
  high: { label: "Looks automated", color: "var(--destructive)" },
} as const;

export function RiskMeter({ risk, level, issues }: { risk: number; level: keyof typeof TONE; issues: string[] }) {
  const tone = TONE[level];
  return (
    <section className="rounded-3xl border bg-card p-5" aria-label="Bot pattern score">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4 text-primary" /> Bot pattern score
        </h3>
        <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in oklab, ${tone.color} 18%, transparent)`, color: tone.color }}>
          {tone.label}
        </span>
      </div>
      <p className="num mt-3 text-4xl font-semibold" style={{ color: tone.color }} data-testid="risk-score">
        {risk}
        <span className="text-base text-muted-foreground"> / 100</span>
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full transition-all" style={{ width: `${risk}%`, background: tone.color }} />
      </div>
      {issues.length > 0 ? (
        <ul className="mt-4 grid gap-1.5 text-xs text-muted-foreground">
          {issues.slice(0, 5).map((i) => (
            <li key={i}>• {i}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-muted-foreground">No pattern problems found.</p>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Lower is better. This reads only your plan's timing and amounts; it cannot promise how a platform reacts.
      </p>
    </section>
  );
}
