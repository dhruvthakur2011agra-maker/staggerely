import { describe, expect, it } from "vitest";
import { buildPlan, decodeQty, encodeQty } from "@/lib/copilot-plan";

const services = [
  { name: "Instagram Reel Views", sell_rate: 40, min_qty: 100, max_qty: 10000 },
  { name: "Instagram Views Premium", sell_rate: 90, min_qty: 100, max_qty: 10000 },
  { name: "Instagram Likes", sell_rate: 120, min_qty: 10, max_qty: 5000 },
];

describe("copilot plan", () => {
  const plan = buildPlan({ platform: "instagram", link: "https://instagram.com/reel/x", hours: 24, main: "views", quantity: 2000, services });

  it("offers light, recommended and best with the requested views", () => {
    expect(plan.tiers.map((t) => t.id)).toEqual(["light", "recommended", "best"]);
    for (const t of plan.tiers) expect(t.lines.find((l) => l.metric === "views")?.quantity).toBe(2000);
  });

  it("prices each tier from the cheapest stored selling rate", () => {
    // 2000 views at ₹40/1000 = ₹80; likes 6% of views = 120 at ₹120/1000 = ₹14.40
    expect(plan.tiers[1]?.price).toBe(94.4);
    // light: likes 2% = 40 -> ₹4.80
    expect(plan.tiers[0]?.price).toBe(84.8);
  });

  it("leaves out engagement types with no service and reports them", () => {
    expect(plan.tiers[1]?.lines.map((l) => l.metric)).toEqual(["views", "likes"]);
    expect(plan.missing).toContain("saves");
  });

  it("gives no price when the main service is not available", () => {
    const empty = buildPlan({ platform: "youtube", link: "", hours: 12, main: "views", quantity: 5000, services: [] });
    expect(empty.tiers[1]?.price).toBeNull();
    expect(empty.tiers[1]?.lines[0]?.quantity).toBe(5000);
  });

  it("round-trips quantities for the order page", () => {
    expect(decodeQty(encodeQty([{ metric: "views", quantity: 2000 }, { metric: "likes", quantity: 120 }]))).toEqual({ views: 2000, likes: 120 });
    expect(decodeQty("views:abc,hack:5")).toEqual({});
  });
});
