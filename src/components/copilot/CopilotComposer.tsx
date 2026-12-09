import { useEffect, useRef, useState } from "react";
import type { ChatStatus } from "ai";
import { ArrowUp } from "lucide-react";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
export function CopilotComposer({ onSend, status = "ready", onStop }: { onSend: (text: string) => void | Promise<void>; status?: ChatStatus; onStop?: () => void }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (status === "ready" || status === "error") {
      const active = document.activeElement;
      if (!active || active === document.body || active.closest(".copilot-composer")) input.current?.focus();
    }
  }, [status]);
  const busy = status === "submitted" || status === "streaming";
  return <div className="copilot-composer"><PromptInput onSubmit={() => {
    if (!text.trim() || busy) return;
    const value = text.trim(); setText(""); input.current?.focus();
    return Promise.resolve(onSend(value)).catch(() => setText(value));
  }}><PromptInputTextarea ref={input} autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="A link, a goal, or a growth question…" className="min-h-16" aria-label="Message Staggerly AI Copilot" /><PromptInputFooter className="justify-between"><span className="pl-1 text-[11px] text-muted-foreground">Staggerly AI Copilot</span><PromptInputSubmit status={status} disabled={!busy && !text.trim()} {...(onStop ? { onStop } : {})} className="size-9 rounded-full">{!busy && <ArrowUp />}</PromptInputSubmit></PromptInputFooter></PromptInput></div>;
}
