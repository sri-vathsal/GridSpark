"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowRight, Loader2, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import {
  buildDashboardDestination,
  sanitizeInternalRedirect,
} from "@/lib/http";
import {
  buildAuthCallbackUrl,
  formatGoogleOAuthStartError,
  getFriendlyAuthErrorMessage,
} from "@/lib/auth-helpers";
import { CinemaMagnetic } from "@/components/cinema/PolymorphicPrimitives";

const NewYearMidnightBackdrop = dynamic(
  () =>
    import("@/components/cinema/NewYearMidnightBackdrop").then(
      (m) => m.NewYearMidnightBackdrop
    ),
  { ssr: false }
);

function GoogleGLogo({ className = "h-5 w-5 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isConfigured } = getSupabasePublicEnv();

  const editionParam = searchParams.get("edition");
  const featureParam = searchParams.get("feature");
  const rawNext = searchParams.get("next");
  const callbackError = searchParams.get("error");

  const defaultDestination = buildDashboardDestination(
    editionParam,
    featureParam
  );
  const nextDestination = sanitizeInternalRedirect(
    rawNext,
    defaultDestination
  );

  const [email, setEmail] = useState("");
  const [checkingSession, setCheckingSession] = useState(isConfigured);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    getFriendlyAuthErrorMessage(callbackError)
  );
  const [submitting, setSubmitting] = useState(false);
  const [oauthSubmitting, setOauthSubmitting] = useState(false);

  const isBusy = submitting || oauthSubmitting;

  useEffect(() => {
    setErrorMessage(getFriendlyAuthErrorMessage(callbackError));
  }, [callbackError]);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setOauthSubmitting(false);
        setSubmitting(false);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    let mounted = true;

    import("@/lib/supabase/client")
      .then(({ createSupabaseBrowserClient }) =>
        createSupabaseBrowserClient().auth.getUser()
      )
      .then(({ data, error }) => {
        if (!mounted) {
          return;
        }
        if (!error && data.user) {
          router.replace(nextDestination);
          router.refresh();
        } else {
          setCheckingSession(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setCheckingSession(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [isConfigured, nextDestination, router]);

  const handleGoogleSignIn = async () => {
    if (isBusy) {
      return;
    }

    setStatusMessage(null);
    setErrorMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        "Supabase credentials are not configured in .env.local yet."
      );
      return;
    }

    setOauthSubmitting(true);
    try {
      const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
      const supabase = createSupabaseBrowserClient();
      const redirectTo = buildAuthCallbackUrl(
        window.location.origin,
        nextDestination,
        editionParam
      );

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: {
            prompt: "select_account",
            access_type: "online",
          },
        },
      });

      if (error) {
        setErrorMessage(formatGoogleOAuthStartError(error.message));
        setOauthSubmitting(false);
        return;
      }

      if (data?.url) {
        window.location.assign(data.url);
      } else {
        setErrorMessage(
          "Could not obtain a Google sign-in URL. Please try again."
        );
        setOauthSubmitting(false);
      }
    } catch {
      setErrorMessage(
        "Unable to connect to Google sign-in right now. Please try again."
      );
      setOauthSubmitting(false);
    }
  };

  const handleMagicLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) {
      return;
    }

    setStatusMessage(null);
    setErrorMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        "Supabase credentials are not configured in .env.local yet."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
      const supabase = createSupabaseBrowserClient();
      const redirectTo = buildAuthCallbackUrl(
        window.location.origin,
        nextDestination,
        editionParam
      );

      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(
          "Check your inbox for your GridSpark sign-in link."
        );
      }
    } catch {
      setErrorMessage("Unable to start sign-in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative isolate min-h-[calc(100vh-65px)] overflow-hidden bg-[#07091b]">
      <NewYearMidnightBackdrop intensity="workspace" />

      <section className="relative z-10 mx-auto max-w-lg px-4 py-12 sm:px-6 sm:py-16">
        <div className="cinema-beat-1 poly-midnight-arch px-6 pb-9 pt-11 text-center sm:px-9">
          <div className="poly-hex-badge mx-auto flex h-14 w-14 items-center justify-center border border-amber-300/45 bg-gradient-to-br from-violet-400/30 to-amber-300/20 shadow-[0_0_24px_rgba(247,209,138,0.28)]">
            <Sparkles className="h-5 w-5 text-amber-200" aria-hidden="true" />
          </div>

          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-200/90">
            GridSpark · Member Access
          </p>
          <h1 className="font-display mt-2 text-3xl italic text-white sm:text-4xl">
            Login or Create My Page
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            One shared GridSpark account unlocks both Christmas Edition and New
            Year Edition.
          </p>
          {nextDestination.includes("try_yours=1") ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/10 px-3.5 py-1 text-xs font-medium text-amber-100">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
              <span>
                Sign in to create your own independent{" "}
                {editionParam === "christmas" ? "Christmas 2026" : "New Year 2027"}{" "}
                workspace
              </span>
            </p>
          ) : null}

          {!isConfigured ? (
            <div className="mt-6 rounded-2xl border border-amber-300/30 bg-amber-500/10 p-4 text-left text-xs leading-relaxed text-amber-100">
              Authentication requires configuring{" "}
              <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
              <code>.env.local</code>.
            </div>
          ) : null}

          {checkingSession ? (
            <div className="mt-8 flex items-center justify-center gap-2 py-4 text-xs text-[#a78bfa]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Checking your session...</span>
            </div>
          ) : (
            <div className="mt-7 space-y-6">
              {/* Primary Google / Gmail OAuth Button */}
              <div className="space-y-2">
                <CinemaMagnetic className="w-full" strength={4}>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isBusy || !isConfigured}
                    aria-label="Continue with Google"
                    aria-busy={oauthSubmitting}
                    className="poly-btn-3d inline-flex w-full items-center justify-center gap-3 rounded-full border border-amber-200/60 bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-[0_12px_30px_-10px_rgba(247,209,138,0.45)] transition hover:bg-[#fffbf2] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {oauthSubmitting ? (
                      <>
                        <Loader2
                          className="h-5 w-5 animate-spin text-slate-700"
                          aria-hidden="true"
                        />
                        <span>Opening Google account selector...</span>
                      </>
                    ) : (
                      <>
                        <GoogleGLogo />
                        <span>Continue with Google</span>
                      </>
                    )}
                  </button>
                </CinemaMagnetic>
                <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-slate-300/85">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-emerald-300"
                    aria-hidden="true"
                  />
                  <span>
                    Sign in or create your page instantly with your Gmail account
                  </span>
                </p>
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-left text-xs leading-relaxed text-rose-200"
                >
                  {errorMessage}
                </div>
              ) : null}
              {statusMessage ? (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-left text-xs leading-relaxed text-emerald-200"
                >
                  {statusMessage}
                </div>
              ) : null}

              {/* Subtle Divider */}
              <div className="flex items-center gap-3" aria-hidden="true">
                <span className="h-[1px] flex-1 bg-white/15" />
                <span className="text-[11px] font-medium uppercase tracking-widest text-slate-400">
                  or continue with email
                </span>
                <span className="h-[1px] flex-1 bg-white/15" />
              </div>

              {/* Preserved Email Magic Link Flow */}
              <form
                onSubmit={handleMagicLink}
                className="space-y-4 text-left"
              >
                <div>
                  <label
                    htmlFor="email"
                    className="block text-xs font-medium uppercase tracking-wider text-[#a78bfa]"
                  >
                    Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="email"
                      type="email"
                      required
                      disabled={isBusy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="poly-input w-full rounded-full py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-400 disabled:opacity-60"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy || !isConfigured}
                  aria-busy={submitting}
                  className="newyear-hero-cta poly-btn-3d inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Sending link...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Sign-In Link</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          <div className="mt-7">
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-full border border-white/15 px-5 py-2 text-xs font-medium text-slate-200 hover:bg-white/5"
            >
              Back Home
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="relative isolate min-h-[calc(100vh-65px)] overflow-hidden bg-[#07091b]">
          <section className="mx-auto max-w-lg px-4 py-14 sm:px-6">
            <div className="poly-midnight-arch px-7 py-10 text-center text-sm text-slate-300">
              Loading sign-in...
            </div>
          </section>
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
