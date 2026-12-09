import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, Heart, Radio } from "lucide-react";
import { getReelPreflight } from "@/lib/integrations.functions";
import { reelLink, type ReelSnapshot } from "@/lib/reel-telemetry";
import { fmtNum } from "@/lib/format";
export function ReelPreflight({
  link,
  onSnapshot,
}: {
  link: string;
  onSnapshot: (snapshot: ReelSnapshot | null) => void;
}) {
  const [settled, setSettled] = useState("");
  const canonical = reelLink(link);
  const fetch = useServerFn(getReelPreflight);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(canonical ?? ""), 800);
    return () => clearTimeout(timer);
  }, [canonical]);
  const result = useQuery({
    queryKey: ["reel-preflight", settled],
    queryFn: () => fetch({ data: { link: settled } }),
    enabled: !!settled,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 600000,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 10000 : false),
  });
  const snapshot = canonical === settled ? (result.data?.snapshot ?? null) : null;
  useEffect(() => onSnapshot(snapshot), [snapshot, onSnapshot]);
  if (!canonical) return null;
  return (
    <section aria-label="Reel pre-flight" className="mt-4 rounded-2xl border bg-muted/40 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Radio className="size-4 text-primary" /> Reel pre-flight
      </h3>
      {snapshot ? (
        <div className="mt-3 grid grid-cols-[64px_minmax(0,1fr)] gap-4">
          {snapshot.thumbnail ? (
            <img
              src={snapshot.thumbnail}
              width={64}
              height={88}
              fetchPriority="high"
              referrerPolicy="no-referrer"
              alt="Reel thumbnail"
              className="h-22 w-16 rounded-xl object-cover"
            />
          ) : (
            <div className="h-22 rounded-xl bg-muted" />
          )}
          <div className="min-w-0">
            <p className="font-semibold">
              {snapshot.creator ? `@${snapshot.creator}` : "Public reel"}
            </p>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {snapshot.caption || "No caption available"}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <Eye className="size-3" />
              {snapshot.views === null ? "Views unavailable" : fmtNum(snapshot.views)}
              <Heart className="size-3" />
              {snapshot.likes === null ? "Likes unavailable" : fmtNum(snapshot.likes)}
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Snapshot will be locked on placement if still fresh. Includes organic activity.
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {result.isError
            ? "Reel context unavailable; you can still place your order."
            : canonical !== settled || result.isPending
              ? "Checking optional reel context…"
              : result.data?.message}
        </p>
      )}
      {result.data?.status === "disconnected" && (
        <Link to="/integrations" className="mt-2 inline-block text-xs font-semibold text-primary">
          Connect Apify →
        </Link>
      )}
    </section>
  );
}
