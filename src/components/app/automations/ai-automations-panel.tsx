import * as React from "react";
import { Check, X, Loader2, Sparkles, Shield, Bot } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import {
  AUTOMATION_TYPES,
  AUTOMATION_META,
  useAutomationConfigMap,
  useUpdateAutomationConfig,
  useSuggestions,
  useApplySuggestion,
  useRejectSuggestion,
  type AutomationType,
} from "@/hooks/use-ai-automations";
import { formatDistanceToNow } from "date-fns";
import { id } from "date-fns/locale";
import { ScrollArea } from "@/components/ui/scroll-area";

const AUTOMATION_LABELS: Record<AutomationType, { label: string; description: string }> = {
  create_task: {
    label: "Buat tugas",
    description: "Buat tugas tindak lanjut berdasarkan konteks percakapan.",
  },
  suggest_followup: {
    label: "Sarankan tindak lanjut",
    description: "Rekomendasikan waktu dan cara menindaklanjuti pelanggan.",
  },
  assign_agent: {
    label: "Tugaskan agen",
    description: "Rekomendasikan agen yang paling sesuai untuk percakapan.",
  },
  move_pipeline_stage: {
    label: "Pindahkan tahap penjualan",
    description: "Pindahkan kesepakatan ke tahap berikutnya saat diperlukan.",
  },
  create_note: {
    label: "Buat catatan internal",
    description: "Tambahkan catatan internal berisi konteks penting secara otomatis.",
  },
  meeting_summary: {
    label: "Ringkasan rapat",
    description: "Rangkum rapat dan tambahkan hasilnya sebagai catatan internal.",
  },
  crm_notes: {
    label: "Catatan CRM",
    description: "Buat catatan CRM terstruktur berdasarkan interaksi.",
  },
  suggest_tags: {
    label: "Sarankan tag",
    description: "Sarankan tag yang menggambarkan pelanggan atau kesepakatan.",
  },
  generate_labels: {
    label: "Buat label",
    description: "Sarankan label kotak masuk untuk percakapan.",
  },
  update_customer_status: {
    label: "Perbarui status pelanggan",
    description: "Sarankan pembaruan status prospek atau siklus pelanggan.",
  },
  recommend_campaign: {
    label: "Rekomendasikan kampanye",
    description: "Rekomendasikan kampanye untuk diikuti kontak.",
  },
  detect_upsell: {
    label: "Deteksi peluang penjualan tambahan",
    description: "Deteksi peluang penjualan tambahan atau silang.",
  },
};

const ENTITY_LABELS: Record<string, string> = {
  conversation: "percakapan",
  lead: "prospek",
  contact: "kontak",
  deal: "kesepakatan",
};

export function AiAutomationsPanel() {
  const { active } = useCurrentWorkspace();
  const wsId = active?.id;
  const { data: role } = useWorkspaceRole(wsId);
  const isAdmin = role === "owner" || role === "admin";

  const { map, isLoading } = useAutomationConfigMap(wsId);
  const update = useUpdateAutomationConfig(wsId);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 space-y-4">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-primary" />
          <h2 className="font-display text-lg font-semibold">Otomatisasi AI</h2>
          {!isAdmin && (
            <Badge variant="secondary" className="ml-2 gap-1">
              <Shield className="w-3 h-3" />
              Hanya baca
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Aktifkan tindakan berbasis AI di CRM Anda. Setiap otomatisasi dapat meminta konfirmasi
          sebelum dijalankan.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {AUTOMATION_TYPES.map((t) => {
            const cfg = map.get(t);
            const meta = AUTOMATION_LABELS[t];
            const entities = AUTOMATION_META[t].entities;
            const enabled = !!cfg?.enabled;
            const requireConfirm = cfg?.requireConfirmation ?? true;
            return (
              <Card key={t} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-accent" />
                      <h3 className="font-medium text-sm">{meta.label}</h3>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{meta.description}</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {entities.map((e) => (
                        <Badge
                          key={e}
                          variant="outline"
                          className="text-[11px] py-0 px-1.5 capitalize"
                        >
                          {ENTITY_LABELS[e] ?? e}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <Switch
                    disabled={!isAdmin || isLoading || update.isPending}
                    checked={enabled}
                    onCheckedChange={(v) => update.mutate({ automationType: t, enabled: v })}
                  />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <label className="text-xs text-muted-foreground flex items-center gap-2">
                    <Shield className="w-3 h-3" />
                    Wajibkan konfirmasi
                  </label>
                  <Switch
                    disabled={!isAdmin || !enabled}
                    checked={requireConfirm}
                    onCheckedChange={(v) =>
                      update.mutate({ automationType: t, requireConfirmation: v })
                    }
                  />
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="xl:col-span-1">
        <SuggestionQueue workspaceId={wsId} />
      </div>
    </div>
  );
}

function SuggestionQueue({ workspaceId }: { workspaceId: string | undefined }) {
  const { data: pending, isLoading } = useSuggestions(workspaceId, {
    status: "pending",
    limit: 50,
  });
  const apply = useApplySuggestion(workspaceId);
  const reject = useRejectSuggestion(workspaceId);

  return (
    <Card className="p-4 space-y-3 sticky top-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-sm">Saran yang menunggu</h3>
        <Badge variant="secondary">{pending?.length ?? 0}</Badge>
      </div>
      {isLoading && <div className="text-xs text-muted-foreground">Memuat</div>}
      {!isLoading && (pending?.length ?? 0) === 0 && (
        <div className="text-xs text-muted-foreground py-8 text-center">
          Belum ada saran AI yang menunggu. Aktifkan otomatisasi dan lakukan interaksi dengan
          percakapan, prospek, atau kesepakatan untuk menghasilkan saran.
        </div>
      )}
      <ScrollArea type="hover" viewportClassName="max-h-[70vh]">
        <div className="space-y-2">
          {(pending ?? []).map((s) => {
            const meta = AUTOMATION_LABELS[s.automationType as AutomationType];
            const applying = apply.isPending && apply.variables === s.id;
            const rejecting = reject.isPending && reject.variables === s.id;
            return (
              <div
                key={s.id}
                className="rounded-control border border-border p-3 space-y-2 bg-surface hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[11px]">
                    {meta?.label ?? s.automationType}
                  </Badge>
                  {s.confidence != null && (
                    <span className="text-[11px] text-muted-foreground ">
                      Tingkat keyakinan {(s.confidence * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
                <div className="text-sm font-medium">{s.title}</div>
                {s.summary && (
                  <div className="text-xs text-muted-foreground line-clamp-3">{s.summary}</div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-muted-foreground">
                    {ENTITY_LABELS[s.entityType] ?? s.entityType} ·{" "}
                    {formatDistanceToNow(new Date(s.createdAt), { addSuffix: true, locale: id })}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={rejecting || applying}
                      onClick={() => reject.mutate(s.id)}
                      title="Tolak saran"
                      aria-label="Tolak saran"
                    >
                      {rejecting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <X className="w-3 h-3" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      disabled={applying || rejecting}
                      onClick={() => apply.mutate(s.id)}
                      title="Terapkan saran"
                    >
                      {applying ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      <span className="ml-1 text-xs">Terapkan</span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </Card>
  );
}
