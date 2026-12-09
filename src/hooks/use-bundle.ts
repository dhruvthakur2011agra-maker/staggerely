import { useSyncExternalStore } from "react";
import type { MetricId } from "@/lib/curves";

export type BundleItem = { metric: MetricId; panelId: string; serviceId: string; name: string; min: number; max: number };
const KEY = "pk-bundle";
const listeners = new Set<() => void>();
let cache: BundleItem[] | null = null;
const EMPTY: BundleItem[] = [];

function read(): BundleItem[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try { cache = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as BundleItem[]; } catch { cache = []; }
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
