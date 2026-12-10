import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reelLink } from "./reel-telemetry";
export const getIntegration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_integrations")
      .select("token_last4,verified_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Unable to load integration status");
    return data
      ? { connected: true, masked: `••••${data.token_last4}`, verifiedAt: data.verified_at }
      : { connected: false, masked: "", verifiedAt: null };
  });
export const connectApify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().trim().min(10).max(512) }).parse(d))
  .handler(async ({ data, context }) => {
    const { apifyRequest } = await import("./apify.server");
    await apifyRequest(data.token, "/users/me");
    const { encryptSecret } = await import("./crypto.server");
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { error } = await admin.from("user_integrations").upsert({
      user_id: context.userId,
      token_ciphertext: await encryptSecret(data.token),
      token_last4: data.token.slice(-4),
      verified_at: new Date().toISOString(),
    });
    if (error) throw new Error("Unable to save your connection");
    await admin.from("reel_preflights").delete().eq("user_id", context.userId);
    return { ok: true };
  });
export const disconnectApify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { error } = await admin.from("user_integrations").delete().eq("user_id", context.userId);
    if (error) throw new Error("Unable to disconnect");
    await admin.from("reel_preflights").delete().eq("user_id", context.userId);
    return { ok: true };
  });
const linkInput = z.object({
  refresh: z.boolean().optional(),
  link: z
    .string()
    .max(500)
    .refine((v) => reelLink(v) !== null, "Use a public Instagram Reel URL"),
});
export const getReelPreflight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => linkInput.parse(d))
  .handler(async ({ data, context }) => {
    const { preflightFor } = await import("./apify.server");
    const link = reelLink(data.link);
    if (!link) throw new Error("Invalid reel link");
    return preflightFor(context.userId, link, data.refresh ?? false);
  });
export const refreshTaskTelemetry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ taskId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: task } = await context.supabase
      .from("tasks")
      .select("id,link,user_id")
      .eq("id", data.taskId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!task) throw new Error("Order not found");
    const link = reelLink(task.link);
    if (!link)
      return {
        status: "unavailable",
        message: "Live reel context is only available for Instagram reels.",
      };
    const { preflightFor } = await import("./apify.server");
    const result = await preflightFor(context.userId, link, true);
    if (result.snapshot) {
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      const { data: existing } = await admin
        .from("task_telemetry")
        .select("id")
        .eq("task_id", task.id)
        .eq("observed_at", result.snapshot.observedAt)
        .limit(1);
      if (!existing?.length)
        await admin.from("task_telemetry").upsert(
          {
            task_id: task.id,
            user_id: context.userId,
            views: result.snapshot.views,
            likes: result.snapshot.likes,
            observed_at: result.snapshot.observedAt,
          },
          { onConflict: "task_id,observed_at", ignoreDuplicates: true },
        );
    }
    return { status: result.status, message: result.message };
  });
