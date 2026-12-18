import { createFileRoute } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { WhatsAppTemplatesPanel } from "@/components/app/whatsapp/whatsapp-templates-panel";

export const Route = createFileRoute("/_authenticated/whatsapp-templates/")({
  staticData: { breadcrumb: "Templat WhatsApp" },
  head: () => ({
    meta: [
      { title: "Templat WhatsApp" },
      {
        name: "description",
        content:
          "Kelola templat pesan WhatsApp Cloud API — kategori Pemasaran, Utilitas, dan Autentikasi, templat media dan interaktif, kolom gabungan, serta variasi bahasa.",
      },
    ],
  }),
  component: WhatsAppTemplatesPage,
});

function WhatsAppTemplatesPage() {
  return (
    <>
      <AppTopbar
        title="Templat WhatsApp"
        subtitle="Templat Pemasaran, Utilitas, dan Autentikasi yang disinkronkan dengan WhatsApp Cloud API resmi"
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <WhatsAppTemplatesPanel />
      </main>
    </>
  );
}
