import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "./StatusBadge";
import { METRICS, metricOf, type MetricId } from "@/lib/curves";
import { cn } from "@/lib/utils";
import { fmtNum, fmtTime } from "@/lib/format";
import type { getTaskDelivery } from "@/lib/delivery.functions";
type Delivery = NonNullable<Awaited<ReturnType<typeof getTaskDelivery>>>;
type Edit = Record<string, { quantity: number; plannedAt: string }>;
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function TaskSchedule({
  runs,
  metrics,
  edits,
  setEdits,
  draft,
  timezone,
  isAdmin,
  onResolve,
}: {
  runs: (Delivery["runs"][number] & { metric: MetricId; plannedMs: number })[];
  metrics: Delivery["metrics"];
  edits: Edit;
  setEdits: (v: Edit) => void;
  draft: boolean;
  timezone: string;
  isAdmin: boolean;
  onResolve: (v: { runId: string; action: "mark_sent" | "retry" | "skip" }) => void;
}) {
  const [filter, setFilter] = useState<"all" | MetricId>("all");
  const shown = runs.filter((r) => filter === "all" || r.metric === filter);
  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b p-4">
        <h2 className="mr-auto font-bold">Schedule</h2>
        {(["all", ...metrics.map((m) => metricOf(m.metric))] satisfies ("all" | MetricId)[]).map(
          (m) => (
            <button
              key={m}
              onClick={() => setFilter(m)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium",
                filter === m ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              {m !== "all" && (
                <span className="size-2 rounded-full" style={{ background: METRICS[m].color }} />
              )}
              {m === "all" ? "All" : METRICS[m].label}
            </button>
          ),
        )}
      </div>
      <div className="max-h-[560px] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">#</th>
              <th className="font-medium">Metric</th>
              <th className="font-medium">Planned</th>
              <th className="font-medium">Qty</th>
              <th className="font-medium">Status</th>
              <th className="font-medium">Sent at</th>
              <th className="font-medium">Delay</th>
              <th className="font-medium">Order</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const m = metrics.find((x) => x.id === r.metric_id);
              const delay = r.sent_at
                ? Math.round((Date.parse(r.sent_at) - Date.parse(r.planned_at)) / 1000)
                : null;
              const bad = m && (r.quantity < m.min_qty || r.quantity > m.max_qty);
              return (
                <tr
                  key={r.id}
                  className={cn(
                    "border-b last:border-0",
                    (r.status === "unknown" || r.status === "failed") && "bg-warning/10",
                  )}
                >
                  <td className="num px-4 py-2 text-muted-foreground">{r.seq}</td>
                  <td>
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: METRICS[r.metric].color }}
                      />
                      {METRICS[r.metric].label}
                    </span>
                  </td>
                  <td className="num">
                    {draft ? (
                      <Input
                        type="datetime-local"
                        aria-label={`Run ${r.seq} time`}
                        className="h-8 w-48"
                        value={edits[r.id]?.plannedAt ?? toLocalInput(r.planned_at)}
                        onChange={(e) =>
                          setEdits({
                            ...edits,
                            [r.id]: {
                              quantity: edits[r.id]?.quantity ?? r.quantity,
                              plannedAt: e.target.value,
                            },
                          })
                        }
                      />
                    ) : (
                      fmtTime(r.planned_at, timezone)
                    )}
                  </td>
                  <td className="num">
                    {draft ? (
                      <Input
                        type="number"
                        aria-label={`Run ${r.seq} quantity`}
                        className={cn("h-8 w-24", bad && "border-destructive")}
                        value={r.quantity}
                        min={m?.min_qty}
                        max={m?.max_qty}
                        onChange={(e) =>
                          setEdits({
                            ...edits,
                            [r.id]: {
                              quantity: Number(e.target.value) || 0,
                              plannedAt: edits[r.id]?.plannedAt ?? toLocalInput(r.planned_at),
                            },
                          })
                        }
                      />
                    ) : (
                      fmtNum(r.quantity)
                    )}
                  </td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="num text-muted-foreground">
                    {r.sent_at ? fmtTime(r.sent_at, timezone) : "—"}
                  </td>
                  <td className="num text-muted-foreground">
                    {delay !== null ? `${delay >= 0 ? "+" : ""}${delay}s` : "—"}
                  </td>
                  <td className="num text-xs text-muted-foreground">
                    {r.panel_order_id ??
                      (r.error ? (
                        <span className="text-destructive" title={r.error}>
                          {r.error.slice(0, 40)}
                        </span>
                      ) : (
                        "—"
                      ))}
                    {r.order_status && (
                      <span className="block">
                        {r.order_status}
                        {r.order_remains ? ` · ${r.order_remains} left` : ""}
                      </span>
                    )}
                  </td>
                  <td className="pr-4 text-right">
                    {isAdmin && (r.status === "unknown" || r.status === "failed") && (
                      <span className="flex justify-end gap-1">
                        {r.status === "unknown" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onResolve({ runId: r.id, action: "mark_sent" })}
                          >
                            It went through
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onResolve({ runId: r.id, action: "retry" })}
                        >
                          Retry
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onResolve({ runId: r.id, action: "skip" })}
                        >
                          Skip
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {draft && (
        <p className="border-t p-3 text-xs text-muted-foreground">
          Limits:{" "}
          {metrics
            .map((m) => `${METRICS[metricOf(m.metric)].label} ${m.min_qty}–${fmtNum(m.max_qty)}`)
            .join(" · ")}
          . Runs go out at the start of their planned minute.
        </p>
      )}
    </section>
  );
}
