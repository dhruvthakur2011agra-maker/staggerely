import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, LifeBuoy, MessageCircle, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SUPPORT_HANDLE, SUPPORT_URL } from "@/lib/support";

const DESCRIPTION = "Contact Staggerly on Telegram for wallet funding, order questions and account support.";

export const Route = createFileRoute("/_authenticated/support")({
  head: () => ({
    meta: [
      { title: "Support — Staggerly" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Support — Staggerly" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-10">
      <header className="mb-6">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase text-primary"><LifeBuoy className="size-4" /> Here to help</p>
        <h1 className="mt-2 font-logo text-3xl font-semibold">Support</h1>
        <p className="mt-3 text-sm text-muted-foreground">Questions about your balance, campaign or account? Talk to us on Telegram.</p>
      </header>
      <section className="rounded-3xl border bg-card p-6 sm:p-8">
        <div className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessageCircle /></div>
        <h2 className="text-xl font-semibold">Chat with Staggerly</h2>
        <p className="mt-2 text-sm text-muted-foreground">Our Telegram contact: <span className="font-semibold text-foreground">{SUPPORT_HANDLE}</span></p>
        <Button asChild className="mt-6"><a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Open Telegram support <ArrowUpRight /></a></Button>
        <p className="mt-3 text-xs text-muted-foreground">Opens Telegram in a new tab or the Telegram app.</p>
      </section>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <section className="rounded-3xl border bg-card p-6">
          <Wallet className="mb-4 size-5 text-primary" />
          <h2 className="font-semibold">Add wallet balance</h2>
          <p className="mt-2 text-sm text-muted-foreground">Message us with your Staggerly account email and the amount you want to add. We will share payment instructions. Your wallet is credited after payment is confirmed, not when you open Telegram.</p>
          <Button asChild variant="outline" className="mt-5"><a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Request balance top-up <ArrowUpRight /></a></Button>
        </section>
        <section className="rounded-3xl border bg-card p-6">
          <LifeBuoy className="mb-4 size-5 text-primary" />
          <h2 className="font-semibold">Order & account help</h2>
          <p className="mt-2 text-sm text-muted-foreground">Share your campaign name, order ID and a short description of the issue. A screenshot can help us understand what you are seeing.</p>
        </section>
      </div>
      <p className="mt-6 flex items-start gap-2 rounded-2xl border bg-muted/40 p-4 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0" /> Never share your password, bank OTP, UPI PIN or provider API keys in Telegram messages.</p>
    </div>
  );
}