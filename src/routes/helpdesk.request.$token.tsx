import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Headphones,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { BrandWordmark, PlatformLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { loadPublicQrIntake, submitPublicQrIntake } from "@/lib/helpdesk/qr-intake.functions";

export const Route = createFileRoute("/helpdesk/request/$token")({
  head: () => ({
    meta: [
      { title: "Formulir permintaan · Helpdesk" },
      { name: "description", content: "Kirim permintaan bantuan ke unit helpdesk." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicHelpdeskRequestPage,
});

type RequestResult = {
  ticketNumber: number;
  firstResponseDueAt: string;
  resolutionDueAt: string;
};

function PublicHelpdeskRequestPage() {
  const { token } = Route.useParams();
  const loadFn = useServerFn(loadPublicQrIntake);
  const submitFn = useServerFn(submitPublicQrIntake);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [website, setWebsite] = useState("");
  const [result, setResult] = useState<RequestResult | null>(null);
  const intake = useQuery({
    queryKey: ["public-helpdesk-qr", token],
    queryFn: () => loadFn({ data: { token } }),
    retry: false,
  });
  const submit = useMutation({
    mutationFn: () =>
      submitFn({
        data: {
          token,
          idempotencyKey,
          contactName,
          phone,
          summary,
          description,
          privacyAcknowledged: true,
          website,
        },
      }),
    onSuccess: (result) => {
      submit.reset();
      setResult(result);
    },
    onError: (error: Error) => toast.error(error.message),
  });
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!privacyAcknowledged) {
      toast.error("Setujui pemberitahuan privasi sebelum mengirim.");
      return;
    }
    submit.mutate();
  }

  return (
    <main className="relative min-h-dvh overflow-hidden bg-gradient-to-br from-background via-background to-primary/5 px-4 py-6 sm:px-6 sm:py-10">
      <div
        className="pointer-events-none absolute -left-32 top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 bottom-10 h-80 w-80 rounded-full bg-accent/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl">
        <header className="mb-6 flex items-center gap-3 sm:mb-8">
          <PlatformLogo alt="" className="size-10 object-contain" />
          <BrandWordmark className="text-xl font-semibold" />
        </header>

        <div className="grid items-start gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-8">
          <section className="px-2 py-2 lg:sticky lg:top-8 lg:px-0 lg:py-8">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              <Headphones className="size-3.5" />
              Pusat bantuan
            </div>
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Ceritakan kendala Anda
            </h1>
            <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
              Isi formulir dengan jelas agar tim helpdesk dapat meninjau dan menindaklanjuti
              permintaan Anda dengan cepat.
            </p>

            <div className="mt-7 space-y-3">
              <div className="flex items-start gap-3 rounded-control border border-border/70 bg-background/70 p-4 backdrop-blur-sm">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-medium">Respons yang jelas</p>
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    Setelah dikirim, Anda akan mendapatkan nomor tiket dan batas waktu respons.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-control border border-border/70 bg-background/70 p-4 backdrop-blur-sm">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-medium">Data digunakan dengan aman</p>
                  <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                    Informasi hanya digunakan untuk menangani permintaan helpdesk Anda.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <Card className="overflow-hidden border-border/80 bg-card/95 shadow-xl shadow-primary/5 backdrop-blur-sm">
            <CardHeader className="border-b border-border/70 bg-muted/20 px-5 py-5 sm:px-7">
              <CardTitle className="text-xl">Formulir permintaan helpdesk</CardTitle>
              {intake.data && (
                <p className="text-sm text-muted-foreground">
                  Unit penanggung jawab:{" "}
                  <span className="font-medium text-foreground">{intake.data.departmentName}</span>
                </p>
              )}
            </CardHeader>
            <CardContent className="px-5 py-6 sm:px-7 sm:py-7">
              {intake.isLoading ? (
                <div className="flex min-h-64 items-center justify-center">
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Memuat formulir…
                  </p>
                </div>
              ) : intake.isError || !intake.data ? (
                <div className="min-h-64 space-y-3 text-center">
                  <AlertTriangle className="mx-auto h-8 w-8 text-muted-foreground" />
                  <h1 className="font-medium">Tautan QR tidak tersedia</h1>
                  <p className="text-sm text-muted-foreground">
                    Tautan mungkin sudah dinonaktifkan. Hubungi petugas unit untuk mendapatkan QR
                    baru.
                  </p>
                </div>
              ) : result ? (
                <div className="min-h-64 space-y-5 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                  <div>
                    <h1 className="text-lg font-semibold">Permintaan berhasil dikirim</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Nomor tiket <span className="font-semibold">#{result.ticketNumber}</span>{" "}
                      sudah tersimpan. Simpan nomor ini untuk ditanyakan ke petugas.
                    </p>
                  </div>
                  <div className="rounded-control bg-muted p-4 text-left text-sm">
                    <p>
                      Batas respons awal:{" "}
                      <strong>{new Date(result.firstResponseDueAt).toLocaleString("id-ID")}</strong>
                    </p>
                    <p className="mt-2">
                      Batas penyelesaian:{" "}
                      <strong>{new Date(result.resolutionDueAt).toLocaleString("id-ID")}</strong>
                    </p>
                  </div>
                </div>
              ) : (
                <form className="space-y-4" onSubmit={handleSubmit}>
                  <div className="space-y-2">
                    <Label htmlFor="request-name">Nama</Label>
                    <Input
                      id="request-name"
                      className="h-11"
                      autoComplete="name"
                      maxLength={120}
                      required
                      value={contactName}
                      onChange={(event) => setContactName(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="request-phone">Nomor telepon (format internasional)</Label>
                    <Input
                      id="request-phone"
                      type="tel"
                      className="h-11"
                      autoComplete="tel"
                      placeholder="+6281234567890"
                      maxLength={24}
                      required
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="request-summary">Ringkasan</Label>
                    <Input
                      id="request-summary"
                      className="h-11"
                      maxLength={150}
                      minLength={3}
                      required
                      value={summary}
                      onChange={(event) => setSummary(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="request-description">Jelaskan kebutuhan Anda</Label>
                    <Textarea
                      id="request-description"
                      className="resize-y"
                      rows={5}
                      maxLength={3000}
                      minLength={3}
                      required
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </div>
                  <div
                    className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
                    aria-hidden="true"
                  >
                    <Label htmlFor="request-website">Website</Label>
                    <Input
                      id="request-website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(event) => setWebsite(event.target.value)}
                    />
                  </div>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={privacyAcknowledged}
                      onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
                      required
                    />
                    <span>
                      Saya menyetujui data nama, nomor telepon, dan rincian permintaan digunakan
                      oleh unit helpdesk untuk menangani tiket ini.
                    </span>
                  </label>
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    Jangan sertakan kata sandi, kode verifikasi, atau informasi pembayaran.
                  </p>
                  <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    Untuk keadaan darurat yang mengancam keselamatan, hubungi layanan darurat
                    setempat; formulir ini tidak dipantau sebagai jalur darurat.
                  </p>
                  <Button className="h-11 w-full" type="submit" disabled={submit.isPending}>
                    {submit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Kirim permintaan
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
