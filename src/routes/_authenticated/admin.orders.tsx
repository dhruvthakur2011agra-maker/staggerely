import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ExternalLink, Pause, Play, Search, X } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTasks, qk } from "@/hooks/use-data";
import { setTaskState } from "@/lib/tasks.functions";
import { ago, errMsg, fmtDuration } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  head: () => ({ meta: [{ title: "Order Monitoring — Staggerly Admin" }, { name: "description", content: "Monitor and control every paced campaign order." }, { property: "og:title", content: "Order Monitoring — Staggerly Admin" }, { property: "og:description", content: "Monitor and control every paced campaign order." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminOrdersPage,
});

function AdminOrdersPage() {
  const { data: tasks = [] } = useTasks();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const action = useServerFn(setTaskState);
  const qc = useQueryClient();
  const mutation = useMutation({ mutationFn: (input: { taskId: string; action: "pause" | "resume" | "cancel" }) => action({ data: input }), onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.tasks }); toast.success("Order status updated"); }, onError: (error) => toast.error(errMsg(error)) });
  const filtered = useMemo(() => tasks.filter((task) => (status === "all" || task.status === status) && (!query.trim() || `${task.name} ${task.link}`.toLowerCase().includes(query.trim().toLowerCase()))), [tasks, query, status]);

  return (
    <>
      <PageHeader title="Order monitoring" />
      <div className="grid gap-5 p-5 sm:p-8">
        <div className="flex flex-wrap gap-3"><div className="relative min-w-56 flex-1 sm:max-w-sm"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search campaign or link" aria-label="Search orders" value={query} onChange={(event) => setQuery(event.target.value)} /></div><Select value={status} onValueChange={setStatus}><SelectTrigger className="w-40" aria-label="Filter order status"><SelectValue /></SelectTrigger><SelectContent>{["all", "draft", "running", "paused", "completed", "cancelled"].map((item) => <SelectItem key={item} value={item} className="capitalize">{item}</SelectItem>)}</SelectContent></Select><span className="ml-auto self-center text-xs text-muted-foreground">{filtered.length} orders</span></div>
        {!filtered.length ? <div className="glass-surface border-dashed p-12 text-center"><h2 className="font-bold">No orders in this view</h2><p className="mt-1 text-sm text-muted-foreground">Campaign orders from the pacing engine will appear here.</p></div> : <div className="glass-surface overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-3 font-medium">Campaign</th><th className="font-medium">Status</th><th className="font-medium">Window</th><th className="w-52 font-medium">Runs delivered</th><th className="font-medium">Created</th><th className="pr-4 text-right font-medium">Controls</th></tr></thead><tbody>{filtered.map((task) => {
          const runs = task.runs.filter((run) => run.status !== "cancelled");
          const sent = runs.filter((run) => run.status === "sent").length;
          return <tr key={task.id} className="border-b last:border-0"><td className="max-w-sm px-4 py-4"><Link to="/tasks/$taskId" params={{ taskId: task.id }} className="flex items-center gap-1.5 font-semibold hover:text-primary">{task.name}<ExternalLink className="size-3" /></Link><p className="mt-1 max-w-64 truncate text-xs text-muted-foreground">{task.link}</p></td><td><StatusBadge status={task.status} /></td><td className="num text-xs">{fmtDuration(task.duration_minutes)}</td><td><div className="flex items-center gap-2"><Progress value={runs.length ? (sent / runs.length) * 100 : 0} className="h-1.5" /><span className="num text-xs text-muted-foreground">{sent}/{runs.length}</span></div></td><td className="text-xs text-muted-foreground">{ago(task.created_at)}</td><td className="pr-4"><div className="flex justify-end gap-1">{task.status === "running" && <Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => mutation.mutate({ taskId: task.id, action: "pause" })}><Pause /> Pause</Button>}{task.status === "paused" && <Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={() => mutation.mutate({ taskId: task.id, action: "resume" })}><Play /> Resume</Button>}{!["completed", "cancelled", "draft"].includes(task.status) && <Button size="sm" variant="ghost" className="text-destructive" disabled={mutation.isPending} onClick={() => { if (window.confirm(`Cancel “${task.name}”? Pending runs will be cancelled.`)) mutation.mutate({ taskId: task.id, action: "cancel" }); }}><X /> Cancel</Button>}</div></td></tr>;
        })}</tbody></table></div>}
      </div>
    </>
  );
}
