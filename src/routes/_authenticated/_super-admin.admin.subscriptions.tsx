import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { SubscriptionsConsole } from "@/components/admin/platform/subscriptions-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/subscriptions")({
  head: () => ({
    meta: [
      { title: "Super Admin — Langganan" },
      {
        name: "description",
        content:
          "Buku langganan seluruh platform dengan MRR, status percobaan, pembaruan, dan tindakan siklus hidup untuk setiap tenant.",
      },
      { property: "og:title", content: "Super Admin — Langganan" },
      {
        property: "og:description",
        content: "Buku langganan seluruh platform dan pengelolaan siklus hidup.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <AdminPageShell
      title="Langganan"
      description="Seluruh langganan di platform — status, MRR, pembaruan, masa percobaan, dan tindakan siklus hidup."
    >
      <SubscriptionsConsole />
    </AdminPageShell>
  ),
});
