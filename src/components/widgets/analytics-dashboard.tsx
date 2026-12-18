import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import {
  Loader2,
  MessageSquare,
  MousePointerClick,
  Timer,
  Target,
  Star,
  Users,
  Globe,
  TrendingUp,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { useState } from "react";
import { getWidgetAnalytics } from "@/lib/widgets/widgets.functions";

function fmtMs(ms: number) {
  if (!ms) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} dtk`;
  return `${Math.round(ms / 60_000)} mnt ${Math.round((ms % 60_000) / 1000)} dtk`;
}
function fmtSec(sec: number) {
  if (!sec) return "—";
  if (sec < 60) return `${sec} dtk`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} mnt ${s} dtk`;
}
function fmtPct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

export function WidgetAnalyticsDashboard({ widgetId }: { widgetId: string }) {
  const [days, setDays] = useState<number>(14);
  const q = useQuery({
    queryKey: ["widget-analytics", widgetId, days],
    queryFn: () => getWidgetAnalytics({ data: { widgetId, days } }),
  });

  if (q.isLoading)
    return (
      <div className="grid h-40 place-items-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  const data = q.data;
  if (!data) return null;

  const kpis = [
    {
      label: "Pemuatan halaman",
      value: data.totals.loads.toLocaleString(),
      icon: MousePointerClick,
      hint: "Skrip widget dikirim",
    },
    {
      label: "Widget dibuka",
      value: data.totals.opens.toLocaleString(),
      icon: TrendingUp,
      hint: fmtPct(data.derived.engagementRate) + " interaksi",
    },
    {
      label: "Pesan",
      value: data.totals.messages.toLocaleString(),
      icon: MessageSquare,
      hint: `${data.derived.messagesPerSession.toFixed(1)} / sesi`,
    },
    {
      label: "Sesi",
      value: data.totals.sessions.toLocaleString(),
      icon: Users,
      hint: fmtSec(data.derived.avgSessionSec) + " rata-rata",
    },
    {
      label: "Konversi",
      value: data.totals.conversions.toLocaleString(),
      icon: Target,
      hint: fmtPct(data.derived.conversionRate) + " tingkat konversi",
    },
    {
      label: "Rata-rata respons",
      value: fmtMs(data.derived.avgResponseMs),
      icon: Timer,
      hint: `p50 ${fmtMs(data.derived.medianResponseMs)}`,
    },
    {
      label: "CSAT",
      value: data.derived.csatAvg != null ? `${data.derived.csatAvg} / 5` : "—",
      icon: Star,
      hint: `${data.derived.csatCount} penilaian`,
    },
    {
      label: "Ajakan ulasan Google",
      value: data.totals.googleReviewShown.toLocaleString(),
      icon: Star,
      hint: `${fmtPct(data.derived.googleReviewClickRate)} rasio klik`,
    },
    {
      label: "Klik ulasan Google",
      value: data.totals.googleReviewClicked.toLocaleString(),
      icon: MousePointerClick,
      hint: "Halaman ulasan dibuka",
    },
    {
      label: "Negara",
      value: data.topCountries.length.toLocaleString(),
      icon: Globe,
      hint: data.topCountries[0]?.country ?? "Belum ada data",
    },
  ];

  const maxHourly = Math.max(1, ...data.hourly.map((h) => h.messages + h.opens));

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-xl">Analitik</h2>
          <p className="text-muted-foreground text-sm">
            Jumlah pesan, waktu respons, dan konversi untuk widget ini.
          </p>
        </div>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">7 hari terakhir</SelectItem>
            <SelectItem value="14">14 hari terakhir</SelectItem>
            <SelectItem value="30">30 hari terakhir</SelectItem>
            <SelectItem value="60">60 hari terakhir</SelectItem>
            <SelectItem value="90">90 hari terakhir</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPI grid */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, hint }) => (
          <Card key={label} className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
              <Icon className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-2 font-bold text-xl">{value}</p>
            <p className="mt-1 text-muted-foreground text-xs">{hint}</p>
          </Card>
        ))}
      </div>

      {/* Conversion funnel */}
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg">Corong konversi</h3>
          <Badge variant="secondary">{fmtPct(data.derived.conversionRate)} keseluruhan</Badge>
        </div>
        <div className="mt-4 grid gap-3">
          {[
            { label: "Pemuatan", value: data.totals.loads, base: data.totals.loads },
            { label: "Dibuka", value: data.totals.opens, base: data.totals.loads },
            { label: "Pesan", value: data.totals.messages, base: data.totals.loads },
            { label: "Konversi", value: data.totals.conversions, base: data.totals.loads },
            {
              label: "Ajakan ulasan Google",
              value: data.totals.googleReviewShown,
              base: data.totals.loads,
            },
            {
              label: "Klik ulasan Google",
              value: data.totals.googleReviewClicked,
              base: data.totals.googleReviewShown,
            },
          ].map((s) => {
            const pct = s.base ? (s.value / s.base) * 100 : 0;
            return (
              <div key={s.label}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{s.label}</span>
                  <span className="text-muted-foreground">
                    {s.value.toLocaleString()} · {pct.toFixed(1)}%
                  </span>
                </div>
                <Progress value={pct} className="mt-1 h-2" />
              </div>
            );
          })}
        </div>
      </Card>

      {/* Time series */}
      <Card className="p-6">
        <h3 className="font-bold text-lg">Aktivitas dari waktu ke waktu</h3>
        <div className="mt-4 h-72">
          <ResponsiveContainer>
            <AreaChart data={data.series}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="loads"
                name="Pemuatan"
                stroke="hsl(var(--chart-1))"
                fill="hsl(var(--chart-1))"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="opens"
                name="Dibuka"
                stroke="hsl(var(--chart-2))"
                fill="hsl(var(--chart-2))"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="messages"
                name="Pesan"
                stroke="hsl(var(--chart-3))"
                fill="hsl(var(--chart-3))"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="conversions"
                name="Konversi"
                stroke="hsl(var(--chart-4))"
                fill="hsl(var(--chart-4))"
                fillOpacity={0.3}
              />
              <Area
                type="monotone"
                dataKey="googleReviewShown"
                name="Ajakan ulasan Google"
                stroke="hsl(var(--chart-5))"
                fill="hsl(var(--chart-5))"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="googleReviewClicked"
                name="Klik ulasan Google"
                stroke="hsl(var(--chart-5))"
                fill="hsl(var(--chart-5))"
                fillOpacity={0.35}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Hourly activity */}
      <Card className="p-6">
        <h3 className="font-bold text-lg">Aktivitas per jam (UTC)</h3>
        <div className="mt-4 h-64">
          <ResponsiveContainer>
            <BarChart data={data.hourly}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="hour" fontSize={11} />
              <YAxis fontSize={11} domain={[0, maxHourly]} />
              <Tooltip />
              <Legend />
              <Bar dataKey="opens" name="Dibuka" fill="hsl(var(--chart-2))" />
              <Bar dataKey="messages" name="Pesan" fill="hsl(var(--chart-3))" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-3">
        <BreakdownCard
          title="Halaman teratas"
          empty="Belum ada data halaman."
          rows={data.topPages.map((p) => ({ label: p.url, count: p.count, href: p.url }))}
        />
        <BreakdownCard
          title="Sumber rujukan teratas"
          empty="Belum ada data sumber rujukan."
          rows={data.topReferrers.map((r) => ({ label: r.host, count: r.count }))}
        />
        <BreakdownCard
          title="Negara teratas"
          empty="Belum ada data negara."
          rows={data.topCountries.map((c) => ({ label: c.country, count: c.count }))}
        />
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; count: number; href?: string }[];
  empty: string;
}) {
  const total = rows.reduce((a, b) => a + b.count, 0);
  return (
    <Card className="p-6">
      <h3 className="font-bold text-lg">{title}</h3>
      <div className="mt-4 grid gap-2">
        {rows.length === 0 && <p className="text-muted-foreground text-sm">{empty}</p>}
        {rows.map((r) => {
          const pct = total ? (r.count / total) * 100 : 0;
          return (
            <div key={r.label} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                {r.href ? (
                  <a
                    href={r.href}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate hover:underline"
                  >
                    {r.label}
                  </a>
                ) : (
                  <span className="truncate">{r.label}</span>
                )}
                <Badge variant="secondary">{r.count.toLocaleString()}</Badge>
              </div>
              <Progress value={pct} className="mt-1 h-1.5" />
            </div>
          );
        })}
      </div>
    </Card>
  );
}
