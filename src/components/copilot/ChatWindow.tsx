import { isRecord } from "@/lib/guards";
import { useCallback, useEffect, useRef } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FIRST_KEY, type CopilotMessage } from "@/lib/copilot-chat";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { PlanCards } from "./PlanCards";
import { CopilotComposer } from "./CopilotComposer";
import { CopilotWelcome } from "./CopilotWelcome";
const transport = new DefaultChatTransport<CopilotMessage>({
  api: "/api/copilot",
  prepareSendMessagesRequest: async ({ id, messages }) => {
    const { data } = await supabase.auth.getSession();
    const text = messages.filter((m) => m.role === "user").at(-1)?.parts.filter((p) => p.type === "text").map((p) => p.text).join("\n") ?? "";
    return { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: { threadId: id, text } };
  },
});
export function ChatWindow({ threadId, initialMessages }: { threadId: string; initialMessages: CopilotMessage[] }) {
  const qc = useQueryClient();
  const { messages, sendMessage, status, error, stop, clearError } = useChat<CopilotMessage>({
    id: threadId, messages: initialMessages, transport,
    onFinish: () => { void qc.invalidateQueries({ queryKey: ["copilot-threads"] }); void qc.invalidateQueries({ queryKey: ["copilot-messages", threadId], refetchType: "none" }); },
  });
  const send = useCallback((text: string) => { clearError(); return sendMessage({ text }); }, [clearError, sendMessage]);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const first = sessionStorage.getItem(FIRST_KEY);
    if (!first) return;
    try {
      const pending: unknown = JSON.parse(first);
      if (isRecord(pending) && pending["id"] === threadId && typeof pending["text"] === "string") { sessionStorage.removeItem(FIRST_KEY); void send(pending["text"]); }
    } catch { sessionStorage.removeItem(FIRST_KEY); }
  }, [threadId, send]);
  const busy = status === "submitted" || status === "streaming";
  const lastUser = messages.filter((m) => m.role === "user").at(-1);
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{messages.length === 0 ? <CopilotWelcome onSend={(t) => void send(t)} /> : <Conversation className="min-h-0 flex-1"><ConversationContent className="mx-auto w-full max-w-3xl gap-8 px-4 py-8 sm:px-8">{messages.map((m) => <Message key={m.id} from={m.role} className="max-w-full">{m.role === "assistant" && <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-primary"><span className="copilot-live-dot" /> Staggerly AI Copilot</div>}<MessageContent className={m.role === "user" ? "copilot-user" : "w-full overflow-visible"}>{m.parts.map((p, i) => p.type === "text" ? <MessageResponse key={i}>{p.text}</MessageResponse> : p.type === "data-plan" ? <PlanCards key={i} plan={p.data} /> : null)}</MessageContent>{m.role === "assistant" && !busy && <Button variant="ghost" size="icon-sm" title="Copy reply" aria-label="Copy reply" className="text-muted-foreground" onClick={() => { void navigator.clipboard.writeText(m.parts.filter((p) => p.type === "text").map((p) => p.text).join("\n")).then(() => toast.success("Copied")); }}><Copy /></Button>}</Message>)}{status === "submitted" && <Shimmer className="text-sm">Thinking through your next move…</Shimmer>}{error && <div role="alert" className="space-y-3 text-sm text-destructive"><p>{error.message || "Unable to answer right now. Try again."}</p><Button variant="outline" size="sm" disabled={!lastUser} onClick={() => { const t = lastUser?.parts.filter((p) => p.type === "text").map((p) => p.text).join("\n"); if (t) void send(t); }}><RotateCcw /> Try again</Button></div>}</ConversationContent><ConversationScrollButton /></Conversation>}<div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-4 sm:px-8 sm:pb-6"><CopilotComposer onSend={send} status={status} onStop={() => void stop()} /><p className="mt-2 text-center text-[10px] text-muted-foreground">AI can make mistakes. Review your plan before placing an order.</p></div></div>;
}
