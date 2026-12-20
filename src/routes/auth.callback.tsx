import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { safeNextFromSearch } from "@/lib/auth/next-path";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;

    async function finishOAuth() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const oauthError = params.get("error_description") ?? params.get("error");
      if (oauthError) {
        if (!disposed) setError(formatOAuthError(oauthError));
        return;
      }

      if (!code) {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          const next = safeNextFromSearch(window.location.search);
          await navigate({ href: next, replace: true });
          return;
        }
        if (!disposed) setError("Sesi login tidak ditemukan. Silakan coba masuk lagi.");
        return;
      }

      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) {
        if (!disposed) setError(exchangeError.message);
        return;
      }

      const next = safeNextFromSearch(window.location.search);
      await navigate({ href: next, replace: true });
    }

    void finishOAuth();
    return () => {
      disposed = true;
    };
  }, [navigate]);

  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-3">
        {error ? (
          <>
            <h1 className="text-lg font-semibold">Login Google tidak berhasil</h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <button
              type="button"
              className="rounded-control border px-4 py-2 text-sm"
              onClick={() => void navigate({ to: "/auth", replace: true })}
            >
              Kembali ke halaman login
            </button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Memverifikasi login Google...</p>
        )}
      </div>
    </main>
  );
}

function formatOAuthError(value: string): string {
  return value || "Login Google dibatalkan atau gagal.";
}
