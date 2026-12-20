import type { NotificationRow } from "@/hooks/use-notifications";

export type NotificationSection =
  | "Komunikasi"
  | "CRM"
  | "Proyek & papan"
  | "Pemasaran"
  | "Otomatisasi"
  | "Wawasan"
  | "Konfigurasi API"
  | "Pengaturan"
  | "Platform"
  | "Lainnya";

export const NOTIFICATION_SECTIONS: NotificationSection[] = [
  "Komunikasi",
  "CRM",
  "Proyek & papan",
  "Pemasaran",
  "Otomatisasi",
  "Wawasan",
  "Konfigurasi API",
  "Pengaturan",
  "Platform",
  "Lainnya",
];

/** Classify both current and older notification rows without relying on a title's wording. */
export function notificationSection(
  notification: Pick<NotificationRow, "category" | "action_url" | "data">,
): NotificationSection {
  const category = notification.category;
  const data = notification.data ?? {};
  const path = notification.action_url ?? "";

  if (data.source === "platform_broadcast") return "Platform";
  if (
    category === "communication" ||
    category === "livechat_handoff" ||
    category === "ticket_mention" ||
    category === "mention" ||
    category === "assignment" ||
    typeof data.conversation_id === "string" ||
    typeof data.ticket_id === "string" ||
    /^\/(inbox|livechat|helpdesk|booking)(\/|\.|\?|$)/.test(path)
  )
    return "Komunikasi";
  if (
    category === "project" ||
    typeof data.pm_task_id === "string" ||
    typeof data.project_id === "string" ||
    /^\/projects(\/|\.|\?|$)/.test(path)
  )
    return "Proyek & papan";
  if (
    category === "crm" ||
    category === "birthday" ||
    category === "task" ||
    category === "deal" ||
    typeof data.task_id === "string" ||
    /^\/(crm|contacts|audience|leads|deals|tasks)(\/|\.|\?|$)/.test(path)
  )
    return "CRM";
  if (
    category === "marketing" ||
    category === "campaign" ||
    /^\/(campaigns|campaign-analytics|campaign-templates|marketing|broadcasts|social)(\/|\.|\?|$)/.test(
      path,
    )
  )
    return "Pemasaran";
  if (
    category === "automation" ||
    category === "workflow" ||
    category === "ai" ||
    /^\/(automations|automation-flows|webhook-automation|workflows)(\/|\.|\?|$)/.test(path)
  )
    return "Otomatisasi";
  if (
    category === "insights" ||
    typeof data.report_id === "string" ||
    /^\/(bi|analytics|reports|ai-analytics)(\/|\.|\?|$)/.test(path)
  )
    return "Wawasan";
  if (
    category === "api_configuration" ||
    /^\/(api-config|developer|developer-tools|integrations)(\/|\.|\?|$)/.test(path)
  )
    return "Konfigurasi API";
  if (category === "settings" || /^\/settings(\/|\.|\?|$)/.test(path)) return "Pengaturan";
  if (
    category === "platform" ||
    category === "system" ||
    category === "workspace" ||
    category === "invitation" ||
    category === "security" ||
    category === "subscription" ||
    category === "usage_alert"
  )
    return "Platform";
  return "Lainnya";
}
