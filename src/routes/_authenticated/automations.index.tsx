import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Bot, Workflow, Variable, Activity, Store } from "lucide-react";
import { AiAutomationsPanel } from "@/components/app/automations/ai-automations-panel";
import { WorkflowsList } from "@/components/app/automations/workflows-list";
import { VariableManager } from "@/components/app/automations/variable-manager";
import { WorkflowMonitoring } from "@/components/app/automations/workflow-monitoring";
import { TemplateMarketplace } from "@/components/app/automations/template-marketplace";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/automations/")({
  staticData: { breadcrumb: "Otomatisasi" },
  head: () => ({
    meta: [
      { title: "Otomatisasi" },
      {
        name: "description",
        content:
          "Buat alur kerja tanpa kode, otomatisasi AI, dan variabel bersama untuk WhatsApp, CRM, dan integrasi.",
      },
      { property: "og:title", content: "Otomatisasi" },
      {
        property: "og:description",
        content:
          "Buat alur kerja tanpa kode, otomatisasi AI, dan variabel bersama untuk WhatsApp, CRM, dan integrasi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AutomationsPage,
});

type Tab = "ai" | "workflows" | "marketplace" | "variables" | "monitoring";

function AutomationsPage() {
  const [tab, setTab] = React.useState<Tab>("workflows");
  return (
    <>
      <AppTopbar title="Otomatisasi" subtitle="Tindakan AI, alur kerja, dan variabel bersama" />
      <div className="px-4 lg:px-6 pt-4">
        {/* Same tab style as Social Studio. */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            {[
              { value: "workflows", label: "Alur Kerja", icon: Workflow },
              { value: "marketplace", label: "Katalog Templat", icon: Store },
              { value: "monitoring", label: "Pemantauan", icon: Activity },
              { value: "ai", label: "Otomatisasi AI", icon: Bot },
              { value: "variables", label: "Variabel", icon: Variable },
            ].map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="gap-1.5">
                <Icon className="h-3.5 w-3.5" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {tab === "ai" && <AiAutomationsPanel />}
        {tab === "workflows" && <WorkflowsList />}
        {tab === "marketplace" && <TemplateMarketplace />}
        {tab === "variables" && <VariableManager />}
        {tab === "monitoring" && <WorkflowMonitoring />}
      </main>
    </>
  );
}
