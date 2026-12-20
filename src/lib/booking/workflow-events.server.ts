import { sbAny } from "@/lib/supabase/untyped";

type AutomationRow = {
  id: string;
  workspace_id: string;
  status: string | null;
  trigger_type: string | null;
  version: number | null;
  graph: {
    nodes?: Array<{ type: string }>;
  } | null;
};

export function matchesBookingWorkflow(
  automation: AutomationRow,
  eventType:
    | "trigger.booking.created"
    | "trigger.appointment.created"
    | "trigger.booking.cancelled"
    | "trigger.appointment.cancelled"
    | "trigger.booking.rescheduled"
    | "trigger.appointment.rescheduled",
): boolean {
  if (automation.trigger_type === eventType) return true;
  const aliases =
    eventType === "trigger.booking.created" || eventType === "trigger.appointment.created"
      ? ["trigger.booking.created", "trigger.appointment.created"]
      : eventType.endsWith(".cancelled")
        ? ["trigger.booking.cancelled", "trigger.appointment.cancelled"]
        : ["trigger.booking.rescheduled", "trigger.appointment.rescheduled"];
  if (automation.trigger_type && aliases.includes(automation.trigger_type)) return true;
  return (automation.graph?.nodes ?? []).some((node) => aliases.includes(node.type));
}

export async function enqueueBookingWorkflowEvent(
  supabase: unknown,
  opts: {
    workspaceId: string;
    appointmentId: string;
    eventType:
      | "trigger.booking.created"
      | "trigger.appointment.created"
      | "trigger.booking.cancelled"
      | "trigger.appointment.cancelled"
      | "trigger.booking.rescheduled"
      | "trigger.appointment.rescheduled";
    payload: Record<string, unknown>;
  },
): Promise<{ enqueued: number }> {
  const { data, error } = await sbAny(supabase)
    .from("automations")
    .select("id, workspace_id, status, trigger_type, version, graph")
    .eq("workspace_id", opts.workspaceId)
    .eq("status", "active");
  if (error) {
    console.warn("[booking] workflow lookup failed:", error.message);
    return { enqueued: 0 };
  }

  const matched = ((data ?? []) as AutomationRow[]).filter((automation) =>
    matchesBookingWorkflow(automation, opts.eventType),
  );
  if (!matched.length) return { enqueued: 0 };

  const now = new Date().toISOString();
  const rows = matched.map((automation) => ({
    workspace_id: opts.workspaceId,
    automation_id: automation.id,
    version: automation.version ?? 1,
    trigger_source: "booking",
    event_type: opts.eventType,
    input: opts.payload,
    run_at: now,
    priority: 5,
    max_attempts: 3,
    status: "queued",
    idempotency_key: `booking:${opts.eventType}:${opts.appointmentId}`,
  }));

  const { error: insertError } = await sbAny(supabase).from("workflow_queue").insert(rows);
  if (insertError) {
    if (insertError.code !== "23505") {
      console.warn("[booking] workflow enqueue failed:", insertError.message);
    }
    return { enqueued: 0 };
  }
  return { enqueued: rows.length };
}
