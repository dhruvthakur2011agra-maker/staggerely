import { curveLabel, metricOf } from "@/lib/curves";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { useTasks } from "@/hooks/use-data";
import { METRICS } from "@/lib/curves";
import { ago, fmtDuration, fmtNum } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/tasks/")({
  head: () => ({ meta: [{ title: "Tasks — Staggerly" }, { name: "description", content: "All your drip-feed tasks." }, { property: "og:title", content: "Tasks — Staggerly" }, { property: "og:description", content: "All your drip-feed tasks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: TasksPage,
});

function TasksPage() {
  const { data, isLoading } = useTasks();
  return (
    <>
      <PageHeader title="Tasks" actions={<Button asChild><Link to="/tasks/new">New task</Link></Button>} />
      <div className="p-8">
        {isLoading && <Skeleton className="h-48 rounded-2xl" />}
        {data?.length === 0 && <div className="rounded-2xl border border-dashed bg-card p-10 text-center"><h2 className="text-lg font-bold">No tasks yet</h2><p className="mt-2 text-sm text-muted-foreground">Create one: pick a curve, set totals per metric, and review the plan before it runs.</p><Button asChild className="mt-5"><Link to="/tasks/new">New task</Link></Button></div>}
        {!!data?.length && (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Task</th><th className="font-medium">Status</th><th className="font-medium">Bundle</th><th className="font-medium">Curve</th><th className="font-medium">Duration</th><th className="w-48 font-medium">Progress</th><th className="pr-4 font-medium">Created</th></tr></thead>
              <tbody>{data.map((t) => {
                const runs = t.runs.filter((r) => r.status !== "cancelled");
                const sent = runs.filter((r) => r.status === "sent").length;
                return (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-3"><Link to="/tasks/$taskId" params={{ taskId: t.id }} className="font-semibold hover:underline">{t.name}</Link></td>
                    <td><StatusBadge status={t.status} /></td>
                    <td><span className="flex flex-wrap gap-2">{t.task_metrics.map((m) => <span key={m.id} className="num flex items-center gap-1 text-xs"><span className="size-2 rounded-full" style={{ background: METRICS[metricOf(m.metric)].color }} />{fmtNum(m.total)}</span>)}</span></td>
                    <td>{curveLabel(t.curve)}</td>
                    <td className="num">{fmtDuration(t.duration_minutes)}</td>
                    <td><div className="flex items-center gap-2"><Progress value={runs.length ? (sent / runs.length) * 100 : 0} className="h-1.5" /><span className="num text-xs text-muted-foreground">{sent}/{runs.length}</span></div></td>
                    <td className="pr-4 text-muted-foreground">{ago(t.created_at)}</td>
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
