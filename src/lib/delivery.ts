export type DeliveryRun = {
  quantity: number;
  status: string;
  order_status: string | null;
  order_remains: number | null;
  planned_at: string;
  sent_at: string | null;
  status_checked_at: string | null;
};
export function reportedDelivered(run: DeliveryRun) {
  if (run.status !== "sent") return 0;
  if (/^completed$/i.test(run.order_status ?? "")) return run.quantity;
  if (/^partial$/i.test(run.order_status ?? "") && run.order_remains !== null)
    return Math.max(0, run.quantity - Math.min(run.quantity, Math.max(0, run.order_remains)));
  return 0;
}
export function countdown(now: number, planned: string) {
  const seconds = Math.max(0, Math.ceil((Date.parse(planned) - now) / 1000));
  return seconds === 0
    ? "due — awaiting dispatch"
    : `${String(Math.floor(seconds / 60)).padStart(2, "0")}m ${String(seconds % 60).padStart(2, "0")}s`;
}

export function providerRemains(raw: unknown): number | null {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}
