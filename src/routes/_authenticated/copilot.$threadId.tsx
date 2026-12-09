import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { copilotMessagesOptions } from "@/lib/copilot-chat";
import { ChatWindow } from "@/components/copilot/ChatWindow";
import { Button } from "@/components/ui/button";
const DESC = "Continue your saved conversation with Staggerly AI Copilot: growth advice and editable campaign plans.";
export const Route = createFileRoute("/_authenticated/copilot/$threadId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(copilotMessagesOptions(params.threadId)),
  head: () => ({ meta: [{ title: "Your chat — Staggerly AI Copilot" }, { name: "description", content: DESC }, { property: "og:title", content: "Your chat — Staggerly AI Copilot" }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Thread,
});
function Thread() {
  const { threadId } = Route.useParams();
  const { data: messages } = useSuspenseQuery(copilotMessagesOptions(threadId));
  if (!messages) return <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20"><h1 className="text-lg font-semibold">This chat is not available.</h1><Button asChild><Link to="/copilot">Start a new chat</Link></Button></div>;
  return <ChatWindow key={threadId} threadId={threadId} initialMessages={messages} />;
}
