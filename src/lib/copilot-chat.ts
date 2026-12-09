// Client-safe chat types and queries for the AI Copilot.
import { queryOptions } from "@tanstack/react-query";
import type { UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { readStoredParts, type CopilotPlan } from "./copilot-plan";

export type CopilotMessage = UIMessage<never, { plan: CopilotPlan }>;

export const copilotThreadsOptions = queryOptions({
  queryKey: ["copilot-threads"],
  queryFn: async () => {
    const { data, error } = await supabase.from("copilot_threads").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(100);
    if (error) throw new Error("Unable to load your chats. Please try again.");
    return data;
  },
});

export const copilotMessagesOptions = (threadId: string) =>
  queryOptions({
    queryKey: ["copilot-messages", threadId],
    queryFn: async () => {
      const [{ data: thread }, { data, error }] = await Promise.all([
        supabase.from("copilot_threads").select("id").eq("id", threadId).maybeSingle(),
        supabase.from("copilot_messages").select("id, role, parts").eq("thread_id", threadId).order("created_at"),
      ]);
      if (error) throw new Error("Unable to load this chat. Please try again.");
      if (!thread) return null;
      return data.map((m): CopilotMessage => ({
        id: m.id,
        role: m.role === "assistant" ? "assistant" : "user",
        parts: readStoredParts(m.parts).map((part) =>
          part.type === "text" ? { type: "text" as const, text: part.text } : { type: "data-plan" as const, data: part.data },
        ),
      }));
    },
    staleTime: Infinity,
    gcTime: 0,
  });

/** The first message of a new chat waits here while the app moves to the chat's own page. */
export const FIRST_KEY = "copilot-first";
