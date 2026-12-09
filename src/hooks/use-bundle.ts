import { useSyncExternalStore } from "react";
import { isMetricId, type MetricId } from "@/lib/curves";
import { isRecord } from "@/lib/guards";

export type BundleItem = { metric: MetricId; panelId: string; serviceId: string; name: string; min: number; max: number };
const KEY = "pk-bundle";
const listeners = new Set<() => void>();
let cache: BundleItem[] | null = null;
const EMPTY: BundleItem[] = [];
const isBundleItem = (v: unknown): v is BundleItem =>
  isRecord(v) && isMetricId(v["metric"]) && typeof v["panelId"] === "string" && typeof v["serviceId"] === "string" &&
  typeof v["name"] === "string" && typeof v["min"] === "number" && typeof v["max"] === "number";

function read(): BundleItem[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw.filter(isBundleItem) : [];
  } catch { cache = []; }
  return cache;
}
function write(v: BundleItem[]) {
  cache = v;
  window.localStorage.setItem(KEY, JSON.stringify(v));
  listeners.forEach((l) => l());
}
export const bundle = {
  add(item: BundleItem) { write([...read().filter((b) => b.metric !== item.metric), item]); },
  remove(metric: MetricId) { write(read().filter((b) => b.metric !== metric)); },
  clear() { write([]); },
};
export function useBundle() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => EMPTY);
}
