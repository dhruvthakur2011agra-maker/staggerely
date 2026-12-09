import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAdmin } from "@/hooks/use-admin";

export const Route = createFileRoute("/_authenticated/panels")({
  head: () => ({
    meta: [
      { title: "Panels — Staggerly" },
      { name: "description", content: "Connect and test your SMM panels." },
      { property: "og:title", content: "Panels — Staggerly" },
      { property: "og:description", content: "Connect and test your SMM panels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PanelsPage,
});

function PanelsPage() {
  const { data: isAdmin, isPending } = useAdmin();
  if (isPending) return null;
  return isAdmin ? <Navigate to="/admin/providers" replace /> : <Navigate to="/order" replace />;
}
