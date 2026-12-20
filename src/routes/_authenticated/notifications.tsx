import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { id as indonesianLocale } from "date-fns/locale";
import { Bell, CheckCheck, Archive, Trash2, ArchiveRestore, Send, Plus } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from "@/components/ui/pagination";

import {
  useNotifications,
  useMarkRead,
  useMarkAllRead,
  useArchiveNotification,
  useUnarchiveNotification,
  useDeleteNotification,
  useCreateNotification,
  useUnreadCount,
  type NotificationRow,
  type NotificationCategory,
  type NotificationStatus,
} from "@/hooks/use-notifications";
import { iconForCategory } from "@/components/app/notification-center";
import { notificationActionUrl, selectNotificationTenant } from "@/lib/notifications/action-url";
import {
  notificationSection,
  NOTIFICATION_SECTIONS,
  type NotificationSection,
} from "@/lib/notifications/presentation";
import { useOrganizations } from "@/hooks/use-organization";
import { useWorkspaces } from "@/hooks/use-workspace";
import { AppTopbar } from "@/components/app/app-topbar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

const CATEGORIES: { value: NotificationCategory; label: string }[] = [
  { value: "system", label: "Peringatan sistem" },
  { value: "workspace", label: "Workspace" },
  { value: "invitation", label: "Undangan" },
  { value: "security", label: "Keamanan" },
  { value: "subscription", label: "Langganan" },
  { value: "mention", label: "Sebutan" },
  { value: "assignment", label: "Penugasan" },
  { value: "task", label: "Tugas" },
  { value: "deal", label: "Kesepakatan" },
  { value: "campaign", label: "Kampanye" },
  { value: "workflow", label: "Alur kerja" },
  { value: "usage_alert", label: "Peringatan penggunaan" },
  { value: "ai", label: "AI" },
  { value: "info", label: "Umum" },
  { value: "ticket_mention", label: "Sebutan tiket" },
  { value: "livechat_handoff", label: "Alih obrolan langsung" },
  { value: "birthday", label: "Ulang tahun" },
  { value: "communication", label: "Komunikasi" },
  { value: "crm", label: "CRM" },
  { value: "project", label: "Proyek & papan" },
  { value: "marketing", label: "Pemasaran" },
  { value: "automation", label: "Otomatisasi" },
  { value: "insights", label: "Wawasan" },
  { value: "api_configuration", label: "Konfigurasi API" },
  { value: "settings", label: "Pengaturan" },
  { value: "platform", label: "Platform" },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** Page numbers to render, with `null` marking an ellipsis gap. */
function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | null)[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push(null);
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push(null);
  out.push(total);
  return out;
}

function NotificationsPage() {
  const [tab, setTab] = useState<NotificationStatus | "all">("unread");
  const [section, setSection] = useState<NotificationSection | "Semua">("Semua");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: unread = 0 } = useUnreadCount();
  const { data: all = [] } = useNotifications({ status: "all" });

  const markAllRead = useMarkAllRead();

  const filtered = useMemo(() => {
    let list = all;
    if (section !== "Semua") list = list.filter((n) => notificationSection(n) === section);
    if (tab !== "all") list = list.filter((n) => n.status === tab);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (n) => n.title.toLowerCase().includes(q) || (n.body ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [all, tab, section, query]);

  // Any filter change restarts the pager.
  useEffect(() => {
    setPage(1);
  }, [tab, section, query, pageSize]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  // Items can disappear (archive/delete) while on a tail page.
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);
  const goTo = (p: number) => setPage(Math.min(Math.max(1, p), pageCount));

  const counts = useMemo(
    () => ({
      unread: all.filter((n) => n.status === "unread").length,
      read: all.filter((n) => n.status === "read").length,
      archived: all.filter((n) => n.status === "archived").length,
      all: all.length,
    }),
    [all],
  );

  return (
    <>
      <AppTopbar
        title="Notifikasi"
        subtitle={
          unread > 0
            ? `${unread} belum dibaca · Pembaruan realtime aktif`
            : "Semua sudah dibaca · Pembaruan realtime aktif"
        }
        actions={
          <div className="flex gap-2">
            <TestNotificationButton />
            <Button variant="outline" onClick={() => markAllRead.mutate()} disabled={unread === 0}>
              <CheckCheck className="h-4 w-4" /> Tandai semua dibaca
            </Button>
          </div>
        }
      />
      <main className="container mx-auto max-w-7xl p-6 space-y-6">
        <div className="flex flex-wrap gap-2 items-center">
          <Input
            placeholder="Cari notifikasi"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <Select
            value={section}
            onValueChange={(v) => setSection(v as NotificationSection | "Semua")}
          >
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Semua">Semua bagian</SelectItem>
              {NOTIFICATION_SECTIONS.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="unread">
              Belum dibaca{" "}
              <Badge variant="secondary" className="ml-2">
                {counts.unread}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="read">
              Dibaca{" "}
              <Badge variant="secondary" className="ml-2">
                {counts.read}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="archived">
              Diarsipkan{" "}
              <Badge variant="secondary" className="ml-2">
                {counts.archived}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="all">
              Semua{" "}
              <Badge variant="secondary" className="ml-2">
                {counts.all}
              </Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value={tab} className="mt-4 space-y-4">
            <NotificationList items={pageItems} />

            {filtered.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>
                    Menampilkan {start + 1}–{Math.min(start + pageSize, filtered.length)} dari{" "}
                    {filtered.length}
                  </span>
                  <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                    <SelectTrigger className="h-8 w-[88px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_OPTIONS.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n} / page
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {pageCount > 1 && (
                  <Pagination className="mx-0 w-auto justify-end">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          className={cn(
                            "cursor-pointer",
                            currentPage === 1 && "pointer-events-none opacity-50",
                          )}
                          aria-disabled={currentPage === 1}
                          onClick={() => goTo(currentPage - 1)}
                        />
                      </PaginationItem>
                      {pageWindow(currentPage, pageCount).map((p, i) =>
                        p === null ? (
                          <PaginationItem key={`gap-${i}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={p}>
                            <PaginationLink
                              className="cursor-pointer"
                              isActive={p === currentPage}
                              onClick={() => goTo(p)}
                            >
                              {p}
                            </PaginationLink>
                          </PaginationItem>
                        ),
                      )}
                      <PaginationItem>
                        <PaginationNext
                          className={cn(
                            "cursor-pointer",
                            currentPage === pageCount && "pointer-events-none opacity-50",
                          )}
                          aria-disabled={currentPage === pageCount}
                          onClick={() => goTo(currentPage + 1)}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function NotificationList({ items }: { items: NotificationRow[] }) {
  const { data: organizations = [] } = useOrganizations();
  const { data: workspaces = [] } = useWorkspaces();
  const markRead = useMarkRead();
  const archive = useArchiveNotification();
  const unarchive = useUnarchiveNotification();
  const del = useDeleteNotification();

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-muted-foreground">
          <Bell className="h-10 w-10 mx-auto mb-3 opacity-40" />
          Belum ada notifikasi.
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="rounded-control border divide-y bg-card">
      {items.map((n) => {
        const meta = iconForCategory(n.category);
        const Icon = meta.icon;
        const unread = n.status === "unread";
        return (
          <li
            key={n.id}
            className={cn(
              "flex gap-4 p-4 hover:bg-muted/40 transition-colors",
              unread && "bg-accent/[0.04]",
            )}
          >
            <div
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-control",
                meta.tone === "success" && "bg-success/15 text-success",
                meta.tone === "warn" && "bg-warning/15 text-warning",
                meta.tone === "info" && "bg-accent/15 text-accent",
                meta.tone === "danger" && "bg-destructive/15 text-destructive",
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate font-medium">{n.title}</span>
                  {n.category && (
                    <Badge variant="outline" className="text-[11px] uppercase">
                      {n.category}
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(n.created_at), {
                    addSuffix: true,
                    locale: indonesianLocale,
                  })}
                </span>
              </div>
              {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {notificationActionUrl(n) && (
                  <Button asChild size="xs" variant="outline">
                    <a
                      href={notificationActionUrl(n)!}
                      onClick={() => {
                        selectNotificationTenant(n, organizations, workspaces);
                        if (unread) markRead.mutate(n.id);
                      }}
                    >
                      Buka
                    </a>
                  </Button>
                )}
                {unread && (
                  <Button size="xs" variant="outline" onClick={() => markRead.mutate(n.id)}>
                    <CheckCheck className="h-3.5 w-3.5 " /> Tandai dibaca
                  </Button>
                )}
                {n.status !== "archived" ? (
                  <Button size="xs" variant="outline" onClick={() => archive.mutate(n.id)}>
                    <Archive className="h-3.5 w-3.5 " /> Arsipkan
                  </Button>
                ) : (
                  <Button size="xs" variant="outline" onClick={() => unarchive.mutate(n.id)}>
                    <ArchiveRestore className="h-3.5 w-3.5 " /> Pulihkan
                  </Button>
                )}
                <Button
                  size="xs"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => del.mutate(n.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 " /> Hapus
                </Button>
              </div>
            </div>
            {unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" />}
          </li>
        );
      })}
    </ul>
  );
}

function TestNotificationButton() {
  const create = useCreateNotification();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [category, setCategory] = useState<NotificationCategory>("info");

  const submit = async () => {
    if (!title.trim()) return toast.error("Title required");
    if (
      actionUrl.trim() &&
      !notificationActionUrl({ action_url: actionUrl.trim(), data: {}, organization_id: null })
    ) {
      return toast.error("Use an app path or an HTTPS URL");
    }
    await create.mutateAsync({
      title: title.trim(),
      body: body.trim() || undefined,
      category,
      action_url: actionUrl.trim() || undefined,
    });
    setTitle("");
    setBody("");
    setActionUrl("");
    setOpen(false);
    toast.success("Notification sent");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus className="h-4 w-4" /> Kirim uji coba
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kirim notifikasi uji coba</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Kategori</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as NotificationCategory)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Judul</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New comment on deal"
            />
          </div>
          <div>
            <Label>Isi</Label>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              placeholder="Sarah replied on Acme Corp — Q4 renewal"
            />
          </div>
          <div>
            <Label>Tautan buka (opsional)</Label>
            <Input
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="/projects/tasks"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={create.isPending}>
            <Send className="h-4 w-4" /> Kirim
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
