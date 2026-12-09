import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function checkAdmin(supabase: typeof import("@/integrations/supabase/client").supabase, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Admin access required");
}

export const adminAdjustWallet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        userId: z.string().uuid(),
        amount: z.number().min(-10_000_000).max(10_000_000).refine((n) => Math.round(n * 100) !== 0, "Enter an amount"),
        note: z.string().trim().min(3).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await checkAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: balance, error } = await supabaseAdmin.rpc("wallet_apply", {
      _user_id: data.userId,
      _amount: data.amount,
      _kind: "adjustment",
      _note: data.note,
      _task_id: null as unknown as string,
      _actor_id: context.userId,
    });
    if (error)
      throw new Error(/insufficient/i.test(error.message) ? "The balance cannot go below zero" : "Could not change the balance");
    return { balance: Number(balance) };
  });

export const adminSetCustomerFlags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ userId: z.string().uuid(), suspended: z.boolean().optional(), pro: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await checkAdmin(context.supabase, context.userId);
    if (data.suspended && data.userId === context.userId) throw new Error("You cannot suspend your own account");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_wallets").upsert({
      user_id: data.userId,
      ...(data.suspended !== undefined ? { is_suspended: data.suspended } : {}),
      ...(data.pro !== undefined ? { is_pro: data.pro } : {}),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Could not update this account");
    await supabaseAdmin.from("activity_log").insert({
      user_id: context.userId,
      kind: "admin",
      message: `Account ${data.userId.slice(0, 8)}: ${[data.suspended !== undefined ? (data.suspended ? "suspended" : "reactivated") : "", data.pro !== undefined ? (data.pro ? "Pro enabled" : "Pro removed") : ""].filter(Boolean).join(", ")}`,
    });
    return { ok: true };
  });

export const adminCustomerDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await checkAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [tx, orders] = await Promise.all([
      supabaseAdmin
        .from("wallet_transactions")
        .select("id, amount, kind, balance_after, note, created_at")
        .eq("user_id", data.userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("tasks")
        .select("id, name, status, price, link, created_at")
        .eq("user_id", data.userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (tx.error || orders.error) throw new Error("Unable to load this account");
    return {
      transactions: tx.data.map((t) => ({ ...t, amount: Number(t.amount), balance_after: Number(t.balance_after) })),
      orders: orders.data.map((o) => ({ ...o, price: o.price === null ? null : Number(o.price) })),
    };
  });
