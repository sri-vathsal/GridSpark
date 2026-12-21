import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy — Dear 2027 / GridSpark",
  description:
    "How Dear 2027 / GridSpark handles account information, private workspaces, media uploads, and shared links.",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 text-slate-200 sm:px-6 sm:py-16">
      <div className="rounded-3xl border border-amber-200/25 bg-[#0e1030]/85 p-7 shadow-2xl backdrop-blur-xl sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-emerald-400/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Privacy First</span>
        </div>

        <h1 className="font-display mt-4 text-3xl italic text-white sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 text-xs text-slate-400">
          Effective date: December 22, 2026
        </p>

        <div className="mt-7 space-y-6 text-sm leading-relaxed text-slate-200/90">
          <section>
            <h2 className="font-semibold text-amber-200">1. What We Collect</h2>
            <p className="mt-1.5">
              When you sign in with Google or email, GridSpark stores basic
              account details (email address, display name, username, and profile
              metadata) solely to run your personal and friendship workspaces.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">
              2. Private Workspaces &amp; Media
            </h2>
            <p className="mt-1.5">
              Notes, quiz responses, bingo boards, resolutions, uploaded photos,
              and Midnight Premiere videos are stored privately with Row Level
              Security and private storage buckets accessible only via
              authenticated sessions or short-lived signed URLs. Shared links
              use unguessable codes and are marked <code>noindex</code> so search
              engines do not index them.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">
              3. Cookies &amp; Local Preferences
            </h2>
            <p className="mt-1.5">
              We use essential session cookies for authentication and local
              browser storage solely for interface preferences such as tutorial
              completion. We do not sell your personal information or run
              third-party advertising trackers.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">4. Deletion &amp; Control</h2>
            <p className="mt-1.5">
              You can delete workspaces, uploaded photos, videos, and messages
              directly inside the app. Deleting a workspace automatically removes
              its associated private media files.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">5. Contact</h2>
            <p className="mt-1.5">
              For privacy questions or data removal requests, email{" "}
              <a
                href="mailto:srivathsal17@gmail.com"
                className="text-amber-200 underline underline-offset-2 hover:text-white"
              >
                srivathsal17@gmail.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-8 border-t border-white/10 pt-5">
          <Link
            href="/"
            className="text-xs font-medium text-amber-200 hover:text-white"
          >
            ← Back to Dear 2027
          </Link>
        </div>
      </div>
    </div>
  );
}
