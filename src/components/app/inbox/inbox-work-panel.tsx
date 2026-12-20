import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarClock, CheckSquare2, KanbanSquare, Megaphone, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useConversationTasks } from "@/hooks/use-conversation-tasks";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { usePmProjects, usePmTasks } from "@/lib/project-management/client";
import { collectInboxDeadlines } from "@/lib/inbox/work-deadlines";
import { ProjectAutoUpdateDialog, useProjectAutoUpdateRule } from "./project-auto-update-dialog";

type Props = {
  conversationId: string;
  workspaceId: string;
  channel: string;
  recipient: string;
  onClose?: () => void;
};

function todayInTimezone(timezone: string | null | undefined) {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      ...options,
      timeZone: timezone || "UTC",
    }).formatToParts(new Date());
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).formatToParts(
      new Date(),
    );
  }
  const part = (kind: string) => parts.find((item) => item.type === kind)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function InboxWorkPanel({
  conversationId,
  workspaceId,
  channel,
  recipient,
  onClose,
}: Props) {
  const [autoUpdateOpen, setAutoUpdateOpen] = useState(false);
  const autoUpdate = useProjectAutoUpdateRule(workspaceId, conversationId, channel === "email");
  const timezone = useTenantTimezone();
  const projects = usePmProjects(workspaceId);
  const projectTasks = usePmTasks(workspaceId);
  const crmTasks = useConversationTasks(conversationId);
  const deadlines = useMemo(
    () =>
      collectInboxDeadlines(
        projectTasks.data ?? [],
        projects.data ?? [],
        crmTasks.data ?? [],
        todayInTimezone(timezone),
        new Date().toISOString(),
      ),
    [projectTasks.data, projects.data, crmTasks.data, timezone],
  );
  const overdue = deadlines.filter((item) => item.overdue);
  const upcoming = deadlines.filter((item) => !item.overdue);

  return (
    <aside
      className="flex min-h-0 w-full flex-col border-l border-border bg-surface"
      aria-label="Pekerjaan dan pengingat kotak masuk"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" />
          Pekerjaan & pengingat
        </div>
        {onClose && (
          <Button
            variant="outline"
            size="iconXS"
            onClick={onClose}
            aria-label="Tutup panel pekerjaan"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <ScrollArea className="flex-1">
        <div className="space-y-5 p-4">
          <section aria-label="Tenggat tugas" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Tenggat tugas
              </h3>
              <Badge variant="secondary">{deadlines.length}</Badge>
            </div>
            {(projects.isLoading || projectTasks.isLoading || crmTasks.isLoading) && (
              <p className="text-xs text-muted-foreground">Memuat pekerjaan</p>
            )}
            {(projects.isError || projectTasks.isError) && (
              <p className="text-xs text-destructive">
                Tenggat proyek tidak dapat dimuat. Periksa apakah migrasi manajemen proyek telah
                diterapkan.
              </p>
            )}
            {crmTasks.isError && (
              <p className="text-xs text-destructive">Tugas percakapan tidak dapat dimuat.</p>
            )}
            {!projects.isLoading &&
              !projectTasks.isLoading &&
              !crmTasks.isLoading &&
              deadlines.length === 0 && (
                <p className="rounded-control border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Tidak ada tugas terbuka dengan tenggat di ruang kerja atau percakapan ini.
                </p>
              )}
            {overdue.length > 0 && (
              <DeadlineGroup title="Terlambat" items={overdue} timezone={timezone} />
            )}
            {upcoming.length > 0 && (
              <DeadlineGroup title="Mendatang" items={upcoming.slice(0, 12)} timezone={timezone} />
            )}
          </section>

          <section
            className="space-y-2 border-t border-border pt-4"
            aria-label="Pengaturan pengingat"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pengingat
            </h3>
            <p className="text-xs leading-5 text-muted-foreground">
              Atur kapan Anda menerima pemberitahuan dalam aplikasi sebelum dan sesudah tenggat
              tugas.
            </p>
            <Button asChild size="sm" variant="outline" className="w-full justify-start gap-2">
              <Link to="/settings/task-reminders">
                <CalendarClock className="h-4 w-4" />
                Konfigurasikan pengingat
              </Link>
            </Button>
          </section>

          <section
            className="space-y-2 border-t border-border pt-4"
            aria-label="Pembaruan proyek klien"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pembaruan proyek klien
            </h3>
            {channel === "email" ? (
              <>
                <p className="text-xs leading-5 text-muted-foreground">
                  Kirim ringkasan proyek ke percakapan email ini setiap minggu.
                </p>
                {autoUpdate.isLoading && (
                  <p className="text-xs text-muted-foreground">Memuat jadwal…</p>
                )}
                {autoUpdate.isError && (
                  <p className="text-xs text-destructive">
                    Jadwal tidak tersedia. Periksa migrasi pembaruan klien.
                  </p>
                )}
                {autoUpdate.data && (
                  <p className="text-xs font-medium">
                    {autoUpdate.data.enabled ? "Aktif" : "Dijeda"} ·{" "}
                    {autoUpdate.data.project_id
                      ? ((projects.data ?? []).find(
                          (project) => project.id === autoUpdate.data?.project_id,
                        )?.name ?? "Proyek")
                      : "Proyek"}{" "}
                    ·{" "}
                    {autoUpdate.data.day_of_week === 0
                      ? "Minggu"
                      : ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][
                          autoUpdate.data.day_of_week
                        ]}{" "}
                    {String(autoUpdate.data.hour_utc).padStart(2, "0")}:00 UTC
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full justify-start gap-2"
                  onClick={() => setAutoUpdateOpen(true)}
                >
                  <CalendarClock className="h-4 w-4" />
                  {autoUpdate.data ? "Kelola pembaruan mingguan" : "Siapkan pembaruan mingguan"}
                </Button>
              </>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                Pembaruan otomatis saat ini mendukung percakapan email. Gunakan Bagikan pembaruan
                proyek di komposer untuk kanal ini.
              </p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4" aria-label="Alat terhubung">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Lanjutkan pekerjaan
            </h3>
            <ToolLink to="/projects" icon={<KanbanSquare className="h-4 w-4" />} label="Proyek" />
            <ToolLink
              to="/projects/tasks"
              icon={<CheckSquare2 className="h-4 w-4" />}
              label="Tugas proyek"
            />
            <ToolLink to="/tasks" icon={<CheckSquare2 className="h-4 w-4" />} label="Tugas CRM" />
            <ToolLink
              to="/campaigns"
              icon={<Megaphone className="h-4 w-4" />}
              label="Kampanye pemasaran"
            />
            <ToolLink
              to="/automations"
              icon={<Workflow className="h-4 w-4" />}
              label="Otomatisasi"
            />
          </section>
        </div>
      </ScrollArea>
      {channel === "email" && (
        <ProjectAutoUpdateDialog
          open={autoUpdateOpen}
          onOpenChange={setAutoUpdateOpen}
          workspaceId={workspaceId}
          conversationId={conversationId}
          recipient={recipient}
        />
      )}
    </aside>
  );
}

function DeadlineGroup({
  title,
  items,
  timezone,
}: {
  title: string;
  items: ReturnType<typeof collectInboxDeadlines>;
  timezone: string | null | undefined;
}) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium">{title}</h4>
      {items.map((item) => (
        <Link
          key={`${item.kind}-${item.id}`}
          to={item.kind === "project" ? "/projects/$projectId" : "/tasks"}
          params={item.kind === "project" ? { projectId: item.projectId! } : undefined}
          search={{ taskId: undefined }}
          className="block rounded-control border border-border px-3 py-2 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block truncate font-medium text-foreground">{item.title}</span>
          <span className="mt-0.5 block truncate text-muted-foreground">
            {item.projectName ?? "Tindak lanjut CRM"} ·{" "}
            {item.kind === "project"
              ? item.due
              : formatInTimezone(item.due, timezone, { dateStyle: "medium", timeStyle: "short" })}
          </span>
        </Link>
      ))}
    </div>
  );
}

function ToolLink({
  to,
  icon,
  label,
}: {
  to: "/projects" | "/projects/tasks" | "/tasks" | "/campaigns" | "/automations";
  icon: ReactNode;
  label: string;
}) {
  return (
    <Button asChild variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs">
      <Link to={to}>
        {icon}
        {label}
      </Link>
    </Button>
  );
}
