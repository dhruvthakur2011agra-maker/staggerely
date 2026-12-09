// Client-safe rules for the customer campaign studio: curves offered, pricing, auto runs and the pattern risk score.
import { METRICS, feasibility, planMetric, scheduleScore, type CurveId, type MetricId } from "./curves";

export const STUDIO_CURVES = [
  "natural_decay",
  "viral",
  "trending",
  "slow_burn",
  "snowball",
  "second_wave",
  "algorithm_push",
  "evergreen",
] as const satisfies readonly CurveId[];
export const STUDIO_METRICS = [
  "views",
  "likes",
  "comments",
  "shares",
  "saves",
  "reposts",
  "followers",
] as const satisfies readonly MetricId[];
export const MAX_RUNS = 200;

/** Typical engagement as a percentage of views: [low, usual, high]. */
export const TYPICAL_RATIO: Partial<Record<MetricId, [number, number, number]>> = {
  likes: [2, 6, 12],
  comments: [0.1, 0.5, 2],
  shares: [0.2, 1, 4],
  saves: [0.3, 1.2, 5],
  reposts: [0.1, 0.6, 3],
};

export type StudioRun = { offsetMin: number; quantity: number };
export type PricedLine = { quantity: number; sellRate: number };

/** Sell rates are per 1,000. The order total is rounded once, to paise. */
export function orderPrice(lines: PricedLine[]) {
  const sum = lines.reduce((a, l) => a + (l.quantity * l.sellRate) / 1000, 0);
  return Math.round(sum * 100) / 100;
}

export function autoRuns(p: {
  metric: MetricId;
  total: number;
  runs: number;
  min: number;
  max: number;
  durationMin: number;
  curve: CurveId;
  startMs: number;
  seed: number;
  timezone: string;
}): { runs: StudioRun[]; warning?: string; error?: string } {
  const f = feasibility(p.total, p.runs, p.min, p.max);
  if (!f.ok) return { runs: [], error: f.reason };
  if (f.minRuns > MAX_RUNS)
    return { runs: [], error: `This quantity needs more than ${MAX_RUNS} runs. Lower the quantity.` };
  const lag = Math.min(METRICS[p.metric].defaultLag, Math.floor(p.durationMin / 4));
  try {
    const plan = planMetric({
      total: p.total,
      runs: Math.min(MAX_RUNS, p.runs),
      min: p.min,
      max: p.max,
      startMs: p.startMs,
      durationMin: p.durationMin,
      lagMin: lag,
      curve: p.curve,
      layers: [],
      qtyVar: 30,
      gapVar: 40,
      seed: p.seed,
      timezone: p.timezone,
      quietStart: 1,
      quietEnd: 7,
    });
    return {
      runs: plan.runs.map((r) => ({
        offsetMin: Math.round((r.plannedMs - p.startMs) / 60000),
        quantity: r.quantity,
      })),
      ...(plan.warning ? { warning: plan.warning } : {}),
    };
  } catch (e) {
    return { runs: [], error: e instanceof Error ? e.message : "Could not plan these runs" };
  }
}

/** Rule-based starting plan, also the fallback when the AI planner is unavailable. */
export function rulePlan(durationMin: number, metrics: { metric: MetricId; total: number; min: number; max: number }[]) {
  const hours = durationMin / 60;
  const views = metrics.find((m) => m.metric === "views");
  return metrics.map((m) => {
    const want = Math.round(Math.min(40, Math.max(4, hours * (m.metric === "views" ? 1.5 : 0.9))));
    const ratio = TYPICAL_RATIO[m.metric];
    const quantity =
      views && ratio
        ? Math.min(m.max * MAX_RUNS, Math.max(m.min, Math.round((views.total * ratio[1]) / 100)))
        : m.total;
    const maxRuns = Math.max(1, Math.floor(quantity / Math.max(1, m.min)));
    const minRuns = Math.ceil(quantity / m.max);
    return { metric: m.metric, quantity, runs: Math.min(MAX_RUNS, Math.max(minRuns, Math.min(maxRuns, want))) };
  });
}

export type RiskLine = { metric: MetricId; runs: StudioRun[] };

/**
 * Scores how artificial the delivery pattern looks (0 = natural, 100 = obvious).
 * It only reads the plan's shape; it cannot predict what a platform will do.
 */
export function patternRisk(p: { durationMin: number; startMs: number; timezone: string; lines: RiskLine[] }) {
  const issues: string[] = [];
  const active = p.lines.filter((l) => l.runs.length > 0);
  if (!active.length) return { risk: 0, level: "low" as const, issues };
  const main = active.find((l) => l.metric === "views") ?? active[0];
  const abs = (l: RiskLine) => l.runs.map((r) => ({ plannedMs: p.startMs + r.offsetMin * 60000, quantity: r.quantity }));
  const shape = main ? scheduleScore(abs(main), p.timezone, 1, 7) : { score: 100, issues: [] };
  let risk = 100 - shape.score;
  if (main && main.runs.length >= 2) issues.push(...shape.issues);
  const total = (l: RiskLine) => l.runs.reduce((a, r) => a + r.quantity, 0);
  for (const l of active) {
    const label = METRICS[l.metric].label;
    if (l.runs.length === 1) {
      risk += 30;
      issues.push(`${label} arrive in one single batch`);
    } else if (l.runs.length < 4) {
      risk += 10;
      issues.push(`${label} use very few runs`);
    }
    if (p.durationMin > 180 && l.runs.length > 1) {
      const s = [...l.runs].toSorted((a, b) => a.offsetMin - b.offsetMin);
      let peak = 0;
      for (let i = 0; i < s.length; i++) {
        let sum = 0;
        for (let j = i; j < s.length && (s[j]?.offsetMin ?? 0) - (s[i]?.offsetMin ?? 0) < 60; j++) sum += s[j]?.quantity ?? 0;
        peak = Math.max(peak, sum);
      }
      if (peak / (total(l) || 1) > 0.6) {
        risk += 12;
        issues.push(`Over 60% of ${label.toLowerCase()} land within one hour`);
      }
    }
  }
  const views = active.find((l) => l.metric === "views");
  if (views) {
    const v = total(views);
    if (p.durationMin < 120 && v > 5000) {
      risk += 15;
      issues.push("A large view count in under two hours");
    }
    const firstView = Math.min(...views.runs.map((r) => r.offsetMin));
    for (const l of active) {
      const ratio = TYPICAL_RATIO[l.metric];
      if (!ratio) continue;
      const pct = (total(l) / (v || 1)) * 100;
      if (pct > ratio[2]) {
        risk += 12;
        issues.push(`${METRICS[l.metric].label} are ${pct.toFixed(1)}% of views; usual is ${ratio[0]}–${ratio[2]}%`);
      }
      if (Math.min(...l.runs.map((r) => r.offsetMin)) < firstView) {
        risk += 6;
        issues.push(`${METRICS[l.metric].label} start before the first views`);
      }
    }
  }
  risk = Math.max(3, Math.min(97, Math.round(risk)));
  return { risk, level: risk < 25 ? ("low" as const) : risk < 55 ? ("medium" as const) : ("high" as const), issues };
}
