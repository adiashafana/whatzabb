import { describe, expect, it } from "vitest";
import { WORKFLOW_TEMPLATES } from "@/lib/workflows/templates";
import { validateGraph } from "@/lib/workflows/validation";
import { matchesBookingWorkflow } from "@/lib/booking/workflow-events.server";

describe("booking workflow templates", () => {
  it("provides confirmation and reminder automations", () => {
    const confirmation = WORKFLOW_TEMPLATES.find(
      (template) => template.id === "appointment-confirmation-and-reminders",
    );
    const followUp = WORKFLOW_TEMPLATES.find(
      (template) => template.id === "appointment-reminder-and-follow-up",
    );

    expect(confirmation).toBeDefined();
    expect(followUp).toBeDefined();
  });

  it("uses valid booking trigger and action nodes", () => {
    const bookingTemplates = WORKFLOW_TEMPLATES.filter((template) =>
      ["appointment-confirmation-and-reminders", "appointment-reminder-and-follow-up"].includes(
        template.id,
      ),
    );

    for (const template of bookingTemplates) {
      expect(validateGraph(template.graph).filter((issue) => issue.level === "error")).toEqual([]);
      expect(template.graph.nodes.some((node) => node.type === "trigger.appointment.created")).toBe(
        true,
      );
      expect(
        template.graph.nodes.some(
          (node) =>
            node.type === "action.booking.notify" ||
            node.type === "action.booking.schedule_reminders",
        ),
      ).toBe(true);

      for (const node of template.graph.nodes.filter((node) =>
        node.type.startsWith("action.booking."),
      )) {
        expect(node.config.appointment_id).toBe("{{trigger.appointment.id}}");
      }
    }
  });

  it("configures confirmation and reminder scheduling actions", () => {
    const confirmation = WORKFLOW_TEMPLATES.find(
      (template) => template.id === "appointment-confirmation-and-reminders",
    );
    const followUp = WORKFLOW_TEMPLATES.find(
      (template) => template.id === "appointment-reminder-and-follow-up",
    );

    expect(
      confirmation?.graph.nodes.find((node) => node.type === "action.booking.notify")?.config.kind,
    ).toBe("confirmation");
    expect(
      confirmation?.graph.nodes.some((node) => node.type === "action.booking.schedule_reminders"),
    ).toBe(true);
    expect(
      followUp?.graph.nodes.some((node) => node.type === "action.booking.schedule_reminders"),
    ).toBe(true);
    expect(followUp?.graph.nodes.some((node) => node.type === "action.booking.notify")).toBe(false);
  });

  it("matches both appointment trigger aliases", () => {
    expect(
      matchesBookingWorkflow(
        {
          id: "automation-1",
          workspace_id: "workspace-1",
          status: "active",
          trigger_type: "trigger.booking.created",
          version: 1,
          graph: null,
        },
        "trigger.appointment.created",
      ),
    ).toBe(true);
    expect(
      matchesBookingWorkflow(
        {
          id: "automation-2",
          workspace_id: "workspace-1",
          status: "active",
          trigger_type: null,
          version: 1,
          graph: { nodes: [{ type: "trigger.appointment.created" }] },
        },
        "trigger.booking.created",
      ),
    ).toBe(true);
  });

  it("offers a Live Chat booking-link template that requires meeting type setup", () => {
    const liveChat = WORKFLOW_TEMPLATES.find(
      (template) => template.id === "live-chat-booking-link",
    );
    expect(liveChat).toBeDefined();
    expect(
      liveChat?.graph.nodes.some((node) => node.type === "trigger.livechat.message.received"),
    ).toBe(true);
    expect(
      liveChat?.graph.nodes.find((node) => node.type === "action.booking.send_link")?.config
        .channel,
    ).toBe("livechat");
  });
});
