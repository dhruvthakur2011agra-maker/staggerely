import { TaskSchedule } from "@/components/app/TaskSchedule";
import { useAdmin } from "@/hooks/use-admin";
import { curveLabel, layersOf, metricOf } from "@/lib/curves";
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Play,
  Pause,
  XCircle,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
} from "lucide-react";
import { DeliveryCockpit } from "@/components/app/DeliveryCockpit";
import { getDeliveryLogs } from "@/lib/delivery.functions";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { MetricSmallMultiples, PerHourSpark } from "@/components/app/Charts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useTask, useSettings, qk } from "@/hooks/use-data";
import {
  approveTask,
  regeneratePlan,
  reviewDraftPlan,
  saveRunEdits,
  setTaskState,
  resolveRun,
} from "@/lib/tasks.functions";
import { getCampaignReview, hasCurrentAiReview } from "@/lib/campaign-review";
import { METRICS, scheduleScore } from "@/lib/curves";
import { ago, errMsg, fmtDuration, fmtNum, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tasks/$taskId")({
  head: () => ({
    meta: [
      { title: "Live delivery — Staggerly" },
      {
        name: "description",
        content: "Track planned batches, reported fulfillment, live countdowns and wallet refunds.",
      },
      { property: "og:title", content: "Task — Staggerly" },
      {
        property: "og:description",
        content: "Track planned batches, reported fulfillment, live countdowns and wallet refunds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TaskPage,
});

function TaskPage() {
  const { taskId } = Route.useParams();
  const { data: isAdmin } = useAdmin();
  const { data, isLoading } = useTask(taskId);
  const { data: settings } = useSettings();
  const tz = settings?.timezone ?? "UTC";
  const qc = useQueryClient();
  const [edits, setEdits] = useState<Record<string, { quantity: number; plannedAt: string }>>({});
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.task(taskId) });
    void qc.invalidateQueries({ queryKey: qk.tasks });
    void qc.invalidateQueries({ queryKey: ["wallet"] });
    void qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
  };
  const approve = useServerFn(approveTask),
    regen = useServerFn(regeneratePlan),
    reviewDraft = useServerFn(reviewDraftPlan),
    save = useServerFn(saveRunEdits),
    setState = useServerFn(setTaskState),
    resolve = useServerFn(resolveRun);
  const approveM = useMutation({
    mutationFn: () => approve({ data: { taskId } }),
    onSuccess: () => {
      refresh();
      toast.success("Approved — the scheduler takes it from here");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const regenM = useMutation({
    mutationFn: (useAi: boolean) => regen({ data: { taskId, useAi } }),
    onSuccess: (r) => {
      setEdits({});
      refresh();
      r.warnings.forEach((w) => toast.warning(w));
      if (!r.review)
        toast.warning("Draft updated, but its AI review is unavailable. Retry it before approval.");
      else
        toast.success(
          r.source === "ai" ? "New AI draft and review ready" : "New draft and AI review ready",
        );
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const reviewM = useMutation({
    mutationFn: () => reviewDraft({ data: { taskId } }),
    onSuccess: ({ review }) => {
      refresh();
      if (review.flags.length) toast.warning(review.summary);
      else toast.success("AI review complete — no concerns flagged");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const saveM = useMutation({
    mutationFn: () =>
      save({
        data: {
          taskId,
          edits: Object.entries(edits).map(([id, v]) => ({
            id,
            quantity: v.quantity,
            plannedAt: new Date(v.plannedAt).toISOString(),
          })),
        },
      }),
    onSuccess: ({ review }) => {
      setEdits({});
      refresh();
      if (!review)
        toast.warning("Edits saved, but the AI review is unavailable. Retry it before approval.");
      else toast.success("Edits saved and AI review updated");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const stateM = useMutation({
    mutationFn: (action: "pause" | "resume" | "cancel") => setState({ data: { taskId, action } }),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e)),
  });
  const resolveM = useMutation({
    mutationFn: (v: { runId: string; action: "mark_sent" | "retry" | "skip" }) =>
      resolve({ data: v }),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e)),
  });
  const getLogs = useServerFn(getDeliveryLogs);
  const { data: log = [] } = useQuery({
    queryKey: ["task-log", taskId],
    queryFn: () => getLogs({ data: { taskId } }),
    refetchInterval: 15000,
  });

  const view = useMemo(() => {
    if (!data) return null;
    const metricById = new Map(data.metrics.map((m) => [m.id, m]));
    const runs = data.runs.map((r) => {
      const e = edits[r.id];
      return {
        ...r,
        metric: metricOf(metricById.get(r.metric_id)?.metric),
        quantity: e?.quantity ?? r.quantity,
        plannedMs: e ? new Date(e.plannedAt).getTime() : Date.parse(r.planned_at),
      };
    });
    const startMs = Date.parse(data.task.start_at),
      endMs = startMs + data.task.duration_minutes * 60000;
    const charts = data.metrics.map((m) => ({
      metric: metricOf(m.metric),
      total: m.total,
      runs: runs
        .filter((r) => r.metric_id === m.id && r.status !== "cancelled" && r.status !== "skipped")
        .map((r) => ({ plannedMs: r.plannedMs, quantity: r.quantity, sent: r.status === "sent" })),
    }));
    const sums = data.metrics.map((m) => ({
      m,
      sum: runs.filter((r) => r.metric_id === m.id).reduce((a, r) => a + r.quantity, 0),
    }));
    const viewsMetric = data.metrics.find((m) => m.metric === "views");
    const scoreRuns = runs.filter((r) => !viewsMetric || r.metric_id === viewsMetric.id);
    const score = scheduleScore(
      scoreRuns,
      tz,
      settings?.quiet_start ?? 1,
      settings?.quiet_end ?? 6,
    );
    return {
      runs,
      startMs,
      endMs,
      charts,
      sums,
      score,
      viewsRuns: viewsMetric ? runs.filter((r) => r.metric_id === viewsMetric.id) : [],
    };
  }, [data, edits, tz, settings]);

  if (isLoading)
    return (
      <div className="grid gap-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64" />
      </div>
    );
  if (!data || !view)
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Task not found</h1>
        <Link to="/tasks" className="text-primary">
          Back to tasks
        </Link>
      </div>
    );
  const { task, metrics } = data;
  const draft = task.status === "draft";
  const aiReview = getCampaignReview(task.ai_review);
  const reviewCurrent = hasCurrentAiReview(task);
  const sent = view.runs.filter((r) => r.status === "sent").length;
  const attention = view.runs.filter((r) => r.status === "unknown" || r.status === "failed");
  const mismatch = view.sums.filter((s) => s.sum !== s.m.total);

  return (
    <>
      <PageHeader
        title={task.name}
        actions={
          <>
            {draft && (
              <>
                <Button
                  variant="outline"
                  disabled={regenM.isPending || reviewM.isPending}
                  onClick={() => regenM.mutate(true)}
                >
                  <RotateCcw className={regenM.isPending ? "animate-spin" : ""} />{" "}
                  {regenM.isPending ? "Re-planning & reviewing…" : "Regenerate"}
                </Button>
                {Object.keys(edits).length > 0 && (
                  <Button
                    variant="outline"
                    disabled={saveM.isPending || reviewM.isPending}
                    onClick={() => saveM.mutate()}
                  >
                    {saveM.isPending ? "Saving & reviewing…" : "Save edits"}
                  </Button>
                )}
                <Button
                  disabled={
                    approveM.isPending ||
                    reviewM.isPending ||
                    !reviewCurrent ||
                    mismatch.length > 0 ||
                    Object.keys(edits).length > 0
                  }
                  onClick={() => approveM.mutate()}
                >
                  <CheckCircle2 /> Approve & start
                </Button>
              </>
            )}
            {task.status === "running" && (
              <Button variant="outline" onClick={() => stateM.mutate("pause")}>
                <Pause /> Pause
              </Button>
            )}
            {task.status === "paused" && (
              <Button
                disabled={attention.some((r) => r.status === "unknown")}
                onClick={() => stateM.mutate("resume")}
              >
                <Play /> Resume
              </Button>
            )}
            {!["completed", "cancelled"].includes(task.status) && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" className="text-destructive">
                    <XCircle /> Cancel
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel this task?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Runs that haven't been sent are dropped, and any wallet payment for them is
                      refunded. Runs already sent are not affected.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep task</AlertDialogCancel>
                    <AlertDialogAction onClick={() => stateM.mutate("cancel")}>
                      Cancel task
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </>
        }
      >
        <StatusBadge status={task.status} />
      </PageHeader>
      <div className="grid gap-6 p-5 sm:p-8">
        {draft && (
          <div className="flex gap-3 rounded-2xl border border-primary/30 bg-accent/50 p-4 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold">
                Review the {task.plan_source === "ai" ? "AI" : "rule-based"} draft — nothing is sent
                until you approve.
              </p>
              {task.plan_note && <p className="mt-1 text-muted-foreground">{task.plan_note}</p>}
              <p className="mt-1 text-muted-foreground">
                Edit any batch size or time below. After approval the schedule is locked and sent
                exactly as shown.
              </p>
            </div>
          </div>
        )}
        {draft && reviewCurrent && aiReview && (
          <section
            aria-label="AI plan review"
            className={cn(
              "rounded-2xl border p-5",
              aiReview.flags.length
                ? "border-warning bg-warning/10"
                : "border-success/40 bg-success/10",
            )}
          >
            <div className="flex items-start gap-3">
              {aiReview.flags.length ? (
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              )}
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 font-bold">
                  <Sparkles className="size-4 text-primary" /> AI plan review
                </h2>
                <p className="mt-1 text-sm font-medium">{aiReview.summary}</p>
                {aiReview.flags.length > 0 && (
                  <ul className="mt-3 grid gap-2">
                    {aiReview.flags.map((flag, index) => (
                      <li key={`${flag.kind}-${index}`} className="flex gap-2 text-sm">
                        <span className="mt-0.5 rounded-full bg-warning/20 px-2 py-0.5 text-xs font-semibold capitalize">
                          {flag.kind}
                        </span>
                        <span>{flag.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  Advisory only: this checks plan plausibility, not user authenticity or platform
                  compliance.
                </p>
              </div>
            </div>
          </section>
        )}
        {draft && !reviewCurrent && (
          <section
            aria-label="AI review required"
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning bg-warning/10 p-4 text-sm"
          >
            <AlertTriangle className="size-5 shrink-0 text-warning" />
            <div className="mr-auto">
              <p className="font-semibold">AI review needed before approval</p>
              <p className="mt-1 text-muted-foreground">
                Review this exact draft to check its quantities and timing. Nothing has been sent.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={reviewM.isPending || regenM.isPending || saveM.isPending}
              onClick={() => reviewM.mutate()}
            >
              <Sparkles className={reviewM.isPending ? "animate-pulse" : ""} />
              {reviewM.isPending ? "Reviewing…" : "Run AI review"}
            </Button>
          </section>
        )}
        {task.status === "paused" && (
          <div className="flex gap-3 rounded-2xl border border-warning bg-warning/15 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0" />
            <div>
              <p className="font-semibold">Paused</p>
              <p>{task.pause_reason}</p>
              {attention.length > 0 && (
                <p className="mt-1">
                  Resolve the highlighted runs below, then resume. Remaining runs shift forward to
                  keep their rhythm.
                </p>
              )}
            </div>
          </div>
        )}
        {mismatch.length > 0 && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            {mismatch.map((s) => (
              <p key={s.m.id}>
                {METRICS[metricOf(s.m.metric)].label}: runs add up to {fmtNum(s.sum)}, total is{" "}
                {fmtNum(s.m.total)} ({s.sum > s.m.total ? "+" : ""}
                {fmtNum(s.sum - s.m.total)})
              </p>
            ))}
          </div>
        )}

        {!draft && (
          <DeliveryCockpit
            taskId={taskId}
            runs={view.viewsRuns}
            startAt={task.start_at}
            duration={task.duration_minutes}
            initialViews={task.initial_views}
            source={task.telemetry_source}
            paused={task.status === "paused"}
          />
        )}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              [
                "Link",
                <a
                  key="l"
                  href={task.link}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate text-primary"
                >
                  {task.link}
                </a>,
              ],
              [
                "Window",
                <span key="w" className="num">
                  {fmtTime(task.start_at, tz)} → {fmtTime(view.endMs, tz)}{" "}
                  <span className="text-muted-foreground">
                    ({fmtDuration(task.duration_minutes)})
                  </span>
                </span>,
              ],
              [
                "Curve",
                <span key="c">
                  {curveLabel(task.curve) ?? task.curve}
                  {layersOf(task.layers).length
                    ? ` + ${layersOf(task.layers)
                        .map((l) => l.replace("_", " "))
                        .join(", ")}`
                    : ""}
                </span>,
              ],
              [
                "Progress",
                <span key="p" className="num">
                  {sent} / {view.runs.filter((r) => r.status !== "cancelled").length} runs submitted
                </span>,
              ],
            ] satisfies [string, ReactNode][]
          ).map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-2xl border bg-card p-4">
              <p className="text-xs font-semibold text-muted-foreground">{k}</p>
              <div className="mt-1 truncate text-sm">{v}</div>
            </div>
          ))}
        </section>

        <section className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4">
          <div className="rounded-2xl border bg-card p-4">
            <p className="text-sm font-semibold">Views per hour</p>
            {view.viewsRuns.length ? (
              <PerHourSpark
                runs={view.viewsRuns}
                startMs={view.startMs}
                endMs={view.endMs}
                tz={tz}
              />
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">No views metric in this task.</p>
            )}
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <p className="text-sm font-semibold">Schedule score</p>
            <p
              className={cn(
                "num mt-1 text-4xl font-bold",
                view.score.score >= 80
                  ? "text-success"
                  : view.score.score >= 60
                    ? "text-warning"
                    : "text-destructive",
              )}
            >
              {view.score.score}
              <span className="text-base text-muted-foreground">/100</span>
            </p>
            <ul className="mt-2 text-xs text-muted-foreground">
              {view.score.issues.length ? (
                view.score.issues.map((i) => <li key={i}>• {i}</li>)
              ) : (
                <li>Irregular gaps, varied batch sizes, little night activity.</li>
              )}
            </ul>
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              Rates only the shape of this schedule. It is not proof of real users and does not
              predict platform detection.
            </p>
          </div>
        </section>

        <MetricSmallMultiples
          metrics={view.charts}
          startMs={view.startMs}
          endMs={view.endMs}
          tz={tz}
        />

        <TaskSchedule
          runs={view.runs}
          metrics={metrics}
          edits={edits}
          setEdits={setEdits}
          draft={draft}
          timezone={tz}
          isAdmin={isAdmin ?? false}
          onResolve={(v) => resolveM.mutate(v)}
        />

        <section className="rounded-2xl border bg-card">
          <h2 className="border-b p-4 font-bold">Run log</h2>
          {log.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Nothing yet. Each send, retry and pause is recorded here with planned vs actual time.
            </p>
          ) : (
            <ul className="max-h-80 overflow-auto text-sm">
              {log.map((l) => (
                <li key={l.id} className="flex gap-4 border-b px-4 py-2 last:border-0">
                  <span className="num w-32 shrink-0 text-xs text-muted-foreground">
                    {fmtTime(l.created_at, tz)}
                  </span>
                  <span
                    className={cn(
                      l.level === "error" && "text-destructive",
                      l.level === "warning" && "text-warning",
                    )}
                  >
                    {l.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-xs text-muted-foreground">
          Created {ago(task.created_at)}
          {task.approved_at ? ` · approved ${ago(task.approved_at)}` : ""}
        </p>
      </div>
    </>
  );
}
