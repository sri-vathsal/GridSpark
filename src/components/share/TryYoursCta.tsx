"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Snowflake, Sparkles, Wand2 } from "lucide-react";
import { buildTryYoursActionHref } from "@/lib/try-yours";
import type { SeasonalEdition } from "@/types/domain";

export function TryYoursCta({
  edition,
  shareCode,
  isAuthenticated,
  ownerName,
}: {
  edition: SeasonalEdition;
  shareCode: string;
  isAuthenticated: boolean;
  ownerName: string;
}) {
  const isChristmas = edition === "christmas";
  const href = buildTryYoursActionHref(edition, shareCode, isAuthenticated);

  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const [showFloating, setShowFloating] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const node = heroAnchorRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowFloating(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0.05 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const btnThemeClass = isChristmas
    ? "try-yours-btn-christmas border-[#fde6b0]/80 text-[#fffaf0]"
    : "try-yours-btn-newyear border-amber-200/75 text-white";

  const bannerFrameClass = isChristmas
    ? "border-[#e6bc73]/45 bg-[linear-gradient(135deg,rgba(98,12,28,0.62)_0%,rgba(12,56,38,0.65)_100%)]"
    : "border-violet-300/40 bg-[linear-gradient(135deg,rgba(49,28,108,0.58)_0%,rgba(15,23,66,0.68)_100%)]";

  const subtitle = isChristmas
    ? `Enjoying ${ownerName}'s Christmas space? Create your own festive experience in seconds.`
    : `Inspired by ${ownerName}'s New Year space? Launch your own 2027 experience in seconds.`;

  return (
    <>
      {/* Prominent Top Hero CTA (immediately visible above the fold) */}
      <div
        ref={heroAnchorRef}
        data-testid="try-yours-hero-banner"
        className={`relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 ${bannerFrameClass}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 sm:items-center">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border sm:mt-0 ${
                isChristmas
                  ? "border-[#f5d594]/50 bg-[#f5d594]/15 text-[#fce6b0]"
                  : "border-amber-200/45 bg-violet-400/20 text-amber-200"
              }`}
            >
              {isChristmas ? (
                <Snowflake className="h-4 w-4 try-yours-sparkle" />
              ) : (
                <Wand2 className="h-4 w-4 try-yours-sparkle" />
              )}
            </span>
            <div>
              <p className="text-xs font-semibold text-white sm:text-sm">
                Make your own {isChristmas ? "Christmas 2026" : "New Year 2027"} GridSpark
              </p>
              <p className="text-[11px] leading-snug text-slate-200/85 sm:text-xs">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="relative inline-flex shrink-0 items-center justify-center sm:justify-end">
            <Sparkles
              aria-hidden="true"
              className={`try-yours-sparkle pointer-events-none absolute -left-2.5 -top-2 h-4 w-4 ${
                isChristmas ? "text-[#fde68a]" : "text-amber-200"
              }`}
            />
            <Sparkles
              aria-hidden="true"
              style={{ animationDelay: "0.9s" }}
              className={`try-yours-sparkle pointer-events-none absolute -bottom-1.5 -right-2 h-3.5 w-3.5 ${
                isChristmas ? "text-[#fce6b0]" : "text-cyan-200"
              }`}
            />
            <Link
              href={href}
              data-testid="try-yours-primary-cta"
              className={`group inline-flex w-full items-center justify-center gap-2 rounded-full border px-6 py-3 text-sm font-extrabold tracking-wide transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 sm:w-auto sm:px-7 ${btnThemeClass}`}
            >
              <Sparkles
                className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:rotate-12"
                aria-hidden="true"
              />
              <span>Try Yours</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {/* Tasteful Sticky / Floating CTA while scrolling (portaled to body so ancestor transforms never trap position:fixed) */}
      {mounted
        ? createPortal(
            <div
              aria-hidden={!showFloating}
              className={`pointer-events-none fixed bottom-4 inset-x-4 z-40 flex justify-center transition-all duration-300 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end ${
                showFloating
                  ? "translate-y-0 opacity-100"
                  : "translate-y-4 opacity-0"
              }`}
            >
              <Link
                href={href}
                tabIndex={showFloating ? 0 : -1}
                data-testid="try-yours-floating-cta"
                className={`pointer-events-auto group inline-flex items-center justify-center gap-2 rounded-full border px-6 py-3 text-sm font-extrabold tracking-wide backdrop-blur-md transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 ${btnThemeClass}`}
              >
                {isChristmas ? (
                  <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>Try Yours</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
