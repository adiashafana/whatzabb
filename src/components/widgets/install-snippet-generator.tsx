import { useBrandName } from "@/hooks/use-brand-name";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Copy, Code2, Package, FileJson, Radio } from "lucide-react";
import { toast } from "sonner";

type Props = {
  widgetId: string;
  origin: string;
  widgetName?: string;
};

type LoadStrategy = "async" | "defer" | "sync";

export function InstallSnippetGenerator({ widgetId, origin, widgetName }: Props) {
  const brandName = useBrandName();
  const [strategy, setStrategy] = useState<LoadStrategy>("async");
  const [pageSelector, setPageSelector] = useState<string>("");
  const [delayMs, setDelayMs] = useState<number>(0);
  const [identify, setIdentify] = useState<boolean>(false);
  const [locale, setLocale] = useState<string>("");

  const embedUrl = `${origin}/api/public/widget/embed?w=${widgetId}`;
  const configUrl = `${origin}/api/public/widget/config?w=${widgetId}`;
  const beaconUrl = `${origin}/api/public/widget/beacon?w=${widgetId}`;

  const loadAttr = strategy === "async" ? " async" : strategy === "defer" ? " defer" : "";

  const bootOptions = useMemo(() => {
    const opts: Record<string, unknown> = { widgetId };
    if (locale) opts.locale = locale;
    if (pageSelector) opts.mountSelector = pageSelector;
    if (delayMs > 0) opts.delayMs = delayMs;
    if (identify)
      opts.identify = {
        userId: "REPLACE_WITH_USER_ID",
        email: "REPLACE_WITH_EMAIL",
        name: "REPLACE_WITH_NAME",
      };
    return opts;
  }, [widgetId, locale, pageSelector, delayMs, identify]);

  const hasCustomBoot = !!(locale || pageSelector || delayMs > 0 || identify);

  const htmlSnippet = useMemo(() => {
    const bootLine = hasCustomBoot
      ? `\n<script>window.WACRMChatConfig = ${JSON.stringify(bootOptions, null, 2)};</script>`
      : "";
    return `<!-- ${brandName} Chat Widget${widgetName ? ` — ${widgetName}` : ""} -->${bootLine}
<script${loadAttr} src="${embedUrl}"></script>`;
  }, [brandName, embedUrl, loadAttr, bootOptions, hasCustomBoot, widgetName]);

  const npmSnippet = useMemo(
    () =>
      `import { initWACRMChat } from "@wacrm/chat-widget";

initWACRMChat(${JSON.stringify({ widgetId, ...(locale ? { locale } : {}), ...(pageSelector ? { mountSelector: pageSelector } : {}), ...(delayMs > 0 ? { delayMs } : {}) }, null, 2)});`,
    [widgetId, locale, pageSelector, delayMs],
  );

  const reactSnippet = useMemo(
    () =>
      `import { useEffect } from "react";

export function WACRMChat() {
  useEffect(() => {
    const s = document.createElement("script");
    s.src = "${embedUrl}";
    s.async = true;
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, []);
  return null;
}`,
    [embedUrl],
  );

  const configJson = useMemo(() => JSON.stringify(bootOptions, null, 2), [bootOptions]);

  const beaconCurl = useMemo(
    () =>
      `curl -X POST "${beaconUrl}" \\
  -H "Content-Type: application/json" \\
  -d '{"event":"page_view","url":"https://example.com/pricing","sessionId":"SESSION_ID"}'`,
    [beaconUrl],
  );

  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} berhasil disalin`);
  };

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">Pembuat kode pemasangan</h2>
          <p className="mt-1 text-muted-foreground text-sm">
            Atur cara widget dimuat, lalu salin kode yang sesuai dengan teknologi Anda.
          </p>
        </div>
      </div>

      {/* Options */}
      <div className="mt-5 grid gap-4 rounded-control border bg-muted/30 p-4 md:grid-cols-2">
        <div>
          <Label>Strategi pemuatan</Label>
          <Select value={strategy} onValueChange={(v) => setStrategy(v as LoadStrategy)}>
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="async">Asinkron (disarankan)</SelectItem>
              <SelectItem value="defer">Tunda pemuatan</SelectItem>
              <SelectItem value="sync">Sinkron (memblokir)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Pengaturan bahasa (opsional)</Label>
          <Input
            className="mt-1"
            placeholder="en, es, no"
            value={locale}
            onChange={(e) => setLocale(e.target.value.trim())}
          />
        </div>
        <div>
          <Label>Selector pemasangan (opsional)</Label>
          <Input
            className="mt-1"
            placeholder="#chat-root"
            value={pageSelector}
            onChange={(e) => setPageSelector(e.target.value.trim())}
          />
        </div>
        <div>
          <Label>Jeda sebelum ditampilkan (ms)</Label>
          <Input
            className="mt-1"
            type="number"
            min={0}
            step={500}
            value={delayMs}
            onChange={(e) => setDelayMs(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <div className="flex items-center justify-between rounded-control border bg-background p-3 md:col-span-2">
          <div>
            <Label className="text-sm">Identifikasi pengguna yang masuk</Label>
            <p className="text-muted-foreground text-xs">
              Sertakan data pengguna agar agen mengetahui siapa yang sedang mengobrol.
            </p>
          </div>
          <Switch checked={identify} onCheckedChange={setIdentify} />
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="html" className="mt-6">
        <TabsList>
          <TabsTrigger value="html">
            <Code2 className="mr-2 size-4" /> HTML
          </TabsTrigger>
          <TabsTrigger value="npm">
            <Package className="mr-2 size-4" /> NPM
          </TabsTrigger>
          <TabsTrigger value="react">
            <Code2 className="mr-2 size-4" /> React
          </TabsTrigger>
          <TabsTrigger value="config">
            <FileJson className="mr-2 size-4" /> Konfigurasi
          </TabsTrigger>
          <TabsTrigger value="beacon">
            <Radio className="mr-2 size-4" /> Beacon
          </TabsTrigger>
        </TabsList>

        <TabsContent value="html" className="mt-4">
          <p className="text-muted-foreground text-sm">
            Tempel sebelum <code>&lt;/body&gt;</code>.
          </p>
          <SnippetBlock code={htmlSnippet} onCopy={() => copy(htmlSnippet, "Kode HTML")} />
        </TabsContent>

        <TabsContent value="npm" className="mt-4">
          <p className="text-muted-foreground text-sm">
            Untuk aplikasi bundel yang menggunakan widget sebagai modul.
          </p>
          <SnippetBlock code={npmSnippet} onCopy={() => copy(npmSnippet, "Kode NPM")} />
        </TabsContent>

        <TabsContent value="react" className="mt-4">
          <p className="text-muted-foreground text-sm">
            Komponen siap pakai untuk aplikasi React / Next.js.
          </p>
          <SnippetBlock code={reactSnippet} onCopy={() => copy(reactSnippet, "Kode React")} />
        </TabsContent>

        <TabsContent value="config" className="mt-4">
          <p className="text-muted-foreground text-sm">
            Konfigurasi JSON statis yang dikembalikan oleh{" "}
            <code className="rounded bg-muted px-1">{configUrl}</code>.
          </p>
          <SnippetBlock code={configJson} onCopy={() => copy(configJson, "JSON konfigurasi")} />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(configUrl, "URL konfigurasi")}>
              <Copy className="mr-2 size-4" /> Salin URL konfigurasi
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="beacon" className="mt-4">
          <p className="text-muted-foreground text-sm">
            Endpoint analitik sisi server. Kirim event dengan metode POST dari backend mana pun.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Input readOnly value={beaconUrl} className="font-mono text-xs" />
            <Button size="sm" variant="outline" onClick={() => copy(beaconUrl, "URL Beacon")}>
              <Copy className="mr-2 size-4" /> Salin
            </Button>
          </div>
          <div className="mt-3">
            <Label className="text-xs">Contoh (cURL)</Label>
            <SnippetBlock code={beaconCurl} onCopy={() => copy(beaconCurl, "Contoh Beacon")} />
          </div>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

function SnippetBlock({ code, onCopy }: { code: string; onCopy: () => void }) {
  return (
    <div className="relative mt-2">
      <pre className="overflow-x-auto rounded-control bg-muted p-4 pr-14 text-xs leading-relaxed">
        {code}
      </pre>
      <Button size="sm" variant="secondary" className="absolute right-2 top-2" onClick={onCopy}>
        <Copy className="mr-2 size-3.5" /> Salin
      </Button>
    </div>
  );
}
