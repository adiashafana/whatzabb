import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  Plus,
  X,
  ChevronLeft,
  Code2,
  Palette,
  Route as RouteIcon,
  BarChart3,
  CalendarClock,
  AlertTriangle,
} from "lucide-react";
import { getChatWidget, updateChatWidget, type RoutingRule } from "@/lib/widgets/widgets.functions";
import { listChatbots, bulkUpdateChatbotStatus } from "@/lib/chatbots/chatbots.functions";
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@/lib/widget/widget-config";
import {
  DEFAULT_SCHEDULE,
  evaluateSchedule,
  type ScheduleEvaluation,
  type WidgetSchedule,
} from "@/lib/widgets/schedule";
import { InstallSnippetGenerator } from "@/components/widgets/install-snippet-generator";
import { WidgetAnalyticsDashboard } from "@/components/widgets/analytics-dashboard";
import { WidgetAppearancePreview } from "@/components/widgets/appearance-preview";
import { RoutingRuleTester } from "@/components/widgets/routing-rule-tester";
import { WidgetScheduleEditor } from "@/components/widgets/schedule-editor";

export const Route = createFileRoute("/_authenticated/widgets_/$widgetId")({
  head: () => ({
    meta: [
      { title: "Widget — Widget Obrolan" },
      {
        name: "description",
        content: "Atur tampilan, perutean, kode pemasangan, dan analitik widget obrolan ini.",
      },
    ],
  }),
  loader: ({ params }) => ({
    breadcrumbs: [
      { label: "Ekstensi" },
      { label: "Widget Obrolan", to: "/widgets" },
      { label: params.widgetId.slice(0, 8) },
    ],
  }),
  component: WidgetDetailPage,
});

function WidgetDetailPage() {
  const { widgetId } = Route.useParams();
  const qc = useQueryClient();
  const widgetQ = useQuery({
    queryKey: ["chat-widget", widgetId],
    queryFn: () => getChatWidget({ data: { widgetId } }),
  });

  const w = widgetQ.data;
  const [name, setName] = useState("");
  const [chatbotId, setChatbotId] = useState<string>("");
  const [config, setConfig] = useState<WidgetConfig>(DEFAULT_WIDGET_CONFIG);
  const [schedule, setSchedule] = useState<WidgetSchedule>(DEFAULT_SCHEDULE);
  const [domains, setDomains] = useState<string[]>([]);
  const [domainInput, setDomainInput] = useState("");
  const [rules, setRules] = useState<RoutingRule[]>([]);

  useEffect(() => {
    if (!w) return;
    setName(w.name);
    setChatbotId(w.chatbotId ?? "");
    setConfig(w.config);
    setSchedule(w.schedule);
    setDomains(w.allowedDomains);
    setRules(w.routingRules);
  }, [w?.id, w?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const botsQ = useQuery({
    queryKey: ["chatbots-min", w?.workspaceId],
    queryFn: () => listChatbots({ data: { workspaceId: w!.workspaceId } }),
    enabled: !!w?.workspaceId,
  });

  const saveMut = useMutation({
    mutationFn: () => {
      if (config.googleReviewEnabled) {
        if (!config.googleReviewUrl) throw new Error("Masukkan URL Ulasan Google");
        try {
          const url = new URL(config.googleReviewUrl);
          if (url.protocol !== "https:") throw new Error("URL tidak valid");
        } catch {
          throw new Error("URL Ulasan Google tidak valid");
        }
      }
      return updateChatWidget({
        data: {
          widgetId,
          patch: {
            name,
            chatbotId: chatbotId || null,
            config,
            schedule,
            allowedDomains: domains,
            routingRules: rules,
          },
        },
      });
    },
    onSuccess: () => {
      toast.success("Perubahan disimpan");
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const activeToggleMut = useMutation({
    mutationFn: (next: boolean) =>
      updateChatWidget({ data: { widgetId, patch: { isActive: next } } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
      qc.invalidateQueries({ queryKey: ["chat-widgets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** One-click publish: a paused bot makes the public embed refuse sessions. */
  const activateBot = useMutation({
    mutationFn: (botId: string) =>
      bulkUpdateChatbotStatus({ data: { ids: [botId], status: "active" } }),
    onSuccess: () => {
      toast.success("Chatbot diaktifkan — widget kini dapat memulai percakapan");
      qc.invalidateQueries({ queryKey: ["chat-widget", widgetId] });
      qc.invalidateQueries({ queryKey: ["chatbots"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const scheduleEval = w ? evaluateSchedule(schedule) : null;
  const scheduleReasonLabels: Record<ScheduleEvaluation["reason"], string> = {
    no_schedule: "jadwal tidak diaktifkan",
    in_window: "sedang dalam rentang jadwal",
    before_start: "belum memasuki tanggal aktif",
    after_end: "tanggal aktif telah berakhir",
    blackout: "tanggal ini termasuk hari libur operasional",
    outside_hours: "di luar jam operasional",
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  if (widgetQ.isLoading || !w) {
    return (
      <div className="flex flex-col">
        <AppTopbar title="Widget" />
        <div className="grid h-40 place-items-center">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <AppTopbar
        title={name || "Widget"}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/widgets">
              <Button variant="ghost" size="sm">
                <ChevronLeft className="mr-2 size-4" /> Semua widget
              </Button>
            </Link>
            <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              {saveMut.isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Save className="mr-2 size-4" />
              )}
              Simpan perubahan
            </Button>
          </div>
        }
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6">
        <Tabs defaultValue="install" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="install">
              <Code2 className="mr-2 size-4" /> Instalasi
            </TabsTrigger>
            <TabsTrigger value="appearance">
              <Palette className="mr-2 size-4" /> Tampilan
            </TabsTrigger>
            <TabsTrigger value="schedule">
              <CalendarClock className="mr-2 size-4" /> Jadwal
            </TabsTrigger>
            <TabsTrigger value="routing">
              <RouteIcon className="mr-2 size-4" /> Perutean
            </TabsTrigger>
            <TabsTrigger value="analytics">
              <BarChart3 className="mr-2 size-4" /> Analitik
            </TabsTrigger>
          </TabsList>

          {/* INSTALL */}
          <TabsContent value="install" className="grid gap-6">
            <InstallSnippetGenerator widgetId={widgetId} origin={origin} widgetName={name} />
            <Card className="p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-lg">Status</h3>
                  <p className="mt-1 text-muted-foreground text-sm">
                    {w.isActive
                      ? schedule.enabled
                        ? scheduleEval?.active
                          ? "Aktif dan berada dalam rentang jadwal — widget ditampilkan di situs yang memasangnya."
                          : `Aktif, tetapi sedang di luar rentang jadwal (${scheduleReasonLabels[scheduleEval?.reason ?? "no_schedule"]}).`
                        : "Aktif — widget beroperasi 24/7 di situs yang memasangnya."
                      : "Sakelar utama nonaktif — snippet tidak akan ditampilkan, apa pun jadwalnya."}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      w.isActive
                        ? schedule.enabled && scheduleEval && !scheduleEval.active
                          ? "outline"
                          : "default"
                        : "secondary"
                    }
                  >
                    {!w.isActive
                      ? "Nonaktif"
                      : schedule.enabled
                        ? scheduleEval?.active
                          ? "Aktif"
                          : "Di luar jadwal"
                        : "Aktif"}
                  </Badge>
                  <Switch
                    checked={w.isActive}
                    disabled={activeToggleMut.isPending}
                    onCheckedChange={(v) => activeToggleMut.mutate(v)}
                    aria-label="Sakelar utama"
                  />
                  <a href={`/embed/w/${widgetId}`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline">
                      Pratinjau
                    </Button>
                  </a>
                </div>
              </div>
            </Card>

            {w && (!w.chatbotId || (w.chatbotStatus && w.chatbotStatus !== "active")) && (
              <Card className="flex flex-col gap-3 border-amber-500/40 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex gap-3">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div className="text-sm">
                    <p className="font-medium">Pengunjung belum dapat memulai percakapan</p>
                    <p className="text-muted-foreground">
                      {!w.chatbotId
                        ? "Widget ini belum terhubung ke chatbot. Pilih chatbot bawaan di bawah, lalu simpan."
                        : `“${w.chatbotName ?? "Chatbot yang terhubung"}” berstatus ${chatbotStatusLabel(w.chatbotStatus)}. Aktifkan agar widget dapat memulai percakapan.`}
                    </p>
                  </div>
                </div>
                {w.chatbotId && (
                  <Button
                    size="sm"
                    disabled={activateBot.isPending}
                    onClick={() => activateBot.mutate(w.chatbotId!)}
                  >
                    {activateBot.isPending ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : null}
                    Aktifkan chatbot
                  </Button>
                )}
              </Card>
            )}

            <Card className="p-6">
              <h3 className="font-bold text-lg">Umum</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <Label>Nama widget</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <Label>Chatbot bawaan</Label>
                  <Select value={chatbotId} onValueChange={setChatbotId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Belum ada chatbot" />
                    </SelectTrigger>
                    <SelectContent>
                      {(botsQ.data ?? []).map((b) => (
                        <SelectItem key={(b as { id: string }).id} value={(b as { id: string }).id}>
                          {(b as { name: string }).name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="mt-6">
                <Label>Domain yang diizinkan</Label>
                <p className="text-muted-foreground text-xs">
                  Kosongkan agar widget dapat dipasang di domain mana pun. Contoh:{" "}
                  <code>acme.com</code>
                </p>
                <div className="mt-2 flex gap-2">
                  <Input
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="example.com"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && domainInput.trim()) {
                        setDomains([...domains, domainInput.trim().toLowerCase()]);
                        setDomainInput("");
                      }
                    }}
                  />
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (domainInput.trim()) {
                        setDomains([...domains, domainInput.trim().toLowerCase()]);
                        setDomainInput("");
                      }
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {domains.map((d, i) => (
                    <Badge key={`${d}-${i}`} variant="secondary" className="gap-1">
                      {d}
                      <button
                        aria-label="Hapus"
                        onClick={() => setDomains(domains.filter((_, j) => j !== i))}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          </TabsContent>

          {/* APPEARANCE */}
          <TabsContent value="appearance" className="grid gap-6 lg:grid-cols-[1fr_420px]">
            <div className="grid gap-6">
              <Card className="p-6">
                <h3 className="font-bold text-lg">Identitas merek</h3>
                <div className="mt-4 grid gap-4">
                  <div>
                    <Label>Nama agen</Label>
                    <Input
                      value={config.agentName}
                      onChange={(e) => setConfig({ ...config, agentName: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Warna merek</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={config.brandColor}
                          onChange={(e) => setConfig({ ...config, brandColor: e.target.value })}
                          className="h-9 w-12 rounded "
                        />
                        <Input
                          value={config.brandColor}
                          onChange={(e) => setConfig({ ...config, brandColor: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Warna teks merek</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={config.brandTextColor}
                          onChange={(e) => setConfig({ ...config, brandTextColor: e.target.value })}
                          className="h-9 w-12 rounded "
                        />
                        <Input
                          value={config.brandTextColor}
                          onChange={(e) => setConfig({ ...config, brandTextColor: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Posisi</Label>
                      <Select
                        value={config.launcherPosition}
                        onValueChange={(v) =>
                          setConfig({
                            ...config,
                            launcherPosition: v as WidgetConfig["launcherPosition"],
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="bottom-right">Kanan bawah</SelectItem>
                          <SelectItem value="bottom-left">Kiri bawah</SelectItem>
                          <SelectItem value="top-right">Kanan atas</SelectItem>
                          <SelectItem value="top-left">Kiri atas</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Tampilkan setelah (ms)</Label>
                      <Input
                        type="number"
                        min={0}
                        step={500}
                        value={config.showDelayMs}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            showDelayMs: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label>Tema</Label>
                      <Select
                        value={config.theme}
                        onValueChange={(v) =>
                          setConfig({ ...config, theme: v as WidgetConfig["theme"] })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="light">Terang</SelectItem>
                          <SelectItem value="dark">Gelap</SelectItem>
                          <SelectItem value="system">Ikuti pengunjung</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Radius sudut ({config.radius}px)</Label>
                      <Input
                        type="range"
                        min={0}
                        max={24}
                        value={config.radius}
                        onChange={(e) => setConfig({ ...config, radius: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>Ukuran dasar teks ({config.fontSizeBase}px)</Label>
                      <Input
                        type="range"
                        min={12}
                        max={18}
                        value={config.fontSizeBase}
                        onChange={(e) =>
                          setConfig({ ...config, fontSizeBase: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Lebar ({config.width}px)</Label>
                      <Input
                        type="range"
                        min={280}
                        max={480}
                        value={config.width}
                        onChange={(e) => setConfig({ ...config, width: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>Tinggi ({config.height}px)</Label>
                      <Input
                        type="range"
                        min={400}
                        max={800}
                        value={config.height}
                        onChange={(e) => setConfig({ ...config, height: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>
              </Card>
              <Card className="p-6">
                <h3 className="font-bold text-lg">Teks widget</h3>
                <div className="mt-4 grid gap-4">
                  <div>
                    <Label>Judul sambutan</Label>
                    <Input
                      value={config.welcomeTitle}
                      onChange={(e) => setConfig({ ...config, welcomeTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Subjudul sambutan</Label>
                    <Input
                      value={config.welcomeSubtitle}
                      onChange={(e) => setConfig({ ...config, welcomeSubtitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Pesan sambutan</Label>
                    <Textarea
                      rows={3}
                      value={config.welcomeMessage}
                      onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Placeholder kolom input</Label>
                    <Input
                      value={config.inputPlaceholder}
                      onChange={(e) => setConfig({ ...config, inputPlaceholder: e.target.value })}
                    />
                  </div>
                </div>
              </Card>
              <Card className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-lg">Ulasan Google</h3>
                    <p className="mt-1 text-muted-foreground text-sm">
                      Tawarkan ulasan Google hanya setelah pengunjung memberikan penilaian positif.
                    </p>
                  </div>
                  <Switch
                    checked={config.googleReviewEnabled}
                    onCheckedChange={(enabled) =>
                      setConfig({ ...config, googleReviewEnabled: enabled })
                    }
                    aria-label="Aktifkan Ulasan Google"
                  />
                </div>
                <div className="mt-4 grid gap-4">
                  <div>
                    <Label>URL Ulasan Google</Label>
                    <Input
                      type="url"
                      value={config.googleReviewUrl ?? ""}
                      placeholder="https://g.page/r/..."
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          googleReviewUrl: e.target.value.trim() || null,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Penilaian minimum</Label>
                    <Select
                      value={String(config.googleReviewMinRating)}
                      onValueChange={(value) =>
                        setConfig({ ...config, googleReviewMinRating: Number(value) })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[3, 4, 5].map((rating) => (
                          <SelectItem key={rating} value={String(rating)}>
                            {rating} bintang atau lebih
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Teks ajakan</Label>
                    <Input
                      value={config.googleReviewPromptText}
                      onChange={(e) =>
                        setConfig({ ...config, googleReviewPromptText: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label>Teks tombol</Label>
                    <Input
                      value={config.googleReviewButtonText}
                      onChange={(e) =>
                        setConfig({ ...config, googleReviewButtonText: e.target.value })
                      }
                    />
                  </div>
                </div>
              </Card>
            </div>
            <div className="lg:sticky lg:top-4 lg:self-start">
              <WidgetAppearancePreview config={config} widgetName={name} />
            </div>
          </TabsContent>

          {/* SCHEDULE */}
          <TabsContent value="schedule">
            <WidgetScheduleEditor schedule={schedule} onChange={setSchedule} />
          </TabsContent>

          {/* ROUTING */}
          <TabsContent value="routing" className="grid gap-4">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-lg">Aturan perutean</h3>
                  <p className="text-muted-foreground text-sm">
                    Arahkan pengunjung ke chatbot berbeda berdasarkan URL, bahasa, atau jam
                    operasional. Aturan pertama yang cocok akan digunakan.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    setRules([
                      ...rules,
                      {
                        id: crypto.randomUUID(),
                        name: "Aturan baru",
                        when: [],
                        chatbotId: null,
                        team: null,
                      },
                    ])
                  }
                >
                  <Plus className="mr-2 size-4" /> Tambah aturan
                </Button>
              </div>
              <div className="mt-4 grid gap-3">
                {rules.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    Belum ada aturan perutean — semua pengunjung menggunakan chatbot bawaan.
                  </p>
                )}
                {rules.map((r, ri) => (
                  <Card key={r.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="grid gap-3 md:grid-cols-3">
                          <div>
                            <Label>Nama aturan</Label>
                            <Input
                              value={r.name}
                              onChange={(e) =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri ? { ...x, name: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                          </div>
                          <div>
                            <Label>Arahkan ke chatbot</Label>
                            <Select
                              value={r.chatbotId ?? ""}
                              onValueChange={(v) =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri ? { ...x, chatbotId: v || null } : x,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Bawaan" />
                              </SelectTrigger>
                              <SelectContent>
                                {(botsQ.data ?? []).map((b) => (
                                  <SelectItem
                                    key={(b as { id: string }).id}
                                    value={(b as { id: string }).id}
                                  >
                                    {(b as { name: string }).name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="flex items-end gap-2">
                            <label className="flex items-center gap-2 text-sm">
                              <Switch
                                checked={!!r.hideWidget}
                                onCheckedChange={(v) =>
                                  setRules(
                                    rules.map((x, i) => (i === ri ? { ...x, hideWidget: v } : x)),
                                  )
                                }
                              />
                              Sembunyikan widget
                            </label>
                          </div>
                        </div>

                        <div>
                          <Label className="text-xs uppercase text-muted-foreground">
                            Jika (semua kondisi terpenuhi)
                          </Label>
                          <div className="mt-2 grid gap-2">
                            {r.when.map((c, ci) => (
                              <div
                                key={ci}
                                className="flex flex-wrap items-center gap-2 rounded-control border p-2"
                              >
                                <Select
                                  value={c.type}
                                  onValueChange={(v) =>
                                    setRules(
                                      rules.map((x, i) =>
                                        i === ri
                                          ? {
                                              ...x,
                                              when: x.when.map((cc, cj) =>
                                                cj === ci
                                                  ? ({
                                                      type: v,
                                                      value: (cc as { value?: string }).value ?? "",
                                                    } as typeof cc)
                                                  : cc,
                                              ),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                >
                                  <SelectTrigger className="w-56">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="url_contains">URL berisi</SelectItem>
                                    <SelectItem value="url_equals">URL sama dengan</SelectItem>
                                    <SelectItem value="path_starts_with">
                                      Jalur diawali dengan
                                    </SelectItem>
                                    <SelectItem value="language">Bahasa adalah</SelectItem>
                                    <SelectItem value="business_hours">Jam operasional</SelectItem>
                                  </SelectContent>
                                </Select>
                                {c.type === "business_hours" ? (
                                  <>
                                    <Input
                                      type="time"
                                      className="w-28"
                                      value={(c as { from?: string }).from ?? "09:00"}
                                      onChange={(e) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci
                                                      ? { ...cc, from: e.target.value }
                                                      : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                    <span className="text-muted-foreground text-xs">sampai</span>
                                    <Input
                                      type="time"
                                      className="w-28"
                                      value={(c as { to?: string }).to ?? "17:00"}
                                      onChange={(e) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci ? { ...cc, to: e.target.value } : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                    <Input
                                      className="w-40"
                                      placeholder="Zona waktu (mis. UTC)"
                                      value={(c as { timezone?: string }).timezone ?? ""}
                                      onChange={(e) =>
                                        setRules(
                                          rules.map((x, i) =>
                                            i === ri
                                              ? {
                                                  ...x,
                                                  when: x.when.map((cc, cj) =>
                                                    cj === ci
                                                      ? { ...cc, timezone: e.target.value }
                                                      : cc,
                                                  ),
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                    />
                                  </>
                                ) : (
                                  <Input
                                    className="flex-1"
                                    value={(c as { value?: string }).value ?? ""}
                                    onChange={(e) =>
                                      setRules(
                                        rules.map((x, i) =>
                                          i === ri
                                            ? {
                                                ...x,
                                                when: x.when.map((cc, cj) =>
                                                  cj === ci ? { ...cc, value: e.target.value } : cc,
                                                ),
                                              }
                                            : x,
                                        ),
                                      )
                                    }
                                  />
                                )}
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label="Hapus kondisi"
                                  onClick={() =>
                                    setRules(
                                      rules.map((x, i) =>
                                        i === ri
                                          ? { ...x, when: x.when.filter((_, cj) => cj !== ci) }
                                          : x,
                                      ),
                                    )
                                  }
                                >
                                  <X className="size-4" />
                                </Button>
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setRules(
                                  rules.map((x, i) =>
                                    i === ri
                                      ? {
                                          ...x,
                                          when: [...x.when, { type: "url_contains", value: "" }],
                                        }
                                      : x,
                                  ),
                                )
                              }
                            >
                              <Plus className="mr-2 size-4" /> Tambah kondisi
                            </Button>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Hapus aturan"
                        onClick={() => setRules(rules.filter((_, i) => i !== ri))}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </Card>
            <RoutingRuleTester
              rules={rules}
              chatbots={(botsQ.data ?? []) as { id: string; name: string }[]}
            />
          </TabsContent>

          {/* ANALYTICS */}
          <TabsContent value="analytics">
            <WidgetAnalyticsDashboard widgetId={widgetId} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function chatbotStatusLabel(status: string | null | undefined) {
  const labels: Record<string, string> = {
    active: "aktif",
    draft: "draf",
    paused: "dijeda",
    inactive: "nonaktif",
  };
  return status ? (labels[status] ?? status) : "tidak diketahui";
}
