import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service — Dear 2027 / GridSpark",
  description:
    "Terms of service for using Dear 2027 / GridSpark seasonal social workspaces.",
};

export default function TermsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 text-slate-200 sm:px-6 sm:py-16">
      <div className="rounded-3xl border border-amber-200/25 bg-[#0e1030]/85 p-7 shadow-2xl backdrop-blur-xl sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/35 bg-amber-300/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-100">
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Terms</span>
        </div>

        <h1 className="font-display mt-4 text-3xl italic text-white sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-2 text-xs text-slate-400">
          Effective date: December 22, 2026
        </p>

        <div className="mt-7 space-y-6 text-sm leading-relaxed text-slate-200/90">
          <section>
            <h2 className="font-semibold text-amber-200">1. Acceptable Use</h2>
            <p className="mt-1.5">
              Dear 2027 / GridSpark is built for respectful seasonal memories,
              wishes, and friendship activities. Do not upload harmful, illegal,
              harassing, or infringing content, or attempt to bypass access
              controls or rate limits.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">2. Your Content</h2>
            <p className="mt-1.5">
              You retain ownership of the text, photos, and videos you upload.
              You grant GridSpark permission solely to store and display that
              content to you and the friends you choose to share it with.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">3. Service Availability</h2>
            <p className="mt-1.5">
              The service is provided as-is on a best-effort basis. We may update
              features or remove content that violates these terms.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-amber-200">4. Contact</h2>
            <p className="mt-1.5">
              Questions about these terms can be sent to{" "}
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
