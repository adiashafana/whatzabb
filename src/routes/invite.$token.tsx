import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAcceptInvitation, useInvitationByToken } from "@/hooks/use-workspace";

export const Route = createFileRoute("/invite/$token")({
  component: InvitePage,
});

function invitationErrorMessage(error: unknown, fallback: string): string {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return fallback;
}

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [authedEmail, setAuthedEmail] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const acceptanceStarted = useRef(false);
  const { data: inv, isLoading, isError, error: lookupError } = useInvitationByToken(token);
  const accept = useAcceptInvitation();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setAuthed(Boolean(data.user));
      setAuthedEmail(data.user?.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setAuthed(Boolean(s?.user));
      setAuthedEmail(s?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const onAccept = useCallback(async () => {
    setAcceptError(null);
    try {
      await accept.mutateAsync(token);
      toast.success("Anda telah bergabung ke workspace!");
      navigate({ to: "/dashboard" });
    } catch (e) {
      const message = invitationErrorMessage(e, "Could not accept invitation. Please try again.");
      setAcceptError(message);
      toast.error(message);
    }
  }, [accept, navigate, token]);

  useEffect(() => {
    if (
      authed &&
      inv?.status === "pending" &&
      authedEmail &&
      inv.email &&
      authedEmail.toLowerCase() === inv.email.toLowerCase() &&
      new Date(inv.expires_at) >= new Date() &&
      !acceptanceStarted.current
    ) {
      acceptanceStarted.current = true;
      void onAccept();
    }
  }, [authed, authedEmail, inv, onAccept]);

  return (
    <main className="min-h-screen grid place-items-center bg-background p-4">
      <div className="w-full max-w-md rounded-control border border-border bg-surface p-8 shadow-lg">
        {isLoading || authed === null ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat undangan
          </div>
        ) : isError ? (
          <Empty
            title="Undangan tidak dapat dimuat"
            desc={invitationErrorMessage(lookupError, "Silakan coba buka tautan undangan lagi.")}
          />
        ) : !inv ? (
          <Empty
            title="Undangan tidak ditemukan"
            desc="Tautan ini tidak valid atau telah dihapus."
          />
        ) : inv.status !== "pending" ? (
          <Empty
            title={`Undangan ${inv.status}`}
            desc="Undangan ini sudah tidak dapat digunakan."
          />
        ) : new Date(inv.expires_at) < new Date() ? (
          <Empty
            title="Undangan kedaluwarsa"
            desc="Minta tautan undangan baru kepada pemilik workspace."
          />
        ) : (
          <div className="space-y-5 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-control bg-gradient-accent text-2xl font-display font-semibold text-accent-foreground">
              {inv.workspace?.name?.slice(0, 1).toUpperCase() ?? "W"}
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold">
                Bergabung ke {inv.workspace?.name ?? "workspace"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Anda diundang untuk bergabung sebagai{" "}
                <span className="font-medium">{inv.role}</span>.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Email undangan: {inv.email}</p>
            </div>
            {authed ? (
              <div className="space-y-2">
                {authedEmail &&
                inv.email &&
                authedEmail.toLowerCase() !== inv.email.toLowerCase() ? (
                  <>
                    <p className="text-sm text-destructive">
                      Anda masuk sebagai {authedEmail}. Undangan ini ditujukan untuk {inv.email}.
                    </p>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={async () => {
                        await supabase.auth.signOut();
                        navigate({
                          to: "/auth",
                          search: { next: `/invite/${token}` },
                        });
                      }}
                    >
                      Masuk dengan email undangan
                    </Button>
                  </>
                ) : (
                  <Button onClick={onAccept} disabled={accept.isPending} className="w-full">
                    {accept.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Bergabung ke workspace
                  </Button>
                )}
                {acceptError && (
                  <p role="alert" className="text-sm text-destructive">
                    {acceptError}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Masuk untuk menerima undangan ini.</p>
                <Button asChild className="w-full">
                  <Link to="/auth" search={{ next: `/invite/${token}` }}>
                    Masuk untuk menerima
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function Empty({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="text-center space-y-3">
      <XCircle className="mx-auto h-10 w-10 text-muted-foreground" />
      <h1 className="font-display text-lg font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{desc}</p>
      <Button asChild variant="outline">
        <Link to="/">Kembali ke beranda</Link>
      </Button>
      <CheckCircle2 className="hidden" />
    </div>
  );
}
