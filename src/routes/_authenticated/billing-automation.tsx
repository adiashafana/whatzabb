import { AppTopbar } from "@/components/app/app-topbar";
import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  getAutomationConfig,
  updateAutomationConfig,
  runAutomationNow,
  listRecentNotifications,
} from "@/lib/billing/automation.functions";
import { useOrganizations } from "@/hooks/use-organization";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Loader2, PlayCircle, Save, Bell, CreditCard, ShieldAlert, Sparkles } from "lucide-react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/billing-automation")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  staticData: { breadcrumb: "Otomatisasi Penagihan" },
  head: () => ({
    meta: [
      { title: "Otomatisasi Penagihan" },
      {
        name: "description",
        content:
          "Konfigurasikan notifikasi, percobaan ulang pembayaran, masa tenggang, dan aturan siklus akun.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BillingAutomationPage,
});

interface AutomationConfig {
  organization_id: string;
  notify_trial_ending: boolean;
  notify_payment_failed: boolean;
  notify_payment_succeeded: boolean;
  notify_invoice_generated: boolean;
  notify_invoice_due: boolean;
  notify_subscription_renewed: boolean;
  notify_subscription_expired: boolean;
  notify_usage_limit_reached: boolean;
  notify_quota_warning: boolean;
  notify_upgrade_recommendation: boolean;
  trial_ending_warning_days: number;
  invoice_due_reminder_days: number;
  quota_warning_threshold_pct: number;
  payment_retry_hours: number[];
  max_payment_retries: number;
  grace_period_days: number;
  auto_suspend_after_grace: boolean;
  auto_reactivate_on_payment: boolean;
}

const NOTIFICATION_ROWS: Array<{
  key: keyof AutomationConfig;
  icon: typeof Bell;
  label: string;
  hint: string;
}> = [
  {
    key: "notify_trial_ending",
    icon: Sparkles,
    label: "Percobaan Akan Berakhir",
    hint: "Peringatan sebelum periode percobaan berubah atau berakhir.",
  },
  {
    key: "notify_payment_failed",
    icon: ShieldAlert,
    label: "Pembayaran Gagal",
    hint: "Beritahu admin saat pembayaran ditolak.",
  },
  {
    key: "notify_payment_succeeded",
    icon: CreditCard,
    label: "Pembayaran Berhasil",
    hint: "Kirim email konfirmasi tanda terima.",
  },
  {
    key: "notify_invoice_generated",
    icon: Bell,
    label: "Faktur Dibuat",
    hint: "Beritahu saat faktur baru diterbitkan.",
  },
  {
    key: "notify_invoice_due",
    icon: Bell,
    label: "Faktur Jatuh Tempo",
    hint: "Kirim pengingat sebelum tanggal jatuh tempo faktur.",
  },
  {
    key: "notify_subscription_renewed",
    icon: Bell,
    label: "Langganan Diperbarui",
    hint: "Konfirmasi setiap siklus perpanjangan.",
  },
  {
    key: "notify_subscription_expired",
    icon: ShieldAlert,
    label: "Langganan Kedaluwarsa",
    hint: "Beritahu saat akses langganan yang dibatalkan berakhir.",
  },
  {
    key: "notify_usage_limit_reached",
    icon: ShieldAlert,
    label: "Batas Penggunaan Tercapai",
    hint: "Beritahu saat penggunaan sumber terukur mencapai 100%.",
  },
  {
    key: "notify_quota_warning",
    icon: Bell,
    label: "Peringatan Kuota",
    hint: "Peringatan dini pada ambang yang dikonfigurasikan.",
  },
  {
    key: "notify_upgrade_recommendation",
    icon: Sparkles,
    label: "Rekomendasi Peningkatan",
    hint: "Sarankan paket yang lebih sesuai berdasarkan pola penggunaan.",
  },
];

function BillingAutomationPage() {
  const zonedDate = useZonedDateFormatter();
  const orgs = useOrganizations();
  const orgId = orgs.data?.[0]?.id;
  const qc = useQueryClient();

  const getConfig = useServerFn(getAutomationConfig);
  const saveConfig = useServerFn(updateAutomationConfig);
  const runNow = useServerFn(runAutomationNow);
  const listNotifs = useServerFn(listRecentNotifications);

  const configQ = useQuery({
    queryKey: ["billing-automation-config", orgId],
    queryFn: () => getConfig({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
  });
  const notifsQ = useQuery({
    queryKey: ["billing-automation-notifs", orgId],
    queryFn: () => listNotifs({ data: { organization_id: orgId! } }),
    enabled: !!orgId,
  });

  const [local, setLocal] = useState<AutomationConfig | null>(null);
  useEffect(() => {
    if (configQ.data) setLocal(configQ.data as unknown as AutomationConfig);
  }, [configQ.data]);

  const saveMut = useMutation({
    mutationFn: (patch: Partial<AutomationConfig>) =>
      saveConfig({ data: { organization_id: orgId!, ...patch } }),
    onSuccess: () => {
      toast.success("Pengaturan otomatisasi disimpan");
      qc.invalidateQueries({ queryKey: ["billing-automation-config", orgId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runMut = useMutation({
    mutationFn: () => runNow({ data: { organization_id: orgId! } }),
    onSuccess: (r) => {
      toast.success("Proses otomatisasi selesai", {
        description: `Dicoba ulang ${r.payments_retried} • Disuspend ${r.accounts_suspended} • Diaktifkan kembali ${r.accounts_reactivated}`,
      });
      qc.invalidateQueries({ queryKey: ["billing-automation-notifs", orgId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!orgId || !local) {
    return (
      <main className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const set = <K extends keyof AutomationConfig>(k: K, v: AutomationConfig[K]) =>
    setLocal({ ...local, [k]: v });
  const save = () => saveMut.mutate(local);

  return (
    <>
      <AppTopbar
        title="Otomatisasi Penagihan"
        subtitle="Notifikasi, penagihan ulang, masa tenggang, dan siklus akun — semuanya dapat dikonfigurasikan di sini."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => runMut.mutate()} disabled={runMut.isPending}>
              {runMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlayCircle className="h-4 w-4" />
              )}
              Jalankan sekarang
            </Button>
            <Button onClick={save} disabled={saveMut.isPending}>
              {saveMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Simpan perubahan
            </Button>
          </div>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4" /> Notifikasi
            </CardTitle>
            <CardDescription>
              Pilih peristiwa penagihan mana yang memicu notifikasi pelanggan.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {NOTIFICATION_ROWS.map((r) => {
              const Icon = r.icon;
              return (
                <div
                  key={r.key}
                  className="flex items-start justify-between gap-4 rounded-control border p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                      {r.label}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{r.hint}</p>
                  </div>
                  <Switch
                    checked={Boolean(local[r.key])}
                    onCheckedChange={(v) => set(r.key, v as AutomationConfig[typeof r.key])}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" /> Waktu
              </CardTitle>
              <CardDescription>
                Seberapa awal peringatan diberikan sebelum peristiwa.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <NumberField
                label="Peringatan percobaan berakhir (hari sebelumnya)"
                value={local.trial_ending_warning_days}
                onChange={(v) => set("trial_ending_warning_days", v)}
              />
              <NumberField
                label="Pengingat faktur jatuh tempo (hari sebelumnya)"
                value={local.invoice_due_reminder_days}
                onChange={(v) => set("invoice_due_reminder_days", v)}
              />
              <NumberField
                label="Ambang peringatan kuota (%)"
                value={local.quota_warning_threshold_pct}
                onChange={(v) => set("quota_warning_threshold_pct", v)}
                max={100}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4" /> Percobaan Pembayaran Ulang
              </CardTitle>
              <CardDescription>Jadwal penagihan ulang untuk pembayaran gagal.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs uppercase text-muted-foreground">
                  Jadwal percobaan ulang (jam)
                </Label>
                <Input
                  className="mt-1"
                  value={local.payment_retry_hours.join(", ")}
                  onChange={(e) =>
                    set(
                      "payment_retry_hours",
                      e.target.value
                        .split(/[\s,]+/)
                        .map((n) => parseInt(n, 10))
                        .filter((n) => Number.isFinite(n) && n >= 0),
                    )
                  }
                  placeholder="1, 24, 72"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Jam dipisahkan koma untuk interval percobaan berturut-turut.
                </p>
              </div>
              <NumberField
                label="Percobaan maksimum"
                value={local.max_payment_retries}
                onChange={(v) => set("max_payment_retries", v)}
                max={20}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" /> Masa tenggang &amp; siklus akun
            </CardTitle>
            <CardDescription>Atur perilaku akun saat pembayaran belum dilunasi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <NumberField
              label="Masa tenggang (hari setelah lewat jatuh tempo)"
              value={local.grace_period_days}
              onChange={(v) => set("grace_period_days", v)}
              max={90}
            />
            <ToggleRow
              label="Suspend otomatis setelah masa tenggang"
              hint="Jeda akun setelah masa tenggang berakhir dan faktur masih belum dibayar."
              checked={local.auto_suspend_after_grace}
              onChange={(v) => set("auto_suspend_after_grace", v)}
            />
            <ToggleRow
              label="Aktifkan kembali otomatis saat dibayar"
              hint="Pulihkan akses secara otomatis setelah seluruh faktur terutang lunas."
              checked={local.auto_reactivate_on_payment}
              onChange={(v) => set("auto_reactivate_on_payment", v)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notifikasi terbaru</CardTitle>
            <CardDescription>Antrean organisasi ini — 50 peristiwa terakhir.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifsQ.data && notifsQ.data.length > 0 ? (
              notifsQ.data.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-4 rounded-control border p-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 truncate font-medium">
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {n.kind}
                      </Badge>
                      <span className="truncate">{n.subject}</span>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">{n.body}</p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <Badge
                      variant={
                        n.status === "sent"
                          ? "default"
                          : n.status === "failed"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {{
                        sent: "Terkirim",
                        failed: "Gagal",
                        pending: "Menunggu",
                        queued: "Dalam antrean",
                      }[n.status] ?? n.status}
                    </Badge>
                    <div className="mt-1">
                      {zonedDate(n.created_at, { dateStyle: "medium", timeStyle: "short" })}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Belum ada notifikasi.</p>
            )}
          </CardContent>
        </Card>

        <Separator />
        <p className="text-xs text-muted-foreground">
          Proses otomatisasi berjalan secara berkala dari server. Gunakan "Jalankan sekarang" untuk
          memicu proses langsung pada organisasi ini.
        </p>
      </main>
    </>
  );
}

function NumberField({
  label,
  value,
  onChange,
  max = 365,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  max?: number;
}) {
  return (
    <div>
      <Label className="text-xs uppercase text-muted-foreground">{label}</Label>
      <Input
        className="mt-1"
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10);
          onChange(Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
        }}
      />
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-control border p-3">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
