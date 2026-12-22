import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clapperboard,
  ClipboardCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { NEW_YEAR_FEATURES } from "@/lib/editions";
import { NewYearCardArtwork } from "@/components/editions/NewYearCardArtwork";
import { CinemaTiltCard } from "@/components/cinema/CinemaInteractiveCard";
import { NewYearMidnightBackdrop } from "@/components/cinema/NewYearMidnightBackdrop";
import type { NewYearFeatureKey } from "@/types/domain";

function FeatureHeaderIcon({ featureKey }: { featureKey: NewYearFeatureKey }) {
  const iconClass = "h-6 w-6 text-violet-200";
  switch (featureKey) {
    case "bestie_check":
      return <Users className={iconClass} aria-hidden="true" />;
    case "wrapped_2026":
      return null;
    case "prediction_bingo":
      return <Target className={iconClass} aria-hidden="true" />;
    case "resolution_2027":
      return <ClipboardCheck className={iconClass} aria-hidden="true" />;
    case "midnight_premiere":
      return <Clapperboard className={iconClass} aria-hidden="true" />;
  }
}

/**
 * Recreates Reference 2 (New year UI.jpeg) layout:
 * - Full-bleed fireworks, city skyline, glowing 2027 reflection & friends silhouette hero
 * - Centered "NEW YEAR EDITION" glowing pill, "The 2027 Social Universe" heading,
 *   subtitle, and glowing violet-indigo-blue primary CTA
 * - Horizontal 5-column row of tall glowing midnight-blue/violet feature cards
 *   with top outline icon, italic serif title, artwork centerpiece, and lavender pill CTA
 */
export function NewYearShowcase() {
  return (
    <div className="relative isolate flex min-h-[calc(100vh-64px)] flex-col overflow-hidden bg-[#07091b]">
      {/* Full-bleed original New Year fireworks + skyline hero scenery */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <Image
          src="/images/new-year-hero.webp"
          alt=""
          fill
          sizes="100vw"
          priority
          className="object-cover object-top"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,9,27,0.34)_0%,rgba(14,16,48,0.22)_34%,rgba(7,9,27,0.82)_66%,rgba(7,9,27,0.96)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.14)_0%,transparent_58%)]" />
      </div>

      {/* Live lightweight Canvas fireworks, twinkling stars, gold/silver confetti & 3D parallax skyline */}
      <NewYearMidnightBackdrop intensity="showcase" />

      {/* Hero Section */}
      <section className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-8 pt-10 text-center sm:px-6 sm:pt-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-300/60 bg-[#0e1133]/80 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ede9fe] shadow-[0_0_24px_rgba(139,92,246,0.48)] sm:text-xs">
          <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
          <span>New Year Edition</span>
        </div>

        <h1 className="font-display mx-auto mt-5 text-4xl font-normal tracking-tight text-white drop-shadow-[0_6px_26px_rgba(0,0,0,0.85)] sm:text-5xl lg:text-6xl">
          The <span className="font-bold italic text-white">2027</span>{" "}
          <span className="italic">Social Universe</span>
        </h1>

        <div
          aria-hidden="true"
          className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2"
        >
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-violet-200/80 to-sky-300/80" />
          <Sparkles className="h-3 w-3 text-violet-300" />
          <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-violet-200/80 to-sky-300/80" />
        </div>

        <p className="mx-auto mt-3.5 max-w-xl text-sm font-normal text-[#d8d4f2] drop-shadow sm:text-lg">
          Your story, told by your favourite people.
        </p>

        <div className="mt-7">
          <a
            href="#new-year-features"
            className="newyear-hero-cta inline-flex items-center gap-2 rounded-full px-8 py-3 text-sm font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300 sm:text-base"
          >
            <span>Explore New Year Features</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Horizontal 4-Column Row of Glowing Midnight-Blue & Violet Feature Cards */}
      <section
        id="new-year-features"
        aria-label="New Year 2027 Features"
        className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-16 pt-4 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {NEW_YEAR_FEATURES.map((feature) => (
            <CinemaTiltCard
              key={feature.key}
              glowTone={feature.key === "midnight_premiere" ? "gold" : "violet"}
              className="newyear-card group flex h-full flex-col items-center rounded-3xl px-6 pb-7 pt-7 text-center shadow-[0_14px_34px_rgba(6,8,28,0.6)] transition-all duration-300 active:scale-[0.985] sm:rounded-2xl sm:px-4 sm:pb-5 sm:pt-6 sm:shadow-none"
            >
              {/* Top outline icon */}
              <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-300/25 bg-white/[0.06] sm:h-10 sm:w-10 sm:rounded-xl sm:border-transparent sm:bg-white/[0.04]">
                <FeatureHeaderIcon featureKey={feature.key} />
              </div>

              {/* Italic serif title */}
              <h2 className="font-display relative z-10 mt-3 text-2xl font-semibold italic leading-snug text-white drop-shadow sm:mt-2.5 sm:text-xl">
                {feature.title}
              </h2>

              {/* Concise 2-line description */}
              <p className="relative z-10 mt-2 text-sm leading-relaxed text-[#d8d4f2]/95 sm:text-xs sm:text-[#d8d4f2]/90">
                {feature.description}
              </p>

              {/* Centered illustrated centerpiece */}
              <div className="relative z-10 my-5 flex flex-1 items-center justify-center transition-transform duration-300 group-hover:scale-105 sm:my-4">
                <NewYearCardArtwork featureKey={feature.key} />
              </div>

              {/* Bottom light-lavender pill CTA */}
              <Link
                href={`/dashboard/new-year?feature=${feature.key}`}
                className="newyear-card-cta relative z-10 inline-flex min-h-[46px] w-full max-w-[240px] items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 sm:min-h-0 sm:max-w-none sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs"
              >
                <span>{feature.ctaLabel}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-3.5 sm:w-3.5"
                  aria-hidden="true"
                />
              </Link>
            </CinemaTiltCard>
          ))}
        </div>
      </section>
    </div>
  );
}
