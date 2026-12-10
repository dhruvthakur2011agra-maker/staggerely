import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PlugZap, RefreshCw, Trash2, ShieldCheck, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { usePanels, qk } from "@/hooks/use-data";
import { addPanel, testPanel, syncPanel, deletePanel } from "@/lib/panels.functions";
import { useCurrency } from "@/hooks/use-currency";
import { fmtMoney } from "@/lib/money";
import { ago, errMsg, fmtNum } from "@/lib/format";

function AddPanelForm({ onDone }: { onDone: () => void }) {
  const add = useServerFn(addPanel);
  const test = useServerFn(testPanel);
  const sync = useServerFn(syncPanel);
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", apiUrl: "", apiKey: "" });
  const m = useMutation({
    mutationFn: async () => {
      const { id } = await add({ data: form });
      const t = await test({ data: { panelId: id } });
      if (t.ok) await sync({ data: { panelId: id } });
      return t;
    },
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: qk.panels });
      void qc.invalidateQueries({ queryKey: ["services"] });
      if (t.ok) toast.success(`Connected — ${t.services} services found`);
      else toast.error(`Saved, but the test failed: ${t.error}`);
      setForm({ name: "", apiUrl: "", apiKey: "" });
      onDone();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="glass-surface grid gap-5 p-6">
      <div><div className="flex items-center gap-2 font-bold"><PlugZap className="size-4 text-primary" /> Connect a provider</div><p className="mt-1 text-sm text-muted-foreground">Paste the API URL from your provider (supported v1, v2 or v3 formats are detected) and its API key.</p></div>
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="grid gap-1.5"><Label htmlFor="pname">Name</Label><Input id="pname" required maxLength={60} placeholder="MyPanel" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="grid gap-1.5"><Label htmlFor="purl">API URL</Label><Input id="purl" required type="url" placeholder="https://yourpanel.com/api/v2" value={form.apiUrl} onChange={(e) => setForm({ ...form, apiUrl: e.target.value })} /></div>
      </div>
      <div className="grid gap-1.5"><Label htmlFor="pkey">API key</Label><Input id="pkey" required type="password" autoComplete="off" placeholder="Paste the key from your panel's API page" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Encrypted on our server and never returned to the browser. Testing places no order.</p></div>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button><Button disabled={m.isPending}>{m.isPending ? "Connecting & syncing…" : "Save and test"}</Button></div>
    </form>
  );
}

export function PanelsManager({ admin = false }: { admin?: boolean }) {
  const { data: panels, isLoading } = usePanels();
  const fx = useCurrency();
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();
  const test = useServerFn(testPanel);
  const sync = useServerFn(syncPanel);
  const del = useServerFn(deletePanel);
  const testM = useMutation({ mutationFn: (id: string) => test({ data: { panelId: id } }), onSuccess: (r) => { void qc.invalidateQueries({ queryKey: qk.panels }); if (r.ok) toast.success(`Connection OK · ${r.services} services`); else toast.error(r.error); }, onError: (e) => toast.error(errMsg(e)) });
  const syncM = useMutation({ mutationFn: (id: string) => sync({ data: { panelId: id } }), onSuccess: (r) => { void qc.invalidateQueries({ queryKey: qk.panels }); void qc.invalidateQueries({ queryKey: ["services"] }); if (r.ok) toast.success(`Synced ${r.count} services`); else toast.error(r.error); }, onError: (e) => toast.error(errMsg(e)) });
  const delM = useMutation({ mutationFn: (id: string) => del({ data: { panelId: id } }), onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.panels }); toast.success("Panel removed"); }, onError: (e) => toast.error(errMsg(e)) });
  const showForm = adding || (!isLoading && (panels?.length ?? 0) === 0);

  return (
    <>
      <PageHeader title={admin ? "Provider management" : "Panels"} actions={!showForm && <Button onClick={() => setAdding(true)}><PlugZap /> Add provider</Button>} />
      <div className="grid gap-5 p-5 sm:p-8">
        {showForm && <AddPanelForm onDone={() => setAdding(false)} />}
        {isLoading && <Skeleton className="h-32 rounded-2xl" />}
        {panels?.map((p) => (
          <article key={p.id} className="glass-surface grid items-start gap-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3"><h2 className="truncate text-lg font-bold">{p.name}</h2><StatusBadge status={p.status} /></div>
              <p className="num mt-1 truncate text-sm text-muted-foreground">{p.api_url}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
                <div><dt className="text-xs text-muted-foreground">API key</dt><dd className="num mt-1 flex items-center gap-1"><KeyRound className="size-3.5" /> ••••{p.key_last4}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Balance</dt><dd className="num mt-1 font-semibold">{p.balance !== null && fx.convert(p.balance, p.currency) !== null ? fmtMoney(fx.convert(p.balance, p.currency) ?? 0) : "Conversion unavailable"}</dd><p className="mt-1 text-xs text-muted-foreground">{p.balance} {p.currency} · reference {fx.data?.rates[0]?.source_date ?? "pending"}{fx.data?.stale ? " (cached)" : ""}</p></div>
                <div><dt className="text-xs text-muted-foreground">Services</dt><dd className="num mt-1 font-semibold">{fmtNum(p.service_count)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Last synced</dt><dd className="mt-1">{ago(p.last_synced_at)}</dd></div>
              </dl>
              {p.last_error && <p className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{p.last_error}</p>}
            </div>
            <div className="flex flex-wrap gap-2 xl:w-40 xl:flex-col">
              <Button variant="outline" size="sm" disabled={testM.isPending} onClick={() => testM.mutate(p.id)}>Test connection</Button>
              <Button variant="outline" size="sm" disabled={syncM.isPending} onClick={() => syncM.mutate(p.id)}><RefreshCw className={syncM.isPending ? "animate-spin" : ""} /> Sync services</Button>
              <Button variant="ghost" size="sm" asChild>{admin ? <Link to="/admin/services" search={{ panel: p.id }}>Pricing & visibility</Link> : <Link to="/services" search={{ panel: p.id }}>Browse services</Link>}</Button>
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="text-destructive"><Trash2 /> Remove</Button></AlertDialogTrigger>
                <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove {p.name}?</AlertDialogTitle><AlertDialogDescription>Its stored key and synced services are deleted. Panels used by active tasks can't be removed.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={() => delM.mutate(p.id)}>Remove</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
              </AlertDialog>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
