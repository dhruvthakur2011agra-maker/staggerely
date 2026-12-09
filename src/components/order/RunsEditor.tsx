import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtDuration, fmtNum, fmtTime } from "@/lib/format";
import { MAX_RUNS, type StudioRun } from "@/lib/order-plan";

export function RunsEditor({ label, rows, min, max, durationMin, startMs, tz, edited, onChange, onReset }: {
  label: string; rows: StudioRun[]; min: number; max: number; durationMin: number; startMs: number; tz: string;
  edited: boolean; onChange: (rows: StudioRun[]) => void; onReset: () => void;
}) {
  const set = (i: number, patch: Partial<StudioRun>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => {
    const last = rows[rows.length - 1];
    const offset = Math.min(durationMin - 1, (last?.offsetMin ?? 0) + Math.max(1, Math.round(durationMin / (rows.length + 1))));
    onChange([...rows, { offsetMin: offset, quantity: min }]);
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {rows.length} runs · {fmtNum(rows.reduce((a, r) => a + r.quantity, 0))} {label.toLowerCase()} · each run {fmtNum(min)}–{fmtNum(max)}
        </p>
        <div className="flex gap-2">
          {edited && (
            <Button variant="ghost" size="sm" onClick={onReset}>
              <RotateCcw /> Reset to auto
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={add} disabled={rows.length >= MAX_RUNS}>
            <Plus /> Add run
          </Button>
        </div>
      </div>
      <div className="mt-3 max-h-80 overflow-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Goes out</th>
              <th className="px-3 py-2 font-medium">Minutes after start</th>
              <th className="px-3 py-2 font-medium">Quantity</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const badQty = r.quantity < min || r.quantity > max;
              const badTime = r.offsetMin < 0 || r.offsetMin >= durationMin || rows.some((o, j) => j !== i && o.offsetMin === r.offsetMin);
              return (
                <tr key={i}>
                  <td className="num px-3 py-1.5 text-xs text-muted-foreground">{i + 1}</td>
                  <td className="num px-3 py-1.5 text-xs">
                    {fmtTime(startMs + r.offsetMin * 60000, tz)}
                    <span className="block text-muted-foreground">+{fmtDuration(r.offsetMin)}</span>
                  </td>
                  <td className="px-3 py-1.5">
                    <Input type="number" min={0} max={durationMin - 1} aria-label={`${label} run ${i + 1} minutes after start`} aria-invalid={badTime} className={`num h-8 w-24 ${badTime ? "border-destructive" : ""}`} value={r.offsetMin} onChange={(e) => set(i, { offsetMin: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                  </td>
                  <td className="px-3 py-1.5">
                    <Input type="number" min={min} max={max} aria-label={`${label} run ${i + 1} quantity`} aria-invalid={badQty} className={`num h-8 w-28 ${badQty ? "border-destructive" : ""}`} value={r.quantity} onChange={(e) => set(i, { quantity: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <Button variant="ghost" size="icon" className="size-8" aria-label={`Remove ${label} run ${i + 1}`} disabled={rows.length <= 1} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
