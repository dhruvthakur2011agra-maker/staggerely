import { describe, expect, it } from "vitest";
import { autoRuns, orderPrice, patternRisk } from "@/lib/order-plan";

const base = { durationMin: 1440, startMs: Date.UTC(2026, 0, 5, 9), timezone: "UTC" };

describe("order price", () => {
  it("charges the per-1,000 selling rate for each quantity", () => {
    expect(orderPrice([{ quantity: 2500, sellRate: 40 }, { quantity: 150, sellRate: 120 }])).toBe(118);
  });
  it("rounds the total once, to paise", () => {
    expect(orderPrice([{ quantity: 333, sellRate: 11.25 }])).toBe(3.75);
  });
});

describe("auto runs", () => {
  it("keeps every run inside the service limits and the total exact", () => {
    const { runs } = autoRuns({ ...base, metric: "views", total: 5000, runs: 12, min: 100, max: 1000, curve: "viral", seed: 7 });
    expect(runs.reduce((a, r) => a + r.quantity, 0)).toBe(5000);
    expect(runs.every((r) => r.quantity >= 100 && r.quantity <= 1000 && r.offsetMin >= 0 && r.offsetMin < 1440)).toBe(true);
  });
  it("refuses a quantity below the service minimum", () => {
    expect(autoRuns({ ...base, metric: "likes", total: 5, runs: 1, min: 10, max: 100, curve: "viral", seed: 1 }).error).toMatch(/minimum/);
  });
});

describe("bot pattern score", () => {
  const paced = autoRuns({ ...base, metric: "views", total: 5000, runs: 16, min: 100, max: 1000, curve: "natural_decay", seed: 3 }).runs;
  it("rates one instant batch as far riskier than a paced plan", () => {
    const instant = patternRisk({ ...base, lines: [{ metric: "views", runs: [{ offsetMin: 0, quantity: 5000 }] }] });
    const natural = patternRisk({ ...base, lines: [{ metric: "views", runs: paced }] });
    expect(instant.risk).toBeGreaterThan(natural.risk + 20);
    expect(natural.level).toBe("low");
  });
  it("flags likes far above the usual share of views", () => {
    const res = patternRisk({ ...base, lines: [{ metric: "views", runs: paced }, { metric: "likes", runs: [{ offsetMin: 60, quantity: 1000 }, { offsetMin: 200, quantity: 1100 }, { offsetMin: 400, quantity: 900 }, { offsetMin: 700, quantity: 1000 }] }] });
    expect(res.issues.some((i) => i.startsWith("Likes are 80.0% of views"))).toBe(true);
  });
});
