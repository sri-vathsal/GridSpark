import { Crown, ShieldCheck, Sparkles } from "lucide-react";
import { NewYearMidnightBackdrop } from "@/components/cinema/NewYearMidnightBackdrop";
import { CinemaTiltCard } from "@/components/cinema/CinemaInteractiveCard";

export default function PremiumPage() {
  return (
    <div className="relative isolate min-h-[calc(100vh-65px)] overflow-hidden bg-[#06081a]">
      <NewYearMidnightBackdrop intensity="workspace" />

      <section className="relative z-10 mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <CinemaTiltCard
          glowTone="gold"
          className="cinema-beat-1 poly-midnight-arch mx-auto max-w-2xl px-7 pb-10 pt-12 text-center sm:px-10"
        >
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-amber-300/60 bg-amber-300/15 shadow-[0_0_32px_rgba(247,209,138,0.35)]">
            <Crown className="h-7 w-7 text-amber-200" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-200">
            Celebration Promise
          </p>
          <h1 className="font-display mt-2 text-3xl italic text-white sm:text-4xl">
            GridSpark Premium
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-slate-300">
            All seasonal experiences across Christmas 2026 and New Year Edition
            remain free for everyone. Optional cosmetic keepsakes and extended
            archive packs will be introduced later—with zero paid AI
            dependencies.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-black/35 px-4 py-1.5 text-amber-100">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
              <span>Full 2026 &amp; 2027 Access Free</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-black/35 px-4 py-1.5 text-emerald-100">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span>Zero Paid AI Dependencies</span>
            </span>
          </div>
        </CinemaTiltCard>
      </section>
    </div>
  );
}
