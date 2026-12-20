import { createFileRoute, useNavigate, useLocation, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { PasswordInput } from "@/components/auth/password-input";
import { LazyDemoCredentials } from "@/components/auth/demo-credentials-lazy";
import { DEMO_MODE_ENABLED } from "@/lib/demo/mode";
import { usePlatformRuntime } from "@/hooks/use-platform-runtime";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import wacrmLogo from "@/assets/wacrm-logo.png";
import { safeNext, safeNextFromSearch } from "@/lib/auth/next-path";
import { APP_VERSION_LABEL } from "@/lib/app-version";
import { getHostedDomainBrand } from "@/lib/white-label/hosted-domain";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { requireAuthEntry } from "@/lib/setup/first-run-guard";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import idMessages from "@/lib/i18n/messages/id";

type Mode = "sign-in" | "sign-up" | "magic-link";

function authErrorKey(error: unknown): keyof typeof idMessages.auth.errors {
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : "";

  switch (code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "user_already_exists":
    case "email_exists":
      return "accountExists";
    case "weak_password":
      return "weakPassword";
    case "over_email_send_rate_limit":
    case "too_many_requests":
      return "rateLimited";
    default:
      return "generic";
  }
}

function logAuthError(error: unknown) {
  console.error("Authentication request failed", error);
}

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { next?: string; mode?: Mode } => {
    const mode =
      search.mode === "sign-in" || search.mode === "sign-up" || search.mode === "magic-link"
        ? search.mode
        : undefined;
    if (typeof search.next === "string") return { next: search.next, mode };
    if (typeof search.plan === "string" && /^[a-z0-9_-]{1,40}$/i.test(search.plan)) {
      return { next: `/billing?plan=${encodeURIComponent(search.plan)}`, mode };
    }
    return { mode };
  },
  head: () => ({
    meta: [
      { title: idMessages.auth.pageTitle },
      {
        name: "description",
        content: idMessages.auth.pageDescription,
      },
      { property: "og:title", content: idMessages.auth.pageTitle },
      { property: "og:description", content: idMessages.auth.pageSocialDescription },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ location, search }) => {
    // An install with no super admin has nothing to sign in to — send the
    // operator to the wizard before they can create an ordinary account.
    // Checked on the server too, so a fresh deployment never paints the
    // sign-in form at all; the rest of this guard needs the browser session.
    await requireAuthEntry();

    if (typeof window === "undefined") return;

    // Use a race to avoid hanging the route transition if Supabase is slow
    const session = await Promise.race([
      supabase.auth
        .getSession()
        .then(({ data }) => data.session)
        .catch(() => null),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);

    if (session) {
      const raw = safeNextFromSearch(location.searchStr ?? "");
      const target = search.next?.startsWith("/billing?plan=") ? search.next : raw;

      // Prevent self-redirect loop if next is /auth
      if (target.startsWith("/auth")) {
        throw redirect({ to: "/dashboard" });
      }

      throw redirect({ href: target });
    }
  },
  component: AuthPage,
});

const credsSchema = (min: number, t: TFunction) =>
  z.object({
    email: z.string().email(t("auth.validation.invalidEmail")),
    password: z.string().min(min, t("auth.validation.passwordTooShort", { count: min })),
  });
const magicSchema = (t: TFunction) =>
  z.object({ email: z.string().email(t("auth.validation.invalidEmail")) });

function AuthPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const brand = usePlatformBranding();
  const hostname = typeof window === "undefined" ? "" : window.location.hostname;
  const { data: domainBrand } = useQuery({
    queryKey: ["hosted-domain-brand", hostname],
    queryFn: () => getHostedDomainBrand(hostname),
    enabled: !!hostname,
    staleTime: 60_000,
    retry: false,
  });
  const displayName = domainBrand?.brand_name || brand.platformName;
  const displayLogo = domainBrand?.logo_url || brand.logoUrl || wacrmLogo;
  const loginLayout = domainBrand?.login_layout ?? "split";
  const publicColor = (value: string | null | undefined) =>
    value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
  const brandStyle = {
    ...(publicColor(domainBrand?.primary_color)
      ? { "--primary": publicColor(domainBrand?.primary_color) }
      : {}),
    ...(publicColor(domainBrand?.accent_color)
      ? { "--accent": publicColor(domainBrand?.accent_color) }
      : {}),
  } as React.CSSProperties;

  useEffect(() => {
    if (!domainBrand) return;
    const priorTitle = document.title;
    const favicon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    const priorFavicon = favicon?.getAttribute("href") ?? null;
    if (domainBrand.meta_title) document.title = domainBrand.meta_title;
    if (domainBrand.favicon_url && favicon) favicon.href = domainBrand.favicon_url;
    return () => {
      document.title = priorTitle;
      if (favicon && priorFavicon !== null) favicon.href = priorFavicon;
    };
  }, [domainBrand]);
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<Mode>(search.mode ?? "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [magicSent, setMagicSent] = useState(false);
  const [signUpSent, setSignUpSent] = useState(false);
  const next = search.next?.startsWith("/billing?plan=") ? search.next : safeNext();

  useEffect(() => {
    if (location.pathname !== "/auth/callback") return;
    const params = new URLSearchParams(location.searchStr ?? "");
    const code = params.get("code");
    const oauthError = params.get("error_description") ?? params.get("error");

    if (oauthError) {
      toast.error(oauthError);
      return;
    }
    if (!code) return;

    let disposed = false;
    void supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => {
        if (disposed) return;
        if (error) {
          logAuthError(error);
          toast.error(error.message);
          return;
        }
        navigate({ href: safeNextFromSearch(location.searchStr ?? ""), replace: true });
      })
      .catch((error) => {
        if (disposed) return;
        logAuthError(error);
        toast.error(t("auth.errors.generic"));
      });

    return () => {
      disposed = true;
    };
  }, [location.pathname, location.searchStr, navigate, t]);
  const { config: platform, loading: platformLoading } = usePlatformRuntime();
  const authCfg = platform.auth;
  const minPassword = 8;

  const modes = (["sign-in", "magic-link", "sign-up"] as const).filter(
    (m) => (m !== "magic-link" || authCfg.magicLink) && (m !== "sign-up" || authCfg.allowSignups),
  );
  useEffect(() => {
    if (!platformLoading && !modes.includes(mode)) setMode("sign-in");
  }, [modes, mode, platformLoading]);

  useEffect(() => {
    setMode(search.mode ?? "sign-in");
    setMagicSent(false);
    setSignUpSent(false);
  }, [search.mode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("platform.remember", remember ? "1" : "0");
  }, [remember]);

  async function handleCredentials(e: React.FormEvent) {
    e.preventDefault();
    const parsed = credsSchema(mode === "sign-up" ? minPassword : 8, t).safeParse({
      email,
      password,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    if (mode === "sign-up" && password !== confirmPassword) {
      toast.error(t("auth.validation.passwordsMismatch"));
      return;
    }
    setLoading(true);
    try {
      if (mode === "sign-in") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!remember && typeof window !== "undefined" && data.session) {
          const keys = Object.keys(window.localStorage).filter((k) => k.startsWith("sb-"));
          keys.forEach((k) => {
            const v = window.localStorage.getItem(k);
            if (v) window.sessionStorage.setItem(k, v);
            window.localStorage.removeItem(k);
          });
        }
        toast.success(t("auth.toast.welcomeBack"));
        navigate({ href: next, replace: true });
        void import("@/components/app/team/auto-invite-panel")
          .then((m) => m.applyAutoInviteRulesForCurrentUser())
          .then((joined) => {
            if (joined > 0) toast.info(t("auth.toast.workspaceAdded", { count: joined }));
          })
          .catch(() => 0);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + next },
        });
        if (error) throw error;
        setPassword("");
        setConfirmPassword("");
        if (data.session) {
          toast.success(t("auth.toast.accountCreated"));
          navigate({ href: next, replace: true });
        } else {
          setSignUpSent(true);
        }
      }
    } catch (err) {
      logAuthError(err);
      toast.error(t(`auth.errors.${authErrorKey(err)}`));
    } finally {
      setLoading(false);
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const parsed = magicSchema(t).safeParse({ email });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + next },
      });
      if (error) throw error;
      setMagicSent(true);
      toast.success(t("auth.toast.magicLinkSent"));
    } catch (err) {
      logAuthError(err);
      toast.error(t(`auth.errors.${authErrorKey(err)}`));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", next);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl.toString() },
      });
      if (error) throw error;
    } catch (err) {
      logAuthError(err);
      toast.error(t("auth.errors.googleSignIn"));
      setLoading(false);
    }
  }

  async function handleApple() {
    setLoading(true);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", next);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: { redirectTo: callbackUrl.toString(), scopes: "openid email name" },
      });
      if (error) throw error;
    } catch (err) {
      logAuthError(err);
      toast.error(t("auth.errors.appleSignIn"));
      setLoading(false);
    }
  }

  async function handleFacebook() {
    setLoading(true);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", next);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "facebook",
        options: { redirectTo: callbackUrl.toString(), scopes: "email public_profile" },
      });
      if (error) throw error;
    } catch (err) {
      logAuthError(err);
      toast.error(t("auth.errors.facebookSignIn"));
      setLoading(false);
    }
  }

  const isSignUp = mode === "sign-up";
  const isMagic = mode === "magic-link";

  return (
    <div
      className={`min-h-screen grid bg-background ${loginLayout === "split" ? "lg:grid-cols-2" : ""}`}
      style={brandStyle}
    >
      {loginLayout === "split" && (
        <div className="relative hidden lg:flex flex-col justify-between p-10 bg-gradient-hero text-primary-foreground overflow-hidden">
          {domainBrand?.login_background_url && (
            <img
              src={domainBrand.login_background_url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-[0.10] [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.45)_1px,transparent_0)] [background-size:24px_24px]"
          />
          <div className="absolute -right-32 top-20 w-96 h-96 rounded-full bg-accent/20 blur-3xl" />
          <div className="absolute -left-24 bottom-10 w-80 h-80 rounded-full bg-primary-glow/20 blur-3xl" />
          <Link to="/" className="relative flex items-center gap-2 w-fit">
            <img src={displayLogo} alt="" className="size-6" />
            <span className="font-bold text-xl">{displayName}</span>
          </Link>
          <div className="relative max-w-md">
            <h1 className="font-bold text-white text-3xl">
              {domainBrand?.login_headline || brand.tagline || t("auth.heroHeadline")}
            </h1>
            <p className="mt-3 text-hero-foreground-muted">
              {domainBrand?.login_subheadline || t("auth.heroDescription")}
            </p>
          </div>
          <p className="relative text-xs text-hero-foreground/90">
            © {new Date().getFullYear()} {displayName} · {APP_VERSION_LABEL}
          </p>
        </div>
      )}

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div
          className={`w-full max-w-sm ${loginLayout === "centered" ? "rounded-control border border-border bg-card p-6 shadow-lg lg:p-8" : ""}`}
        >
          <div className="lg:hidden mb-8 flex items-center gap-2">
            <img src={displayLogo} alt="" className="size-6" />
            <span className="font-bold text-xl">{displayName}</span>
          </div>

          <h2 className="font-display text-2xl font-semibold">
            {isSignUp
              ? t("auth.signUpTitle")
              : isMagic
                ? t("auth.magicLinkTitle")
                : t("auth.signInTitle")}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {domainBrand?.login_subheadline && !isSignUp && !isMagic
              ? domainBrand.login_subheadline
              : isSignUp
                ? t("auth.signUpDescription", { brand: displayName })
                : isMagic
                  ? t("auth.magicLinkDescription")
                  : t("auth.welcomeBack")}
          </p>

          <div className="mt-6 inline-flex rounded-control border border-border bg-surface p-1 text-xs">
            {modes.map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setMagicSent(false);
                  setSignUpSent(false);
                }}
                className={`px-3 h-7 rounded-control font-medium transition-colors ${
                  mode === m
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "sign-in"
                  ? t("auth.passwordTab")
                  : m === "magic-link"
                    ? t("auth.magicLinkTab")
                    : t("auth.signUpTab")}
              </button>
            ))}
          </div>

          {(authCfg.google || authCfg.apple || authCfg.facebook) && (
            <div
              className="mt-4 grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${[authCfg.google, authCfg.apple, authCfg.facebook].filter(Boolean).length}, minmax(0, 1fr))`,
              }}
            >
              {authCfg.google && (
                <button
                  onClick={handleGoogle}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 h-10 rounded-control border border-input bg-surface hover:bg-muted text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"
                    />
                  </svg>
                  Google
                </button>
              )}
              {authCfg.apple && (
                <button
                  onClick={handleApple}
                  disabled={loading}
                  aria-label={t("auth.signInWithApple")}
                  className="inline-flex items-center justify-center gap-2 h-10 rounded-control border border-input bg-surface hover:bg-muted text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-foreground" aria-hidden="true">
                    <path d="M16.365 1.43c0 1.14-.42 2.22-1.13 3.02-.76.86-2 1.53-3.02 1.45-.13-1.11.42-2.28 1.09-3.02.76-.86 2.05-1.5 3.06-1.45zM20.5 17.24c-.55 1.27-.82 1.84-1.54 2.96-1 1.57-2.4 3.52-4.15 3.54-1.56.02-1.96-1.02-4.07-1.01-2.11.02-2.55 1.03-4.11 1.01-1.75-.02-3.08-1.78-4.08-3.34C-.24 16.4-1.11 10.5 1.66 6.83c1.55-2.06 3.99-3.28 6.28-3.28 2.35 0 3.83 1.29 5.77 1.29 1.88 0 3.02-1.3 5.74-1.3 2.05 0 4.22 1.12 5.77 3.06-5.07 2.78-4.25 10.04 1.28 10.64z" />
                  </svg>
                  Apple
                </button>
              )}
              {authCfg.facebook && (
                <button
                  onClick={handleFacebook}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 h-10 rounded-control border border-input bg-surface hover:bg-muted text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                    <path
                      fill="#1877F2"
                      d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.51c-1.49 0-1.96.93-1.96 1.87V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"
                    />
                  </svg>
                  Facebook
                </button>
              )}
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" /> {t("auth.continueWithEmail")}{" "}
            <div className="h-px flex-1 bg-border" />
          </div>

          {isMagic ? (
            magicSent ? (
              <div className="rounded-control border border-border bg-surface p-4 text-sm">
                <p className="font-medium">{t("auth.magicLinkSent")}</p>
                <p className="text-muted-foreground mt-1">
                  {t("auth.magicLinkSentDescription", { email })}{" "}
                </p>
              </div>
            ) : (
              <form onSubmit={handleMagicLink} className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("auth.email")}
                  </label>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="email"
                    required
                    className="mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                >
                  {loading ? t("auth.sending") : t("auth.sendMagicLink")}
                </button>
              </form>
            )
          ) : signUpSent && isSignUp ? (
            <div
              role="status"
              className="rounded-control border border-border bg-surface p-4 text-sm"
            >
              <p className="font-medium">{t("auth.checkEmail")}</p>
              <p className="mt-1 text-muted-foreground">
                {t("auth.confirmationDescription", { email })}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode("sign-in");
                  setSignUpSent(false);
                }}
                className="mt-4 text-xs font-medium text-primary hover:underline"
              >
                {t("auth.alreadyConfirmed")}
              </button>
            </div>
          ) : (
            <form onSubmit={handleCredentials} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  {t("auth.email")}
                </label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  required
                  className="mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("auth.password")}
                  </label>
                  {!isSignUp && (
                    <Link
                      to="/forgot-password"
                      className="text-xs text-accent font-medium hover:underline"
                    >
                      {t("auth.forgotPassword")}
                    </Link>
                  )}
                </div>
                <div className="mt-1">
                  <PasswordInput
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    required
                    minLength={isSignUp ? minPassword : 8}
                    placeholder="••••••••"
                  />
                </div>
                {isSignUp && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("auth.minimumPassword", { count: minPassword })}
                  </p>
                )}
              </div>

              {isSignUp && (
                <div>
                  <label
                    htmlFor="confirm-signup-password"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {t("auth.confirmPassword")}
                  </label>
                  <div className="mt-1">
                    <PasswordInput
                      id="confirm-signup-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                      minLength={minPassword}
                      placeholder={t("auth.repeatPassword")}
                    />
                  </div>
                </div>
              )}

              {!isSignUp && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="remember-me"
                    checked={remember}
                    onCheckedChange={(v) => setRemember(v === true)}
                  />
                  <Label
                    htmlFor="remember-me"
                    className="text-xs font-normal text-muted-foreground select-none"
                  >
                    {t("auth.keepSignedIn")}
                  </Label>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                {loading
                  ? t("auth.pleaseWait")
                  : isSignUp
                    ? t("auth.createAccount")
                    : t("auth.signIn")}
              </button>
            </form>
          )}

          {DEMO_MODE_ENABLED && mode === "sign-in" && (
            <div className="mt-8 border-t border-border pt-6">
              <LazyDemoCredentials
                onAutofill={(demoEmail, demoPassword) => {
                  setEmail(demoEmail);
                  setPassword(demoPassword);
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
