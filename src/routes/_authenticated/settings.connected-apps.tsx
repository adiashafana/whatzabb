import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShieldOff, Loader2, Puzzle } from "lucide-react";
import { toast } from "sonner";
import { revokeConnectedApp } from "@/lib/oauth/oauth.functions";
import { connectedAppsQueryOptions } from "@/lib/oauth/connected-apps-query";
import { useZonedDateFormatter } from "@/hooks/use-timezone";

export const Route = createFileRoute("/_authenticated/settings/connected-apps")({
  staticData: { breadcrumb: "Aplikasi terhubung" },
  head: () => ({
    meta: [
      { title: "Aplikasi terhubung" },
      {
        name: "description",
        content: "Tinjau dan cabut akses aplikasi pihak ketiga yang terhubung ke akun Anda.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(connectedAppsQueryOptions),
  component: () => (
    <>
      <AppTopbar
        title="Aplikasi terhubung"
        subtitle="Aplikasi pihak ketiga yang dapat mengakses akun Anda melalui OAuth."
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Suspense fallback={<Loader2 className="animate-spin" />}>
          <AppsList />
        </Suspense>
      </main>
    </>
  ),
  errorComponent: ({ error }) => (
    <div className="p-6" role="alert">
      <h1 className="font-display text-xl font-semibold">Aplikasi terhubung</h1>
      <p className="text-sm text-destructive mt-2">{(error as Error).message}</p>
    </div>
  ),
  notFoundComponent: () => <div className="p-6">Tidak ditemukan.</div>,
});

function AppsList() {
  const { data } = useSuspenseQuery(connectedAppsQueryOptions);
  const qc = useQueryClient();
  const revoke = useServerFn(revokeConnectedApp);
  const formatZoned = useZonedDateFormatter();

  if (!data.apps.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground text-sm">
          Tidak ada aplikasi yang terhubung.
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {data.apps.map((a: any) => (
        <Card key={a.consent_id}>
          <CardHeader className="flex-row items-center gap-4 space-y-0">
            <Avatar className="w-12 h-12">
              {a.client?.logo_url ? (
                <AvatarImage src={a.client.logo_url} alt={a.client.name} />
              ) : null}
              <AvatarFallback>{a.client?.name?.slice(0, 2).toUpperCase() ?? "?"}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <CardTitle className="text-base">
                {a.client?.name ?? "Aplikasi tidak dikenal"}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Terhubung {formatZoned(new Date(a.granted_at), { dateStyle: "short" })}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!confirm(`Cabut akses untuk ${a.client?.name}?`)) return;
                await revoke({ data: { consentId: a.consent_id } });
                qc.invalidateQueries({ queryKey: ["oauth", "connected-apps"] });
                toast.success("Akses dicabut");
              }}
            >
              <ShieldOff className="w-4 h-4" /> Cabut akses
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-1">
              {(a.scopes as string[]).map((s) => (
                <Badge key={s} variant="secondary" className="text-xs">
                  {s}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
