import { useState } from "react";
import { Activity, ArrowUpRight, Waves, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

const CURVES = {
  organic: "M0 174 C30 174 30 158 60 157 S95 160 120 139 S150 142 180 115 S210 123 240 95 S275 102 300 72 S330 84 360 47 S398 52 430 22",
  viral: "M0 174 C70 174 85 172 120 169 S155 163 175 153 S200 100 220 56 S243 9 262 15 S282 66 310 60 S350 36 375 30 S409 21 430 18",
};

export function PacingShowcase() {
  const [mode, setMode] = useState<"organic" | "viral">("organic");
  return (
    <div className="showcase-wrap">
      <span className="floating-badge badge-views"><Activity className="size-3.5" /> Every view. In rhythm.</span>
      <article className="optical-surface pacing-showcase" aria-label="Interactive pacing preview">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="optical-eyebrow">ENGAGEMENT FLOW</p><h2 className="mt-1 text-base font-semibold">A more natural rhythm.</h2></div>
          <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground"><span className="optical-live-dot" /> LIVE PREVIEW</span>
        </div>
        <div className="curve-selector mt-5 flex w-fit gap-1" role="group" aria-label="Pacing curve">
          <Button variant="ghost" size="sm" aria-pressed={mode === "organic"} onClick={() => setMode("organic")}><Waves /> Organic</Button>
          <Button variant="ghost" size="sm" aria-pressed={mode === "viral"} onClick={() => setMode("viral")}><Zap /> Viral</Button>
        </div>
        <div className="curve-chart mt-5">
          <div className="curve-y-labels"><span>High</span><span>Engagement</span><span>Low</span></div>
          <svg viewBox="0 0 430 190" role="img" aria-label={`${mode === "organic" ? "Organic gradually rising" : "Viral rapidly peaking"} engagement curve`}>
            <defs><linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--optical-ink)" stopOpacity="0.16" /><stop offset="100%" stopColor="var(--optical-ink)" stopOpacity="0" /></linearGradient></defs>
            {[25, 75, 125, 175].map(y => <line key={y} x1="0" x2="430" y1={y} y2={y} className="curve-grid" />)}
            <g key={mode}>
              <path d={`${CURVES[mode]} L430 190 L0 190 Z`} fill="url(#curve-fill)" className="curve-area" />
              <path d={CURVES[mode]} fill="none" className="curve-line" pathLength="1" />
              <path d={CURVES[mode]} fill="none" className="curve-tracer" pathLength="1" />
            </g>
          </svg>
        </div>
        <div className="ml-10 flex justify-between text-[10px] text-muted-foreground"><span>Start</span><span>Delivery timeline</span><span>Finish</span></div>
        <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs"><span className="text-muted-foreground">{mode === "organic" ? "Gradual waves. Steady momentum." : "A fast rise. A measured taper."}</span><ArrowUpRight className="size-4" /></div>
      </article>
      <span className="floating-badge badge-pace"><Waves className="size-3.5" /> Naturally paced</span>
    </div>
  );
}