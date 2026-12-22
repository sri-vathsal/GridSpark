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

  const primaryBtnWrapRef = useRef<HTMLDivElement | null>(null);
  const [showFloating, setShowFloating] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const updateFloatingVisibility = () => {
      const node = primaryBtnWrapRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      // Show floating CTA as soon as the primary Try Yours button scrolls behind/above the top bar
      setShowFloating(rect.bottom < 72);
    };

    updateFloatingVisibility();
    window.addEventListener("scroll", updateFloatingVisibility, { passive: true });
    window.addEventListener("resize", updateFloatingVisibility, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (primaryBtnWrapRef.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(updateFloatingVisibility, {
        threshold: [0, 0.25, 1],
      });
      observer.observe(primaryBtnWrapRef.current);
    }

    return () => {
      window.removeEventListener("scroll", updateFloatingVisibility);
      window.removeEventListener("resize", updateFloatingVisibility);
      observer?.disconnect();
    };
  }, []);

  const btnThemeClass = isChristmas
    ? "try-yours-btn-christmas border-[#fde68a]/85 text-white"
    : "try-yours-btn-newyear border-amber-200/80 text-white";

  const bannerFrameClass = isChristmas
    ? "border-[#e6bc73]/45 bg-[linear-gradient(135deg,rgba(98,12,28,0.62)_0%,rgba(12,56,38,0.65)_100%)]"
    : "border-violet-300/40 bg-[linear-gradient(135deg,rgba(49,28,108,0.58)_0%,rgba(15,23,66,0.68)_100%)]";

  const subtitle = isChristmas
    ? `Enjoying ${ownerName}'s Christmas space? Create yours in seconds.`
    : `Inspired by ${ownerName}'s New Year space? Create yours in seconds.`;

  return (
    <>
      {/* Prominent Top Hero CTA (compact on mobile so button stays above the fold) */}
      <div
        data-testid="try-yours-hero-banner"
        className={`relative overflow-hidden rounded-2xl border px-3.5 py-2.5 sm:px-5 sm:py-4 ${bannerFrameClass}`}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border sm:h-8 sm:w-8 ${
                isChristmas
                  ? "border-[#f5d594]/50 bg-[#f5d594]/15 text-[#fce6b0]"
                  : "border-amber-200/45 bg-violet-400/20 text-amber-200"
              }`}
            >
              {isChristmas ? (
                <Snowflake className="h-3.5 w-3.5 sm:h-4 sm:w-4 try-yours-sparkle" />
              ) : (
                <Wand2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 try-yours-sparkle" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white sm:text-sm">
                Make your own {isChristmas ? "Christmas 2026" : "New Year 2027"} GridSpark
              </p>
              <p className="line-clamp-1 text-[11px] leading-snug text-slate-200/85 sm:line-clamp-none sm:text-xs">
                {subtitle}
              </p>
            </div>
          </div>

          <div
            ref={primaryBtnWrapRef}
            className="relative inline-flex shrink-0 items-center justify-center sm:justify-end"
          >
            <Sparkles
              aria-hidden="true"
              className={`try-yours-sparkle pointer-events-none absolute -left-2 -top-1.5 h-3.5 w-3.5 sm:-left-2.5 sm:-top-2 sm:h-4 sm:w-4 ${
                isChristmas ? "text-[#fde68a]" : "text-amber-200"
              }`}
            />
            <Sparkles
              aria-hidden="true"
              style={{ animationDelay: "0.9s" }}
              className={`try-yours-sparkle pointer-events-none absolute -bottom-1 -right-1.5 h-3.5 w-3.5 sm:-bottom-1.5 sm:-right-2 ${
                isChristmas ? "text-[#fce6b0]" : "text-cyan-200"
              }`}
            />
            <Link
              href={href}
              data-testid="try-yours-primary-cta"
              className={`group inline-flex w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-extrabold tracking-wide transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 sm:w-auto sm:px-7 sm:py-3 ${btnThemeClass}`}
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

      {/* Tasteful Sticky / Floating CTA while scrolling (portaled to body, respects mobile safe-area) */}
      {mounted
        ? createPortal(
            <div
              aria-hidden={!showFloating}
              className={`pointer-events-none fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] right-3 z-[60] flex justify-end transition-all duration-300 sm:bottom-6 sm:right-6 ${
                showFloating
                  ? "translate-y-0 opacity-100"
                  : "translate-y-4 opacity-0"
              }`}
            >
              <Link
                href={href}
                tabIndex={showFloating ? 0 : -1}
                data-testid="try-yours-floating-cta"
                className={`pointer-events-auto group inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-extrabold tracking-wide shadow-2xl backdrop-blur-md transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 sm:gap-2 sm:px-6 sm:py-3 sm:text-sm ${btnThemeClass}`}
              >
                {isChristmas ? (
                  <Snowflake className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                )}
                <span>Try Yours</span>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 transition-transform duration-300 group-hover:translate-x-1 sm:h-4 sm:w-4"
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
