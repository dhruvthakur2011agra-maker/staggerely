import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { Radio, Timer, LoaderCircle } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { countdown, reportedDelivered, type DeliveryRun } from "@/lib/delivery";
import { refreshTaskTelemetry } from "@/lib/integrations.functions";
import { supabase } from "@/integrations/supabase/client";
import { fmtNum } from "@/lib/format";
import { Button } from "@/components/ui/button";
export function DeliveryCockpit({
  taskId,
  runs,
  startAt,
  duration,
  initialViews,
  source,
  paused,
}: {
  taskId: string;
  runs: DeliveryRun[];
  startAt: string;
  duration: number;
  initialViews: number | null;
  source: string | null;
  paused: boolean;
}) {
  const now = useNow(1000);
  const start = Date.parse(startAt);
  const end = Math.max(start + duration * 60000, ...runs.map((r) => Date.parse(r.planned_at)));
  const next = runs
    .filter((r) => r.status === "pending")
    .toSorted((a, b) => Date.parse(a.planned_at) - Date.parse(b.planned_at))[0];
  const delivered = runs.reduce((sum, r) => sum + reportedDelivered(r), 0);
  const times = [
    ...new Set([
      start,
      end,
      ...runs.map((r) => Date.parse(r.planned_at)),
      ...runs
        .filter((r) => reportedDelivered(r) > 0)
        .map((r) => Date.parse(r.status_checked_at ?? r.sent_at ?? r.planned_at)),
    ]),
  ].toSorted((a, b) => a - b);
  const points = times.map((t) => ({
    time: t,
    planned: runs.filter((r) => Date.parse(r.planned_at) <= t).reduce((s, r) => s + r.quantity, 0),
    actual:
      t > now
        ? null
        : runs
            .filter((r) => Date.parse(r.status_checked_at ?? r.sent_at ?? r.planned_at) <= t)
            .reduce((s, r) => s + reportedDelivered(r), 0),
  }));
  const telemetry = useQuery({
    queryKey: ["task-telemetry", taskId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("task_telemetry")
        .select("views,observed_at")
        .eq("task_id", taskId)
        .order("observed_at", { ascending: false })
        .limit(1);
      if (error) throw new Error("Telemetry unavailable");
      return data;
    },
  });
  const refunds = useQuery({
    queryKey: ["task-refunds", taskId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("amount")
        .eq("task_id", taskId)
        .eq("kind", "refund")
        .limit(5000);
      if (error) throw new Error("Refund history unavailable");
      return data.reduce((s, r) => s + r.amount, 0);
    },
    refetchInterval: 15000,
  });
  const [trackingStarted, setTrackingStarted] = useState<number | null>(null);
  const refresh = useServerFn(refreshTaskTelemetry);
  const update = useMutation({
    mutationFn: () => refresh({ data: { taskId } }),
    onSuccess: (result) => {
      if (result.status !== "pending") setTrackingStarted(null);
      void telemetry.refetch();
    },
    onError: () => setTrackingStarted(null),
  });
  const tracking = trackingStarted !== null && now - trackingStarted < 180000;
  const { mutate: poll, isPending: checking, data: trackingResult } = update;
  useEffect(() => {
    if (!tracking || checking || trackingResult?.status !== "pending") return;
    const timer = setTimeout(() => poll(), 3000);
    return () => clearTimeout(timer);
  }, [tracking, checking, trackingResult, poll]);
  const current = telemetry.data?.[0];
  return (
    <section
      aria-label="Live delivery cockpit"
      className="glass-surface rounded-3xl border p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
            <Radio className="size-4" /> Live delivery cockpit
          </p>
          <h2 className="mt-2 text-xl font-semibold">Planned vs reported fulfillment</h2>
        </div>
        <span className="rounded-full border bg-muted px-3 py-1 text-xs">
          {source === "apify" ? "Apify baseline verified" : "Provider status telemetry"}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-xs">
        <span className="rounded-full bg-muted px-3 py-2">
          {fmtNum(delivered)} views reported fulfilled
        </span>
        {initialViews !== null && (
          <span className="rounded-full bg-muted px-3 py-2">
            Locked start: {fmtNum(initialViews)} views
          </span>
        )}
        {(refunds.data ?? 0) > 0 && (
          <span className="rounded-full bg-success/10 px-3 py-2 text-success">
            ₹{refunds.data?.toFixed(2)} refunded to wallet
          </span>
        )}
      </div>
      <div className="mt-5 h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis
              dataKey="time"
              type="number"
              domain={[start, end]}
              tickFormatter={(t) => `${Math.round((Number(t) - start) / 60000)}m`}
              tick={{ fontSize: 10 }}
            />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip labelFormatter={(t) => new Date(Number(t)).toLocaleTimeString()} />
            <Line
              dataKey="planned"
              name="Planned views"
              stroke="var(--delivery-planned)"
              type="stepAfter"
              strokeWidth={2}
              dot={false}
            />
            <Line
              dataKey="actual"
              name="Provider-reported fulfilled"
              stroke="var(--delivery-actual)"
              type="stepAfter"
              strokeWidth={2}
              dot={false}
            />
            {now >= start && now <= end && (
              <ReferenceLine x={now} stroke="var(--foreground)" strokeDasharray="4 4" label="Now" />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-xs">
        <span style={{ color: "var(--delivery-planned)" }}>● Planned target</span>
        <span style={{ color: "var(--delivery-actual)" }}>● Reported fulfillment</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Submitted batches are not proof of delivery. The green curve uses completed or partial
        provider status observations; their exact completion time is not known.
      </p>
      <div className="mt-5 flex items-center gap-2 rounded-2xl bg-muted p-3 text-sm">
        <Timer className="size-4 text-primary" />
        {paused
          ? "Delivery is paused"
          : next
            ? `Next batch: ${fmtNum(next.quantity)} views ${countdown(now, next.planned_at)}`
            : "No remaining view batches"}
      </div>
      {source === "apify" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={update.isPending || tracking}
            onClick={() => { setTrackingStarted(Date.now()); update.mutate(); }}
          >
            {(update.isPending || tracking) && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />}{update.isPending || tracking ? "Syncing live views…" : "Sync live reel views"}
          </Button>
          <p role="status" className="text-xs text-muted-foreground">
            {tracking ? `Apify is processing · ${Math.max(0, Math.floor((now - (trackingStarted ?? now)) / 1000))}s. Delivery continues.` : trackingStarted !== null ? "Sync took too long. Retry later; delivery continues." : update.isError
              ? update.error.message
              : (update.data?.message ??
                (current?.views !== null && current?.views !== undefined
                  ? `Observed reel views: ${fmtNum(current.views)} · ${new Date(current.observed_at).toLocaleTimeString()} (includes organic activity)`
                  : "Optional reel observations use your Apify quota."))}
          </p>
        </div>
      )}
    </section>
  );
}
