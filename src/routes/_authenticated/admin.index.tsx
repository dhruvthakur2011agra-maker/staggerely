import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowRight, CircleDollarSign, Eye, ListOrdered, PlugZap, ShieldAlert, Store } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAdminStats, useDashboard, usePanels, useTasks } from "@/hooks/use-data";
import { ago, fmtDuration, fmtNum } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Admin Overview — Staggerly" }, { name: "description", content: "Monitor providers, storefront services and paced delivery operations." }, { property: "og:title", content: "Admin Overview — Staggerly" }, { property: "og:description", content: "Monitor providers, storefront services and paced delivery operations." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminOverview,
});

function Metric({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: typeof Activity }) {
  return <div className="glass-surface relative overflow-hidden p-5"><div className="flex items-start justify-between"><p className="text-xs font-semibold text-muted-foreground">{label}</p><span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span></div><p className="num mt-3 text-3xl font-extrabold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{note}</p></div>;
}

function AdminOverview() {
  const { data: panels = [] } = usePanels();
  const { data: tasks = [] } = useTasks();
  const { data: stats } = useAdminStats();
  const { data: live } = useDashboard();
  const running = tasks.filter((task) => task.status === "running");
  const healthy = panels.filter((panel) => panel.status === "ok").length;
  const recent = tasks.slice(0, 6);

  return (
    <>
      <PageHeader title="Business overview" actions={<Button asChild><Link to="/admin/services">Manage storefront <ArrowRight /></Link></Button>} />
      <div className="grid gap-6 p-5 sm:p-8">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Provider network" value={`${healthy}/${panels.length}`} note={panels.length ? "Providers connected and healthy" : "Connect your first provider"} icon={PlugZap} />
          <Metric label="Active campaigns" value={fmtNum(running.length)} note={`${tasks.filter((task) => task.status === "paused").length} paused · ${tasks.length} total orders`} icon={Activity} />
          <Metric label="Storefront catalog" value={fmtNum(stats?.visibleServices ?? 0)} note={`${fmtNum(stats?.totalServices ?? 0)} synced services available`} icon={Store} />
          <Metric label="Needs attention" value={fmtNum(stats?.attention ?? 0)} note={`${fmtNum(live?.sentCount ?? 0)} runs dispatched in 24 hours`} icon={ShieldAlert} />
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
          <section className="glass-surface overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4"><div><h2 className="font-bold">Latest campaign orders</h2><p className="mt-0.5 text-xs text-muted-foreground">Live progress across all scheduled deliveries</p></div><Button variant="ghost" size="sm" asChild><Link to="/admin/orders">View all <ArrowRight /></Link></Button></div>
            {!recent.length ? <div className="p-10 text-center"><ListOrdered className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-semibold">No campaign orders yet</p><p className="mt-1 text-sm text-muted-foreground">Create a task from the existing task planner to test delivery.</p></div> : (
              <div className="divide-y">{recent.map((task) => {
                const runs = task.runs.filter((run) => run.status !== "cancelled");
                const sent = runs.filter((run) => run.status === "sent").length;
                const progress = runs.length ? (sent / runs.length) * 100 : 0;
                return <Link key={task.id} to="/tasks/$taskId" params={{ taskId: task.id }} className="block px-5 py-4 transition-colors hover:bg-muted/40"><div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{task.name}</p><p className="num mt-1 text-xs text-muted-foreground">{fmtDuration(task.duration_minutes)} · {ago(task.created_at)}</p></div><StatusBadge status={task.status} /></div><div className="mt-3 flex items-center gap-3"><Progress value={progress} className="h-1.5" /><span className="num w-16 text-right text-xs text-muted-foreground">{sent}/{runs.length}</span></div></Link>;
              })}</div>
            )}
          </section>

          <div className="grid content-start gap-6">
            <section className="glass-surface p-5">
              <div className="flex items-center gap-2"><CircleDollarSign className="size-4 text-primary" /><h2 className="font-bold">Retail setup</h2></div>
              <div className="mt-4 rounded-xl bg-muted/60 p-4"><div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Visible services</span><span className="num font-bold">{stats?.visibleServices ?? 0}</span></div><div className="mt-3 flex items-center justify-between text-sm"><span className="text-muted-foreground">Hidden services</span><span className="num font-bold">{Math.max(0, (stats?.totalServices ?? 0) - (stats?.visibleServices ?? 0))}</span></div></div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Only visible services with a selling price should appear in the customer order wizard.</p>
              <Button variant="outline" size="sm" className="mt-4 w-full" asChild><Link to="/admin/services"><Eye /> Set prices & visibility</Link></Button>
            </section>
            <section className="glass-surface p-5"><h2 className="font-bold">Provider health</h2><div className="mt-3 divide-y">{!panels.length ? <p className="py-4 text-sm text-muted-foreground">No providers connected.</p> : panels.slice(0, 5).map((panel) => <div key={panel.id} className="flex items-center gap-3 py-3 text-sm"><span className="min-w-0 flex-1 truncate font-medium">{panel.name}</span><StatusBadge status={panel.status} /></div>)}</div></section>
          </div>
        </div>
      </div>
    </>
  );
}
