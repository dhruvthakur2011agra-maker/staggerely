// Client-safe rules for the AI Copilot plan cards: three tiers built from the retail catalog.
import { z } from "zod";
import { CURVE_IDS, METRIC_IDS, guessMetric, type CurveId, type MetricId } from "./curves";
import { STUDIO_CURVES, STUDIO_METRICS, TYPICAL_RATIO, orderPrice } from "./order-plan";

export type CatalogService = { name: string; sell_rate: number; min_qty: number; max_qty: number };
export type PlanLine = { metric: MetricId; quantity: number; rate: number | null; min: number; max: number; price: number | null };
export type TierId = "light" | "recommended" | "best";
export type PlanTier = { id: TierId; label: string; blurb: string; curve: CurveId; lines: PlanLine[]; price: number | null };
export type CopilotPlan = { platform: string; link: string; hours: number; main: MetricId; tiers: PlanTier[]; missing: MetricId[] };
export type StoredPart = { type: "text"; text: string } | { type: "data-plan"; data: CopilotPlan };

const metricSchema = z.enum(METRIC_IDS);
const storedPartSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({
    type: z.literal("data-plan"),
    data: z.object({
      platform: z.string(),
      link: z.string(),
      hours: z.number(),
      main: metricSchema,
      tiers: z.array(
        z.object({
          id: z.enum(["light", "recommended", "best"]),
          label: z.string(),
          blurb: z.string(),
          curve: z.enum(CURVE_IDS),
          lines: z.array(z.object({ metric: metricSchema, quantity: z.number(), rate: z.number().nullable(), min: z.number(), max: z.number(), price: z.number().nullable() })),
          price: z.number().nullable(),
        }),
      ),
      missing: z.array(metricSchema),
    }),
  }),
]);
/** Reads the parts saved with a chat message, dropping any that are not in the saved shape. */
export function readStoredParts(value: unknown): StoredPart[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((part: unknown) => {
    const parsed = storedPartSchema.safeParse(part);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Cheapest service per engagement type, the same pick the order page starts with. */
export function cheapestByMetric<T extends CatalogService>(services: T[]) {
  const map = new Map<MetricId, T>();
  for (const s of [...services].toSorted((a, b) => a.sell_rate - b.sell_rate)) {
    const k = guessMetric(s.name);
    if (!map.has(k)) map.set(k, s);
  }
  return map;
}

const RECIPES: { id: TierId; label: string; blurb: string; curve: CurveId; soloCurve: CurveId; share: (r: [number, number, number]) => number; with: MetricId[] }[] = [
  { id: "light", label: "Light", blurb: "Quiet, low-key drip", curve: "evergreen", soloCurve: "evergreen", share: (r) => r[0], with: ["likes"] },
  { id: "recommended", label: "Recommended", blurb: "Balanced, natural-looking mix", curve: "natural_decay", soloCurve: "slow_burn", share: (r) => r[1], with: ["likes", "saves", "shares"] },
  { id: "best", label: "Best organic push", blurb: "Fullest engagement mix", curve: "algorithm_push", soloCurve: "trending", share: (r) => Math.min(r[2], r[1] * 1.7), with: ["likes", "saves", "shares", "reposts"] },
];

export function buildPlan(p: {
  platform: string;
  link: string;
  hours: number;
  main: MetricId;
  quantity: number;
  extras?: { metric: MetricId; quantity: number }[];
  services: CatalogService[];
}): CopilotPlan {
  const cheapest = cheapestByMetric(p.services);
  const missing = new Set<MetricId>();
  const line = (metric: MetricId, want: number): PlanLine | null => {
    const svc = cheapest.get(metric);
    if (!svc) {
      missing.add(metric);
      return metric === p.main ? { metric, quantity: Math.max(1, Math.round(want)), rate: null, min: 1, max: Math.max(1, Math.round(want)), price: null } : null;
    }
    const quantity = Math.max(svc.min_qty, Math.round(want));
    return { metric, quantity, rate: svc.sell_rate, min: svc.min_qty, max: svc.max_qty, price: orderPrice([{ quantity, sellRate: svc.sell_rate }]) };
  };
  const extras = (p.extras ?? []).filter((e) => e.metric !== p.main && e.quantity > 0);
  const tiers = RECIPES.map((r): PlanTier => {
    const wanted = new Map<MetricId, number>([[p.main, p.quantity]]);
    if (p.main === "views")
      for (const m of r.with) {
        const ratio = TYPICAL_RATIO[m];
        if (ratio) wanted.set(m, (p.quantity * r.share(ratio)) / 100);
      }
    for (const e of extras) wanted.set(e.metric, e.quantity);
    const lines = STUDIO_METRICS.flatMap((m) => {
      const want = wanted.get(m);
      const l = want === undefined ? null : line(m, want);
      return l ? [l] : [];
    });
    const priced = lines.every((l) => l.rate !== null);
    return {
      id: r.id,
      label: r.label,
      blurb: r.blurb,
      curve: p.main === "views" ? r.curve : r.soloCurve,
      lines,
      price: priced ? orderPrice(lines.map((l) => ({ quantity: l.quantity, sellRate: l.rate ?? 0 }))) : null,
    };
  });
  return { platform: p.platform, link: p.link, hours: Math.min(720, Math.max(0.5, p.hours)), main: p.main, tiers, missing: [...missing] };
}

/** Quantities travel to the order page as "views:2000,likes:120". */
export const encodeQty = (lines: { metric: MetricId; quantity: number }[]) => lines.map((l) => `${l.metric}:${l.quantity}`).join(",");
export function decodeQty(s: string | undefined) {
  const out: Partial<Record<MetricId, number>> = {};
  for (const part of (s ?? "").split(",")) {
    const [k, v] = part.split(":");
    const metric = STUDIO_METRICS.find((m) => m === k);
    const n = Math.round(Number(v));
    if (metric && n > 0) out[metric] = n;
  }
  return out;
}
export const asStudioCurve = (s: unknown) => STUDIO_CURVES.find((c) => c === s);
