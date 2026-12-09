import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/app/Logo";
import { Button } from "@/components/ui/button";
import { ArrowRight, Waves, ShieldCheck, Timer, Eye, Heart, Repeat2 } from "lucide-react";
import { OpticalAtmosphere } from "@/components/app/OpticalAtmosphere";
import { PacingShowcase } from "@/components/app/PacingShowcase";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Staggerly — Momentum that looks natural" },
    { name: "description", content: "Staggerly paces your views, likes and reels in carefully timed organic waves, so every spike reads like a real crowd. Find your rhythm and grow naturally." },
    { property: "og:title", content: "Staggerly — Momentum that looks natural" },
    { property: "og:description", content: "Staggerly paces your views, likes and reels in carefully timed organic waves, so every spike reads like a real crowd. Find your rhythm and grow naturally." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});

const FEATURES = [
  { icon: Waves, title: "Your pace. Your control.", description: "Views, likes and engagement, delivered in carefully paced waves." },
  { icon: Timer, title: "Always on schedule.", description: "Your approved schedules keep running, even when you're offline." },
  { icon: ShieldCheck, title: "Connected. Protected.", description: "Your panel connections stay encrypted and under your control." },
];

function Index() {
  return (
    <div className="optical-shell optical-home min-h-screen bg-background text-foreground">
      <OpticalAtmosphere />
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-10">
        <Link to="/" aria-label="Staggerly home"><Logo /></Link>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">Engagement, in its own rhythm.</span>
          <Button asChild variant="optical"><Link to="/auth">Sign In <ArrowRight /></Link></Button>
        </div>
      </header>
      <main>
        <section className="optical-hero flex flex-col items-center px-5 text-center">
          <p className="optical-eyebrow flex items-center gap-2"><span className="optical-live-dot" /> PRECISION MEETS POSSIBILITY</p>
          <h1 className="optical-title hero-wordmark mt-5 font-logo font-semibold">Staggerly<span>.</span></h1>
          <p className="optical-subtitle optical-slogan mt-4 font-medium">Momentum that looks natural.</p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">Views. Likes. Reels.<br />Delivered in perfectly paced waves — so your growth reads like a crowd, not a click.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild variant="optical" size="lg" className="optical-primary h-12 px-7"><Link to="/auth" search={{ mode: "signup" }}>Get Started <ArrowRight /></Link></Button>
            <Button asChild variant="optical" size="lg" className="h-12 px-7"><Link to="/auth">Sign In</Link></Button>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-2"><Eye className="size-3.5" /> Views</span>
            <span className="flex items-center gap-2"><Heart className="size-3.5" /> Likes</span>
            <span className="flex items-center gap-2"><Repeat2 className="size-3.5" /> Reels</span>
          </div>
        </section>
        <section className="mx-auto max-w-2xl px-5 pb-14 pt-10 sm:px-10 sm:pt-12"><PacingShowcase /></section>
        <section className="mx-auto grid max-w-6xl gap-0 border-y border-border px-5 py-8 md:grid-cols-3 sm:px-10">
          {FEATURES.map(({ icon: Icon, title, description }) => <article key={title} className="px-4 py-5 md:border-r md:last:border-0">
            <Icon className="feature-icon mb-4 size-6" /><h2 className="text-base font-bold">{title}</h2><p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{description}</p>
          </article>)}
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-9 py-7 text-xs text-muted-foreground"><span>Staggerly · Paced delivery</span><span>Momentum that looks natural.</span></footer>
    </div>
  );
}
