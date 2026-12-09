import { describe, expect, it } from "vitest";
import { getCampaignReview, hasCurrentAiReview } from "@/lib/campaign-review";

const review = {
  status: "warning",
  summary: "The proposed timing may be too compressed.",
  flags: [{ kind: "timing", reason: "5,000 views in ten minutes is an aggressive delivery window." }],
} as const;

describe("AI campaign review approval guard", () => {
  it("accepts a valid review of the current plan revision", () => {
    expect(hasCurrentAiReview({ plan_revision: "plan-2", ai_review_revision: "plan-2", ai_review: review })).toBe(true);
  });

  it("rejects a review after the plan has changed", () => {
    expect(hasCurrentAiReview({ plan_revision: "plan-3", ai_review_revision: "plan-2", ai_review: review })).toBe(false);
  });

  it("rejects a missing AI review", () => {
    expect(hasCurrentAiReview({ plan_revision: "plan-2", ai_review_revision: "plan-2", ai_review: null })).toBe(false);
  });

  it("reads quantity and timing flags from a stored review", () => {
    expect(getCampaignReview(review)?.flags[0]).toEqual({ kind: "timing", reason: "5,000 views in ten minutes is an aggressive delivery window." });
  });
});
