import { LAYER_IDS, metricOf } from "@/lib/curves";
import { useNow } from "@/hooks/use-now";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2, AlertTriangle, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CurveSpark, MetricSmallMultiples } from "@/components/app/Charts";
import { usePanels, useServices, useSettings, qk } from "@/hooks/use-data";
import { useBundle, bundle } from "@/hooks/use-bundle";
import { createDraftTask } from "@/lib/tasks.functions";
import {
  CURVES,
  CURVE_IDS,
  LAYERS,
  METRICS,
  METRIC_IDS,
  feasibility,
  planMetric,
  type CurveId,
  type LayerId,
  type MetricId,
} from "@/lib/curves";
import { errMsg, fmtDuration } from "@/lib/format";
import { useAdmin } from "@/hooks/use-admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tasks/new")({
  head: () => ({
    meta: [
      { title: "New task — Staggerly" },
      { name: "description", content: "Plan a new drip-feed delivery." },
      { property: "og:title", content: "New task — Staggerly" },
      { property: "og:description", content: "Plan a new drip-feed delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TaskEntry,
});

function TaskEntry() {
  const { data: isAdmin, isPending } = useAdmin();
  if (isPending) return null;
  return isAdmin ? <NewTask /> : <Navigate to="/order" replace />;
}

type Row = {
  key: number;
  metric: MetricId;
  panelId: string;
  serviceId: string;
  total: string;
  runs: string;
  qtyVar: number;
  gapVar: number;
  lagMin: string;
};
type SvcInfo = { name: string; min: number; max: number } | null | undefined;

function MetricRow({
  row,
  panels,
  used,
  onChange,
  onRemove,
  onInfo,
}: {
  row: Row;
  panels: { id: string; name: string }[];
  used: MetricId[];
  onChange: (r: Row) => void;
  onRemove: () => void;
  onInfo: (i: SvcInfo) => void;
}) {
  const { data: services, isLoading } = useServices(row.panelId || undefined);
  const svc = row.serviceId.trim()
    ? services?.find((s) => s.service_id === row.serviceId.trim())
    : undefined;
  const info: SvcInfo = isLoading
    ? undefined
    : svc
      ? { name: svc.name, min: svc.min_qty, max: svc.max_qty }
      : row.serviceId.trim()
        ? null
        : undefined;
  useEffect(() => onInfo(info), [info?.name, info?.min, info?.max, info === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Number(row.total) || 0,
    runs = Number(row.runs) || 0;
  const f = info && total > 0 && runs > 0 ? feasibility(total, runs, info.min, info.max) : null;
  const color = METRICS[row.metric].color;
  return (
    <div className="rounded-2xl border bg-card p-5" style={{ borderLeft: `4px solid ${color}` }}>
      <div className="grid grid-cols-[140px_160px_120px_minmax(0,1fr)_auto] items-end gap-3">
        <div className="grid gap-1.5">
          <Label>Metric</Label>
          <Select
            value={row.metric}
            onValueChange={(v) =>
              onChange({
                ...row,
                metric: metricOf(v),
                lagMin: String(METRICS[metricOf(v)].defaultLag),
              })
            }
          >
            <SelectTrigger aria-label="Metric">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METRIC_IDS.map((m) => (
                <SelectItem key={m} value={m} disabled={m !== row.metric && used.includes(m)}>
                  {METRICS[m].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Panel</Label>
          <Select value={row.panelId} onValueChange={(v) => onChange({ ...row, panelId: v })}>
            <SelectTrigger aria-label="Panel">
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {panels.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`svc-${row.key}`}>Service ID</Label>
          <Input
            id={`svc-${row.key}`}
            className="num"
            inputMode="numeric"
            value={row.serviceId}
            onChange={(e) => onChange({ ...row, serviceId: e.target.value })}
          />
        </div>
        <div className="min-w-0 pb-2 text-sm">
          {info === null && <span className="text-destructive">Not found on this panel</span>}
          {info && (
            <span className="block truncate">
              <span className="font-medium">{info.name}</span>{" "}
              <span className="num text-muted-foreground">
                · min {info.min} · max {info.max}
              </span>
            </span>
          )}
          {info === undefined && row.serviceId && (
            <span className="text-muted-foreground">Looking up…</span>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove ${METRICS[row.metric].label}`}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-[120px_100px_120px_1fr_1fr] items-end gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor={`tot-${row.key}`}>Total</Label>
          <Input
            id={`tot-${row.key}`}
            className="num"
            type="number"
            min={1}
            value={row.total}
            onChange={(e) => onChange({ ...row, total: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`runs-${row.key}`}>Runs</Label>
          <Input
            id={`runs-${row.key}`}
            className="num"
            type="number"
            min={1}
            value={row.runs}
            onChange={(e) => onChange({ ...row, runs: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`lag-${row.key}`}>Starts after (min)</Label>
          <Input
            id={`lag-${row.key}`}
            className="num"
            type="number"
            min={0}
            value={row.lagMin}
            onChange={(e) => onChange({ ...row, lagMin: e.target.value })}
          />
        </div>
        <div className="grid gap-2">
          <Label>
            Batch size randomness <span className="num text-muted-foreground">±{row.qtyVar}%</span>
          </Label>
          <Slider
            min={0}
            max={80}
            step={5}
            value={[row.qtyVar]}
            onValueChange={([v]) => onChange({ ...row, qtyVar: v ?? 0 })}
            aria-label="Batch size randomness"
          />
        </div>
        <div className="grid gap-2">
          <Label>
            Gap randomness <span className="num text-muted-foreground">±{row.gapVar}%</span>
          </Label>
          <Slider
            min={0}
            max={80}
            step={5}
            value={[row.gapVar]}
            onValueChange={([v]) => onChange({ ...row, gapVar: v ?? 0 })}
            aria-label="Gap randomness"
          />
        </div>
      </div>
      {f && !f.ok && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="size-4" />
          {f.reason}
        </p>
      )}
      {f && f.ok && f.warning && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-warning/15 px-3 py-2 text-sm">
          <AlertTriangle className="size-4" />
          {f.warning}
          <button
            className="ml-auto font-semibold text-primary"
            onClick={() => onChange({ ...row, runs: String(f.effectiveRuns) })}
          >
            Use {f.effectiveRuns} runs
          </button>
        </p>
      )}
    </div>
  );
}

function NewTask() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: panels = [], isLoading } = usePanels();
  const { data: settings } = useSettings();
  const items = useBundle();
  const create = useServerFn(createDraftTask);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [startLater, setStartLater] = useState(false);
  const [startAt, setStartAt] = useState("");
  const [hours, setHours] = useState("24");
  const [curve, setCurve] = useState<CurveId>("natural_decay");
  const [layers, setLayers] = useState<LayerId[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [infos, setInfos] = useState<Record<number, SvcInfo>>({});

  useEffect(() => {
    if (rows.length || !panels.length) return;
    const qv = settings?.qty_variance ?? 30,
      gv = settings?.gap_variance ?? 40;
    const seed = items.length
      ? items
      : [{ metric: "views" as MetricId, panelId: panels[0]?.id ?? "", serviceId: "" }];
    setRows(
      seed.map((b, i) => ({
        key: i,
        metric: b.metric,
        panelId: b.panelId,
        serviceId: b.serviceId,
        total: "",
        runs: b.metric === "views" ? "14" : "5",
        qtyVar: qv,
        gapVar: gv,
        lagMin: String(METRICS[b.metric].defaultLag),
      })),
    );
  }, [panels, items, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = useNow();
  const durationMin = Math.round((Number(hours) || 0) * 60);
  const startMs = startLater && startAt ? new Date(startAt).getTime() : now + 120000;
  const preview = useMemo(() => {
    try {
      return rows.flatMap((r, i) => {
        const info = infos[r.key];
        const total = Number(r.total),
          runs = Number(r.runs);
        if (!info || !total || !runs || !durationMin) return [];
        const f = feasibility(total, runs, info.min, info.max);
        if (!f.ok) return [];
        const p = planMetric({
          total,
          runs,
          min: info.min,
          max: info.max,
          startMs,
          durationMin,
          lagMin: Number(r.lagMin) || 0,
          curve,
          layers,
          qtyVar: r.qtyVar,
          gapVar: r.gapVar,
          seed: 11 + i,
          timezone: settings?.timezone ?? "UTC",
          quietStart: settings?.quiet_start ?? 1,
          quietEnd: settings?.quiet_end ?? 6,
        });
        return [{ metric: r.metric, total, runs: p.runs.map((x) => ({ ...x, sent: false })) }];
      });
    } catch {
      return [];
    }
  }, [rows, infos, durationMin, startMs, curve, layers, settings]);

  const problems: string[] = [];
  if (!name.trim()) problems.push("Give the task a name");
  if (!URL.canParse(link)) problems.push("Enter the target link");
  if (durationMin < 10) problems.push("Duration must be at least 10 minutes");
  if (startLater && (!startAt || new Date(startAt).getTime() < now))
    problems.push("Pick a start time in the future");
  rows.forEach((r) => {
    const info = infos[r.key];
    if (!r.panelId || !info)
      problems.push(`${METRICS[r.metric].label}: choose a panel and a valid service ID`);
    else {
      const f = feasibility(Number(r.total) || 0, Number(r.runs) || 0, info.min, info.max);
      if (!Number(r.total) || !Number(r.runs))
        problems.push(`${METRICS[r.metric].label}: enter total and runs`);
      else if (!f.ok) problems.push(`${METRICS[r.metric].label}: ${f.reason}`);
    }
    if ((Number(r.lagMin) || 0) >= durationMin)
      problems.push(`${METRICS[r.metric].label}: start delay must be shorter than the duration`);
  });

  const m = useMutation({
    mutationFn: () =>
      create({
        data: {
          name,
          link,
          startAt: new Date(startMs).toISOString(),
          durationMin,
          curve,
          layers,
          metrics: rows.map((r) => ({
            metric: r.metric,
            panelId: r.panelId,
            serviceId: r.serviceId.trim(),
            total: Number(r.total),
            runs: Number(r.runs),
            qtyVar: r.qtyVar,
            gapVar: r.gapVar,
            lagMin: Number(r.lagMin) || 0,
          })),
        },
      }),
    onSuccess: (res) => {
      bundle.clear();
      void qc.invalidateQueries({ queryKey: qk.tasks });
      res.warnings.forEach((w) => toast.warning(w));
      if (!res.review)
        toast.warning("Draft created, but its AI review is unavailable. Retry it before approval.");
      else if (res.review.flags.length) toast.warning(res.review.summary);
      void navigate({ to: "/tasks/$taskId", params: { taskId: res.id } });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (!isLoading && !panels.length)
    return (
      <>
        <PageHeader title="New task" />
        <div className="p-8">
          <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
            <h2 className="text-lg font-bold">Connect a panel first</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Tasks send orders to your SMM panel, so you'll need one connected.
            </p>
            <Button asChild className="mt-5">
              <Link to="/panels">Connect a panel</Link>
            </Button>
          </div>
        </div>
      </>
    );

  const used = rows.map((r) => r.metric);
  return (
    <>
      <PageHeader
        title="New task"
        actions={
          <Button disabled={problems.length > 0 || m.isPending} onClick={() => m.mutate()}>
            <Wand2 /> {m.isPending ? "Planning & reviewing…" : "Draft plan with AI"}
          </Button>
        }
      />
      <div className="grid gap-8 p-8">
        <section className="grid grid-cols-[1fr_1.5fr] gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="tname">Task name</Label>
            <Input
              id="tname"
              maxLength={80}
              placeholder="Reel launch — Dec 6"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tlink">Target link</Label>
            <Input
              id="tlink"
              type="url"
              placeholder="https://instagram.com/reel/…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dur">Total delivery duration (hours)</Label>
            <Input
              id="dur"
              className="num"
              type="number"
              min={0.2}
              step={0.5}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
            <span className="text-xs text-muted-foreground">{fmtDuration(durationMin)}</span>
          </div>
          <div className="grid gap-1.5">
            <Label>Start</Label>
            <div className="flex h-9 items-center gap-3">
              <Switch id="later" checked={startLater} onCheckedChange={setStartLater} />
              <Label htmlFor="later" className="font-normal">
                {startLater ? "At a set time" : "Right after approval"}
              </Label>
              {startLater && (
                <Input
                  type="datetime-local"
                  aria-label="Start time"
                  className="w-56"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                />
              )}
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-bold">Growth curve</h2>
          <p className="text-sm text-muted-foreground">
            Pick a shape instead of typing per-run numbers. The AI planner adds natural irregularity
            on top.
          </p>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {CURVE_IDS.map((c) => (
              <button
                key={c}
                onClick={() => setCurve(c)}
                aria-pressed={curve === c}
                className={cn(
                  "rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary",
                  curve === c && "border-primary ring-2 ring-primary/30",
                )}
              >
                <CurveSpark
                  curve={c}
                  className={cn(
                    "h-8 w-full",
                    curve === c ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <span className="mt-2 block text-sm font-semibold">{CURVES[c].label}</span>
                <span className="block text-xs text-muted-foreground">{CURVES[c].desc}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-6">
            {LAYER_IDS.map((l) => (
              <label key={l} className="flex items-center gap-2 text-sm">
                <Switch
                  checked={layers.includes(l)}
                  onCheckedChange={(v) =>
                    setLayers(v ? [...layers, l] : layers.filter((x) => x !== l))
                  }
                />
                <span className="font-medium">{LAYERS[l].label}</span>
                <span className="text-muted-foreground">{LAYERS[l].desc}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="grid gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Engagement bundle</h2>
              <p className="text-sm text-muted-foreground">
                Each metric has its own service, total and randomness. Engagement starts after
                views, so it trails them.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={rows.length >= 5}
              onClick={() => {
                const next = METRIC_IDS.find((x) => !used.includes(x)) ?? "likes";
                setRows([
                  ...rows,
                  {
                    key: Date.now(),
                    metric: next,
                    panelId: panels[0]?.id ?? "",
                    serviceId: "",
                    total: "",
                    runs: "5",
                    qtyVar: settings?.qty_variance ?? 30,
                    gapVar: settings?.gap_variance ?? 40,
                    lagMin: String(METRICS[next].defaultLag),
                  },
                ]);
              }}
            >
              <Plus /> Add metric
            </Button>
          </div>
          {rows.map((r) => (
            <MetricRow
              key={r.key}
              row={r}
              panels={panels}
              used={used}
              onChange={(nr) => setRows(rows.map((x) => (x.key === r.key ? nr : x)))}
              onRemove={() => setRows(rows.filter((x) => x.key !== r.key))}
              onInfo={(i) => setInfos((s) => ({ ...s, [r.key]: i }))}
            />
          ))}
        </section>

        <section>
          <h2 className="font-bold">Rough preview</h2>
          <p className="text-sm text-muted-foreground">
            Rule-based sketch from your inputs. The AI draft on the next screen will differ slightly
            — you'll review and edit it before anything is sent.
          </p>
          <div className="mt-3">
            {preview.length ? (
              <MetricSmallMultiples
                metrics={preview}
                startMs={startMs}
                endMs={startMs + durationMin * 60000}
                tz={settings?.timezone ?? "UTC"}
              />
            ) : (
              <div className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                Fill in a service, total and runs to see the curve.
              </div>
            )}
          </div>
        </section>
        {problems.length > 0 && (
          <ul className="list-inside list-disc text-sm text-muted-foreground">
            {problems.slice(0, 6).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
