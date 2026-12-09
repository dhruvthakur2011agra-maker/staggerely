import { describe, it, expect } from "vitest";
import { planMetric, feasibility, type PlanInput } from "@/lib/curves";

const base: PlanInput = { total: 2560, runs: 14, min: 100, max: 5000, startMs: Date.UTC(2026, 0, 1, 10), durationMin: 24 * 60, lagMin: 0, curve: "viral", layers: [], qtyVar: 30, gapVar: 40, seed: 7, timezone: "UTC", quietStart: 1, quietEnd: 6 };

describe("planner", () => {
  it("batches sum exactly to the total", () => {
    for (const curve of ["viral", "natural_decay", "staircase", "evergreen"] as const) {
      const r = planMetric({ ...base, curve });
      expect(r.runs.reduce((a, x) => a + x.quantity, 0)).toBe(2560);
    }
  });
  it("never goes below the service min or above max", () => {
    const r = planMetric({ ...base, total: 78, runs: 6, min: 10, max: 30, lagMin: 20 });
    expect(r.runs.every((x) => x.quantity >= 10 && x.quantity <= 30)).toBe(true);
    expect(r.runs.reduce((a, x) => a + x.quantity, 0)).toBe(78);
  });
  it("caps runs when batches would fall under min (36 shares at min 10 -> 3 runs)", () => {
    const f = feasibility(36, 8, 10, 1000);
    expect(f.ok && f.maxRuns).toBe(3);
    const r = planMetric({ ...base, total: 36, runs: 8, min: 10, max: 1000 });
    expect(r.runs.length).toBe(3);
    expect(r.warning).toBeDefined();
  });
  it("reports a total below the service min", () => {
    expect(feasibility(4, 1, 5, 100).ok).toBe(false);
  });
  it("fits inside the delivery window", () => {
    const r = planMetric(base);
    const end = base.startMs + base.durationMin * 60000;
    expect(r.runs.every((x) => x.plannedMs >= base.startMs && x.plannedMs < end)).toBe(true);
  });
});
