import { createFileRoute } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/_authenticated/settings/notifications")({
  component: NotificationSettings,
  head: () => ({
    meta: [
      { title: "Notifikasi — Pengaturan Akun" },
      {
        name: "description",
        content:
          "Pilih peristiwa produk dan workspace mana yang mengirimkan notifikasi kepada Anda.",
      },
      { property: "og:title", content: "Notifikasi — Pengaturan Akun" },
      {
        property: "og:description",
        content:
          "Pilih peristiwa produk dan workspace mana yang mengirimkan notifikasi kepada Anda.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function NotificationSettings() {
  return (
    <>
      <AppTopbar
        title="Notifikasi"
        subtitle="Pilih peristiwa mana yang memberi notifikasi kepada Anda"
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <div className="rounded-control border border-border bg-surface shadow-sm p-6 space-y-4">
          {["Pesan masuk baru", "Kesalahan otomatisasi", "Ringkasan performa mingguan"].map((n) => (
            <div
              key={n}
              className="flex items-center justify-between rounded-control border border-border p-4"
            >
              <span className="text-sm">{n}</span>
              <Checkbox defaultChecked />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
