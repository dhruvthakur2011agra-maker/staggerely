import { asStudioCurve } from "@/lib/copilot-plan";
import { Link } from "@tanstack/react-router";
import { PlatformIcon } from "@/components/app/PlatformIcon";
import { CUSTOMER_PLATFORM_IDS, platformById, type CustomerPlatformId } from "@/lib/platforms";
import { Loader2, Rocket, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CurveSpark } from "@/components/app/Charts";
import { ReelPreflight } from "./ReelPreflight";
import { CURVES, METRICS, type CurveId, type MetricId } from "@/lib/curves";
import { STUDIO_CURVES } from "@/lib/order-plan";
import { SUPPORT_URL } from "@/lib/support";
import type { ReelSnapshot } from "@/lib/reel-telemetry";
import { fmtMoney } from "@/lib/money";
import { fmtNum, fmtTime } from "@/lib/format";
const HOURS = [1, 3, 6, 12, 24, 48, 72];
const step = (n: string, title: string) => (
  <div className="mb-4 flex items-center gap-3">
    <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
      {n}
    </span>
    <h2 className="text-lg font-semibold">{title}</h2>
  </div>
);
export function CampaignFields({
  name,
  setName,
  link,
  setLink,
  platform,
  platformName,
  setSnapshot,
}: {
  name: string;
  setName: (v: string) => void;
  link: string;
  setLink: (v: string) => void;
  platform: string;
  platformName: string;
  setSnapshot: (v: ReelSnapshot | null) => void;
}) {
  return (
    <section className="rounded-3xl border bg-card p-5">
      {step("01", "Campaign")}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="c-name">Campaign name</Label>
          <Input
            id="c-name"
            maxLength={80}
            placeholder="Reel launch, 12 March"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-link">{platformName} link</Label>
          <Input
            id="c-link"
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </div>
      </div>
      {platform === "instagram" && <ReelPreflight link={link} onSnapshot={setSnapshot} />}
    </section>
  );
}
export function DeliveryTimeFields({
  hours,
  setHours,
  later,
  setLater,
  startLocal,
  setStartLocal,
  startMs,
  durationMin,
  timezone,
}: {
  hours: string;
  setHours: (v: string) => void;
  later: boolean;
  setLater: (v: boolean) => void;
  startLocal: string;
  setStartLocal: (v: string) => void;
  startMs: number;
  durationMin: number;
  timezone: string;
}) {
  return (
    <section className="rounded-3xl border bg-card p-5">
      {step("03", "Delivery time")}
      <div className="flex flex-wrap gap-2">
        {HOURS.map((h) => (
          <Button
            key={h}
            size="sm"
            variant={Number(hours) === h ? "default" : "outline"}
            onClick={() => setHours(String(h))}
          >
            {h}h
          </Button>
        ))}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="c-hours">Deliver over (hours)</Label>
          <Input
            id="c-hours"
            type="number"
            className="num"
            min={0.5}
            max={720}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-start" className="flex items-center gap-2">
            <Switch checked={later} onCheckedChange={setLater} aria-label="Schedule a start time" />{" "}
            Start later
          </Label>
          <Input
            id="c-start"
            type="datetime-local"
            disabled={!later}
            value={startLocal}
            onChange={(e) => setStartLocal(e.target.value)}
          />
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Starts {fmtTime(startMs, timezone)} · ends{" "}
        {fmtTime(startMs + durationMin * 60000, timezone)} ({timezone})
      </p>
    </section>
  );
}
export function AudiencePatternPicker({
  curve,
  onChange,
}: {
  curve: CurveId;
  onChange: (v: CurveId) => void;
}) {
  return (
    <section className="rounded-3xl border bg-card p-5">
      {step("04", "Audience pattern")}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STUDIO_CURVES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={curve === id}
            onClick={() => onChange(id)}
            className={`rounded-2xl border p-3 text-left ${curve === id ? "border-primary bg-primary/10" : ""}`}
          >
            <CurveSpark
              curve={id}
              className={`h-12 w-full ${curve === id ? "text-primary" : "text-muted-foreground"}`}
            />
            <p className="mt-2 text-sm font-semibold">{CURVES[id].label}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{CURVES[id].desc}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
export function CampaignSummary({
  computed,
  price,
  balance,
  suspended,
  problems,
  pending,
  onSubmit,
}: {
  computed: { metric: MetricId; total: number; price: number }[];
  price: number;
  balance: number;
  suspended: boolean;
  problems: string[];
  pending: boolean;
  onSubmit: () => void;
}) {
  return (
    <section className="rounded-3xl border bg-card p-5">
      <h3 className="text-sm font-semibold">Order summary</h3>
      <dl className="mt-4 grid gap-2 text-sm">
        {computed.map((c) => (
          <div key={c.metric} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              {METRICS[c.metric].label} × {fmtNum(c.total)}
            </dt>
            <dd className="num">{fmtMoney(c.price)}</dd>
          </div>
        ))}
        <div className="mt-2 flex justify-between gap-3 border-t pt-3 font-semibold">
          <dt>Total</dt>
          <dd className="num" data-testid="order-total">
            {fmtMoney(price)}
          </dd>
        </div>
        <div className="flex justify-between gap-3 text-muted-foreground">
          <dt className="flex items-center gap-1.5">
            <Wallet className="size-3.5" /> Wallet
          </dt>
          <dd className="num">{fmtMoney(balance)}</dd>
        </div>
      </dl>
      {suspended && (
        <p className="mt-4 text-xs text-destructive">
          This account is suspended and cannot place orders.
        </p>
      )}
      {problems.length > 0 && (
        <ul className="mt-4 grid gap-1 text-xs text-muted-foreground">
          {problems.slice(0, 4).map((x) => (
            <li key={x}>• {x}</li>
          ))}
        </ul>
      )}
      {price > balance && !problems.length ? (
        <Button className="mt-4 w-full" asChild>
          <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
            <Wallet /> Add {fmtMoney(price - balance)} to continue
          </a>
        </Button>
      ) : (
        <Button
          className="mt-4 w-full"
          disabled={problems.length > 0 || pending || suspended}
          onClick={() => onSubmit()}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Rocket />} Place order
        </Button>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Runs that cannot be delivered are refunded to your wallet.
      </p>
    </section>
  );
}

export function OrderStep({ n, title }: { n: string; title: string }) {
  return step(n, title);
}
export function CampaignNavigation({ platform }: { platform: CustomerPlatformId }) {
  return (
    <>
      {" "}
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
    </>
  );
}

export function requireStudioCurve(curve: CurveId) {
  const studioCurve = asStudioCurve(curve);
  if (!studioCurve) throw new Error("Pick an audience pattern");
  return studioCurve;
}

export type OrderSearch = {
  platform?: CustomerPlatformId;
  link?: string;
  qty?: string;
  hours?: number;
  curve?: (typeof STUDIO_CURVES)[number];
  campaign?: string;
};
