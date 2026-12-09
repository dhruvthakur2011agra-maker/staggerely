import { createFileRoute } from "@tanstack/react-router";
import { PanelsManager } from "@/components/app/PanelsManager";

export const Route = createFileRoute("/_authenticated/admin/providers")({
  head: () => ({ meta: [{ title: "Provider Management — Staggerly Admin" }, { name: "description", content: "Connect, test and synchronize wholesale SMM providers." }, { property: "og:title", content: "Provider Management — Staggerly Admin" }, { property: "og:description", content: "Connect, test and synchronize wholesale SMM providers." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminProvidersPage,
});

function AdminProvidersPage() {
  return <PanelsManager admin />;
}
