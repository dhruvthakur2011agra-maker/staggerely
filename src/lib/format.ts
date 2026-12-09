import { formatDistanceToNowStrict } from "date-fns";
export const fmtNum = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
export const ago = (iso: string | null | undefined) => (iso ? `${formatDistanceToNowStrict(new Date(iso))} ago` : "never");
export const until = (iso: string) => {
  const d = Date.parse(iso) - Date.now();
  return d <= 0 ? "now" : `in ${formatDistanceToNowStrict(new Date(iso))}`;
};
export function fmtTime(iso: string | number, tz?: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
export function fmtDuration(min: number) {
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return [d ? `${d}d` : "", h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ") || "0m";
}
export function errMsg(e: unknown) { return e instanceof Error ? e.message : "Something went wrong"; }
