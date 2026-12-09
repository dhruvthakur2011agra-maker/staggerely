import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  CURVE_IDS,
  METRIC_IDS,
  planMetric,
  scheduleScore,
  feasibility,
  type CurveId,
  type LayerId,
} from "./curves";
import { hasCurrentAiReview } from "./campaign-review";
import { curveOf, layersOf } from "./curves";

const metricInput = z.object({
  metric: z.enum(METRIC_IDS),
  panelId: z.string().uuid(),
  serviceId: z.string().trim().min(1).max(40),
  total: z.number().int().min(1).max(100_000_000),
  runs: z.number().int().min(1).max(2000),
  qtyVar: z.number().int().min(0).max(80),
  gapVar: z.number().int().min(0).max(80),
  lagMin: z.number().int().min(0).max(100000),
});
const draftInput = z.object({
  name: z.string().trim().min(1).max(80),
  link: z.string().trim().url().max(500),
  startAt: z.string().datetime(),
  durationMin: z
    .number()
    .int()
    .min(10)
    .max(60 * 24 * 60),
  curve: z.enum(CURVE_IDS),
  layers: z.array(z.enum(["prime_time", "weekend_boost"])).max(2),
  metrics: z.array(metricInput).min(1).max(5),
});

type Admin = typeof import("@/integrations/supabase/client.server").supabaseAdmin;

async function settingsFor(admin: Admin, userId: string) {
  const { data } = await admin
    .from("user_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? { timezone: "UTC", quiet_start: 1, quiet_end: 6, max_retries: 2 };
}

async function buildRuns(
  admin: Admin,
  userId: string,
  taskId: string,
  opts: { curve: CurveId; layers: LayerId[]; startMs: number; durationMin: number },
  useAi: boolean,
) {
  const { data: metrics } = await admin.from("task_metrics").select("*").eq("task_id", taskId);
  if (!metrics?.length) throw new Error("Task has no metrics");
  const s = await settingsFor(admin, userId);
  const { draftShape } = await import("./ai-planner.server");
  const ai = useAi
    ? await draftShape(
        opts.curve,
        opts.layers,
        opts.durationMin,
        metrics.map((m) => ({ metric: m.metric, total: m.total, runs: m.runs_requested })),
      )
    : null;
  const seedBase = Math.floor(Math.random() * 1e9);
  const warnings: string[] = [];
  const rows: {
    task_id: string;
    metric_id: string;
    user_id: string;
    seq: number;
    planned_at: string;
    quantity: number;
  }[] = [];
  const all: { plannedMs: number; quantity: number }[] = [];
  metrics.forEach((m, i) => {
    const plan = planMetric({
      total: m.total,
      runs: m.runs_requested,
      min: m.min_qty,
      max: m.max_qty,
      startMs: opts.startMs,
      durationMin: opts.durationMin,
      lagMin: m.lag_minutes,
      curve: opts.curve,
      layers: opts.layers,
      ...(ai ? { shape: ai.shape } : {}),
      qtyVar: m.qty_variance,
      gapVar: m.gap_variance,
      seed: seedBase + i * 7919,
      timezone: s.timezone,
      quietStart: s.quiet_start,
      quietEnd: s.quiet_end,
    });
    if (plan.warning) warnings.push(`${m.metric}: ${plan.warning}`);
    for (const r of plan.runs) {
      rows.push({
        task_id: taskId,
        metric_id: m.id,
        user_id: userId,
        seq: r.seq,
        planned_at: new Date(r.plannedMs).toISOString(),
        quantity: r.quantity,
      });
      all.push(r);
    }
  });
  await admin.from("runs").delete().eq("task_id", taskId);
  const { error } = await admin.from("runs").insert(rows);
  if (error) throw new Error(error.message);
  const views = metrics.find((m) => m.metric === "views");
  const scored = views
    ? rows
        .filter((r) => r.metric_id === views.id)
        .map((r) => ({ plannedMs: Date.parse(r.planned_at), quantity: r.quantity }))
    : all;
  const score = scheduleScore(scored, s.timezone, s.quiet_start, s.quiet_end);
  const { error: taskError } = await admin
    .from("tasks")
    .update({
      plan_source: ai ? "ai" : "rules",
      plan_note: ai?.note ?? "Rule-based pacing from the selected curve (AI planner unavailable).",
      naturalness: score.score,
      plan_revision: crypto.randomUUID(),
      ai_review: null,
      ai_review_revision: null,
      ai_reviewed_at: null,
    })
    .eq("id", taskId);
  if (taskError) throw new Error(taskError.message);
  const { reviewStoredPlan } = await import("./ai-review.server");
  const review = await reviewStoredPlan(admin, taskId);
  return { warnings, source: ai ? "ai" : "rules", review };
}

export const createDraftTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => draftInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || isAdmin !== true)
      throw new Error("Use the customer service catalog to start an order");
    const startMs = Math.max(Date.parse(data.startAt), Date.now() + 60000);
    const metricRows = [];
    for (const m of data.metrics) {
      const { data: svc } = await context.supabase
        .from("panel_services")
        .select("name, min_qty, max_qty")
        .eq("panel_id", m.panelId)
        .eq("service_id", m.serviceId)
        .maybeSingle();
      if (!svc)
        throw new Error(
          `Service ${m.serviceId} was not found on that panel. Sync the panel and try again.`,
        );
      const f = feasibility(m.total, m.runs, svc.min_qty, svc.max_qty);
      if (!f.ok) throw new Error(`${m.metric}: ${f.reason}`);
      if (m.lagMin >= data.durationMin)
        throw new Error(`${m.metric}: lag must be shorter than the delivery duration`);
      metricRows.push({
        metric: m.metric,
        panel_id: m.panelId,
        service_id: m.serviceId,
        service_name: svc.name,
        min_qty: svc.min_qty,
        max_qty: svc.max_qty,
        total: m.total,
        runs_requested: m.runs,
        qty_variance: m.qtyVar,
        gap_variance: m.gapVar,
        lag_minutes: m.lagMin,
      });
    }
    const { data: task, error } = await admin
      .from("tasks")
      .insert({
        user_id: context.userId,
        name: data.name,
        link: data.link,
        curve: data.curve,
        layers: data.layers,
        start_at: new Date(startMs).toISOString(),
        duration_minutes: data.durationMin,
        status: "draft",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await admin
      .from("task_metrics")
      .insert(metricRows.map((r) => ({ ...r, task_id: task.id, user_id: context.userId })));
    const res = await buildRuns(
      admin,
      context.userId,
      task.id,
      { curve: data.curve, layers: data.layers, startMs, durationMin: data.durationMin },
      true,
    );
    await admin.from("activity_log").insert({
      user_id: context.userId,
      task_id: task.id,
      kind: "plan",
      message: `Draft plan created for “${data.name}” (${res.source === "ai" ? "AI planner" : "rule-based"})`,
    });
    return { id: task.id, warnings: res.warnings, review: res.review };
  });

async function ownedTask(supabase: { from: Admin["from"] }, taskId: string) {
  const { data } = await supabase.from("tasks").select("*").eq("id", taskId).maybeSingle();
  if (!data) throw new Error("Task not found");
  return data;
}

export const regeneratePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ taskId: z.string().uuid(), useAi: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const t = await ownedTask(context.supabase, data.taskId);
    if (t.status !== "draft") throw new Error("Only draft plans can be regenerated");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const startMs = Math.max(Date.parse(t.start_at), Date.now() + 60000);
    if (startMs !== Date.parse(t.start_at))
      await admin
        .from("tasks")
        .update({ start_at: new Date(startMs).toISOString() })
        .eq("id", t.id);
    return buildRuns(
      admin,
      context.userId,
      t.id,
      {
        curve: curveOf(t.curve),
        layers: layersOf(t.layers),
        startMs,
        durationMin: t.duration_minutes,
      },
      data.useAi,
    );
  });

export const saveRunEdits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        taskId: z.string().uuid(),
        edits: z
          .array(
            z.object({
              id: z.string().uuid(),
              quantity: z.number().int().min(1),
              plannedAt: z.string().datetime(),
            }),
          )
          .max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const t = await ownedTask(context.supabase, data.taskId);
    if (t.status !== "draft") throw new Error("Approved schedules are locked");
    const { data: runs } = await context.supabase
      .from("runs")
      .select("id, metric_id")
      .eq("task_id", t.id);
    const { data: metrics } = await context.supabase
      .from("task_metrics")
      .select("id, min_qty, max_qty, metric")
      .eq("task_id", t.id);
    const byRun = new Map((runs ?? []).map((r) => [r.id, r.metric_id]));
    const byMetric = new Map((metrics ?? []).map((m) => [m.id, m]));
    const startMs = Date.parse(t.start_at),
      endMs = startMs + t.duration_minutes * 60000;
    for (const e of data.edits) {
      const m = byMetric.get(byRun.get(e.id) ?? "");
      if (!m) throw new Error("Run does not belong to this task");
      if (e.quantity < m.min_qty || e.quantity > m.max_qty)
        throw new Error(`${m.metric}: each run must be between ${m.min_qty} and ${m.max_qty}`);
      const ms = Date.parse(e.plannedAt);
      if (ms < startMs || ms > endMs)
        throw new Error("Run time must stay inside the delivery window");
    }
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    for (const e of data.edits) {
      const ms = Math.floor(Date.parse(e.plannedAt) / 60000) * 60000;
      await admin
        .from("runs")
        .update({ quantity: e.quantity, planned_at: new Date(ms).toISOString() })
        .eq("id", e.id);
    }
    const { error } = await admin
      .from("tasks")
      .update({
        plan_revision: crypto.randomUUID(),
        ai_review: null,
        ai_review_revision: null,
        ai_reviewed_at: null,
      })
      .eq("id", t.id);
    if (error) throw new Error(error.message);
    const { reviewStoredPlan } = await import("./ai-review.server");
    const review = await reviewStoredPlan(admin, t.id);
    return { ok: true, review };
  });

export const reviewDraftPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ taskId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const t = await ownedTask(context.supabase, data.taskId);
    if (t.status !== "draft") throw new Error("Only draft plans can be reviewed");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { reviewStoredPlan } = await import("./ai-review.server");
    const review = await reviewStoredPlan(admin, t.id);
    if (!review)
      throw new Error(
        "The AI review is unavailable right now. Your draft is unchanged; please try again.",
      );
    return { review };
  });

export const approveTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ taskId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const t = await ownedTask(context.supabase, data.taskId);
    if (t.status !== "draft") throw new Error("Task is not a draft");
    if (!hasCurrentAiReview(t))
      throw new Error(
        "A current AI review is required before approval. Review this draft and try again.",
      );
    const { data: metrics } = await context.supabase
      .from("task_metrics")
      .select("id, metric, total")
      .eq("task_id", t.id);
    const { data: runs } = await context.supabase
      .from("runs")
      .select("metric_id, quantity, planned_at")
      .eq("task_id", t.id);
    for (const m of metrics ?? []) {
      const sum = (runs ?? [])
        .filter((r) => r.metric_id === m.id)
        .reduce((a, r) => a + r.quantity, 0);
      if (sum !== m.total)
        throw new Error(`${m.metric}: runs add up to ${sum}, but the total is ${m.total}`);
    }
    if ((runs ?? []).some((r) => Date.parse(r.planned_at) < Date.now() - 30000))
      throw new Error("Some runs are already in the past. Regenerate the plan to start from now.");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    await admin
      .from("tasks")
      .update({ status: "running", approved_at: new Date().toISOString() })
      .eq("id", t.id);
    await admin.from("activity_log").insert({
      user_id: context.userId,
      task_id: t.id,
      kind: "task",
      message: `“${t.name}” approved — ${runs?.length ?? 0} runs scheduled`,
    });
    return { ok: true };
  });

export const setTaskState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ taskId: z.string().uuid(), action: z.enum(["pause", "resume", "cancel"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const t = await ownedTask(context.supabase, data.taskId);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    if (data.action === "pause") {
      if (t.status !== "running") throw new Error("Only running tasks can be paused");
      await admin
        .from("tasks")
        .update({ status: "paused", pause_reason: "Paused by you" })
        .eq("id", t.id);
    } else if (data.action === "resume") {
      if (t.status !== "paused") throw new Error("Task is not paused");
      const { count } = await admin
        .from("runs")
        .select("id", { count: "exact", head: true })
        .eq("task_id", t.id)
        .eq("status", "unknown");
      if ((count ?? 0) > 0)
        throw new Error("Resolve the runs marked “needs check” before resuming");
      // Keep the remaining schedule's rhythm: shift it forward by however long it sat overdue.
      const { data: next } = await admin
        .from("runs")
        .select("planned_at")
        .eq("task_id", t.id)
        .eq("status", "pending")
        .order("planned_at")
        .limit(1)
        .maybeSingle();
      if (next && Date.parse(next.planned_at) < Date.now() + 60000) {
        const shift = Math.ceil((Date.now() + 60000 - Date.parse(next.planned_at)) / 60000) * 60000;
        const { data: pend } = await admin
          .from("runs")
          .select("id, planned_at")
          .eq("task_id", t.id)
          .eq("status", "pending");
        for (const r of pend ?? [])
          await admin
            .from("runs")
            .update({ planned_at: new Date(Date.parse(r.planned_at) + shift).toISOString() })
            .eq("id", r.id);
      }
      await admin.from("tasks").update({ status: "running", pause_reason: null }).eq("id", t.id);
    } else {
      if (["completed", "cancelled"].includes(t.status)) throw new Error("Task already finished");
      await admin
        .from("runs")
        .update({ status: "cancelled" })
        .eq("task_id", t.id)
        .eq("status", "pending");
      await admin
        .from("tasks")
        .update({ status: "cancelled", completed_at: new Date().toISOString() })
        .eq("id", t.id);
      await admin.rpc("refund_task_unsent", { _task_id: t.id });
    }
    await admin.from("activity_log").insert({
      user_id: context.userId,
      task_id: t.id,
      kind: "task",
      message: `“${t.name}” ${data.action === "pause" ? "paused" : data.action === "resume" ? "resumed" : "cancelled"}`,
    });
    return { ok: true };
  });

export const resolveRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ runId: z.string().uuid(), action: z.enum(["mark_sent", "retry", "skip"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (role.error || role.data !== true) throw new Error("Admin access required");

    const { data: run } = await context.supabase
      .from("runs")
      .select("id,task_id,user_id,status,attempts,seq")
      .eq("id", data.runId)
      .maybeSingle();
    if (!run || !["unknown", "failed"].includes(run.status))
      throw new Error("This run doesn't need attention");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const patch =
      data.action === "mark_sent"
        ? { status: "sent", error: null }
        : data.action === "retry"
          ? {
              status: "pending",
              planned_at: new Date(Math.ceil((Date.now() + 60000) / 60000) * 60000).toISOString(),
              error: null,
            }
          : { status: "skipped" };
    await admin.from("runs").update(patch).eq("id", run.id);
    if (data.action === "skip") await admin.rpc("refund_task_unsent", { _task_id: run.task_id });
    await admin.from("activity_log").insert({
      user_id: context.userId,
      task_id: run.task_id,
      run_id: run.id,
      kind: "run",
      message: `Run #${run.seq} ${data.action === "mark_sent" ? "marked as sent" : data.action === "retry" ? "queued to retry" : "skipped"}`,
    });
    return { ok: true };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        timezone: z.string().min(1).max(64),
        qty_variance: z.number().int().min(0).max(80),
        gap_variance: z.number().int().min(0).max(80),
        quiet_start: z.number().int().min(0).max(23),
        quiet_end: z.number().int().min(0).max(23),
        max_retries: z.number().int().min(0).max(5),
        auto_sync_hours: z.number().int().min(1).max(168),
        default_markup: z.number().min(0).max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: data.timezone }).format();
    } catch {
      throw new Error("Unknown time zone");
    }
    const { error } = await context.supabase
      .from("user_settings")
      .upsert({ user_id: context.userId, ...data });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
