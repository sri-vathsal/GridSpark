import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { NewYearMidnightBackdrop } from "@/components/cinema/NewYearMidnightBackdrop";
import { CinemaTiltCard } from "@/components/cinema/CinemaInteractiveCard";
import { CinemaMagnetic, PolyChamferCard } from "@/components/cinema/PolymorphicPrimitives";
import { ReplayTutorialButton } from "@/components/onboarding/ReplayTutorialButton";

const STEPS = [
  {
    num: "01",
    icon: UserCheck,
    title: "Create Once, Celebrate Both Seasons",
    body: "Sign in once with your GridSpark account to unlock both Christmas Edition and New Year Edition spaces under one profile.",
  },
  {
    num: "02",
    icon: Sparkles,
    title: "Share One Link With Friends",
    body: "Send your personal link to close friends and family. Anyone eligible can leave notes, decorations, awards, or bingo picks without creating an account.",
  },
  {
    num: "03",
    icon: ShieldCheck,
    title: "Private by Default",
    body: "Only you can view your responses and unbox your Christmas memories or watch your Midnight Premiere reveal.",
  },
] as const;

export default function HowItWorksPage() {
  return (
    <div className="relative isolate min-h-[calc(100vh-65px)] overflow-hidden bg-[#07091b]">
      <NewYearMidnightBackdrop intensity="workspace" />

      <section className="relative z-10 mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="cinema-beat-1 inline-flex items-center gap-2 rounded-full border border-amber-200/35 bg-[#0e1133]/80 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-100">
            <span>Three-Step Flow</span>
          </div>
          <h1 className="cinema-title-reveal font-display mt-4 text-4xl italic text-white sm:text-5xl">
            How GridSpark Works
          </h1>
          <p className="cinema-beat-2 mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
            Made for friend circles everywhere—simple for guests, private for
            you.
          </p>
        </div>

        <div className="relative mt-14 grid items-start gap-7 md:grid-cols-12 md:gap-6">
          <div className="md:col-span-4">
            <CinemaTiltCard
              glowTone="violet"
              className="cinema-beat-1 poly-midnight-capsule poly-float-slow p-7 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="poly-hex-badge inline-flex h-11 w-11 items-center justify-center bg-gradient-to-br from-violet-400/30 to-amber-300/25 font-display text-lg font-bold text-amber-200">
                  {STEPS[0].num}
                </span>
                <UserCheck className="h-5 w-5 text-[#a78bfa]" aria-hidden="true" />
              </div>
              <h2 className="font-display mt-5 text-2xl italic text-white">
                {STEPS[0].title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                {STEPS[0].body}
              </p>
            </CinemaTiltCard>
          </div>

          <div className="md:col-span-4 md:mt-10">
            <CinemaTiltCard
              glowTone="gold"
              className="cinema-beat-2 poly-midnight-arch poly-float-alt px-7 pb-8 pt-10 text-center"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/55 bg-amber-300/15 shadow-[0_0_24px_rgba(247,209,138,0.28)]">
                <Sparkles className="h-6 w-6 text-amber-200" aria-hidden="true" />
              </div>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-200">
                Step {STEPS[1].num}
              </p>
              <h2 className="font-display mt-2 text-2xl italic text-white">
                {STEPS[1].title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                {STEPS[1].body}
              </p>
            </CinemaTiltCard>
          </div>

          <div className="md:col-span-4 md:mt-4">
            <CinemaTiltCard glowTone="emerald" className="cinema-beat-3 rounded-[28px]">
              <PolyChamferCard innerClassName="p-7 text-left">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-emerald-300/45 bg-emerald-400/15 font-display text-base font-bold text-emerald-200">
                    {STEPS[2].num}
                  </span>
                  <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                </div>
                <h2 className="font-display mt-5 text-2xl italic text-white">
                  {STEPS[2].title}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                  {STEPS[2].body}
                </p>
              </PolyChamferCard>
            </CinemaTiltCard>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-center gap-3 text-center">
          <CinemaMagnetic>
            <Link
              href="/auth/login"
              className="newyear-hero-cta poly-btn-3d inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold text-white"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </CinemaMagnetic>
          <ReplayTutorialButton />
        </div>
      </section>
    </div>
  );
}
