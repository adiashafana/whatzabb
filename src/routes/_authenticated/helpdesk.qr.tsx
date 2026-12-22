import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Download,
  Link2,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createQrIntake,
  createHelpdeskUnit,
  createHelpdeskDepartment,
  createDutyRoster,
  listQrIntakeOptions,
  listQrIntakes,
  revokeQrIntake,
  rotateQrIntakeToken,
} from "@/lib/helpdesk/qr-intake.functions";

export const Route = createFileRoute("/_authenticated/helpdesk/qr")({
  head: () => ({ meta: [{ title: "QR per unit · Helpdesk" }] }),
  component: HelpdeskQrPage,
});

type GeneratedQr = { id: string; token: string };
type IntakeRow = {
  id: string;
  department_id: string;
  sla_policy_id: string;
  is_active: boolean;
  created_at: string;
  last_submitted_at: string | null;
  department: { name: string } | null;
  policy: {
    name: string;
    first_response_minutes: number | null;
    resolution_minutes: number | null;
    business_hours_only: boolean;
  } | null;
};

type UnitRow = {
  id: string;
  department_id: string;
  name: string;
  location: string | null;
};

type MemberRow = {
  user_id: string;
  role: string;
  profile: {
    id: string;
    display_name: string | null;
    full_name: string | null;
    email: string | null;
  } | null;
};

function HelpdeskQrPage() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listQrIntakes);
  const optionsFn = useServerFn(listQrIntakeOptions);
  const createFn = useServerFn(createQrIntake);
  const createUnitFn = useServerFn(createHelpdeskUnit);
  const createDepartmentFn = useServerFn(createHelpdeskDepartment);
  const createDutyFn = useServerFn(createDutyRoster);
  const rotateFn = useServerFn(rotateQrIntakeToken);
  const revokeFn = useServerFn(revokeQrIntake);
  const [departmentId, setDepartmentId] = useState("");
  const [qrUnitId, setQrUnitId] = useState("");
  const [slaPolicyId, setSlaPolicyId] = useState("");
  const [unitDepartmentId, setUnitDepartmentId] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitLocation, setUnitLocation] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [departmentDescription, setDepartmentDescription] = useState("");
  const [dutyDepartmentId, setDutyDepartmentId] = useState("");
  const [dutyUnitId, setDutyUnitId] = useState("");
  const [dutyManagerId, setDutyManagerId] = useState("");
  const [dutyStartsAt, setDutyStartsAt] = useState("");
  const [dutyEndsAt, setDutyEndsAt] = useState("");
  const [generated, setGenerated] = useState<GeneratedQr | null>(null);

  const options = useQuery({ queryKey: ["helpdesk-qr-options"], queryFn: () => optionsFn() });
  const intakes = useQuery({ queryKey: ["helpdesk-qr-intakes"], queryFn: () => listFn() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["helpdesk-qr-intakes"] });

  const create = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          departmentId,
          unitId: qrUnitId || undefined,
          slaPolicyId,
        },
      }),
    onSuccess: (result) => {
      setGenerated(result);
      void refresh();
      toast.success("QR helpdesk berhasil dibuat.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const createUnit = useMutation({
    mutationFn: () =>
      createUnitFn({
        data: {
          departmentId: unitDepartmentId,
          name: unitName,
          location: unitLocation || undefined,
        },
      }),
    onSuccess: () => {
      setUnitName("");
      setUnitLocation("");
      void options.refetch();
      toast.success("Unit berhasil dibuat dan ditautkan ke departemen.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const createDepartment = useMutation({
    mutationFn: () =>
      createDepartmentFn({
        data: {
          name: departmentName,
          description: departmentDescription || undefined,
        },
      }),
    onSuccess: (department) => {
      setDepartmentName("");
      setDepartmentDescription("");
      setDepartmentId(department.id);
      setQrUnitId("");
      setUnitDepartmentId(department.id);
      void options.refetch();
      toast.success(`Departemen "${department.name}" berhasil dibuat.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const createDuty = useMutation({
    mutationFn: () =>
      createDutyFn({
        data: {
          departmentId: dutyDepartmentId,
          unitId: dutyUnitId || undefined,
          managerUserId: dutyManagerId,
          startsAt: new Date(dutyStartsAt).toISOString(),
          endsAt: new Date(dutyEndsAt).toISOString(),
        },
      }),
    onSuccess: () => {
      setDutyStartsAt("");
      setDutyEndsAt("");
      toast.success("Jadwal manager on duty berhasil disimpan.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const rotate = useMutation({
    mutationFn: (id: string) => rotateFn({ data: { id } }),
    onSuccess: (result) => {
      setGenerated(result);
      void refresh();
      toast.success("Tautan QR berhasil dirotasi. QR sebelumnya sudah tidak berlaku.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => revokeFn({ data: { id } }),
    onSuccess: (_result, id) => {
      if (generated?.id === id) setGenerated(null);
      void refresh();
      toast.success("QR berhasil dinonaktifkan.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = (intakes.data ?? []) as unknown as IntakeRow[];
  const publicUrl =
    generated && typeof window !== "undefined"
      ? `${window.location.origin}/helpdesk/request/${generated.token}`
      : "";

  async function copyUrl() {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success("Tautan berhasil disalin.");
    } catch {
      toast.error("Tautan tidak dapat disalin dari peramban ini.");
    }
  }

  function downloadQr() {
    const svg = document.getElementById("helpdesk-qr-preview");
    if (!(svg instanceof SVGElement)) {
      toast.error("QR belum tersedia untuk diunduh.");
      return;
    }
    const source = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `helpdesk-qr-${generated?.id.slice(0, 8) ?? "unit"}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">QR helpdesk per unit</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Buat QR yang membuka formulir permintaan, menyimpan tiket, lalu memasang kebijakan SLA
          unit.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> Buat QR baru
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="qr-department">Departemen</Label>
              <Select
                value={departmentId}
                onValueChange={(value) => {
                  setDepartmentId(value);
                  setQrUnitId("");
                }}
              >
                <SelectTrigger id="qr-department">
                  <SelectValue placeholder="Pilih departemen" />
                </SelectTrigger>
                <SelectContent>
                  {(options.data?.departments ?? []).map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="qr-unit">Unit/lokasi</Label>
              <Select value={qrUnitId} onValueChange={setQrUnitId} disabled={!departmentId}>
                <SelectTrigger id="qr-unit">
                  <SelectValue placeholder="Pilih unit/lokasi" />
                </SelectTrigger>
                <SelectContent>
                  {(options.data?.units ?? [])
                    .filter((unit) => unit.department_id === departmentId)
                    .map((unit) => (
                      <SelectItem key={unit.id} value={unit.id}>
                        {unit.name}
                        {unit.location ? ` · ${unit.location}` : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="qr-policy">Kebijakan SLA</Label>
              <Select value={slaPolicyId} onValueChange={setSlaPolicyId}>
                <SelectTrigger id="qr-policy">
                  <SelectValue placeholder="Pilih kebijakan SLA" />
                </SelectTrigger>
                <SelectContent>
                  {(options.data?.policies ?? []).map((policy) => (
                    <SelectItem key={policy.id} value={policy.id}>
                      {policy.name} · respons {policy.first_response_minutes} mnt · selesai{" "}
                      {policy.resolution_minutes} mnt
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {options.isLoading && (
            <p className="text-sm text-muted-foreground">Memuat unit dan SLA…</p>
          )}
          {options.isError && (
            <p role="alert" className="text-sm text-destructive">
              Gagal memuat pilihan. Pastikan Anda admin workspace dan coba muat ulang.
            </p>
          )}
          {!options.isLoading && options.data?.policies.length === 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              Belum ada kebijakan SLA aktif untuk prioritas normal dengan tenggat respons dan
              penyelesaian. Buat atau aktifkan kebijakan di Pengaturan SLA.
            </p>
          )}
          <Button
            onClick={() => create.mutate()}
            disabled={
              !departmentId ||
              !qrUnitId ||
              !slaPolicyId ||
              create.isPending ||
              (options.data?.departments.length ?? 0) === 0 ||
              (options.data?.policies.length ?? 0) === 0
            }
          >
            {create.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
            Buat QR
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tambah departemen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="department-name">Nama departemen</Label>
            <Input
              id="department-name"
              value={departmentName}
              maxLength={60}
              placeholder="Contoh: Layanan Pelanggan"
              onChange={(event) => setDepartmentName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="department-description">Deskripsi (opsional)</Label>
            <Input
              id="department-description"
              value={departmentDescription}
              maxLength={400}
              placeholder="Tanggung jawab atau cakupan departemen"
              onChange={(event) => setDepartmentDescription(event.target.value)}
            />
          </div>
          <Button
            onClick={() => createDepartment.mutate()}
            disabled={departmentName.trim().length < 2 || createDepartment.isPending}
          >
            {createDepartment.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Simpan departemen
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tambah unit/lokasi departemen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Departemen</Label>
              <Select value={unitDepartmentId} onValueChange={setUnitDepartmentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih departemen" />
                </SelectTrigger>
                <SelectContent>
                  {(options.data?.departments ?? []).map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="unit-name">Nama unit/lokasi</Label>
              <Input
                id="unit-name"
                value={unitName}
                maxLength={60}
                placeholder="IGD - Ruang Tunggu"
                onChange={(event) => setUnitName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="unit-location">Lokasi fisik</Label>
              <Input
                id="unit-location"
                value={unitLocation}
                maxLength={120}
                placeholder="Gedung A, lantai 1"
                onChange={(event) => setUnitLocation(event.target.value)}
              />
            </div>
            <Button
              onClick={() => createUnit.mutate()}
              disabled={!unitDepartmentId || unitName.trim().length < 2 || createUnit.isPending}
            >
              {createUnit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan unit
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Jadwalkan manager on duty</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Departemen</Label>
                <Select
                  value={dutyDepartmentId}
                  onValueChange={(value) => {
                    setDutyDepartmentId(value);
                    setDutyUnitId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih departemen" />
                  </SelectTrigger>
                  <SelectContent>
                    {(options.data?.departments ?? []).map((department) => (
                      <SelectItem key={department.id} value={department.id}>
                        {department.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Unit (opsional)</Label>
                <Select
                  value={dutyUnitId}
                  onValueChange={setDutyUnitId}
                  disabled={!dutyDepartmentId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seluruh departemen" />
                  </SelectTrigger>
                  <SelectContent>
                    {(options.data?.units ?? [])
                      .filter((unit) => unit.department_id === dutyDepartmentId)
                      .map((unit) => (
                        <SelectItem key={unit.id} value={unit.id}>
                          {unit.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Manager on duty</Label>
              <Select value={dutyManagerId} onValueChange={setDutyManagerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih anggota workspace" />
                </SelectTrigger>
                <SelectContent>
                  {(options.data?.members ?? []).map((member) => (
                    <SelectItem key={member.user_id} value={member.user_id}>
                      {member.profile?.display_name ||
                        member.profile?.full_name ||
                        member.profile?.email ||
                        member.user_id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="duty-start">Mulai</Label>
                <Input
                  id="duty-start"
                  type="datetime-local"
                  value={dutyStartsAt}
                  onChange={(event) => setDutyStartsAt(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duty-end">Selesai</Label>
                <Input
                  id="duty-end"
                  type="datetime-local"
                  value={dutyEndsAt}
                  onChange={(event) => setDutyEndsAt(event.target.value)}
                />
              </div>
            </div>
            <Button
              onClick={() => createDuty.mutate()}
              disabled={
                !dutyDepartmentId ||
                !dutyManagerId ||
                !dutyStartsAt ||
                !dutyEndsAt ||
                createDuty.isPending
              }
            >
              {createDuty.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan jadwal
            </Button>
          </CardContent>
        </Card>
      </div>

      {generated && (
        <Card>
          <CardHeader>
            <CardTitle>QR siap digunakan</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="mx-auto rounded-control border bg-white p-4">
              <QRCodeSVG
                id="helpdesk-qr-preview"
                value={publicUrl}
                size={240}
                level="M"
                includeMargin
              />
            </div>
            <div className="min-w-0 space-y-3">
              <p className="text-sm text-muted-foreground">
                Token hanya ditampilkan saat dibuat atau dirotasi. Simpan atau unduh QR ini
                sekarang. Rotasi membuat QR lama tidak dapat digunakan.
              </p>
              <div className="break-all rounded-control bg-muted p-3 text-sm">{publicUrl}</div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void copyUrl()}>
                  <Link2 className="h-4 w-4" /> Salin tautan
                </Button>
                <Button variant="outline" onClick={downloadQr}>
                  <Download className="h-4 w-4" /> Unduh SVG
                </Button>
                <Button variant="ghost" onClick={() => setGenerated(null)}>
                  <X className="h-4 w-4" /> Tutup pratinjau
                </Button>
              </div>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                Jangan membagikan tautan selain kepada pengguna unit yang dituju.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>QR terdaftar</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {intakes.isLoading ? (
            <p className="text-sm text-muted-foreground">Memuat daftar QR…</p>
          ) : intakes.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Gagal memuat daftar QR.
            </p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada QR helpdesk.</p>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-col justify-between gap-4 rounded-control border p-4 md:flex-row md:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium">
                    <span>{row.department?.name ?? "Unit tidak tersedia"}</span>
                    <Badge variant={row.is_active ? "default" : "secondary"}>
                      {row.is_active ? "Aktif" : "Dinonaktifkan"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    SLA: {row.policy?.name ?? "Kebijakan tidak tersedia"}
                    {row.policy?.business_hours_only ? " · jam kerja" : " · waktu kalender"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Permintaan terakhir:{" "}
                    {row.last_submitted_at
                      ? new Date(row.last_submitted_at).toLocaleString("id-ID")
                      : "Belum ada"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {row.is_active && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={rotate.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Rotasi akan langsung membatalkan QR yang sedang dicetak. Lanjutkan?",
                            )
                          ) {
                            rotate.mutate(row.id);
                          }
                        }}
                      >
                        <RefreshCw className="h-4 w-4" /> Rotasi & tampilkan
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={revoke.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Nonaktifkan QR ini? Tautan yang sudah dicetak tidak akan berfungsi.",
                            )
                          ) {
                            revoke.mutate(row.id);
                          }
                        }}
                      >
                        <X className="h-4 w-4" /> Nonaktifkan
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
          {intakes.data && rows.length > 0 && (
            <p className="flex items-start gap-2 pt-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Untuk menampilkan kembali QR yang sudah dibuat, rotasi tautannya. Token lama tidak
              disimpan dalam bentuk yang dapat dibaca.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
