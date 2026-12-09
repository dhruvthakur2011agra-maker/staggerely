import { isRecord } from "@/lib/guards";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useLogs, useSettings } from "@/hooks/use-data";
import { fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/logs")({
  head: () => ({ meta: [{ title: "Logs — Staggerly" }, { name: "description", content: "Every send, retry, sync and pause." }, { property: "og:title", content: "Logs — Staggerly" }, { property: "og:description", content: "Every send, retry, sync and pause." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LogsPage,
});

const LEVELS = ["all", "info", "success", "warning", "error"] as const;
function LogsPage() {
  const [level, setLevel] = useState<string>("all");
  const { data, isLoading } = useLogs(level);
  const { data: settings } = useSettings();
  return (
    <>
      <PageHeader title="Logs">
        <div className="flex gap-2">{LEVELS.map((l) => <button key={l} onClick={() => setLevel(l)} className={cn("h-8 rounded-full border px-3 text-xs font-medium capitalize", level === l ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted")}>{l}</button>)}</div>
      </PageHeader>
      <div className="p-8">
        {isLoading && <Skeleton className="h-64 rounded-2xl" />}
        {data?.length === 0 && <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">No log entries {level !== "all" ? `at “${level}” level` : "yet"}.</div>}
        {!!data?.length && (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Time</th><th className="font-medium">Level</th><th className="font-medium">Type</th><th className="font-medium">Message</th><th /></tr></thead>
              <tbody>{data.map((l) => {
                const det = isRecord(l.detail) ? l.detail : null;
                const plannedAt = typeof det?.["planned_at"] === "string" ? det["planned_at"] : null;
                return (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="num whitespace-nowrap px-4 py-2 text-xs text-muted-foreground">{fmtTime(l.created_at, settings?.timezone)}</td>
                    <td><span className={cn("text-xs font-semibold capitalize", l.level === "error" && "text-destructive", l.level === "warning" && "text-warning", l.level === "success" && "text-success")}>{l.level}</span></td>
                    <td className="text-xs capitalize text-muted-foreground">{l.kind}</td>
                    <td className="py-2 pr-4">{l.message}{plannedAt && <span className="num block text-xs text-muted-foreground">planned {fmtTime(plannedAt, settings?.timezone)}</span>}</td>
                    <td className="pr-4 text-right">{l.task_id && <Link to="/tasks/$taskId" params={{ taskId: l.task_id }} className="text-xs font-semibold text-primary">Task</Link>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
