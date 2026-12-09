import { streamResponse } from "@lovable.dev/ai-gateway";
import { CURVES, type CurveId, type MetricId } from "./curves";
import { STUDIO_CURVES, TYPICAL_RATIO } from "./order-plan";

type Line = { metric: MetricId; total: number; min: number; max: number };
export type AiCampaign = { curve: CurveId; note: string; metrics: { metric: string; runs: number; quantity: number }[] };

/** Asks the model for a delivery curve, run counts and engagement quantities. Returns null on any failure. */
export async function draftCampaign(platform: string, durationMin: number, lines: Line[]): Promise<AiCampaign | null> {
  const prompt = `You plan organic-looking delivery for a ${platform} post promoted over ${Math.round(durationMin / 6) / 10} hours.
Curves: ${STUDIO_CURVES.map((c) => `${c} (${CURVES[c].desc})`).join("; ")}.
Requested: ${lines.map((l) => `${l.metric} ${l.total} (each run between ${l.min} and ${l.max})`).join("; ")}.
Usual engagement as % of views: ${Object.entries(TYPICAL_RATIO).map(([k, v]) => `${k} ${v[0]}-${v[2]}`).join(", ")}.
Pick the one curve that fits best. For every requested metric return how many runs to split it into (more runs for longer durations, never so many that a run falls under its minimum) and a quantity. Keep the views quantity as requested; set the other quantities to a believable share of views for this platform. Add one plain sentence explaining the plan. Return JSON.`;
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      input: [{ role: "user", content: prompt }],
      text: {
        format: {
          type: "json_schema",
          name: "campaign_plan",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["curve", "note", "metrics"],
            properties: {
              curve: { type: "string", enum: [...STUDIO_CURVES] },
              note: { type: "string" },
              metrics: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["metric", "runs", "quantity"],
                  properties: { metric: { type: "string" }, runs: { type: "number" }, quantity: { type: "number" } },
                },
              },
            },
          },
        },
      },
    });
    let text = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") text += ev.delta;
    }
    const parsed = JSON.parse(text) as Partial<AiCampaign>;
    const curve = STUDIO_CURVES.find((c) => c === parsed.curve);
    if (!curve || !Array.isArray(parsed.metrics)) return null;
    return { curve, note: typeof parsed.note === "string" ? parsed.note.slice(0, 300) : "", metrics: parsed.metrics };
  } catch (e) {
    console.error("AI campaign planner failed, using rule-based plan", e);
    return null;
  }
}
