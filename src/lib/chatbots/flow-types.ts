import {
  Play,
  MessageSquare,
  HelpCircle,
  GitBranch,
  MousePointerClick,
  Reply,
  FormInput,
  Sparkles,
  Webhook,
  Timer,
  UserPlus,
  Flag,
} from "lucide-react";
import type { ComponentType } from "react";

export type ChatbotNodeType =
  | "start"
  | "message"
  | "question"
  | "condition"
  | "button"
  | "quick_reply"
  | "form"
  | "ai"
  | "webhook"
  | "delay"
  | "transfer"
  | "end";

export type ChatbotNode = {
  id: string;
  type: ChatbotNodeType;
  position: { x: number; y: number };
  label?: string;
  config: Record<string, unknown>;
};

export type ChatbotEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  label?: string;
};

export type ChatbotFlow = { nodes: ChatbotNode[]; edges: ChatbotEdge[] };

export const EMPTY_FLOW: ChatbotFlow = { nodes: [], edges: [] };

export type NodeKind = "trigger" | "message" | "logic" | "input" | "ai" | "action" | "terminal";

export type ChatbotNodeDef = {
  type: ChatbotNodeType;
  label: string;
  kind: NodeKind;
  description: string;
  icon: ComponentType<{ className?: string }>;
  color: string; // tailwind bg/text token
  accent: string; // css hex for minimap
  defaults: Record<string, unknown>;
};

export const NODE_DEFS: ChatbotNodeDef[] = [
  {
    type: "start",
    label: "Mulai",
    kind: "trigger",
    description: "Titik awal alur",
    icon: Play,
    color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/30",
    accent: "#10b981",
    defaults: {},
  },
  {
    type: "message",
    label: "Pesan",
    kind: "message",
    description: "Kirim teks, gambar, atau media",
    icon: MessageSquare,
    color: "text-sky-500 bg-sky-500/10 border-sky-500/30",
    accent: "#0ea5e9",
    defaults: { text: "Halo! 👋" },
  },
  {
    type: "question",
    label: "Pertanyaan",
    kind: "input",
    description: "Ajukan pertanyaan dan simpan jawabannya",
    icon: HelpCircle,
    color: "text-violet-500 bg-violet-500/10 border-violet-500/30",
    accent: "#8b5cf6",
    defaults: { text: "Siapa nama Anda?", variable: "name" },
  },
  {
    type: "condition",
    label: "Kondisi",
    kind: "logic",
    description: "Buat percabangan berdasarkan variabel",
    icon: GitBranch,
    color: "text-amber-500 bg-amber-500/10 border-amber-500/30",
    accent: "#f59e0b",
    defaults: { variable: "name", operator: "equals", value: "" },
  },
  {
    type: "button",
    label: "Tombol",
    kind: "message",
    description: "Tombol interaktif",
    icon: MousePointerClick,
    color: "text-indigo-500 bg-indigo-500/10 border-indigo-500/30",
    accent: "#6366f1",
    defaults: { text: "Pilih salah satu:", buttons: ["Ya", "Tidak"] },
  },
  {
    type: "quick_reply",
    label: "Balasan Cepat",
    kind: "message",
    description: "Pilihan balasan cepat",
    icon: Reply,
    color: "text-cyan-500 bg-cyan-500/10 border-cyan-500/30",
    accent: "#06b6d4",
    defaults: {
      text: "Ada yang bisa kami bantu?",
      replies: ["Penjualan", "Dukungan", "Lainnya"],
    },
  },
  {
    type: "form",
    label: "Formulir",
    kind: "input",
    description: "Formulir dengan beberapa kolom",
    icon: FormInput,
    color: "text-teal-500 bg-teal-500/10 border-teal-500/30",
    accent: "#14b8a6",
    defaults: { fields: [{ label: "Alamat email", key: "email", type: "email" }] },
  },
  {
    type: "ai",
    label: "Balasan AI",
    kind: "ai",
    description: "Buat balasan menggunakan AI",
    icon: Sparkles,
    color: "text-fuchsia-500 bg-fuchsia-500/10 border-fuchsia-500/30",
    accent: "#d946ef",
    defaults: { prompt: "Jawab pertanyaan dengan ramah.", useRag: true },
  },
  {
    type: "webhook",
    label: "Webhook",
    kind: "action",
    description: "Kirim permintaan ke URL eksternal",
    icon: Webhook,
    color: "text-orange-500 bg-orange-500/10 border-orange-500/30",
    accent: "#f97316",
    defaults: { url: "https://", method: "POST" },
  },
  {
    type: "delay",
    label: "Jeda",
    kind: "action",
    description: "Tunggu sebelum melanjutkan",
    icon: Timer,
    color: "text-slate-500 bg-slate-500/10 border-slate-500/30",
    accent: "#64748b",
    defaults: { seconds: 3 },
  },
  {
    type: "transfer",
    label: "Alihkan ke Agen",
    kind: "action",
    description: "Alihkan percakapan kepada agen",
    icon: UserPlus,
    color: "text-pink-500 bg-pink-500/10 border-pink-500/30",
    accent: "#ec4899",
    defaults: { team: "" },
  },
  {
    type: "end",
    label: "Selesai",
    kind: "terminal",
    description: "Akhiri percakapan",
    icon: Flag,
    color: "text-rose-500 bg-rose-500/10 border-rose-500/30",
    accent: "#f43f5e",
    defaults: {},
  },
];

export const NODE_DEF_BY_TYPE: Record<ChatbotNodeType, ChatbotNodeDef> = NODE_DEFS.reduce(
  (acc, d) => {
    acc[d.type] = d;
    return acc;
  },
  {} as Record<ChatbotNodeType, ChatbotNodeDef>,
);

// ---------- Templates ----------
export type ChatbotFlowTemplate = {
  id: string;
  name: string;
  description: string;
  flow: ChatbotFlow;
};

const t = (
  type: ChatbotNodeType,
  id: string,
  x: number,
  y: number,
  config: Record<string, unknown> = {},
) =>
  ({
    id,
    type,
    position: { x, y },
    config: { ...NODE_DEF_BY_TYPE[type].defaults, ...config },
  }) satisfies ChatbotNode;
const e = (id: string, source: string, target: string, label?: string) =>
  ({ id, source, target, label }) satisfies ChatbotEdge;

export const TEMPLATES: ChatbotFlowTemplate[] = [
  {
    id: "welcome",
    name: "Sapaan & Menu",
    description: "Sapa pengguna dan tampilkan menu balasan cepat.",
    flow: {
      nodes: [
        t("start", "n1", 80, 140),
        t("message", "n2", 320, 140, { text: "Halo 👋 Selamat datang!" }),
        t("quick_reply", "n3", 580, 140, {
          text: "Ada yang bisa kami bantu?",
          replies: ["Penjualan", "Dukungan", "Harga"],
        }),
        t("end", "n4", 860, 140),
      ],
      edges: [e("e1", "n1", "n2"), e("e2", "n2", "n3"), e("e3", "n3", "n4")],
    },
  },
  {
    id: "lead-qualify",
    name: "Kualifikasi Prospek",
    description: "Kumpulkan nama dan email, lalu teruskan ke AI.",
    flow: {
      nodes: [
        t("start", "n1", 60, 160),
        t("question", "n2", 280, 160, { text: "Siapa nama Anda?", variable: "name" }),
        t("question", "n3", 520, 160, { text: "Berapa alamat email Anda?", variable: "email" }),
        t("ai", "n4", 780, 160, {
          prompt: "Kualifikasikan prospek ini berdasarkan pesannya.",
          useRag: true,
        }),
        t("transfer", "n5", 1040, 160),
      ],
      edges: [e("e1", "n1", "n2"), e("e2", "n2", "n3"), e("e3", "n3", "n4"), e("e4", "n4", "n5")],
    },
  },
  {
    id: "faq-rag",
    name: "FAQ dengan AI + RAG",
    description: "Jawab pertanyaan umum menggunakan basis pengetahuan.",
    flow: {
      nodes: [
        t("start", "n1", 60, 160),
        t("message", "n2", 280, 160, { text: "Tanyakan apa saja tentang produk kami." }),
        t("question", "n3", 520, 160, { text: "Apa pertanyaan Anda?", variable: "q" }),
        t("ai", "n4", 780, 160, { prompt: "Jawab menggunakan basis pengetahuan.", useRag: true }),
        t("end", "n5", 1040, 160),
      ],
      edges: [e("e1", "n1", "n2"), e("e2", "n2", "n3"), e("e3", "n3", "n4"), e("e4", "n4", "n5")],
    },
  },
];

// ---------- Validation ----------
export type FlowIssue = { level: "error" | "warning"; message: string; nodeId?: string };

export function validateFlow(flow: ChatbotFlow): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const starts = flow.nodes.filter((n) => n.type === "start");
  if (starts.length === 0)
    issues.push({ level: "error", message: "Alur harus memiliki simpul Mulai" });
  if (starts.length > 1)
    issues.push({ level: "warning", message: "Ditemukan lebih dari satu simpul Mulai" });
  if (flow.nodes.length === 0) return issues;

  const hasOut = new Set(flow.edges.map((e) => e.source));
  const hasIn = new Set(flow.edges.map((e) => e.target));
  for (const n of flow.nodes) {
    const def = NODE_DEF_BY_TYPE[n.type];
    if (!def) {
      issues.push({
        level: "error",
        message: `Jenis simpul tidak dikenal: ${n.type}`,
        nodeId: n.id,
      });
      continue;
    }
    if (def.kind !== "terminal" && !hasOut.has(n.id)) {
      issues.push({
        level: "warning",
        message: `${def.label} tidak memiliki koneksi keluar`,
        nodeId: n.id,
      });
    }
    if (def.kind !== "trigger" && !hasIn.has(n.id)) {
      issues.push({
        level: "warning",
        message: `${def.label} tidak dapat dijangkau`,
        nodeId: n.id,
      });
    }
    if (n.type === "message" && !(n.config.text as string | undefined)?.trim()) {
      issues.push({ level: "error", message: "Simpul Pesan harus berisi teks", nodeId: n.id });
    }
    if (n.type === "webhook" && !(n.config.url as string | undefined)?.startsWith("http")) {
      issues.push({
        level: "error",
        message: "Webhook harus memiliki URL yang valid",
        nodeId: n.id,
      });
    }
  }
  return issues;
}

export const genFlowId = (): string => `n_${Math.random().toString(36).slice(2, 10)}`;
