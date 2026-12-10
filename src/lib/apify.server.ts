// Explicit per-customer BYOK: never use a workspace connector's credential for customer runs.
import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { decryptSecret } from "./crypto.server";
import { isRecord } from "./guards";
import { parseReelSnapshot, reelSnapshotSchema, type ReelSnapshot } from "./reel-telemetry";
const BASE = "https://api.apify.com/v2";
export async function apifyRequest(token: string, path: string, body?: object): Promise<unknown> {
  const response = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Apify token is invalid. Reconnect in Integrations."
        : response.status === 402 || response.status === 403
          ? "Apify account access or quota unavailable. Normal delivery is unaffected."
          : `Apify unavailable (${response.status}). Normal delivery is unaffected.`,
    );
  const result: unknown = await response.json();
  return result;
}
export async function preflightFor(
  userId: string,
  link: string,
  refresh = false,
): Promise<{ status: string; snapshot: ReelSnapshot | null; message: string }> {
  const { data: integration } = await admin
    .from("user_integrations")
    .select("token_ciphertext")
    .eq("user_id", userId)
    .maybeSingle();
  if (!integration)
    return {
      status: "disconnected",
      snapshot: null,
      message: "Connect Apify for live reel context. Your order can continue without it.",
    };
  const { data: cached } = await admin
    .from("reel_preflights")
    .select("*")
    .eq("user_id", userId)
    .eq("link", link)
    .maybeSingle();
  const parsed = reelSnapshotSchema.safeParse(cached?.snapshot);
  const freshAge = parsed.success ? Date.now() - Date.parse(parsed.data.observedAt) : Infinity;
  if (parsed.success && freshAge < (refresh ? 60000 : 10 * 60000))
    return { status: "ready", snapshot: parsed.data, message: "Verified reel snapshot" };
  if (cached?.status === "failed" && Date.now() - Date.parse(cached.updated_at) < 10 * 60000)
    return {
      status: "unavailable",
      snapshot: null,
      message: "Live context unavailable. Retry later; your order can continue.",
    };
  try {
    const token = await decryptSecret(integration.token_ciphertext);
    const shouldRefresh = refresh && cached?.status === "ready" && freshAge >= 60000;
    if (!cached || shouldRefresh || Date.now() - Date.parse(cached.created_at) > 10 * 60000) {
      // Unique row claims the paid run. Concurrent requests never start a second Actor.
      const { data: claimId, error } = await admin.rpc(shouldRefresh ? "claim_reel_refresh" : "claim_reel_preflight", {
        _user_id: userId,
        _link: link,
      });
      if (error || !claimId)
        return { status: "pending", snapshot: null, message: "Reel lookup is already starting." };
      const raw = await apifyRequest(
        token,
        "/acts/apify~instagram-reel-scraper/runs?timeout=120&memory=512",
        { username: [link], resultsLimit: 1 },
      );
      const run = isRecord(raw) && isRecord(raw["data"]) ? raw["data"] : null;
      if (!run || typeof run["id"] !== "string") throw new Error("Apify returned no run");
      await admin
        .from("reel_preflights")
        .update({
          actor_run_id: run["id"],
          dataset_id: typeof run["defaultDatasetId"] === "string" ? run["defaultDatasetId"] : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", claimId);
      return {
        status: "pending",
        snapshot: null,
        message: "Fetching your reel. Normal ordering remains available.",
      };
    }
    if (!cached.actor_run_id) {
      if (Date.now() - Date.parse(cached.created_at) > 3 * 60000)
        throw new Error("Reel lookup did not start");
      return { status: "pending", snapshot: null, message: "Reel lookup is starting." };
    }
    const raw = await apifyRequest(token, `/actor-runs/${encodeURIComponent(cached.actor_run_id)}?waitForFinish=2`);
    const run = isRecord(raw) && isRecord(raw["data"]) ? raw["data"] : null;
    if (run?.["status"] === "SUCCEEDED") {
      const dataset =
        typeof run["defaultDatasetId"] === "string" ? run["defaultDatasetId"] : cached.dataset_id;
      if (!dataset) throw new Error("No reel dataset");
      const items = await apifyRequest(
        token,
        `/datasets/${encodeURIComponent(dataset)}/items?limit=1`,
      );
      const snapshot = parseReelSnapshot(
        Array.isArray(items) ? items.find((item) => parseReelSnapshot(item, link, new Date().toISOString()) !== null) : null,
        link,
        new Date().toISOString(),
      );
      if (!snapshot) throw new Error("No public reel data");
      await admin
        .from("reel_preflights")
        .update({ status: "ready", snapshot, updated_at: snapshot.observedAt })
        .eq("id", cached.id);
      return { status: "ready", snapshot, message: "Verified reel snapshot" };
    }
    if (
      ["FAILED", "ABORTED", "TIMED-OUT"].includes(String(run?.["status"])) ||
      Date.now() - Date.parse(cached.created_at) > 3 * 60000
    )
      throw new Error("Reel lookup stopped");
    return { status: "pending", snapshot: null, message: "Fetching reel context…" };
  } catch {
    await admin
      .from("reel_preflights")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("link", link);
    return {
      status: "unavailable",
      snapshot: null,
      message: "Apify is unavailable. Your order and delivery can continue normally.",
    };
  }
}
