import { cn } from "@/lib/utils";
const MAP: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  running: "bg-live/25 text-foreground",
  paused: "bg-warning/20 text-foreground",
  completed: "bg-success/15 text-success",
  cancelled: "bg-muted text-muted-foreground line-through",
  pending: "bg-muted text-muted-foreground",
  sending: "bg-accent text-accent-foreground",
  sent: "bg-success/15 text-success",
  failed: "bg-destructive/15 text-destructive",
  unknown: "bg-warning/25 text-foreground",
  skipped: "bg-muted text-muted-foreground",
  ok: "bg-success/15 text-success",
  error: "bg-destructive/15 text-destructive",
  untested: "bg-muted text-muted-foreground",
};
const LABEL: Record<string, string> = { unknown: "needs check", ok: "connected" };
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize", MAP[status] ?? "bg-muted", className)}>
      {status === "running" && <span className="live-dot size-1.5 rounded-full bg-success" />}
      {LABEL[status] ?? status}
    </span>
  );
}
