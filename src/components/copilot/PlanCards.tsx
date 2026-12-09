import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, Check, Clock3, Leaf, SlidersHorizontal, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CURVES, METRICS, type CurveId } from "@/lib/curves";
import { STUDIO_CURVES, autoRuns, orderPrice, rulePlan } from "@/lib/order-plan";
import { asStudioCurve, encodeQty, type CopilotPlan, type TierId } from "@/lib/copilot-plan";
import { CUSTOMER_PLATFORM_IDS, platformById } from "@/lib/platforms";
import { fmtMoney } from "@/lib/money";
import { fmtNum } from "@/lib/format";
import { CurveSpark } from "@/components/app/Charts";
import { DeliveryBars } from "@/components/order/DeliveryBars";

const ICONS = { light: Leaf, recommended: Check, best: Zap };

export function PlanCards({ plan }: { plan: CopilotPlan }) {
  const navigate = useNavigate();
  const [tier, setTier] = useState<TierId>("recommended");
  const [hours, setHours] = useState(plan.hours);
  const [customCurve, setCustomCurve] = useState<CurveId | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState(false);
  const [startMs] = useState(() => Math.ceil((Date.now() + 120000) / 60000) * 60000);
  const tz = new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const selected = plan.tiers.find((t) => t.id === tier) ?? plan.tiers[0];
  const curve = customCurve ?? selected?.curve ?? "natural_decay";
  const platformId = CUSTOMER_PLATFORM_IDS.find((id) => id === plan.platform);
  const studioCurve = asStudioCurve(curve);
  const lines = selected?.lines.map((l) => ({ ...l, quantity: quantities[l.metric] ?? l.quantity })) ?? [];
  const priced = selected?.price !== null && lines.every((l) => l.rate !== null);
  const price = priced ? orderPrice(lines.map((l) => ({ quantity: l.quantity, sellRate: l.rate ?? 0 }))) : null;
  const primary = lines.find((l) => l.metric === plan.main) ?? lines[0];
  const metric = primary?.metric;
  const quantity = primary?.quantity ?? 0;
  const min = primary?.min ?? 1;
  const max = primary?.max ?? 1;
  const preview = useMemo(() => {
    if (!metric) return { runs: [], error: "No engagement chosen" };
    const rule = rulePlan(hours * 60, [{ metric, total: quantity, min, max }])[0];
    return autoRuns({ metric, total: quantity, runs: rule?.runs ?? 1, min, max, durationMin: Math.round(hours * 60), curve, startMs, seed: 7391, timezone: tz });
  }, [metric, quantity, min, max, hours, curve, startMs, tz]);
  const invalid = lines.some((l) => l.quantity < l.min || l.quantity > l.max * 200);

  return (
    <div className="w-full min-w-0 space-y-5" data-testid="copilot-plans">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><span className="copilot-live-dot" /> {platformById(plan.platform).name} · Campaign options</div>
      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Strategy tier">
        {plan.tiers.map((t) => {
          const Icon = ICONS[t.id];
          return (
            <Button key={t.id} type="button" role="radio" aria-checked={tier === t.id} variant="outline" className={`copilot-tier h-auto min-w-0 flex-col items-start gap-2 rounded-3xl p-4 text-left whitespace-normal ${tier === t.id ? "copilot-tier-selected" : ""}`} onClick={() => { setTier(t.id); setCustomCurve(null); setQuantities({}); }}>
              <span className="flex w-full items-center justify-between gap-2"><Icon className="size-4 text-primary" />{tier === t.id && <span className="text-[10px] font-semibold uppercase text-primary">Selected</span>}</span>
              <span className="text-sm font-semibold leading-snug">{t.label}</span>
              <span className="text-xs font-normal text-muted-foreground">{t.blurb}</span>
              <CurveSpark curve={t.curve} className="my-1 h-10 w-full text-primary" />
              <span className="text-xs font-normal text-muted-foreground">{t.lines.map((l) => `${fmtNum(l.quantity)} ${METRICS[l.metric].label.toLowerCase()}`).join(" + ")}</span>
              <span className="mt-1 text-base font-semibold">{t.price === null ? "Not available yet" : fmtMoney(t.price)}</span>
            </Button>
          );
        })}
      </div>
      <div className="border-y border-border py-5">
        <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm font-medium"><Clock3 className="size-4 text-primary" /> Delivery time</p><div className="flex items-center gap-2"><Input aria-label="Delivery hours" type="number" min={0.5} max={720} step={0.5} value={hours} onChange={(e) => setHours(Math.max(0.5, Math.min(720, Number(e.target.value) || 0.5)))} className="h-8 w-20 text-right" /><span className="text-xs text-muted-foreground">hours</span></div></div>
        <Slider aria-label="Delivery duration" min={1} max={72} step={1} value={[Math.min(hours, 72)]} onValueChange={(v) => setHours(v[0] ?? 24)} className="my-5" />
        <div className="flex flex-wrap justify-between gap-2">{[6, 12, 24, 48, 72].map((h) => <Button key={h} variant={h === hours ? "secondary" : "ghost"} size="sm" onClick={() => setHours(h)}>{h}h</Button>)}</div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-medium">Delivery rhythm</p><Select value={curve} onValueChange={(v) => setCustomCurve(STUDIO_CURVES.find((c) => c === v) ?? null)}><SelectTrigger aria-label="Delivery pattern" className="w-48"><SelectValue /></SelectTrigger><SelectContent>{STUDIO_CURVES.map((c) => <SelectItem key={c} value={c}>{CURVES[c].label}</SelectItem>)}</SelectContent></Select></div>
      <DeliveryBars rows={preview.runs} durationMin={Math.round(hours * 60)} startMs={startMs} color="var(--primary)" tz={tz} />
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><span>{preview.runs.length} runs · {fmtNum(quantity)} {metric ? METRICS[metric].label.toLowerCase() : ""} · {CURVES[curve].desc}</span><Button variant="ghost" size="sm" onClick={() => setEdit(!edit)} aria-expanded={edit}><SlidersHorizontal /> Edit quantities</Button></div>
      {edit && <div className="grid gap-3 sm:grid-cols-2">{lines.map((l) => <label key={l.metric} className="grid gap-1.5 text-xs font-medium">{METRICS[l.metric].label}<Input type="number" aria-label={`Plan ${METRICS[l.metric].label}`} min={l.min} max={l.max * 200} value={l.quantity} onChange={(e) => setQuantities((p) => ({ ...p, [l.metric]: Math.max(0, Math.round(Number(e.target.value))) }))} /><span className="font-normal text-muted-foreground">Min {fmtNum(l.min)} · max {fmtNum(l.max)} per run</span></label>)}</div>}
      {plan.missing.length > 0 && <p className="text-xs text-muted-foreground">Not available yet: {plan.missing.map((m) => METRICS[m].label.toLowerCase()).join(", ")}. They are not included in the price.</p>}
      {(preview.error || invalid) && <p className="text-xs text-destructive">{invalid ? "Keep quantities within the service limits." : preview.error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4"><div><p className="text-xs text-muted-foreground">Estimated total</p><p className="mt-1 text-xl font-semibold">{price === null ? "Not available yet" : fmtMoney(price)}</p></div><Button disabled={price === null || invalid || !!preview.error} onClick={() => void navigate({ to: "/order", search: { ...(platformId ? { platform: platformId } : {}), link: plan.link, qty: encodeQty(lines), hours, ...(studioCurve ? { curve: studioCurve } : {}), campaign: `${platformById(plan.platform).name} · ${selected?.label ?? "Campaign"}` } })}>Apply to order <ArrowUpRight /></Button></div>
      <p className="text-[11px] text-muted-foreground">Natural-looking pacing is not a promise of real audiences or guaranteed reach. Final services, price and runs are reviewed before payment.</p>
    </div>
  );
}
