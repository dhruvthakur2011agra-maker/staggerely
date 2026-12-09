import { z } from "zod";

export const campaignReviewSchema = z.object({
  status: z.enum(["clear", "warning"]),
  summary: z.string().trim().min(1).max(300),
  flags: z.array(z.object({
    kind: z.enum(["quantity", "timing"]),
    reason: z.string().trim().min(1).max(240),
  })).max(4),
});

export type CampaignReview = z.infer<typeof campaignReviewSchema>;

export function getCampaignReview(value: unknown): CampaignReview | null {
  const parsed = campaignReviewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Approval requires a valid AI review of the exact current draft revision. */
export function hasCurrentAiReview(task: {
  plan_revision: string;
  ai_review_revision: string | null;
  ai_review: unknown;
}): boolean {
  return task.ai_review_revision === task.plan_revision && getCampaignReview(task.ai_review) !== null;
}
