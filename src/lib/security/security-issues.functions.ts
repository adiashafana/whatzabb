/**
 * Security Issues scanner.
 *
 * Produces an actionable list of security findings for the current workspace
 * plus the live status of every protected surface (cron hooks, webhook
 * endpoints, access policies). Read-only: it never mutates configuration.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createSignalReader, type UnavailableSignal } from "./signal-reader";

export type IssueSeverity = "critical" | "high" | "medium" | "low" | "info";
export type IssueStatus = "action_required" | "monitor" | "passing";

export type SecurityIssue = {
  id: string;
  title: string;
  detail: string;
  category: string;
  severity: IssueSeverity;
  status: IssueStatus;
  /** Short factual evidence for why this finding fired (or passed). */
  evidence: string;
  /** What to do about it. */
  remediation: string;
};

export type SurfaceStatus = {
  id: string;
  name: string;
  kind: "hook" | "policy" | "endpoint";
  /** Human-readable protection mechanism. */
  guard: string;
  status: "protected" | "unprotected" | "degraded";
  note: string;
};

export type SecurityScan = {
  generated_at: string;
  summary: {
    total: number;
    action_required: number;
    monitor: number;
    passing: number;
    critical: number;
    high: number;
    protected_surfaces: number;
    unprotected_surfaces: number;
  };
  issues: SecurityIssue[];
  surfaces: SurfaceStatus[];
  /** Signals whose query failed. Findings that depend on them are never reported as passing. */
  unavailable: UnavailableSignal[];
};

/** Every internal cron hook route guarded by `guardCronRequest`. */
const CRON_HOOKS = [
  "analyze-conversations",
  "billing.automation",
  "billing.rollup",
  "birthday-reminders",
  "campaign-dispatch",
  "cleanup-media",
  "dispatch-activity-reminders",
  "drip-tick",
  "flush-scheduled-messages",
  "process-exports",
  "process-outbox",
  "process-scheduled",
  "process-webhooks",
  "run-scheduled-syncs",
  "sla-scan",
  "task-reminders",
  "workflow-queue",
] as const;

/**
 * Which readable source each finding depends on. A finding whose source could
 * not be read is never reported as passing (or as a definite failure) — see
 * the post-processing at the end of the handler.
 */
const ISSUE_SOURCES: Record<string, string> = {
  "api-key-scopes": "api_keys",
  "api-key-rotation": "api_keys",
  "api-key-unused": "api_keys",
  "ip-allowlist": "ip_allowlists",
  "password-policy": "password_policy",
  "brute-force": "login_history",
  "high-sev-events": "security_events",
  "webhook-failures": "webhook_deliveries",
  "api-errors": "api_gateway_logs",
  retention: "data_retention_policies",
  "gdpr-requests": "gdpr_requests",
};

export const getSecurityScan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SecurityScan> => {
    const { supabase, userId } = context;
    const now = new Date();
    const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
    const d1 = iso(24 * 3600_000);
    const d7 = iso(7 * 24 * 3600_000);
    const d90 = iso(90 * 24 * 3600_000);

    const { resolveActiveWorkspaceId } = await import("@/lib/auth/active-workspace.server");
    const workspaceId = await resolveActiveWorkspaceId(supabase, userId);
    const scopeWs = <T>(q: T) => {
      if (!workspaceId) return q;

      try {
        return (q as any).eq("workspace_id", workspaceId);
      } catch {
        return q;
      }
    };
    const r = createSignalReader(supabase);

    // API keys and the password policy belong to the ORGANIZATION (they have no
    // workspace_id column), so scope them through the workspace's organization.
    const orgRows = workspaceId
      ? await r.select<{ organization_id: string | null }>("workspaces", "organization_id", (q) =>
          q.eq("id", workspaceId),
        )
      : [];
    const organizationId = orgRows[0]?.organization_id ?? null;
    const scopeOrg = <T>(q: T) => {
      if (!organizationId) return q;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (q as any).eq("organization_id", organizationId);
    };

    // --- Environment guards (server-only, read inside handler) ---
    const cronTokenSet = Boolean(process.env.INTERNAL_CRON_TOKEN);
    const metaAppSecretSet = Boolean(process.env.META_APP_SECRET);

    // --- Signals ---
    const [
      apiKeys,
      ipAllowlistRules,
      retentionRows,
      lockedAccounts,
      failed24,
      highSevEvents7,
      webhookFailures24,
      apiErrors24,
      verifyTokens,
      gdprOpen,
    ] = await Promise.all([
      // Real columns: organization_id (not workspace_id) and ip_allowlist (not allowed_ips).
      r.select(
        "api_keys",
        "id, name, scopes, revoked_at, last_used_at, created_at, ip_allowlist",
        (q) => scopeOrg(q).limit(200),
      ),
      r.count("ip_allowlists", (q) => scopeWs(q)),
      // Rows, not a count: a policy only protects anything if something runs it.
      r.select<{ is_active: boolean; last_run_at: string | null }>(
        "data_retention_policies",
        "is_active, last_run_at",
        (q) => scopeWs(q),
      ),
      r.count("account_lockouts", (q) => q.gte("locked_until", now.toISOString())),
      r.count("login_history", (q) => q.eq("event", "failed").gte("created_at", d1)),
      r.count("security_events", (q) =>
        scopeWs(q).in("severity", ["high", "critical"]).gte("created_at", d7),
      ),
      // Outbound webhook deliveries have a status column (no `success`):
      // pending / delivering / succeeded / failed / dead_letter / cancelled.
      r.count("webhook_deliveries", (q) =>
        q.in("status", ["failed", "dead_letter"]).gte("created_at", d1),
      ),
      r.count("api_gateway_logs", (q) => q.gte("status_code", 400).gte("created_at", d1)),
      r.count("webhook_verify_tokens", (q) => scopeWs(q)),
      r.count("gdpr_requests", (q) => scopeWs(q).eq("status", "pending")),
    ]);

    const policyRows = await r.select("password_policy", "*", (q) => scopeOrg(q).limit(1));
    const policyRow = policyRows[0] ?? null;

    // A retention policy is only a control if something enforces it. The purge
    // function (run_retention_policies) stamps last_run_at, so "ran in the last
    // 7 days" is the evidence that it is actually being applied.
    const retentionPolicies = retentionRows.length;
    const activeRetention = retentionRows.filter((p) => p.is_active);
    const retentionEnforced = activeRetention.some((p) => p.last_run_at && p.last_run_at >= d7);

    const activeKeys = apiKeys.filter((k) => !k.revoked_at);
    const keysWithoutScopes = activeKeys.filter(
      (k) => !Array.isArray(k.scopes) || k.scopes.length === 0,
    );
    const staleKeys = activeKeys.filter((k) => (k.created_at ?? "") < d90);
    const unusedKeys = activeKeys.filter((k) => !k.last_used_at);

    const issues: SecurityIssue[] = [];
    const add = (i: SecurityIssue) => issues.push(i);

    add({
      id: "cron-token",
      title: "Konfigurasi token cron internal",
      detail:
        "Semua endpoint /api/public/hooks/* mewajibkan header x-cron-token dan menolak permintaan jika rahasia tidak tersedia.",
      category: "Rahasia",
      severity: "critical",
      status: cronTokenSet ? "passing" : "action_required",
      evidence: cronTokenSet
        ? "INTERNAL_CRON_TOKEN tersedia di lingkungan server."
        : "INTERNAL_CRON_TOKEN belum diatur — setiap tugas terjadwal ditolak dengan kode 401.",
      remediation: cronTokenSet
        ? "Tidak perlu tindakan. Ganti token secara berkala."
        : "Tambahkan rahasia INTERNAL_CRON_TOKEN dan sesuaikan header tugas pg_cron.",
    });

    add({
      id: "meta-app-secret",
      title: "Rahasia tanda tangan webhook Meta",
      detail:
        "Webhook WhatsApp/Messenger masuk diverifikasi menggunakan tanda tangan HMAC yang dibuat dari META_APP_SECRET.",
      category: "Webhook",
      severity: "high",
      status: metaAppSecretSet ? "passing" : "action_required",
      evidence: metaAppSecretSet
        ? "META_APP_SECRET telah dikonfigurasi; tanda tangan payload diverifikasi."
        : "META_APP_SECRET belum tersedia; verifikasi tanda tangan tidak dapat dilakukan.",
      remediation: metaAppSecretSet
        ? "Tidak perlu tindakan."
        : "Tambahkan META_APP_SECRET agar tanda tangan payload webhook masuk dapat diverifikasi.",
    });

    add({
      id: "api-key-scopes",
      title: "Kunci API tanpa cakupan izin",
      detail: "Kunci tanpa daftar cakupan izin tidak dapat dibatasi oleh pemeriksaan izin gateway.",
      category: "Akses API",
      severity: "high",
      status: keysWithoutScopes.length > 0 ? "action_required" : "passing",
      evidence:
        keysWithoutScopes.length > 0
          ? `${keysWithoutScopes.length} active key(s) have no scopes: ${keysWithoutScopes
              .map((k) => k.name ?? k.id)
              .slice(0, 5)
              .join(", ")}.`
          : `${activeKeys.length} kunci aktif, semuanya memiliki cakupan izin yang jelas.`,
      remediation:
        "Edit setiap kunci di Pengaturan → Kunci API dan berikan cakupan izin minimum yang diperlukan.",
    });

    add({
      id: "api-key-rotation",
      title: "Kunci API berusia lebih dari 90 hari",
      detail: "Kredensial yang berumur panjang meningkatkan dampak jika bocor.",
      category: "Akses API",
      severity: "medium",
      status: staleKeys.length > 0 ? "monitor" : "passing",
      evidence:
        staleKeys.length > 0
          ? `${staleKeys.length} kunci aktif dibuat lebih dari 90 hari yang lalu.`
          : "Tidak ada kunci aktif yang berusia lebih dari 90 hari.",
      remediation: "Ganti setiap kunci yang sudah lama dan perbarui integrasi yang menggunakannya.",
    });

    add({
      id: "api-key-unused",
      title: "Kunci API yang belum pernah digunakan",
      detail: "Kredensial yang tidak digunakan sebaiknya dicabut, bukan dibiarkan aktif.",
      category: "Akses API",
      severity: "low",
      status: unusedKeys.length > 0 ? "monitor" : "passing",
      evidence:
        unusedKeys.length > 0
          ? `${unusedKeys.length} kunci aktif belum pernah digunakan untuk mengirim permintaan.`
          : "Semua kunci aktif telah digunakan setidaknya satu kali.",
      remediation: "Cabut kunci yang tidak lagi diperlukan.",
    });

    add({
      id: "ip-allowlist",
      title: "Aturan daftar izin IP",
      detail:
        "Membatasi akses API dan admin berdasarkan alamat IP sumber mencegah penyalahgunaan kredensial dari jaringan yang tidak dikenal.",
      category: "Jaringan",
      severity: "medium",
      status: ipAllowlistRules > 0 ? "passing" : "monitor",
      evidence:
        ipAllowlistRules > 0
          ? `${ipAllowlistRules} aturan daftar izin telah dikonfigurasi.`
          : "Belum ada aturan daftar izin IP untuk ruang kerja ini.",
      remediation: "Tambahkan alamat IP keluar kantor/CI ke daftar izin di Pengaturan keamanan.",
    });

    add({
      id: "password-policy",
      title: "Kebijakan kata sandi",
      detail:
        "Ketentuan panjang minimum, kompleksitas, dan batas penguncian untuk login dengan kata sandi.",
      category: "Autentikasi",
      severity: "high",
      status: policyRow ? "passing" : "action_required",
      evidence: policyRow
        ? `Dikonfigurasi: panjang minimum ${policyRow.min_length ?? "—"}, akun dikunci setelah ${policyRow.max_failed_attempts ?? "—"} percobaan gagal.`
        : "Kebijakan kata sandi belum ditentukan — pengaturan bawaan platform digunakan.",
      remediation:
        "Tentukan kebijakan kata sandi secara eksplisit, termasuk batas percobaan sebelum akun dikunci.",
    });

    add({
      id: "brute-force",
      title: "Jumlah login gagal (24 jam)",
      detail:
        "Kegagalan login yang berulang dapat mengindikasikan pencurian kredensial atau serangan brute force.",
      category: "Deteksi ancaman",
      severity: failed24 >= 50 ? "high" : "medium",
      status: failed24 >= 50 ? "action_required" : failed24 > 0 ? "monitor" : "passing",
      evidence: `${failed24} percobaan login gagal dalam 24 jam terakhir; ${lockedAccounts} akun sedang dikunci.`,
      remediation:
        "Tinjau tab ancaman di Pusat Keamanan dan blokir alamat IP terkait melalui daftar izin.",
    });

    add({
      id: "high-sev-events",
      title: "Peristiwa keamanan berisiko tinggi (7 hari)",
      detail: "Peristiwa yang dicatat platform dengan tingkat risiko tinggi atau kritis.",
      category: "Deteksi ancaman",
      severity: "high",
      status: highSevEvents7 > 0 ? "action_required" : "passing",
      evidence: `${highSevEvents7} peristiwa berisiko tinggi/kritis dalam 7 hari terakhir.`,
      remediation: "Tinjau setiap peristiwa pada linimasa audit di Pusat Keamanan.",
    });

    add({
      id: "webhook-failures",
      title: "Pengiriman webhook gagal (24 jam)",
      detail: "Kegagalan pengiriman berulang dapat menyamarkan payload yang ditolak atau diubah.",
      category: "Webhook",
      severity: "medium",
      status:
        webhookFailures24 > 10 ? "action_required" : webhookFailures24 > 0 ? "monitor" : "passing",
      evidence: `${webhookFailures24} percobaan pengiriman gagal dalam 24 jam terakhir.`,
      remediation:
        "Periksa antrean pesan gagal, lalu kirim ulang atau nonaktifkan endpoint yang bermasalah.",
    });

    add({
      id: "api-errors",
      title: "Respons 4xx/5xx dari gateway API (24 jam)",
      detail:
        "Lonjakan panggilan API yang ditolak sering menandakan penyalahgunaan atau integrasi yang salah konfigurasi.",
      category: "Akses API",
      severity: "low",
      status: apiErrors24 > 100 ? "monitor" : "passing",
      evidence: `${apiErrors24} respons kesalahan dalam 24 jam terakhir.`,
      remediation: "Cocokkan dengan log gateway untuk memastikan pemanggil dan cakupan izinnya.",
    });

    add({
      id: "retention",
      title: "Kebijakan retensi data",
      detail: "Jangka waktu retensi membatasi lama penyimpanan data pribadi (GDPR pasal 5).",
      category: "Kepatuhan",
      severity: "medium",
      status:
        retentionPolicies === 0 ? "action_required" : retentionEnforced ? "passing" : "monitor",
      evidence:
        retentionPolicies === 0
          ? "Belum ada kebijakan retensi untuk ruang kerja ini."
          : retentionEnforced
            ? `${activeRetention.length} kebijakan retensi aktif; setidaknya satu dijalankan dalam 7 hari terakhir.`
            : `${retentionPolicies} kebijakan retensi telah dibuat, tetapi tidak ada yang dijalankan dalam 7 hari terakhir — kebijakan belum diterapkan sehingga data belum dihapus.`,
      remediation:
        retentionPolicies === 0
          ? "Tentukan jangka waktu retensi di Kepatuhan → Retensi data."
          : "Jadwalkan public.run_retention_policies() (misalnya setiap hari dengan pg_cron). Fungsi ini tersedia di database, tetapi belum dijadwalkan secara bawaan.",
    });

    add({
      id: "gdpr-requests",
      title: "Permintaan GDPR yang tertunda",
      detail: "Permintaan akses dan penghapusan data harus ditangani dalam 30 hari.",
      category: "Kepatuhan",
      severity: "medium",
      status: gdprOpen > 0 ? "action_required" : "passing",
      evidence: `${gdprOpen} permintaan masih tertunda.`,
      remediation: "Tangani permintaan tertunda di Pusat Kepatuhan.",
    });

    const surfaces: SurfaceStatus[] = [
      ...CRON_HOOKS.map<SurfaceStatus>((h) => ({
        id: `hook-${h}`,
        name: `/api/public/hooks/${h}`,
        kind: "hook",
        guard: "guardCronRequest · x-cron-token",
        status: cronTokenSet ? "protected" : "unprotected",
        note: cronTokenSet
          ? "Permintaan ditolak jika token tidak tersedia atau tidak valid (401)."
          : "INTERNAL_CRON_TOKEN belum diatur — endpoint menolak semua pemanggil (401) dan tugas tidak akan berjalan.",
      })),
      {
        id: "endpoint-whatsapp-webhook",
        name: "/api/public/webhooks/whatsapp",
        kind: "endpoint",
        guard: "Tanda tangan HMAC Meta + token verifikasi",
        status: metaAppSecretSet ? "protected" : "degraded",
        note: metaAppSecretSet
          ? `Verifikasi tanda tangan aktif · ${verifyTokens} token verifikasi terdaftar.`
          : "META_APP_SECRET belum tersedia — tanda tangan payload tidak dapat diverifikasi.",
      },
      {
        id: "endpoint-gateway",
        name: "/api/v1/* (gateway API)",
        kind: "endpoint",
        guard: "Kunci API Bearer + pembatasan cakupan izin + daftar izin IP",
        status: keysWithoutScopes.length > 0 ? "degraded" : "protected",
        note:
          keysWithoutScopes.length > 0
            ? `${keysWithoutScopes.length} kunci aktif tidak memiliki cakupan izin.`
            : `${activeKeys.length} kunci aktif, semuanya memiliki cakupan izin.`,
      },
      {
        id: "policy-rls",
        name: "Keamanan tingkat baris (isolasi ruang kerja)",
        kind: "policy",
        guard: "Kebijakan RLS dibatasi berdasarkan keanggotaan ruang kerja",
        status: workspaceId ? "protected" : "degraded",
        note: workspaceId
          ? "Semua pembacaan dalam pemindaian ini dijalankan sebagai pengguna yang masuk dengan perlindungan RLS."
          : "Keanggotaan ruang kerja untuk pengguna saat ini tidak ditemukan.",
      },
      {
        id: "policy-password",
        name: "Kebijakan kata sandi dan penguncian",
        kind: "policy",
        guard: "Tabel password_policy",
        status: policyRow ? "protected" : "unprotected",
        note: policyRow ? "Kebijakan khusus aktif." : "Menggunakan pengaturan bawaan platform.",
      },
      {
        id: "policy-ip",
        name: "Daftar izin IP",
        kind: "policy",
        guard: "Tabel ip_allowlists",
        status: ipAllowlistRules > 0 ? "protected" : "degraded",
        note: `${ipAllowlistRules} aturan telah dikonfigurasi.`,
      },
      {
        id: "policy-retention",
        name: "Retensi data",
        kind: "policy",
        guard: "Tabel data_retention_policies",
        status:
          retentionPolicies === 0 ? "unprotected" : retentionEnforced ? "protected" : "degraded",
        note:
          retentionPolicies === 0
            ? "Belum ada kebijakan yang dikonfigurasi."
            : retentionEnforced
              ? `${retentionPolicies} kebijakan telah dikonfigurasi dan dijalankan.`
              : `${retentionPolicies} kebijakan telah dikonfigurasi, tetapi tidak ada yang dijalankan dalam 7 hari terakhir — kebijakan belum diterapkan.`,
      },
    ];

    // Never report a finding as passing — or as a definite failure — on data that
    // could not be read. "0 keys without scopes" over an unreadable api_keys
    // table is not a pass.
    for (const issue of issues) {
      const source = ISSUE_SOURCES[issue.id];
      const failure = source ? r.unavailable.find((u) => u.source === source) : undefined;
      if (failure) {
        issue.status = "monitor";
        issue.evidence = `Tidak dapat diperiksa — data ${failure.source} tidak dapat dibaca (${failure.reason}).`;
        issue.remediation =
          "Perbaiki kueri yang gagal atau izin database, lalu jalankan ulang pemindaian.";
      }
    }
    const surfaceSources: Array<[string, string]> = [
      ["endpoint-gateway", "api_keys"],
      ["policy-password", "password_policy"],
      ["policy-ip", "ip_allowlists"],
      ["policy-retention", "data_retention_policies"],
    ];
    for (const [id, source] of surfaceSources) {
      const surface = surfaces.find((s) => s.id === id);
      const failure = r.unavailable.find((u) => u.source === source);
      if (surface && failure) {
        surface.status = "degraded";
        surface.note = `Data tidak dapat dibaca (${failure.reason}).`;
      }
    }

    const summary = {
      total: issues.length,
      action_required: issues.filter((i) => i.status === "action_required").length,
      monitor: issues.filter((i) => i.status === "monitor").length,
      passing: issues.filter((i) => i.status === "passing").length,
      critical: issues.filter((i) => i.status !== "passing" && i.severity === "critical").length,
      high: issues.filter((i) => i.status !== "passing" && i.severity === "high").length,
      protected_surfaces: surfaces.filter((s) => s.status === "protected").length,
      unprotected_surfaces: surfaces.filter((s) => s.status !== "protected").length,
    };

    const order: Record<IssueStatus, number> = { action_required: 0, monitor: 1, passing: 2 };
    const sevOrder: Record<IssueSeverity, number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
      info: 4,
    };
    issues.sort(
      (a, b) => order[a.status] - order[b.status] || sevOrder[a.severity] - sevOrder[b.severity],
    );

    return {
      generated_at: now.toISOString(),
      summary,
      issues,
      surfaces,
      unavailable: r.unavailable,
    };
  });
