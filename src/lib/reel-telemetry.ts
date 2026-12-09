import { z } from "zod";
import { isRecord } from "./guards";
export function reelLink(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(u.hostname))
      return null;
    const match = /^\/(reel|reels|p)\/([A-Za-z0-9_-]+)\/?$/.exec(u.pathname);
    return match?.[2] ? `https://www.instagram.com/reel/${match[2]}/` : null;
  } catch {
    return null;
  }
}
export const reelSnapshotSchema = z.object({
  link: z.string(),
  caption: z.string(),
  creator: z.string(),
  thumbnail: z.string().nullable(),
  views: z.number().int().nonnegative().nullable(),
  likes: z.number().int().nonnegative().nullable(),
  observedAt: z.string(),
});
export type ReelSnapshot = z.infer<typeof reelSnapshotSchema>;
const count = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
export function parseReelSnapshot(
  raw: unknown,
  link: string,
  observedAt: string,
): ReelSnapshot | null {
  if (!isRecord(raw) || raw["error"]) return null;
  const returnedLink = typeof raw["url"] === "string" ? reelLink(raw["url"]) : null;
  if (returnedLink !== link) return null;
  let thumbnail: string | null = null;
  if (typeof raw["displayUrl"] === "string") {
    try {
      const u = new URL(raw["displayUrl"]);
      if (u.protocol === "https:") thumbnail = u.href;
    } catch {
      thumbnail = null;
    }
  }
  return {
    link,
    caption: typeof raw["caption"] === "string" ? raw["caption"].slice(0, 4000) : "",
    creator: typeof raw["ownerUsername"] === "string" ? raw["ownerUsername"].slice(0, 100) : "",
    thumbnail,
    views: count(raw["videoPlayCount"] ?? raw["videoViewCount"]),
    likes: count(raw["likesCount"]),
    observedAt,
  };
}
export function verifiedBaseline(snapshot: ReelSnapshot | null, link: string, now: number) {
  return snapshot &&
    snapshot.link === reelLink(link) &&
    now - Date.parse(snapshot.observedAt) <= 10 * 60000
    ? snapshot
    : null;
}
