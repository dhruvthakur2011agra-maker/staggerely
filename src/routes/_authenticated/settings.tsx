import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useSettings, DEFAULT_SETTINGS, qk } from "@/hooks/use-data";
import { saveSettings } from "@/lib/tasks.functions";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — Staggerly" }, { name: "description", content: "Defaults for pacing, quiet hours and retries." }, { property: "og:title", content: "Settings — Staggerly" }, { property: "og:description", content: "Defaults for pacing, quiet hours and retries." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data } = useSettings();
  const [s, setS] = useState(DEFAULT_SETTINGS);
  useEffect(() => { if (data) setS({ timezone: data.timezone, qty_variance: data.qty_variance, gap_variance: data.gap_variance, quiet_start: data.quiet_start, quiet_end: data.quiet_end, max_retries: data.max_retries, auto_sync_hours: data.auto_sync_hours, default_markup: data.default_markup }); }, [data]);
  const save = useServerFn(saveSettings);
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: () => save({ data: s }), onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.settings }); toast.success("Settings saved"); }, onError: (e) => toast.error(errMsg(e)) });
  const num = (k: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) || 0 });
  return (
    <>
      <PageHeader title="Settings" actions={<Button disabled={m.isPending} onClick={() => m.mutate()}>Save</Button>} />
      <div className="grid max-w-3xl gap-6 p-8">
        <section className="grid gap-4 rounded-2xl border bg-card p-6">
          <h2 className="font-bold">Time</h2>
          <div className="grid gap-1.5"><Label htmlFor="tz">Time zone</Label><Input id="tz" value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} placeholder="Asia/Kolkata" /><p className="text-xs text-muted-foreground">Used for Prime Time, Weekend Boost, quiet hours and every time shown in the app.</p></div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5"><Label htmlFor="qs">Quiet hours start (0–23)</Label><Input id="qs" className="num" type="number" min={0} max={23} value={s.quiet_start} onChange={num("quiet_start")} /></div>
            <div className="grid gap-1.5"><Label htmlFor="qe">Quiet hours end (0–23)</Label><Input id="qe" className="num" type="number" min={0} max={23} value={s.quiet_end} onChange={num("quiet_end")} /></div>
          </div>
          <p className="text-xs text-muted-foreground">The planner sends much less during quiet hours, the way real audiences sleep.</p>
        </section>
        <section className="grid gap-5 rounded-2xl border bg-card p-6">
          <h2 className="font-bold">Default randomness for new tasks</h2>
          <div className="grid gap-2"><Label>Batch size ±<span className="num">{s.qty_variance}</span>%</Label><Slider min={0} max={80} step={5} value={[s.qty_variance]} onValueChange={([v]) => setS({ ...s, qty_variance: v ?? 0 })} aria-label="Default batch size randomness" /></div>
          <div className="grid gap-2"><Label>Gap ±<span className="num">{s.gap_variance}</span>%</Label><Slider min={0} max={80} step={5} value={[s.gap_variance]} onValueChange={([v]) => setS({ ...s, gap_variance: v ?? 0 })} aria-label="Default gap randomness" /></div>
        </section>
        <section className="grid gap-4 rounded-2xl border bg-card p-6">
          <h2 className="font-bold">Delivery</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5"><Label htmlFor="rt">Retries when the panel refuses a run</Label><Input id="rt" className="num" type="number" min={0} max={5} value={s.max_retries} onChange={num("max_retries")} /></div>
            <div className="grid gap-1.5"><Label htmlFor="as">Auto-sync services every (hours)</Label><Input id="as" className="num" type="number" min={1} max={168} value={s.auto_sync_hours} onChange={num("auto_sync_hours")} /></div>
          </div>
          <div className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">How sending works</p>
            <p className="mt-1">Approved runs live on our servers. A scheduler wakes at the top of every minute and sends each run planned for that minute, so your computer can be off. Each run can only be claimed once, so it's never sent twice. If the panel clearly refuses, it retries a minute later up to your limit, then pauses the task and alerts you. If the panel doesn't answer clearly, the run is marked “needs check” and the task pauses — it's never resent automatically, because the order may already exist.</p>
            <p className="mt-2">Typical delay is a few seconds after the planned minute, depending on your panel's response time. The exact planned and actual time of every run is in the logs.</p>
          </div>
        </section>
      </div>
    </>
  );
}
