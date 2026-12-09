// Client-safe planner: curves, deterministic batch planner, feasibility and schedule score.
export type CurveId =
  | "natural_decay" | "slow_burn" | "fast_burn" | "snowball" | "trending" | "viral"
  | "delayed_discovery" | "algorithm_push" | "second_wave" | "staircase"
  | "influencer_shoutout" | "steady_climb" | "evergreen";
export type LayerId = "prime_time" | "weekend_boost";
export type MetricId = "views" | "likes" | "shares" | "saves" | "reposts" | "comments" | "followers";

const g = (t: number, mu: number, s: number) => Math.exp(-((t - mu) ** 2) / (2 * s * s));

export const CURVES: Record<CurveId, { label: string; desc: string; f: (t: number) => number }> = {
  natural_decay: { label: "Natural Decay", desc: "Strong start that fades out gently", f: (t) => Math.exp(-3 * t) + 0.06 },
  slow_burn: { label: "Slow Burn", desc: "Quiet start, builds through the middle", f: (t) => 0.15 + 1 / (1 + Math.exp(-(t - 0.55) * 8)) },
  fast_burn: { label: "Fast Burn", desc: "Most delivery lands early, then a trickle", f: (t) => Math.exp(-6 * t) + 0.03 },
  snowball: { label: "Snowball", desc: "Accelerates toward the end", f: (t) => 0.06 + t ** 2.2 },
  trending: { label: "Trending", desc: "Climbs to a peak around a third in, then cools", f: (t) => 0.1 + g(t, 0.35, 0.15) },
  viral: { label: "Viral", desc: "Sudden spike, long tail", f: (t) => 0.03 + g(t, 0.2, 0.06) + (t > 0.2 ? 0.35 * Math.exp(-2 * (t - 0.2)) : 0) },
  delayed_discovery: { label: "Delayed Discovery", desc: "Little at first, picked up late", f: (t) => 0.08 + g(t, 0.65, 0.12) },
  algorithm_push: { label: "Algorithm Push", desc: "Early bump, then a bigger push", f: (t) => 0.15 + g(t, 0.15, 0.06) + 0.8 * g(t, 0.55, 0.08) },
  second_wave: { label: "Second Wave", desc: "Initial wave, quiet, then a smaller wave", f: (t) => 0.05 + g(t, 0.15, 0.08) + 0.7 * g(t, 0.65, 0.1) },
  staircase: { label: "Staircase", desc: "Steps up in stages", f: (t) => 0.25 * (1 + Math.min(3, Math.floor(t * 4))) + 0.05 * Math.sin(t * 40) },
  influencer_shoutout: { label: "Influencer Shoutout", desc: "Sharp spike when the shoutout hits", f: (t) => 0.1 + 1.5 * g(t, 0.3, 0.03) + (t > 0.3 ? 0.4 * Math.exp(-4 * (t - 0.3)) : 0) },
  steady_climb: { label: "Steady Climb", desc: "Gradual, constant growth", f: (t) => 0.3 + 0.7 * t },
  evergreen: { label: "Evergreen", desc: "Even flow with gentle waves", f: (t) => 1 + 0.15 * Math.sin(6 * Math.PI * t) },
};
export const CURVE_IDS = [
  "natural_decay", "slow_burn", "fast_burn", "snowball", "trending", "viral", "delayed_discovery",
  "algorithm_push", "second_wave", "staircase", "influencer_shoutout", "steady_climb", "evergreen",
] as const satisfies readonly CurveId[];
export const isCurveId = (v: unknown): v is CurveId => CURVE_IDS.some((id) => id === v);
/** Stored curve names are trusted only after this check. */
export function curveOf(v: string): CurveId {
  if (!isCurveId(v)) throw new Error("Unknown delivery curve");
  return v;
}
export const curveLabel = (v: string) => (isCurveId(v) ? CURVES[v].label : undefined);
export const LAYER_IDS = ["prime_time", "weekend_boost"] as const satisfies readonly LayerId[];
export const isLayerId = (v: unknown): v is LayerId => LAYER_IDS.some((id) => id === v);
export const layersOf = (v: unknown): LayerId[] => (Array.isArray(v) ? v.filter(isLayerId) : []);
export const LAYERS: Record<LayerId, { label: string; desc: string }> = {
  prime_time: { label: "Prime Time", desc: "More activity 6–11 pm in your time zone" },
  weekend_boost: { label: "Weekend Boost", desc: "About 40% more on Saturday and Sunday" },
};
export const METRICS: Record<MetricId, { label: string; color: string; defaultLag: number }> = {
  views: { label: "Views", color: "var(--metric-views)", defaultLag: 0 },
  likes: { label: "Likes", color: "var(--metric-likes)", defaultLag: 20 },
  shares: { label: "Shares", color: "var(--metric-shares)", defaultLag: 45 },
  saves: { label: "Saves", color: "var(--metric-saves)", defaultLag: 35 },
  reposts: { label: "Reposts", color: "var(--metric-reposts)", defaultLag: 60 },
  comments: { label: "Comments", color: "var(--metric-comments)", defaultLag: 30 },
  followers: { label: "Followers", color: "var(--metric-followers)", defaultLag: 0 },
};
export const METRIC_IDS = [
  "views", "likes", "shares", "saves", "reposts", "comments", "followers",
] as const satisfies readonly MetricId[];
export const isMetricId = (v: unknown): v is MetricId => METRIC_IDS.some((id) => id === v);
export const metricOf = (v: string | null | undefined): MetricId => (isMetricId(v) ? v : "views");

export function guessMetric(name: string): MetricId {
  const n = name.toLowerCase();
  if (n.includes("comment")) return "comments";
  if (/follower|subscriber|member/.test(n)) return "followers";
  if (n.includes("like")) return "likes";
  if (n.includes("share")) return "shares";
  if (n.includes("save")) return "saves";
  if (n.includes("repost") || n.includes("retweet")) return "reposts";
  return "views";
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function feasibility(total: number, runs: number, min: number, max: number) {
  if (total < min) return { ok: false as const, reason: `Total ${total} is below this service's minimum of ${min}.`, maxRuns: 0, minRuns: 0 };
  const maxRuns = Math.floor(total / min);
  const minRuns = Math.ceil(total / max);
  if (minRuns > maxRuns) return { ok: false as const, reason: `No split fits between ${min} and ${max} per run.`, maxRuns, minRuns };
  let warning: string | undefined;
  if (runs > maxRuns) warning = `${runs} runs would put batches under the minimum of ${min}. At most ${maxRuns} run${maxRuns === 1 ? "" : "s"} fit.`;
  else if (runs < minRuns) warning = `${runs} runs would exceed the maximum of ${max} per run. At least ${minRuns} runs needed.`;
  return { ok: true as const, maxRuns, minRuns, effectiveRuns: Math.max(minRuns, Math.min(maxRuns, runs)), ...(warning ? { warning } : {}) };
}

export type PlanInput = {
  total: number; runs: number; min: number; max: number;
  startMs: number; durationMin: number; lagMin: number;
  curve: CurveId; layers: LayerId[]; shape?: number[];
  qtyVar: number; gapVar: number; seed: number;
  timezone: string; quietStart: number; quietEnd: number;
};
export type PlannedRun = { seq: number; plannedMs: number; quantity: number };

function hourAndDay(ms: number, tz: string): { hour: number; weekend: boolean } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(new Date(ms));
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
    return { hour, weekend: wd === "Sat" || wd === "Sun" };
  } catch {
    const d = new Date(ms);
    return { hour: d.getUTCHours(), weekend: d.getUTCDay() === 0 || d.getUTCDay() === 6 };
  }
}
function inQuiet(h: number, s: number, e: number) {
  if (s === e) return false;
  return s < e ? h >= s && h < e : h >= s || h < e;
}

export function planMetric(p: PlanInput): { runs: PlannedRun[]; warning?: string } {
  const f = feasibility(p.total, p.runs, p.min, p.max);
  if (!f.ok) throw new Error(f.reason);
  const windowStart = p.startMs + p.lagMin * 60000;
  const windowMin = Math.max(1, p.durationMin - p.lagMin);
  let n = f.effectiveRuns;
  if (n > windowMin) n = Math.max(f.minRuns, Math.floor(windowMin));
  const rand = mulberry32(p.seed);
  const M = 480;
  const d: number[] = [];
  for (let i = 0; i < M; i++) {
    const t = (i + 0.5) / M;
    let v = CURVES[p.curve].f(t);
    if (p.shape && p.shape.length) {
      const idx = Math.min(p.shape.length - 1, Math.floor(t * p.shape.length));
      v *= p.shape[idx] ?? 1;
    }
    const { hour, weekend } = hourAndDay(windowStart + t * windowMin * 60000, p.timezone);
    if (p.layers.includes("prime_time") && hour >= 18 && hour <= 23) v *= 1.6;
    if (p.layers.includes("weekend_boost") && weekend) v *= 1.4;
    if (inQuiet(hour, p.quietStart, p.quietEnd)) v *= 0.25;
    d.push(Math.max(1e-4, v));
  }
  // Times follow sqrt(density): busy periods get tighter gaps and bigger batches.
  const cum: number[] = [];
  let acc = 0;
  for (const v of d) { acc += Math.sqrt(v); cum.push(acc); }
  const qs: number[] = [];
  for (let i = 0; i < n; i++) {
    const jitter = (rand() - 0.5) * (p.gapVar / 100) * (1 / n) * 1.6;
    qs.push(Math.min(0.999, Math.max(0.001, (i + 0.5) / n + jitter)));
  }
  qs.sort((a, b) => a - b);
  const tFrac = qs.map((q) => {
    const target = q * acc;
    let j = cum.findIndex((c) => c >= target);
    if (j < 0) j = M - 1;
    return (j + rand()) / M;
  });
  // Snap to whole minutes (the scheduler fires at the top of each minute), strictly increasing.
  const mins: number[] = [];
  for (const t of tFrac) {
    let m = Math.floor(t * windowMin);
    const prev = mins[mins.length - 1];
    if (prev !== undefined && m <= prev) m = prev + 1;
    mins.push(m);
  }
  const overflow = (mins[mins.length - 1] ?? 0) - (windowMin - 1);
  if (overflow > 0) for (let i = mins.length - 1, cap = windowMin - 1; i >= 0; i--, cap--) mins[i] = Math.min(mins[i] ?? 0, cap);
  // Quantities: density mass of each run's segment, then variance.
  const w: number[] = mins.map((m, i) => {
    const a = i === 0 ? 0 : ((mins[i - 1] ?? 0) + m) / 2;
    const b = i === mins.length - 1 ? windowMin : (m + (mins[i + 1] ?? m)) / 2;
    let s = 0;
    for (let k = Math.floor((a / windowMin) * M); k < Math.max(Math.floor((a / windowMin) * M) + 1, Math.floor((b / windowMin) * M)); k++) s += d[Math.min(M - 1, k)] ?? 0;
    return s * (1 + (p.qtyVar / 100) * (rand() * 2 - 1));
  });
  const q = fitQuantities(w, p.total, p.min, p.max, rand);
  return {
    runs: mins.map((m, i) => ({ seq: i + 1, plannedMs: windowStart + m * 60000, quantity: q[i] ?? 0 })),
    ...(f.warning ? { warning: f.warning } : n < f.effectiveRuns ? { warning: `Window too short; reduced to ${n} runs.` } : {}),
  };
}

export function fitQuantities(w: number[], total: number, min: number, max: number, rand: () => number): number[] {
  const n = w.length;
  const sw = w.reduce((a, b) => a + b, 0) || 1;
  const q = w.map((x) => Math.min(max, Math.max(min, Math.round((x / sw) * total))));
  let diff = total - q.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (diff !== 0 && guard++ < 100000) {
    const i = Math.floor(rand() * n);
    const cur = q[i] ?? 0;
    if (diff > 0 && cur < max) { q[i] = cur + 1; diff--; }
    else if (diff < 0 && cur > min) { q[i] = cur - 1; diff++; }
  }
  // Break up round numbers and repeated neighbours without changing the sum.
  for (let i = 0; i < n; i++) {
    const cur = q[i] ?? 0;
    const repeat = i > 0 && q[i - 1] === cur;
    if ((cur % 10 === 0 && cur >= 20) || repeat) {
      const k = 1 + Math.floor(rand() * 3);
      const j = (i + 1 + Math.floor(rand() * Math.max(1, n - 1))) % n;
      if (j === i) continue;
      const other = q[j] ?? 0;
      if (cur - k >= min && other + k <= max && (other + k) % 10 !== 0) { q[i] = cur - k; q[j] = other + k; }
      else if (cur + k <= max && other - k >= min && (other - k) % 10 !== 0) { q[i] = cur + k; q[j] = other - k; }
    }
  }
  return q;
}

/** Rates only the schedule's shape. It says nothing about real users or platform detection. */
export function scheduleScore(runs: { plannedMs: number; quantity: number }[], tz: string, quietStart: number, quietEnd: number) {
  const issues: string[] = [];
  if (runs.length < 2) return { score: 70, issues: ["Too few runs to judge pacing"] };
  const s = [...runs].toSorted((a, b) => a.plannedMs - b.plannedMs);
  const gaps = s.slice(1).map((r, i) => r.plannedMs - (s[i]?.plannedMs ?? 0));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const cv = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / (mean || 1);
  let score = 100;
  if (cv < 0.15) { score -= 25; issues.push("Gaps are very regular"); } else if (cv < 0.3) { score -= 10; issues.push("Gaps are fairly regular"); }
  const round = s.filter((r) => r.quantity >= 20 && r.quantity % 10 === 0).length / s.length;
  if (round > 0.3) { score -= 20; issues.push("Many round batch sizes"); } else if (round > 0.1) score -= 8;
  const qty = s.map((r) => r.quantity);
  const dup = qty.length - new Set(qty).size;
  if (dup / qty.length > 0.3) { score -= 15; issues.push("Repeated batch sizes"); }
  const jumps = s.slice(1).filter((r, i) => { const prev = s[i]?.quantity ?? 1; return r.quantity / prev > 5 || prev / r.quantity > 5; }).length;
  if (jumps / s.length > 0.15) { score -= 15; issues.push("Abrupt jumps between batches"); }
  const night = s.filter((r) => inQuiet(hourAndDay(r.plannedMs, tz).hour, quietStart, quietEnd)).reduce((a, r) => a + r.quantity, 0) / (qty.reduce((a, b) => a + b, 0) || 1);
  if (night > 0.25) { score -= 15; issues.push("Heavy activity during quiet hours"); }
  return { score: Math.max(0, Math.min(100, Math.round(score))), issues };
}

/** Cumulative delivered amount at time ms: each order ramps in over its spread. */
export function cumulativeAt(runs: { plannedMs: number; quantity: number }[], ms: number) {
  const s = [...runs].toSorted((a, b) => a.plannedMs - b.plannedMs);
  let total = 0;
  s.forEach((r, i) => {
    const next = s[i + 1]?.plannedMs ?? r.plannedMs + 3600000;
    const spread = Math.max(10 * 60000, (next - r.plannedMs) * 0.9);
    const x = (ms - r.plannedMs) / spread;
    if (x <= 0) return;
    const e = x >= 1 ? 1 : x * x * (3 - 2 * x);
    total += r.quantity * e;
  });
  return total;
}
