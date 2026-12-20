import { useEffect, useRef } from "react";

type ExchangeRates = Record<string, number>;

const RATE_CACHE_KEY = "superadmin-live-rates-v1";
const RATE_CACHE_TTL_MS = 15 * 60 * 1000;

const translations: Array<[string, string]> = [
  ["Monthly recurring revenue", "Pendapatan berulang bulanan"],
  ["Active subscriptions", "Langganan aktif"],
  ["On trial", "Dalam percobaan"],
  ["Needs attention", "Perlu perhatian"],
  ["All statuses", "Semua status"],
  ["Organization", "Organisasi"],
  ["Subscription plans", "Paket langganan"],
  ["Subscriptions", "Langganan"],
  ["Payment gateways", "Gateway pembayaran"],
  ["Revenue Analytics", "Analitik Pendapatan"],
  ["System Health", "Kesehatan Sistem"],
  ["System health", "Kesehatan sistem"],
  ["Current Workspace", "Workspace Aktif"],
  ["Platform Settings", "Pengaturan Platform"],
  ["Channel Providers", "Penyedia Kanal"],
  ["Developer Tools", "Alat Pengembang"],
  ["Plan Features", "Fitur Paket"],
  ["Support Center", "Pusat Dukungan"],
  ["Security Center", "Pusat Keamanan"],
  ["Compliance Center", "Pusat Kepatuhan"],
  ["Backup Management", "Manajemen Cadangan"],
  ["Performance Center", "Pusat Performa"],
  ["Monitoring Center", "Pusat Pemantauan"],
  ["Audit Logs", "Log Audit"],
  ["System Ops", "Operasional Sistem"],
  ["Release Readiness", "Kesiapan Rilis"],
  ["Extension Readiness", "Kesiapan Ekstensi"],
  ["Marketplace Ops", "Operasional Pasar"],
  ["AI Providers", "Penyedia AI"],
  ["Refresh", "Muat ulang"],
  ["Loading", "Memuat"],
  ["Retry", "Coba lagi"],
  ["Search", "Cari"],
  ["Overview", "Ringkasan"],
  ["Dashboard", "Dasbor"],
  ["Analytics", "Analitik"],
  ["Tenants", "Tenant"],
  ["Tenant", "Tenant"],
  ["Users", "Pengguna"],
  ["Revenue", "Pendapatan"],
  ["Integrations", "Integrasi"],
  ["Marketplace", "Pasar"],
  ["Platform", "Platform"],
  ["Announcements", "Pengumuman"],
  ["Communications", "Komunikasi"],
  ["Template Preview", "Pratinjau Templat"],
  ["Support", "Dukungan"],
  ["Security", "Keamanan"],
  ["Settings", "Pengaturan"],
  ["Billing", "Penagihan"],
  ["Status", "Status"],
  ["Active", "Aktif"],
  ["Inactive", "Nonaktif"],
  ["Paused", "Ditunda"],
  ["Canceled", "Dibatalkan"],
  ["Incomplete", "Belum lengkap"],
  ["Trialing", "Percobaan"],
  ["Past due", "Terlambat"],
  ["Plan", "Paket"],
  ["Plans", "Paket"],
  ["Price", "Harga"],
  ["Trial", "Percobaan"],
  ["Seats", "Kursi"],
  ["Visibility", "Visibilitas"],
  ["Renews / ends", "Perbaruan / berakhir"],
  ["Manage", "Kelola"],
  ["Apply", "Terapkan"],
  ["Update", "Perbarui"],
  ["Extend", "Perpanjang"],
  ["Activate", "Aktifkan"],
  ["Pause", "Tunda"],
  ["Cancel", "Batalkan"],
  ["Close", "Tutup"],
  ["Save", "Simpan"],
  ["Saved", "Tersimpan"],
  ["Delete", "Hapus"],
  ["Archive", "Arsipkan"],
  ["Edit", "Ubah"],
  ["New", "Baru"],
  ["Create", "Buat"],
  ["Create new", "Buat baru"],
  ["Download", "Unduh"],
  ["Export", "Ekspor"],
  ["Import", "Impor"],
  ["Enabled", "Aktif"],
  ["Disabled", "Nonaktif"],
  ["Enabled languages", "Bahasa yang diaktifkan"],
  ["Enabled currencies", "Mata uang yang diaktifkan"],
  ["Default language", "Bahasa bawaan"],
  ["Default currency", "Mata uang bawaan"],
  ["Default timezone", "Zona waktu bawaan"],
  ["Localization", "Lokalisasi"],
  ["Description", "Deskripsi"],
  ["Name", "Nama"],
  ["Type", "Jenis"],
  ["Date", "Tanggal"],
  ["Time", "Waktu"],
  ["Actions", "Tindakan"],
  ["Details", "Detail"],
  ["All", "Semua"],
  ["None", "Tidak ada"],
  ["Yes", "Ya"],
  ["No", "Tidak"],
  ["Unknown", "Tidak diketahui"],
  ["Available", "Tersedia"],
  ["Unavailable", "Tidak tersedia"],
  ["Operational", "Beroperasi"],
  ["Degraded", "Terganggu"],
  ["Warning", "Peringatan"],
  ["Critical", "Kritis"],
  ["Healthy", "Sehat"],
  ["Unhealthy", "Tidak sehat"],
  ["Pending", "Menunggu"],
  ["Failed", "Gagal"],
  ["Success", "Berhasil"],
  ["Running", "Berjalan"],
  ["Completed", "Selesai"],
  ["No data", "Tidak ada data"],
  ["No results", "Tidak ada hasil"],
  ["Not found", "Tidak ditemukan"],
  ["Monthly", "Bulanan"],
  ["Yearly", "Tahunan"],
  ["Lifetime", "Seumur hidup"],
  ["Public", "Publik"],
  ["Hidden", "Tersembunyi"],
  ["Custom", "Khusus"],
  ["Tier", "Tingkat"],
  ["Interval", "Interval"],
  ["Code", "Kode"],
  ["Display name", "Nama tampilan"],
  ["Tagline", "Slogan"],
  ["Badge", "Lencana"],
  ["Features", "Fitur"],
  ["Limits", "Batas"],
  ["Invalid JSON", "JSON tidak valid"],
  ["Could not load", "Tidak dapat memuat"],
  ["No subscriptions", "Belum ada langganan"],
  ["No plans", "Belum ada paket"],
  ["User", "Pengguna"],
  ["Users", "Pengguna"],
  ["Organizations", "Organisasi"],
  ["Last sign-in", "Masuk terakhir"],
  ["MFA", "MFA"],
  ["All roles", "Semua peran"],
  ["All statuses", "Semua status"],
  ["Suspended", "Ditangguhkan"],
  ["Unverified", "Belum diverifikasi"],
  ["Verify email", "Verifikasi email"],
  ["Reset password", "Atur ulang sandi"],
  ["Force logout", "Paksa keluar"],
  ["Manage", "Kelola"],
  ["View profile", "Lihat profil"],
  ["Delete user", "Hapus pengguna"],
  ["Profile", "Profil"],
  ["Sessions & devices", "Sesi & perangkat"],
  ["Login history", "Riwayat masuk"],
  ["Roles", "Peran"],
  ["Created", "Dibuat"],
  ["Last seen", "Terakhir dilihat"],
  ["Timezone", "Zona waktu"],
  ["Language", "Bahasa"],
  ["Job title", "Jabatan"],
  ["Phone", "Telepon"],
  ["No sessions recorded.", "Tidak ada sesi yang tercatat."],
  ["No login events recorded.", "Tidak ada peristiwa masuk yang tercatat."],
  ["No audit events for this user.", "Tidak ada peristiwa audit untuk pengguna ini."],
  ["Revoke", "Cabut"],
  ["Grant", "Berikan"],
];

const exactTranslations = new Map(translations);
const ignoredTags = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT"]);

function parseNumber(raw: string): number {
  const compact = raw.replace(/\s/g, "");
  if (/,\d{1,2}$/.test(compact) && !/\.\d{1,2}$/.test(compact)) {
    return Number(compact.replace(/\./g, "").replace(",", "."));
  }
  return Number(compact.replace(/,/g, ""));
}

function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function convertAmount(amount: number, source: string, rates: ExchangeRates): number | null {
  const idr = rates.IDR;
  const sourceRate = source === "USD" ? 1 : rates[source];
  if (!Number.isFinite(idr) || !Number.isFinite(sourceRate) || sourceRate <= 0) return null;
  return amount * (idr / sourceRate);
}

function translateText(text: string): string {
  const exact = exactTranslations.get(text.trim());
  if (exact) return text.replace(text.trim(), exact);

  let result = text;
  for (const [english, indonesia] of [...translations].sort((a, b) => b[0].length - a[0].length)) {
    result = result.replace(
      new RegExp(`\\b${english.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
      indonesia,
    );
  }
  return result;
}

function convertCurrencies(text: string, rates: ExchangeRates): string {
  let result = text;
  result = result.replace(/\$\s*([0-9][0-9,.]*)/g, (_match, raw: string) => {
    const converted = convertAmount(parseNumber(raw), "USD", rates);
    return converted === null ? _match : formatIdr(converted);
  });
  result = result.replace(/[€£]\s*([0-9][0-9,.]*)/g, (match, raw: string) => {
    const source = match.trimStart().startsWith("€") ? "EUR" : "GBP";
    const converted = convertAmount(parseNumber(raw), source, rates);
    return converted === null ? match : formatIdr(converted);
  });
  result = result.replace(
    /\b(USD|EUR|GBP|JPY|AUD|CAD|SGD|MYR|CNY|CHF|NZD|INR)\s*([0-9][0-9,.]*)\b/g,
    (_match, source: string, raw: string) => {
      const converted = convertAmount(parseNumber(raw), source.toUpperCase(), rates);
      return converted === null ? _match : formatIdr(converted);
    },
  );
  result = result.replace(
    /\b([0-9][0-9,.]*)\s*(USD|EUR|GBP|JPY|AUD|CAD|SGD|MYR|CNY|CHF|NZD|INR)\b/gi,
    (_match, raw: string, source: string) => {
      const converted = convertAmount(parseNumber(raw), source.toUpperCase(), rates);
      return converted === null ? _match : formatIdr(converted);
    },
  );
  return result;
}

function localizeTree(root: Node, rates: ExchangeRates) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.nodeValue?.trim()) continue;
    const parent = node.parentElement;
    if (!parent || ignoredTags.has(parent.tagName)) continue;
    nodes.push(node);
  }
  for (const node of nodes) {
    const localized = convertCurrencies(translateText(node.nodeValue ?? ""), rates);
    if (localized !== node.nodeValue) node.nodeValue = localized;
  }

  if (root instanceof Element) {
    for (const element of root.querySelectorAll<HTMLElement>(
      "input, textarea, [title], [placeholder]",
    )) {
      if (element instanceof HTMLInputElement && element.type !== "hidden") {
        const placeholder = element.getAttribute("placeholder");
        if (placeholder) element.setAttribute("placeholder", translateText(placeholder));
      }
      const title = element.getAttribute("title");
      if (title) element.setAttribute("title", translateText(title));
    }
  }
}

async function loadRates(): Promise<ExchangeRates> {
  try {
    const cached = localStorage.getItem(RATE_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as { timestamp: number; rates: ExchangeRates };
      if (Date.now() - parsed.timestamp < RATE_CACHE_TTL_MS) return parsed.rates;
    }
  } catch {
    // Continue to live lookup.
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  let response!: Response;
  try {
    response = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(`Exchange rate request failed: ${response.status}`);
  const payload = (await response.json()) as { result?: string; rates?: ExchangeRates };
  if (payload.result !== "success" || !payload.rates)
    throw new Error("Exchange rate response invalid");
  try {
    localStorage.setItem(
      RATE_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), rates: payload.rates }),
    );
  } catch {
    // Private browsing/storage restrictions should not prevent live formatting.
  }
  return payload.rates;
}

export function AdminLocalization() {
  const ratesRef = useRef<ExchangeRates>({});

  useEffect(() => {
    let disposed = false;
    let observer: MutationObserver | null = null;
    let scheduled = 0;
    const root = document.querySelector("[data-superadmin-root]") ?? document.body;
    const applyMutations = () => {
      scheduled = 0;
      if (disposed) return;
      observer?.disconnect();
      localizeTree(root, ratesRef.current);
      observer?.observe(root, { childList: true, subtree: true, characterData: true });
    };
    void loadRates()
      .then((rates) => {
        if (disposed) return;
        ratesRef.current = rates;
        observer?.disconnect();
        localizeTree(root, rates);
        observer = new MutationObserver(() => {
          if (scheduled || disposed) return;
          scheduled = window.requestAnimationFrame(applyMutations);
        });
        observer.observe(root, { childList: true, subtree: true, characterData: true });
      })
      .catch(() => {
        if (disposed) return;
        observer?.disconnect();
        localizeTree(root, {});
        observer = new MutationObserver(() => {
          if (scheduled || disposed) return;
          scheduled = window.requestAnimationFrame(applyMutations);
        });
        observer.observe(root, { childList: true, subtree: true, characterData: true });
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      if (scheduled) window.cancelAnimationFrame(scheduled);
    };
  }, []);

  return null;
}
