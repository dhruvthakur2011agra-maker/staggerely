import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FIRST_KEY } from "@/lib/copilot-chat";
import { CopilotWelcome } from "@/components/copilot/CopilotWelcome";
import { CopilotComposer } from "@/components/copilot/CopilotComposer";

const DESCRIPTION = "Plan a paced campaign or talk social growth with Staggerly AI Copilot. Live advice, three strategy tiers, editable delivery graphs and one-click order setup.";
export const Route = createFileRoute("/_authenticated/copilot/")({
  head: () => ({ meta: [{ title: "Staggerly AI Copilot — your next move" }, { name: "description", content: DESCRIPTION }, { property: "og:title", content: "Staggerly AI Copilot — your next move" }, { property: "og:description", content: DESCRIPTION }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: NewChat,
});

function NewChat() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: async (text: string) => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Sign in to start a chat.");
      const { data, error } = await supabase.from("copilot_threads").insert({ user_id: user.user.id, title: text.replace(/\s+/g, " ").slice(0, 60) }).select("id").single();
      if (error) throw new Error("Unable to start a chat. Please try again.");
      return { id: data.id, text };
    },
    onSuccess: (first) => { sessionStorage.setItem(FIRST_KEY, JSON.stringify(first)); void qc.invalidateQueries({ queryKey: ["copilot-threads"] }); void navigate({ to: "/copilot/$threadId", params: { threadId: first.id } }); },
    onError: (e) => toast.error(e.message),
  });
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col"><CopilotWelcome busy={create.isPending} onSend={(t) => create.mutate(t)} /><div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-8"><CopilotComposer onSend={async (t) => { await create.mutateAsync(t); }} status={create.isPending ? "submitted" : "ready"} /></div></div>;
}
