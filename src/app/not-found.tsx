import Link from "next/link";
import { Home, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
      <div className="w-full max-w-lg rounded-[28px] border border-[#fde68a]/30 bg-[#0e1030]/90 p-8 shadow-2xl backdrop-blur-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#fde68a]">
          404 · Page Not Found
        </p>
        <h1 className="font-display mt-3 text-4xl italic text-white">
          This celebration link wandered off
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#d8d4f2]">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#fde68a] to-[#d9ae55] px-5 py-2.5 text-sm font-semibold text-[#07091b] transition hover:brightness-105"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Go Home</span>
          </Link>
          <Link
            href="/new-year"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            <Sparkles className="h-4 w-4 text-[#c4b5fd]" aria-hidden="true" />
            <span>New Year 2027</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
