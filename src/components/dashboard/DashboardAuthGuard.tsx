import Link from "next/link";
import { Lock } from "lucide-react";

export function DashboardAuthGuard({
  title = "Sign in to Manage Your Page",
  nextPath = "/dashboard",
}: {
  title?: string;
  nextPath?: string;
}) {
  return (
    <section className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <div className="newyear-card rounded-3xl p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/40 bg-violet-500/20">
          <Lock className="h-5 w-5 text-[#a78bfa]" aria-hidden="true" />
        </div>
        <h1 className="font-display mt-4 text-3xl italic text-white">
          {title}
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          Creating personal spaces and viewing private responses requires an
          authenticated GridSpark account.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={
              nextPath && nextPath !== "/dashboard"
                ? `/auth/login?next=${encodeURIComponent(nextPath)}`
                : "/auth/login"
            }
            className="newyear-hero-cta rounded-full px-6 py-2.5 text-sm font-semibold text-white"
          >
            Login / Create My Page
          </Link>
          <Link
            href="/christmas"
            className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-slate-200 hover:bg-white/5"
          >
            Explore Christmas Edition
          </Link>
          <Link
            href="/new-year"
            className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-slate-200 hover:bg-white/5"
          >
            Explore New Year Edition
          </Link>
        </div>
      </div>
    </section>
  );
}
