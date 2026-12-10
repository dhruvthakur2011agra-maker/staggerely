export const ORDER_CATEGORIES = ["all", "active", "completed", "queued", "cancelled", "attention"];
export function matchesOrderCategory(task: { status: string; start_at: string; runs?: Array<{ status: string }> }, category: string, now: number) {
  if (category === "active") return task.status === "running" && Date.parse(task.start_at) <= now;
  if (category === "queued") return task.status === "draft" || (task.status === "running" && Date.parse(task.start_at) > now);
  if (category === "completed" || category === "cancelled") return task.status === category;
  if (category === "attention") return task.status === "paused" || !!task.runs?.some((r) => r.status === "failed" || r.status === "unknown");
  return true;
}
