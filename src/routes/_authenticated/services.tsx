import { createFileRoute, Navigate } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/services")({
  head: () => ({
    meta: [
      { title: "Service catalog — Staggerly" },
      { name: "description", content: "Browse Staggerly social services by platform." },
      { property: "og:title", content: "Service catalog — Staggerly" },
      { property: "og:description", content: "Browse Staggerly social services by platform." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Navigate to="/order" replace />,
});
