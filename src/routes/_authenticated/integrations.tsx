import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Cable, CheckCircle2, Eye, LockKeyhole, MessageSquare, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { connectApify, disconnectApify, getIntegration } from "@/lib/integrations.functions";
const DESCRIPTION =
  "Connect your personal Apify account for optional reel context. Delivery always works without it.";
export const Route = createFileRoute("/_authenticated/integrations")({
  head: () => ({
    meta: [
      { title: "Integrations — Staggerly" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Integrations — Staggerly" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: IntegrationsPage,
});
const BENEFITS = [
  {
    icon: Eye,
    title: "Live pre-flight",
    text: "See public reel context before you place an order.",
  },
  {
    icon: LockKeyhole,
    title: "Start count lock",
    text: "Keep a verified starting snapshot on your order.",
  },
  {
    icon: MessageSquare,
    title: "Contextual comments",
    text: "Draft comments from the caption, then review every line.",
  },
  {
    icon: ShieldCheck,
    title: "Smart shield",
    text: "Optional telemetry stays separate from delivery. No platform-detection guarantees.",
  },
];
function IntegrationsPage() {
  const [token, setToken] = useState("");
  const qc = useQueryClient();
  const get = useServerFn(getIntegration),
    connect = useServerFn(connectApify),
    disconnect = useServerFn(disconnectApify);
  const status = useQuery({ queryKey: ["integration"], queryFn: () => get() });
  const success = () => {
    setToken("");
    void qc.invalidateQueries({ queryKey: ["integration"] });
    void qc.invalidateQueries({ queryKey: ["reel-preflight"] });
  };
  const save = useMutation({
    mutationFn: () => connect({ data: { token } }),
    onSuccess: () => {
      success();
      toast.success("Apify verified and connected");
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: () => disconnect(),
    onSuccess: () => {
      success();
      toast.success("Apify disconnected. Delivery is unaffected.");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="mx-auto grid max-w-5xl gap-7 p-5 sm:p-10">
      <header>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
          <Cable className="size-4" /> Connect your toolkit
        </p>
        <h1 className="mt-3 font-logo text-3xl font-semibold">Integrations</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          More context. The same uninterrupted delivery. Your personal connections stay yours.
        </p>
      </header>
      <section
        className="glass-surface rounded-3xl border p-6 sm:p-8"
        aria-label="Apify connection"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">
              Apify{" "}
              <span className="ml-2 text-xs font-medium text-muted-foreground">
                Bring your own key
              </span>
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Public Instagram reel context, powered by your Apify account.
            </p>
          </div>
          <span className="rounded-full border bg-muted px-3 py-1 text-xs">
            {status.data?.connected ? "Verified connection" : "Optional connection"}
          </span>
        </div>
        {status.isPending ? (
          <p className="mt-5 text-sm">Loading connection…</p>
        ) : status.isError ? (
          <p className="mt-5 text-sm text-destructive">Unable to load connection status.</p>
        ) : status.data?.connected ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className="flex items-center gap-2 font-semibold text-success">
                <CheckCircle2 className="size-4" /> Apify connected · {status.data.masked}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your token is encrypted. Only this account can use it.
              </p>
            </div>
            <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? "Disconnecting…" : "Disconnect Apify"}
            </Button>
          </div>
        ) : (
          <form
            className="mt-6 grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Label htmlFor="apify-token">Personal Apify API token</Label>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Input
                id="apify-token"
                type="password"
                autoComplete="off"
                maxLength={512}
                placeholder="Paste your token securely"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
              <Button type="submit" disabled={token.trim().length < 10 || save.isPending}>
                {save.isPending ? "Verifying…" : "Verify & connect"}
              </Button>
            </div>
            <a
              className="text-xs text-primary underline"
              href="https://console.apify.com/settings/integrations"
              target="_blank"
              rel="noreferrer"
            >
              Find your token in Apify → Settings → Integrations
            </a>
          </form>
        )}
        <p className="mt-5 rounded-2xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
          Reel lookups use your Apify quota and may incur Apify charges. We cache each lookup for 10
          minutes. Missing access, private reels or exhausted quota never block orders.
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="glass-surface rounded-2xl border p-5">
            <Icon className="size-5 text-primary" />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
