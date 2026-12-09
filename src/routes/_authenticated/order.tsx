import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Rocket, Shuffle, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlatformIcon } from "@/components/app/PlatformIcon";
import { CurveSpark } from "@/components/app/Charts";
import { SUPPORT_URL } from "@/lib/support";
import { DeliveryBars } from "@/components/order/DeliveryBars";
import { RiskMeter } from "@/components/order/RiskMeter";
import { RunsEditor } from "@/components/order/RunsEditor";
import { CUSTOMER_PLATFORM_IDS, platformById, type CustomerPlatformId } from "@/lib/platforms";
import { customerCatalogOptions, type CustomerService } from "@/lib/customer-catalog";
import { CURVES, METRICS, guessMetric, type CurveId, type MetricId } from "@/lib/curves";
import { MAX_RUNS, STUDIO_CURVES, STUDIO_METRICS, TYPICAL_RATIO, autoRuns, orderPrice, patternRisk, rulePlan, type StudioRun } from "@/lib/order-plan";
import { placeCampaign, suggestCampaignPlan } from "@/lib/orders.functions";
import { useWallet, qk } from "@/hooks/use-data";
import { fmtMoney } from "@/lib/money";
import { fmtNum, fmtTime } from "@/lib/format";
import { asStudioCurve, cheapestByMetric, decodeQty } from "@/lib/copilot-plan";

type OrderSearch = { platform?: CustomerPlatformId; link?: string; qty?: string; hours?: number; curve?: (typeof STUDIO_CURVES)[number]; campaign?: string };

const DESC = "Plan a paced campaign: pick services, set quantities and delivery time, shape the runs and pay from your wallet.";

export const Route = createFileRoute("/_authenticated/order")({
  validateSearch: (s: Record<string, unknown>): OrderSearch => {
    const raw = s["platform"] === "twitter" ? "x" : s["platform"];
    const platform = CUSTOMER_PLATFORM_IDS.find((id) => id === raw);
    const curve = asStudioCurve(s["curve"]);
    const hours = Number(s["hours"]);
    return {
      ...(platform ? { platform } : {}),
      ...(typeof s["link"] === "string" ? { link: s["link"].slice(0, 500) } : {}),
      ...(typeof s["qty"] === "string" ? { qty: s["qty"].slice(0, 500) } : {}),
      ...(hours >= 0.5 && hours <= 720 ? { hours } : {}),
      ...(curve ? { curve } : {}),
      ...(typeof s["campaign"] === "string" ? { campaign: s["campaign"].slice(0, 80) } : {}),
    };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(customerCatalogOptions),
  head: () => ({
    meta: [
      { title: "New campaign — Staggerly" },
      { name: "description", content: DESC },
      { property: "og:title", content: "New campaign — Staggerly" },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewOrder,
});

const HOURS = [1, 3, 6, 12, 24, 48, 72];
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
type Line = { on: boolean; serviceId: string; total: string; runs: string; custom: StudioRun[] | null };
const int = (s: string) => Math.max(0, Math.round(Number(s) || 0));

function NewOrder() {
  const initial = Route.useSearch();
  const { platform = "instagram" } = initial;
  const { data: services } = useSuspenseQuery(customerCatalogOptions);
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-10">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase text-primary">Campaign studio</p>
        <h1 className="mt-2 font-logo text-3xl font-semibold">New campaign</h1>
      </header>
      <nav aria-label="Platform" className="mb-6 flex gap-2 overflow-x-auto pb-2">
        {CUSTOMER_PLATFORM_IDS.map((id) => ({ id, p: platformById(id) })).map(({ id, p }) => (
          <Link
            key={p.id}
            to="/order"
            search={{ platform: id }}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium ${p.id === platform ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
          >
            <PlatformIcon platform={p} className="size-5" /> {p.name}
          </Link>
        ))}
      </nav>
      <Studio key={`${platform}:${initial.qty ?? ""}:${initial.hours ?? ""}:${initial.link ?? ""}:${initial.curve ?? ""}`} platform={platform} initial={initial} services={services.filter((s) => s.platform === platform)} />
    </div>
  );
}

function requireStudioCurve(curve: CurveId) {
  const studioCurve = asStudioCurve(curve);
  if (!studioCurve) throw new Error("Pick an audience pattern");
  return studioCurve;
}

const step = (n: string, title: string) => (
  <div className="mb-4 flex items-center gap-3">
    <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{n}</span>
    <h2 className="text-lg font-semibold">{title}</h2>
  </div>
);

function Studio({ platform, services, initial }: { platform: CustomerPlatformId; services: CustomerService[]; initial: OrderSearch }) {
  const p = platformById(platform);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: wallet } = useWallet();
  const [name, setName] = useState(initial.campaign ?? "");
  const [link, setLink] = useState(initial.link ?? "");
  const [hours, setHours] = useState(String(initial.hours ?? 24));
  const [later, setLater] = useState(false);
  const [startLocal, setStartLocal] = useState("");
  const [curve, setCurve] = useState<CurveId>(initial.curve ?? "natural_decay");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [nowMs] = useState(() => Date.now());
  const [lines, setLines] = useState<Partial<Record<MetricId, Line>>>(() => {
    const cheapest = cheapestByMetric(services);
    const quantities = decodeQty(initial.qty);
    const start: Partial<Record<MetricId, Line>> = {};
    for (const metric of STUDIO_METRICS) {
      const total = quantities[metric];
      const svc = cheapest.get(metric);
      if (!total || !svc) continue;
      const rule = rulePlan((initial.hours ?? 24) * 60, [{ metric, total, min: svc.min_qty, max: svc.max_qty }])[0];
      start[metric] = { on: true, serviceId: svc.id, total: String(total), runs: String(rule?.runs ?? 1), custom: null };
    }
    return start;
  });
  const [tab, setTab] = useState<MetricId | null>(null);
  const [note, setNote] = useState(initial.qty ? "Your Copilot plan is ready. Review the services, quantities and runs before placing your order." : "");

  const byMetric = useMemo(() => {
    const m = new Map<MetricId, CustomerService[]>();
    for (const s of [...services].toSorted((a, b) => a.sell_rate - b.sell_rate)) {
      const k = guessMetric(s.name);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return m;
  }, [services]);

  const durationMin = Math.max(0, Math.round(Number(hours) * 60) || 0);
  const scheduled = later && startLocal ? Date.parse(startLocal) : NaN;
  const startMs = Math.ceil(Math.max(Number.isFinite(scheduled) ? scheduled : 0, nowMs + 120000) / 60000) * 60000;
  const patch = (m: MetricId, v: Partial<Line>) =>
    setLines((prev) => ({ ...prev, [m]: { ...(prev[m] ?? { on: false, serviceId: "", total: "", runs: "", custom: null }), ...v } }));

  function toggle(m: MetricId, on: boolean) {
    const svc = byMetric.get(m)?.[0];
    if (!svc) return;
    if (lines[m]?.serviceId) {
      patch(m, { on });
    } else {
      const views = int(lines["views"]?.total ?? "");
      const ratio = TYPICAL_RATIO[m];
      const total = Math.max(svc.min_qty, m === "views" || !ratio || !lines["views"]?.on ? Math.min(1000, svc.max_qty) : Math.round((views * ratio[1]) / 100));
      const plan = rulePlan(durationMin || 1440, [{ metric: m, total, min: svc.min_qty, max: svc.max_qty }])[0];
      patch(m, { on, serviceId: svc.id, total: String(total), runs: String(plan?.runs ?? 1), custom: null });
    }
    if (on) setTab(m);
  }

  const computed = STUDIO_METRICS.filter((m) => lines[m]?.on).flatMap((metric, i) => {
    const line = lines[metric];
    const svc = services.find((s) => s.id === line?.serviceId);
    if (!line || !svc) return [];
    const auto = line.custom
      ? null
      : durationMin >= 30
        ? autoRuns({ metric, total: int(line.total), runs: Math.max(1, int(line.runs)), min: svc.min_qty, max: svc.max_qty, durationMin, curve, startMs, seed: seed + i * 7919, timezone: TZ })
        : { runs: [], error: "Set the delivery time first" };
    const rows = line.custom ?? auto?.runs ?? [];
    const total = rows.reduce((a, r) => a + r.quantity, 0);
    const offsets = new Set(rows.map((r) => r.offsetMin));
    const error =
      auto?.error ??
      (rows.some((r) => r.quantity < svc.min_qty || r.quantity > svc.max_qty)
        ? `Each run must be between ${fmtNum(svc.min_qty)} and ${fmtNum(svc.max_qty)}`
        : rows.some((r) => r.offsetMin >= durationMin)
          ? "Every run must start inside the delivery time"
          : offsets.size !== rows.length
            ? "Two runs cannot start in the same minute"
            : undefined);
    return [{ metric, svc, line, rows, total, error, warning: auto?.warning, price: orderPrice([{ quantity: total, sellRate: svc.sell_rate }]) }];
  });
  const active = computed.find((c) => c.metric === tab) ?? computed[0];
  const price = orderPrice(computed.map((c) => ({ quantity: c.total, sellRate: c.svc.sell_rate })));
  const risk = patternRisk({ durationMin, startMs, timezone: TZ, lines: computed.map((c) => ({ metric: c.metric, runs: c.rows })) });
  const balance = wallet?.balance ?? 0;
  let linkOk = false;
  try {
    linkOk = /^https?:$/.test(new URL(link.trim()).protocol);
  } catch {
    linkOk = false;
  }
  const problems = [
    !name.trim() && "Add a campaign name",
    !linkOk && "Add the full link to your post or profile (starting with https://)",
    durationMin < 30 && "Delivery time must be at least 30 minutes",
    !computed.length && "Switch on at least one engagement type",
    ...computed.map((c) => c.error && `${METRICS[c.metric].label}: ${c.error}`),
  ].filter((x): x is string => typeof x === "string");

  const suggest = useServerFn(suggestCampaignPlan);
  const ai = useMutation({
    mutationFn: () =>
      suggest({ data: { platform: p.name, durationMin, metrics: computed.map((c) => ({ metric: c.metric, total: Math.max(1, c.total || int(c.line.total)), min: c.svc.min_qty, max: c.svc.max_qty })) } }),
    onSuccess: (res) => {
      if (res.curve) setCurve(res.curve);
      setLines((prev) => {
        const next = { ...prev };
        for (const m of res.metrics) {
          const cur = next[m.metric];
          if (cur) next[m.metric] = { ...cur, total: String(m.quantity), runs: String(m.runs), custom: null };
        }
        return next;
      });
      setSeed(Math.floor(Math.random() * 1e9));
      setNote(res.source === "ai" ? res.note : "The AI planner is busy, so a standard plan was applied. You can still edit everything.");
      toast.success(res.source === "ai" ? "AI plan applied" : "Standard plan applied");
    },
    onError: (e) => toast.error(e.message),
  });

  const place = useServerFn(placeCampaign);
  const submit = useMutation({
    mutationFn: () =>
      place({
        data: {
          name: name.trim(),
          link: link.trim(),
          ...(later && Number.isFinite(scheduled) ? { startAt: new Date(startMs).toISOString() } : {}),
          durationMin,
          curve: requireStudioCurve(curve),
          timezone: TZ,
          metrics: computed.map((c) => ({ metric: c.metric, serviceId: c.svc.id, runs: c.rows })),
        },
      }),
    onSuccess: (res) => {
      toast.success(`Order placed — ${fmtMoney(res.price)} paid from your wallet`);
      void qc.invalidateQueries({ queryKey: ["wallet"] });
      void qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
      void qc.invalidateQueries({ queryKey: qk.tasks });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      void navigate({ to: "/tasks/$taskId", params: { taskId: res.id } });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid gap-6">
        <section className="rounded-3xl border bg-card p-5">
          {step("01", "Campaign")}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="c-name">Campaign name</Label>
              <Input id="c-name" maxLength={80} placeholder="Reel launch, 12 March" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="c-link">{p.name} link</Label>
              <Input id="c-link" type="url" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border bg-card p-5">
          {step("02", "Engagement and services")}
          {!services.length && <p className="mb-4 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">No {p.name} services are available yet.</p>}
          <ul className="grid gap-3">
            {STUDIO_METRICS.map((m) => {
              const list = byMetric.get(m) ?? [];
              const line = lines[m];
              const svc = list.find((s) => s.id === line?.serviceId);
              const c = computed.find((x) => x.metric === m);
              return (
                <li key={m} className={`rounded-2xl border p-4 ${line?.on ? "border-primary/50" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: METRICS[m].color }} />
                    <p className="min-w-0 flex-1 font-semibold">{METRICS[m].label}</p>
                    {list.length ? (
                      <Switch checked={!!line?.on} onCheckedChange={(v) => toggle(m, v)} aria-label={`Add ${METRICS[m].label}`} />
                    ) : (
                      <span className="text-xs text-muted-foreground">Not available yet</span>
                    )}
                  </div>
                  {line?.on && (
                    <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_140px_110px]">
                      <div className="grid min-w-0 gap-1.5">
                        <Label>Service</Label>
                        <Select value={line.serviceId} onValueChange={(v) => patch(m, { serviceId: v, custom: null })}>
                          <SelectTrigger aria-label={`${METRICS[m].label} service`} className="w-full min-w-0">
                            <SelectValue placeholder="Choose a service" />
                          </SelectTrigger>
                          <SelectContent className="max-w-[90vw]">
                            {list.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.name} — {fmtMoney(s.sell_rate)} / 1,000
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`q-${m}`}>Quantity</Label>
                        <Input id={`q-${m}`} type="number" className="num" min={svc?.min_qty} value={line.custom ? String(c?.total ?? "") : line.total} onChange={(e) => patch(m, { total: e.target.value, custom: null })} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`r-${m}`}>Runs</Label>
                        <Input id={`r-${m}`} type="number" className="num" min={1} max={MAX_RUNS} value={line.custom ? String(line.custom.length) : line.runs} onChange={(e) => patch(m, { runs: e.target.value, custom: null })} />
                      </div>
                      {svc && (
                        <p className="text-xs text-muted-foreground md:col-span-3">
                          Min {fmtNum(svc.min_qty)} · Max {fmtNum(svc.max_qty)} per run · {fmtMoney(svc.sell_rate)} per 1,000
                          {c ? <span className="num font-semibold text-foreground"> · {fmtMoney(c.price)}</span> : null}
                          {svc.refill && " · Refill available"}
                        </p>
                      )}
                      {(c?.error || c?.warning) && <p className={`text-xs md:col-span-3 ${c.error ? "text-destructive" : "text-muted-foreground"}`}>{c.error ?? c.warning}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-3xl border bg-card p-5">
          {step("03", "Delivery time")}
          <div className="flex flex-wrap gap-2">
            {HOURS.map((h) => (
              <Button key={h} size="sm" variant={Number(hours) === h ? "default" : "outline"} onClick={() => setHours(String(h))}>
                {h}h
              </Button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="c-hours">Deliver over (hours)</Label>
              <Input id="c-hours" type="number" className="num" min={0.5} max={720} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="c-start" className="flex items-center gap-2">
                <Switch checked={later} onCheckedChange={setLater} aria-label="Schedule a start time" /> Start later
              </Label>
              <Input id="c-start" type="datetime-local" disabled={!later} value={startLocal} onChange={(e) => setStartLocal(e.target.value)} />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Starts {fmtTime(startMs, TZ)} · ends {fmtTime(startMs + durationMin * 60000, TZ)} ({TZ})
          </p>
        </section>

        <section className="rounded-3xl border bg-card p-5">
          {step("04", "Audience pattern")}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {STUDIO_CURVES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={curve === id}
                onClick={() => {
                  setCurve(id);
                  setLines((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, custom: null }])));
                }}
                className={`rounded-2xl border p-3 text-left ${curve === id ? "border-primary bg-primary/10" : ""}`}
              >
                <CurveSpark curve={id} className={`h-12 w-full ${curve === id ? "text-primary" : "text-muted-foreground"}`} />
                <p className="mt-2 text-sm font-semibold">{CURVES[id].label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{CURVES[id].desc}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {step("05", "Runs")}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={!computed.length} onClick={() => { setSeed(Math.floor(Math.random() * 1e9)); setLines((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, custom: null }]))); }}>
                <Shuffle /> Reshuffle
              </Button>
              <Button size="sm" disabled={!computed.length || durationMin < 30 || ai.isPending} onClick={() => ai.mutate()}>
                {ai.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} AI plan
              </Button>
            </div>
          </div>
          {note && <p className="mb-4 rounded-2xl bg-primary/10 p-3 text-sm">{note}</p>}
          {!active ? (
            <p className="rounded-2xl bg-muted p-6 text-center text-sm text-muted-foreground">Switch on an engagement type to see its runs.</p>
          ) : (
            <>
              <div className="mb-4 flex gap-2 overflow-x-auto" role="tablist">
                {computed.map((c) => (
                  <button key={c.metric} type="button" role="tab" aria-selected={c.metric === active.metric} onClick={() => setTab(c.metric)} className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${c.metric === active.metric ? "border-primary bg-primary/10 font-semibold" : ""}`}>
                    <span className="size-2 rounded-full" style={{ background: METRICS[c.metric].color }} /> {METRICS[c.metric].label}
                    <span className="num text-xs text-muted-foreground">{fmtNum(c.total)}</span>
                  </button>
                ))}
              </div>
              <DeliveryBars rows={active.rows} durationMin={Math.max(30, durationMin)} startMs={startMs} color={METRICS[active.metric].color} tz={TZ} />
              <div className="mt-4">
                <RunsEditor
                  label={METRICS[active.metric].label}
                  rows={active.rows}
                  min={active.svc.min_qty}
                  max={active.svc.max_qty}
                  durationMin={durationMin}
                  startMs={startMs}
                  tz={TZ}
                  edited={!!active.line.custom}
                  onChange={(rows) => patch(active.metric, { custom: rows })}
                  onReset={() => patch(active.metric, { custom: null })}
                />
              </div>
            </>
          )}
        </section>
      </div>

      <aside className="grid gap-4 xl:sticky xl:top-6">
        <RiskMeter {...risk} />
        <section className="rounded-3xl border bg-card p-5">
          <h3 className="text-sm font-semibold">Order summary</h3>
          <dl className="mt-4 grid gap-2 text-sm">
            {computed.map((c) => (
              <div key={c.metric} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{METRICS[c.metric].label} × {fmtNum(c.total)}</dt>
                <dd className="num">{fmtMoney(c.price)}</dd>
              </div>
            ))}
            <div className="mt-2 flex justify-between gap-3 border-t pt-3 font-semibold">
              <dt>Total</dt>
              <dd className="num" data-testid="order-total">{fmtMoney(price)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted-foreground">
              <dt className="flex items-center gap-1.5"><Wallet className="size-3.5" /> Wallet</dt>
              <dd className="num">{fmtMoney(balance)}</dd>
            </div>
          </dl>
          {wallet?.suspended && <p className="mt-4 text-xs text-destructive">This account is suspended and cannot place orders.</p>}
          {problems.length > 0 && (
            <ul className="mt-4 grid gap-1 text-xs text-muted-foreground">
              {problems.slice(0, 4).map((x) => (
                <li key={x}>• {x}</li>
              ))}
            </ul>
          )}
          {price > balance && !problems.length ? (
            <Button className="mt-4 w-full" asChild>
              <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer"><Wallet /> Add {fmtMoney(price - balance)} to continue</a>
            </Button>
          ) : (
            <Button className="mt-4 w-full" disabled={problems.length > 0 || submit.isPending || !!wallet?.suspended} onClick={() => submit.mutate()}>
              {submit.isPending ? <Loader2 className="animate-spin" /> : <Rocket />} Place order
            </Button>
          )}
          <p className="mt-3 text-[11px] text-muted-foreground">Runs that cannot be delivered are refunded to your wallet.</p>
        </section>
      </aside>
    </div>
  );
}
