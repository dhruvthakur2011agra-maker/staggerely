import { z } from "zod";
export const referenceRatesSchema = z.array(z.object({ date: z.string(), base: z.string(), quote: z.string(), rate: z.number().positive() }));
export function toInr(amount: number, currency: string | null | undefined, rates: Array<{ currency: string; inr_rate: number }>) {
  if (!Number.isFinite(amount)) return null;
  const code = currency?.toUpperCase();
  const rate = code === "INR" ? 1 : rates.find((r) => r.currency === code)?.inr_rate;
  return rate && rate > 0 ? amount * rate : null;
}
export function rateRows(raw: unknown) {
  return referenceRatesSchema.parse(raw).filter((r) => r.base === "INR").map((r) => ({ currency: r.quote, inr_rate: 1 / r.rate, source_date: r.date }));
}
