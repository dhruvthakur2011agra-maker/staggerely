import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { rateRows } from "./currency";
export async function referenceRates() {
  const { data: cached, error } = await admin.from("currency_rates").select("currency,inr_rate,source_date,fetched_at");
  if (error) throw new Error("Unable to read currency rates");
  if (cached.length && cached.every((r) => Date.now() - Date.parse(r.fetched_at) < 6 * 3600000)) return { rates: cached, stale: false };
  try {
    const response = await fetch("https://api.frankfurter.dev/v2/rates?base=INR", { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Rate provider unavailable");
    const rows = rateRows(await response.json());
    if (!rows.length) throw new Error("No reference rates");
    const fetched_at = new Date().toISOString();
    const { data, error: saveError } = await admin.from("currency_rates").upsert(rows.map((r) => ({ ...r, fetched_at }))).select("currency,inr_rate,source_date,fetched_at");
    if (saveError) throw new Error("Unable to save reference rates");
    return { rates: data, stale: false };
  } catch { return { rates: cached, stale: true }; }
}
