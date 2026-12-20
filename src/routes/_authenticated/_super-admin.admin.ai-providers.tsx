import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AiProvidersConsole } from "@/components/admin/platform/ai-providers-console";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/ai-providers")({
  head: () => ({
    meta: [
      { title: "Super Admin — Penyedia AI" },
      {
        name: "description",
        content:
          "Registri penyedia AI lintas tenant: status kredensial, inventaris model, pemeriksaan kesehatan, dan penggunaan 30 hari.",
      },
      { property: "og:title", content: "Super Admin — Penyedia AI" },
      {
        property: "og:description",
        content: "Registri penyedia AI lintas tenant dengan pemantauan kesehatan dan penggunaan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <AdminPageShell
      title="Penyedia AI"
      description="Kelola kredensial, model, dan kebijakan perutean penyedia AI global untuk seluruh tenant."
    >
      <AiProvidersConsole />
    </AdminPageShell>
  ),
});
