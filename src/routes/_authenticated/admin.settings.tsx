import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgePercent, Clock3, Save, Shuffle } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useSettings, DEFAULT_SETTINGS, qk } from "@/hooks/use-data";
import { saveSettings } from "@/lib/tasks.functions";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [{ title: "Admin Settings — Staggerly" }, { name: "description", content: "Configure retail markup and safe organic delivery defaults." }, { property: "og:title", content: "Admin Settings — Staggerly" }, { property: "og:description", content: "Configure retail markup and safe organic delivery defaults." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminSettingsPage,
});

function AdminSettingsPage() {
  const { data } = useSettings();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  useEffect(() => { if (data) setSettings({ timezone: data.timezone, qty_variance: data.qty_variance, gap_variance: data.gap_variance, quiet_start: data.quiet_start, quiet_end: data.quiet_end, max_retries: data.max_retries, auto_sync_hours: data.auto_sync_hours, default_markup: data.default_markup }); }, [data]);
  const save = useServerFn(saveSettings);
  const qc = useQueryClient();
  const mutation = useMutation({ mutationFn: () => save({ data: settings }), onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.settings }); toast.success("Admin defaults saved"); }, onError: (error) => toast.error(errMsg(error)) });
  const numberInput = (key: keyof typeof settings) => (event: React.ChangeEvent<HTMLInputElement>) => setSettings({ ...settings, [key]: Number(event.target.value) || 0 });

  return (
    <>
      <PageHeader title="Admin settings" actions={<Button disabled={mutation.isPending} onClick={() => mutation.mutate()}><Save />{mutation.isPending ? "Saving…" : "Save defaults"}</Button>} />
      <div className="grid max-w-4xl gap-5 p-5 sm:p-8">
        <section className="glass-surface grid gap-4 p-6"><div className="flex items-center gap-2"><BadgePercent className="size-4 text-primary" /><h2 className="font-bold">Retail pricing</h2></div><div className="grid max-w-xs gap-1.5"><Label htmlFor="default-markup">Default markup %</Label><Input id="default-markup" className="num" type="number" min={0} max={1000} value={settings.default_markup} onChange={numberInput("default_markup")} /><p className="text-xs text-muted-foreground">Used to suggest selling prices for newly synced services. Existing custom prices are not overwritten on save.</p></div></section>
        <section className="glass-surface grid gap-4 p-6"><div className="flex items-center gap-2"><Clock3 className="size-4 text-primary" /><h2 className="font-bold">Delivery window</h2></div><div className="grid gap-1.5"><Label htmlFor="admin-tz">Time zone</Label><Input id="admin-tz" value={settings.timezone} onChange={(event) => setSettings({ ...settings, timezone: event.target.value })} placeholder="Asia/Kolkata" /></div><div className="grid grid-cols-2 gap-4"><div className="grid gap-1.5"><Label htmlFor="admin-qs">Quiet hours start</Label><Input id="admin-qs" className="num" type="number" min={0} max={23} value={settings.quiet_start} onChange={numberInput("quiet_start")} /></div><div className="grid gap-1.5"><Label htmlFor="admin-qe">Quiet hours end</Label><Input id="admin-qe" className="num" type="number" min={0} max={23} value={settings.quiet_end} onChange={numberInput("quiet_end")} /></div></div><p className="text-xs text-muted-foreground">Pacing automatically reduces activity during quiet hours to avoid mechanical delivery.</p></section>
        <section className="glass-surface grid gap-5 p-6"><div className="flex items-center gap-2"><Shuffle className="size-4 text-primary" /><h2 className="font-bold">Natural variation</h2></div><div className="grid gap-2"><Label>Batch size ±<span className="num">{settings.qty_variance}</span>%</Label><Slider min={0} max={80} step={5} value={[settings.qty_variance]} onValueChange={([value]) => setSettings({ ...settings, qty_variance: value ?? 0 })} aria-label="Default batch size randomness" /></div><div className="grid gap-2"><Label>Gap ±<span className="num">{settings.gap_variance}</span>%</Label><Slider min={0} max={80} step={5} value={[settings.gap_variance]} onValueChange={([value]) => setSettings({ ...settings, gap_variance: value ?? 0 })} aria-label="Default gap randomness" /></div><div className="grid grid-cols-2 gap-4"><div className="grid gap-1.5"><Label htmlFor="admin-retries">Maximum retries</Label><Input id="admin-retries" className="num" type="number" min={0} max={5} value={settings.max_retries} onChange={numberInput("max_retries")} /></div><div className="grid gap-1.5"><Label htmlFor="admin-sync">Auto-sync every (hours)</Label><Input id="admin-sync" className="num" type="number" min={1} max={168} value={settings.auto_sync_hours} onChange={numberInput("auto_sync_hours")} /></div></div></section>
      </div>
    </>
  );
}
