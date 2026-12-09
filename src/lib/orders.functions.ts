import { commentsForRuns, validateCustomComments } from "./custom-comments";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reelLink, reelSnapshotSchema, verifiedBaseline } from "./reel-telemetry";
import { METRIC_IDS, guessMetric } from "./curves";
import { MAX_RUNS, STUDIO_CURVES, orderPrice, patternRisk, rulePlan } from "./order-plan";

const metricEnum = z.enum(METRIC_IDS);
const campaignInput = z.object({
  name: z.string().trim().min(1).max(80),
  link: z.string().trim().url().max(500),
  startAt: z.string().datetime().optional(),
  durationMin: z
    .number()
    .int()
    .min(30)
    .max(60 * 24 * 30),
  curve: z.enum(STUDIO_CURVES),
  timezone: z.string().min(1).max(64),
  metrics: z
    .array(
      z.object({
        metric: metricEnum,
        serviceId: z.string().uuid(),
        comments: z.array(z.string().trim().min(1).max(500)).max(10000).optional(),
        runs: z
          .array(
            z.object({ offsetMin: z.number().int().min(0), quantity: z.number().int().min(1) }),
          )
          .min(1)
          .max(MAX_RUNS),
      }),
    )
    .min(1)
    .max(METRIC_IDS.length),
});

export const placeCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => campaignInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { data: wallet } = await admin
      .from("user_wallets")
      .select("is_suspended")
      .eq("user_id", userId)
      .maybeSingle();
    if (wallet?.is_suspended)
      throw new Error("This account is suspended. Contact support to place orders.");
    if (new Set(data.metrics.map((m) => m.metric)).size !== data.metrics.length)
      throw new Error("Each engagement type can only be added once");
    const { data: services, error: svcError } = await admin
      .from("panel_services")
      .select(
        "id, panel_id, service_id, name, customer_name, sell_rate, min_qty, max_qty, visible, platform, type",
      )
      .in(
        "id",
        data.metrics.map((m) => m.serviceId),
      );
    if (svcError) throw new Error("Unable to load services. Please try again.");
    const lines = data.metrics.map((m) => {
      const svc = services?.find((s) => s.id === m.serviceId);
      const rate = Number(svc?.sell_rate);
      if (!svc || !svc.visible || !svc.platform || !(rate > 0))
        throw new Error(`The ${m.metric} service is no longer available. Pick another one.`);
      const seen = new Set<number>();
      for (const r of m.runs) {
        if (r.quantity < svc.min_qty || r.quantity > svc.max_qty)
          throw new Error(
            `${m.metric}: each run must be between ${svc.min_qty} and ${svc.max_qty}`,
          );
        if (r.offsetMin >= data.durationMin)
          throw new Error(`${m.metric}: every run must start inside the delivery time`);
        if (seen.has(r.offsetMin))
          throw new Error(`${m.metric}: two runs cannot start in the same minute`);
        seen.add(r.offsetMin);
      }
      const total = m.runs.reduce((a, r) => a + r.quantity, 0);
      validateCustomComments(svc.type, m.comments, total);
      return { ...m, svc, rate, total };
    });
    const { data: poolMembers } = await admin
      .from("service_pool_members")
      .select("retail_service_id,wholesale_service_id")
      .in(
        "retail_service_id",
        lines.map((l) => l.svc.id),
      );
    if (poolMembers?.length) {
      const { data: backups, error: backupError } = await admin
        .from("panel_services")
        .select("id,name,platform,type,min_qty,max_qty")
        .in(
          "id",
          poolMembers.map((m) => m.wholesale_service_id),
        );
      if (backupError) throw new Error("Delivery services unavailable");
      for (const l of lines)
        for (const m of poolMembers.filter((m) => m.retail_service_id === l.svc.id)) {
          const b = backups?.find((b) => b.id === m.wholesale_service_id);
          if (
            !b ||
            b.platform !== l.svc.platform ||
            b.type !== l.svc.type ||
            guessMetric(b.name) !== guessMetric(l.svc.name) ||
            l.runs.some((r) => r.quantity < b.min_qty || r.quantity > b.max_qty)
          )
            throw new Error("Service pool limits changed. Pick another service.");
        }
    }
    let baseline = null;
    const canonical = reelLink(data.link);
    if (canonical) {
      const { data: preview } = await admin
        .from("reel_preflights")
        .select("snapshot")
        .eq("user_id", userId)
        .eq("link", canonical)
        .eq("status", "ready")
        .maybeSingle();
      const parsed = reelSnapshotSchema.safeParse(preview?.snapshot);
      baseline = verifiedBaseline(parsed.success ? parsed.data : null, data.link, Date.now());
    }
    const price = orderPrice(lines.map((l) => ({ quantity: l.total, sellRate: l.rate })));
    if (price <= 0) throw new Error("Order total must be more than zero");
    const startMs =
      Math.ceil(Math.max(data.startAt ? Date.parse(data.startAt) : 0, Date.now() + 60000) / 60000) *
      60000;
    const risk = patternRisk({
      durationMin: data.durationMin,
      startMs,
      timezone: data.timezone,
      lines,
    });

    const { data: task, error } = await admin
      .from("tasks")
      .insert({
        user_id: userId,
        name: data.name,
        link: data.link,
        curve: data.curve,
        layers: [],
        start_at: new Date(startMs).toISOString(),
        duration_minutes: data.durationMin,
        status: "draft",
        source: "customer",
        price,
        naturalness: 100 - risk.risk,
        plan_source: "studio",
        initial_views: baseline?.views ?? null,
        initial_likes: baseline?.likes ?? null,
        initial_count_at: baseline?.observedAt ?? null,
        telemetry_source: baseline ? "apify" : "provider",
      })
      .select("id")
      .single();
    if (error) throw new Error("Could not create the order. Please try again.");
    const drop = async () => {
      await admin.from("runs").delete().eq("task_id", task.id);
      await admin.from("task_metrics").delete().eq("task_id", task.id);
      await admin.from("tasks").delete().eq("id", task.id);
    };
    try {
      const { data: metricRows, error: metricError } = await admin
        .from("task_metrics")
        .insert(
          lines.map((l) => ({
            task_id: task.id,
            user_id: userId,
            metric: l.metric,
            panel_id: l.svc.panel_id,
            retail_service_id: l.svc.id,
            service_id: l.svc.service_id,
            service_name: l.svc.customer_name ?? l.metric,
            sell_rate: l.rate,
            total: l.total,
            runs_requested: l.runs.length,
            min_qty: l.svc.min_qty,
            max_qty: l.svc.max_qty,
          })),
        )
        .select("id, metric");
      if (metricError) throw new Error("Could not save the order. Please try again.");
      const { error: runError } = await admin.from("runs").insert(
        lines.flatMap((l) => {
          const metricId = metricRows.find((m) => m.metric === l.metric)?.id ?? "";
          const sorted = [...l.runs].toSorted((a, b) => a.offsetMin - b.offsetMin);
          const batches = commentsForRuns(
            l.svc.type,
            l.comments,
            sorted.map((r) => r.quantity),
          );
          return sorted.map((r, i) => {
            const comments = batches[i] ?? null;
            return {
              task_id: task.id,
              metric_id: metricId,
              user_id: userId,
              seq: i + 1,
              comments,
              quantity: r.quantity,
              planned_at: new Date(startMs + r.offsetMin * 60000).toISOString(),
            };
          });
        }),
      );
      if (runError) throw new Error("Could not save the order. Please try again.");
      const { error: payError } = await admin.rpc("wallet_apply", {
        _user_id: userId,
        _amount: -price,
        _kind: "order",
        _note: `Order: ${data.name}`,
        _task_id: task.id,
        _actor_id: userId,
      });
      if (payError)
        throw new Error(
          /insufficient/i.test(payError.message)
            ? "Not enough wallet balance for this order. Add funds and try again."
            : "Payment from your wallet failed. Nothing was charged.",
        );
    } catch (e) {
      await drop();
      throw e;
    }
    const { error: startError } = await admin
      .from("tasks")
      .update({ status: "running", approved_at: new Date().toISOString() })
      .eq("id", task.id);
    if (startError) {
      await admin.rpc("wallet_apply", {
        _user_id: userId,
        _amount: price,
        _kind: "refund",
        _note: `Order could not start: ${data.name}`,
        _task_id: task.id,
        _actor_id: userId,
      });
      await drop();
      throw new Error("The order could not start. Your wallet was refunded.");
    }
    await admin.from("activity_log").insert({
      user_id: userId,
      task_id: task.id,
      kind: "task",
      message: `Order “${data.name}” placed — ${lines.reduce((a, l) => a + l.runs.length, 0)} runs scheduled`,
    });
    return { id: task.id, price };
  });

export const suggestCampaignPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        platform: z.string().trim().min(1).max(40),
        durationMin: z
          .number()
          .int()
          .min(30)
          .max(60 * 24 * 30),
        metrics: z
          .array(
            z.object({
              metric: metricEnum,
              total: z.number().int().min(1).max(100_000_000),
              min: z.number().int().min(1),
              max: z.number().int().min(1),
            }),
          )
          .min(1)
          .max(METRIC_IDS.length),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const rules = rulePlan(data.durationMin, data.metrics);
    const { draftCampaign } = await import("./ai-campaign.server");
    const ai = await draftCampaign(data.platform, data.durationMin, data.metrics);
    if (!ai) return { source: "rules" as const, curve: null, note: "", metrics: rules };
    return {
      source: "ai" as const,
      curve: ai.curve,
      note: ai.note,
      metrics: data.metrics.map((m) => {
        const hit = ai.metrics.find((x) => x.metric === m.metric);
        const fallback = rules.find((r) => r.metric === m.metric);
        const quantity =
          m.metric === "views" || !hit
            ? (fallback?.quantity ?? m.total)
            : Math.min(m.max * MAX_RUNS, Math.max(m.min, Math.round(hit.quantity || m.total)));
        const maxRuns = Math.max(1, Math.floor(quantity / m.min));
        const runs = Math.min(
          MAX_RUNS,
          maxRuns,
          Math.max(
            Math.ceil(quantity / m.max),
            Math.round(Number(hit?.runs) || fallback?.runs || 1),
          ),
        );
        return { metric: m.metric, quantity, runs };
      }),
    };
  });
