/**
 * Human-friendly error messages for WhatsApp Forms (Meta Flows).
 *
 * Server functions and Supabase surface terse, developer-oriented errors.
 * These helpers turn an unknown thrown value into a short title plus an
 * actionable description an admin can actually follow.
 *
 * Client-safe: no server-only imports.
 */

export type FlowAction = "publish" | "unpublish" | "create" | "delete" | "send";

export type FriendlyFlowError = {
  title: string;
  description: string;
  /** Raw message, useful for logging / "show details". */
  raw: string;
};

const ACTION_TITLE: Record<FlowAction, string> = {
  publish: "Tidak dapat memublikasikan formulir ini",
  unpublish: "Tidak dapat membatalkan publikasi formulir ini",
  create: "Tidak dapat membuat formulir ini",
  delete: "Tidak dapat menghapus formulir ini",
  send: "Tidak dapat mengirim formulir ini",
};

export function rawErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const rec = error as Record<string, unknown>;
    for (const key of ["message", "error_description", "error", "details", "hint"]) {
      const v = rec[key];
      if (typeof v === "string" && v.trim()) return v;
    }
    try {
      return JSON.stringify(error).slice(0, 300);
    } catch {
      return "Kesalahan tidak diketahui";
    }
  }
  return "Kesalahan tidak diketahui";
}

type Rule = { match: RegExp; description: string };

/** Ordered: first match wins. */
const RULES: Rule[] = [
  {
    match: /(offline|failed to fetch|network ?error|load failed|err_internet|timed? ?out|timeout)/i,
    description:
      "Server tidak dapat dijangkau. Periksa koneksi Anda, lalu coba lagi sebentar lagi.",
  },
  {
    match: /(unauthori[sz]ed|not authenticated|jwt|session (expired|missing)|401)/i,
    description: "Sesi Anda telah berakhir. Masuk kembali, lalu coba lagi.",
  },
  {
    match: /(forbidden|permission|not allowed|row-level security|rls|403)/i,
    description:
      "Anda tidak memiliki izin untuk melakukan tindakan ini di ruang kerja. Minta pemilik atau admin memberikan akses.",
  },
  {
    match: /(access token|oauthexception|code.?190|invalid[_ ]token)/i,
    description:
      "Token akses WhatsApp kedaluwarsa atau tidak valid. Hubungkan kembali akun WhatsApp Business di Pengaturan → Saluran, lalu coba lagi.",
  },
  {
    match:
      /(whatsapp_business_management|whatsapp_business_messaging|missing permission|#(10|200|294))/i,
    description:
      "Token WhatsApp yang terhubung tidak memiliki izin untuk mengelola Flow. Hubungkan kembali akun dengan akses pengelolaan WhatsApp Business yang lengkap.",
  },
  {
    match:
      /(no (whatsapp )?(channel|account|credential)|not configured|missing (waba|phone number|credentials))/i,
    description:
      "Belum ada akun WhatsApp Business yang terhubung ke ruang kerja ini. Hubungkan akun di Pengaturan → Saluran sebelum memublikasikan atau mengirim formulir.",
  },
  {
    match: /(flow[_ ]?id|not published|draft)/i,
    description:
      "Formulir ini belum dipublikasikan di Meta. Publikasikan terlebih dahulu sebelum mengirimkannya kepada pelanggan.",
  },
  {
    match: /(invalid (flow ?)?json|validation|schema|invalid parameter|#100)/i,
    description:
      "Meta menolak isi formulir. Periksa pertanyaan dan layar untuk menemukan bidang yang tidak didukung, lalu publikasikan kembali.",
  },
  {
    match:
      /(duplicate|already exists|unique constraint|name should be unique|flow name.*unique|unique.*flow name)/i,
    description:
      "Flow WhatsApp dengan nama ini sudah ada di akun bisnis Anda. Ganti nama formulir, lalu publikasikan kembali.",
  },
  {
    match: /(rate ?limit|too many requests|429)/i,
    description: "Meta sedang membatasi permintaan. Tunggu sebentar, lalu coba lagi.",
  },
  {
    match: /(24[- ]hour|outside the (allowed )?window|re[- ]?engagement|131047)/i,
    description:
      "Batas waktu percakapan 24 jam dengan pelanggan telah berakhir. Kirim templat yang disetujui terlebih dahulu untuk membuka kembali percakapan.",
  },
];

export function explainFlowError(action: FlowAction, error: unknown): FriendlyFlowError {
  const raw = rawErrorMessage(error);
  const rule = RULES.find((r) => r.match.test(raw));
  return {
    title: ACTION_TITLE[action],
    description: rule
      ? rule.description
      : raw && raw !== "Kesalahan tidak diketahui"
        ? `${raw}. Jika masalah terus terjadi, hubungkan kembali akun WhatsApp lalu coba lagi.`
        : "Terjadi kesalahan. Silakan coba lagi. Jika masalah berlanjut, hubungkan kembali akun WhatsApp.",
    raw,
  };
}
