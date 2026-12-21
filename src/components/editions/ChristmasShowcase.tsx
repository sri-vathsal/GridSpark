import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Snowflake, TreePine } from "lucide-react";
import { CHRISTMAS_FEATURES } from "@/lib/editions";
import { ChristmasCardArtwork } from "@/components/editions/ChristmasCardArtwork";
import { ChristmasFantasyBackdrop } from "@/components/cinema/ChristmasFantasyBackdrop";
import { CinemaTiltCard } from "@/components/cinema/CinemaInteractiveCard";

function RibbonBowDivider() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto mt-3.5 flex max-w-md items-center justify-center gap-2.5"
    >
      <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#e6bc73]/85 to-[#fbe3a4]" />
      <svg
        viewBox="0 0 44 22"
        className="h-5 w-11 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
      >
        <path
          d="M22 11C16 3 6 4 9 11c2 4 9 3 13 0zm0 0c6-8 16-7 13 0-2 4-9 3-13 0z"
          fill="#E8BD70"
          stroke="#FFF1CC"
          strokeWidth="1"
        />
        <path d="M20 12l-6 9 4-1 4-7zm4 0l6 9-4-1-4-7z" fill="#D4A24E" />
        <circle
          cx="22"
          cy="11"
          r="2.8"
          fill="#FCE5AD"
          stroke="#A17226"
          strokeWidth="0.8"
        />
      </svg>
      <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#e6bc73]/85 to-[#fbe3a4]" />
    </div>
  );
}

/**
 * Recreates Reference 1 (Chritmas UI.jpeg) layout:
 * - Full-bleed Christmas village hero image (snowy cottage, tree, gifts, snowman)
 * - Burgundy-crimson night mood + gentle falling snow overlay
 * - Centered "CHRISTMAS EDITION" badge, "The Christmas Social Club" italic heading,
 *   subtitle, and champagne-gold ribbon-bow divider
 * - Horizontal row of alternating burgundy-red and dark-green gold-bordered cards
 *   showcasing ALL 4 active Christmas features (no retired Friendship Tree or Secret Santa)
 */
export function ChristmasShowcase() {
  return (
    <div className="relative isolate flex min-h-[calc(100vh-64px)] flex-col overflow-hidden bg-[#3a0610] lg:min-h-[calc(100vh-78px)]">
      {/* Full-bleed original Christmas Village hero scenery */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <Image
          src="/images/christmas-hero.webp"
          alt=""
          fill
          sizes="100vw"
          priority
          className="object-cover object-top"
        />
        {/* Warm burgundy-crimson night vignette for authentic Reference 1 mood & legibility */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(66,7,17,0.42)_0%,rgba(88,13,26,0.28)_34%,rgba(58,6,16,0.78)_68%,rgba(42,5,12,0.94)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(252,230,176,0.1)_0%,transparent_58%)]" />
      </div>

      {/* Gentle animated snowfall particle canvas above scenery */}
      <ChristmasFantasyBackdrop intensity="card" />

      {/* Hero Section */}
      <section className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-8 pt-10 text-center sm:px-6 sm:pt-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#e6bc73]/75 bg-[#4a0814]/85 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#fff6e5] shadow-[0_0_24px_rgba(241,182,102,0.34)] sm:text-xs">
          <TreePine className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>Christmas Edition</span>
        </div>

        <h1 className="font-display mx-auto mt-4 text-4xl font-semibold italic tracking-tight text-[#fbe7bc] drop-shadow-[0_6px_24px_rgba(28,3,8,0.92)] sm:text-5xl lg:text-[58px] lg:leading-[1.1]">
          The Christmas Social Club
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-sm font-normal text-[#fff8ee] drop-shadow-[0_2px_12px_rgba(28,3,8,0.85)] sm:text-lg">
          Secrets, surprises and unforgettable friendships.
        </p>

        <RibbonBowDivider />
      </section>

      {/* Horizontal Row of Alternating Burgundy-Red & Dark-Green Gold-Bordered Feature Cards */}
      <section
        id="christmas-features"
        aria-label="Christmas 2026 Features"
        className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-20 pt-2 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CHRISTMAS_FEATURES.map((feature, idx) => {
            const isGreen = idx % 2 === 1;
            const cardClass = isGreen
              ? "christmas-card-green"
              : "christmas-card-burgundy";
            const glowTone = isGreen ? "emerald" : "gold";

            return (
              <CinemaTiltCard
                key={feature.key}
                glowTone={glowTone}
                className={`${cardClass} group flex h-full flex-col items-center overflow-hidden rounded-2xl px-5 pb-6 pt-6 text-center transition-all duration-300`}
              >
                {/* Delicate corner snowflake accents */}
                <Snowflake
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#fbe3a4]/20"
                />
                <Snowflake
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-[#fbe3a4]/20"
                />

                {/* Large illustrated feature artwork */}
                <div className="relative z-10 flex h-32 items-center justify-center transition-transform duration-300 group-hover:scale-105">
                  <ChristmasCardArtwork featureKey={feature.key} />
                </div>

                {/* Italic serif title */}
                <h2 className="font-display relative z-10 mt-3 text-2xl font-semibold italic leading-snug text-[#fff8ee] drop-shadow">
                  {feature.title}
                </h2>

                {/* Concise 2-line description */}
                <p className="relative z-10 mt-2 flex-1 text-xs leading-relaxed text-[#f3e7e6]/90 sm:text-[13px]">
                  {feature.description}
                </p>

                {/* Bottom champagne-gold pill CTA */}
                <Link
                  href={`/dashboard/christmas?feature=${feature.key}`}
                  className="christmas-gold-cta relative z-10 mt-5 inline-flex w-full max-w-[200px] items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d594]"
                >
                  <span>{feature.ctaLabel}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </CinemaTiltCard>
            );
          })}
        </div>
      </section>

      {/* Warm snowy foreground snowdrift contour beneath the feature cards */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-0">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-16 w-full sm:h-24"
        >
          <path
            d="M0,62 C260,12 510,98 790,48 C1040,12 1260,82 1440,42 L1440,120 L0,120 Z"
            fill="rgba(245, 235, 226, 0.28)"
          />
          <path
            d="M0,84 C320,38 610,108 940,62 C1170,28 1320,76 1440,58 L1440,120 L0,120 Z"
            fill="rgba(250, 244, 238, 0.42)"
          />
        </svg>
      </div>
    </div>
  );
}
