import { createFileRoute } from "@tanstack/react-router";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { z } from "zod";
import type { CopilotMessage } from "@/lib/copilot-chat";

const body = z.object({ threadId: z.string().uuid(), text: z.string().trim().min(1).max(4000) });

export const Route = createFileRoute("/api/copilot")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { userFromRequest, runCopilot, safeError } = await import("@/lib/copilot.server");
        const user = await userFromRequest(request);
        if (!user) return new Response("Unauthorized", { status: 401 });
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });
        const { data: thread } = await user.db.from("copilot_threads").select("id").eq("id", parsed.data.threadId).maybeSingle();
        if (!thread) return new Response("Not found", { status: 404 });
        const stream = createUIMessageStream<CopilotMessage>({
          execute: async ({ writer }) => {
            let open = false;
            await runCopilot({
              ...user,
              ...parsed.data,
              onText: (delta) => {
                if (!open) writer.write({ type: "text-start", id: "t" });
                open = true;
                writer.write({ type: "text-delta", id: "t", delta });
              },
              onPlan: (plan) => writer.write({ type: "data-plan", data: plan }),
            });
            if (open) writer.write({ type: "text-end", id: "t" });
          },
          onError: safeError,
        });
        return createUIMessageStreamResponse({ stream, headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
