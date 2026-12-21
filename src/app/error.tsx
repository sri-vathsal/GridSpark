"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("[AppError]", error);
    }
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
      <div className="w-full max-w-lg rounded-[28px] border border-[#fde68a]/30 bg-[#0e1030]/90 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-[#fde68a]/40 bg-[#fde68a]/10 text-[#fde68a]">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl italic text-white">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#d8d4f2]">
          We hit an unexpected snag while loading this page. Your saved memories
          and workspaces are safe.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] text-[#b4afd6]">
            Reference: {error.digest}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#fde68a] to-[#d9ae55] px-5 py-2.5 text-sm font-semibold text-[#07091b] transition hover:brightness-105"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
