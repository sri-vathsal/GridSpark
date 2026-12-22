"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Compass,
  Gift,
  Heart,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  ONBOARDING_OPEN_EVENT,
  ONBOARDING_STEPS,
  computeCardPosition,
  shouldAutoOpenOnboarding,
  writeOnboardingStatus,
  type OnboardingStepDef,
  type RectLike,
} from "@/lib/onboarding";

function StepIcon({
  stepId,
  isChristmas,
}: {
  stepId: OnboardingStepDef["id"];
  isChristmas: boolean;
}) {
  const cls = `h-5 w-5 ${isChristmas ? "text-[#f5d594]" : "text-[#c4b5fd]"}`;
  switch (stepId) {
    case "welcome":
      return <Heart className={cls} aria-hidden="true" />;
    case "editions":
      return <Compass className={cls} aria-hidden="true" />;
    case "workspace":
      return <UserPlus className={cls} aria-hidden="true" />;
    case "features":
      return <Gift className={cls} aria-hidden="true" />;
    case "friends":
      return <Users className={cls} aria-hidden="true" />;
    case "memories":
      return <BookmarkCheck className={cls} aria-hidden="true" />;
    case "finish":
      return <Sparkles className={cls} aria-hidden="true" />;
  }
}

function measureVisibleTarget(selector?: string): RectLike | null {
  if (!selector || typeof document === "undefined") return null;
  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
}

export function OnboardingTutorial() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectLike | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 720 });
  const [cardSize, setCardSize] = useState({ width: 460, height: 340 });
  const [editionOverride, setEditionOverride] = useState<
    "christmas" | "new-year" | null
  >(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const autoCheckedRef = useRef(false);

  const isChristmas =
    pathname === "/" ||
    pathname === "/christmas" ||
    pathname?.startsWith("/christmas/") ||
    pathname === "/dashboard/christmas" ||
    pathname?.startsWith("/dashboard/christmas/") ||
    (pathname?.startsWith("/p/") && editionOverride === "christmas");

  // Client-only mount guard to prevent hydration mismatches
  useEffect(() => {
    setMounted(true);
    setViewport({ width: window.innerWidth, height: window.innerHeight });

    const syncEdition = () => {
      const val = document.documentElement.dataset.gridsparkEdition;
      setEditionOverride(
        val === "christmas" || val === "new-year" ? val : null
      );
    };
    syncEdition();
    window.addEventListener("gridspark:edition-change", syncEdition);
    return () =>
      window.removeEventListener("gridspark:edition-change", syncEdition);
  }, []);

  // Auto-open strictly once on a visitor's first visit to an eligible page
  useEffect(() => {
    if (!mounted || autoCheckedRef.current) return;
    if (shouldAutoOpenOnboarding(pathname)) {
      autoCheckedRef.current = true;
      const timer = window.setTimeout(() => {
        setStepIndex(0);
        setIsOpen(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }
    autoCheckedRef.current = true;
  }, [mounted, pathname]);

  // Manual replay event listener (works from any page)
  useEffect(() => {
    const handleReplay = () => {
      autoCheckedRef.current = true;
      setStepIndex(0);
      setIsOpen(true);
    };
    window.addEventListener(ONBOARDING_OPEN_EVENT, handleReplay);
    return () => window.removeEventListener(ONBOARDING_OPEN_EVENT, handleReplay);
  }, []);

  const currentStep = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const totalSteps = ONBOARDING_STEPS.length;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  const updateHighlight = useCallback(() => {
    if (!isOpen) return;
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    const rect = measureVisibleTarget(currentStep.targetSelector);
    setTargetRect(rect);
    if (cardRef.current) {
      const cRect = cardRef.current.getBoundingClientRect();
      if (cRect.width > 0 && cRect.height > 0) {
        setCardSize({ width: cRect.width, height: cRect.height });
      }
    }
  }, [isOpen, currentStep.targetSelector]);

  useEffect(() => {
    if (!isOpen) return;

    const selector = currentStep.targetSelector;
    if (selector) {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width >= 4 && r.height >= 4) {
          const outOfView = r.top < 0 || r.bottom > window.innerHeight;
          if (outOfView) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
      }
    }

    const frame = window.requestAnimationFrame(updateHighlight);
    const settle = window.setTimeout(updateHighlight, 260);
    window.addEventListener("resize", updateHighlight);
    window.addEventListener("scroll", updateHighlight, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener("resize", updateHighlight);
      window.removeEventListener("scroll", updateHighlight, true);
    };
  }, [isOpen, stepIndex, currentStep.targetSelector, updateHighlight]);

  // Focus primary action button when opened or step changes
  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      primaryBtnRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, [isOpen, stepIndex]);

  const handleComplete = useCallback(() => {
    writeOnboardingStatus("completed");
    setIsOpen(false);
    setTargetRect(null);
  }, []);

  const handleSkip = useCallback(() => {
    writeOnboardingStatus("skipped");
    setIsOpen(false);
    setTargetRect(null);
  }, []);

  const handleNext = useCallback(() => {
    if (isLast) {
      handleComplete();
    } else {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  }, [isLast, handleComplete, totalSteps]);

  const handleBack = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation (Escape to skip, Left/Right arrows to step)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleSkip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      } else if (event.key === "ArrowLeft" && !isFirst) {
        event.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isFirst, handleSkip, handleNext, handleBack]);

  if (!mounted || !isOpen) {
    return null;
  }

  const pad = 8;
  const spotlight = targetRect
    ? {
        top: Math.max(4, targetRect.top - pad),
        left: Math.max(4, targetRect.left - pad),
        width: Math.min(viewport.width - 8, targetRect.width + pad * 2),
        height: Math.min(viewport.height - 8, targetRect.height + pad * 2),
      }
    : null;

  const position = computeCardPosition(targetRect, viewport, cardSize);

  const surfaceClass = isChristmas
    ? "border-[#e6bc73]/60 bg-[linear-gradient(180deg,rgba(62,8,18,0.95)_0%,rgba(34,4,10,0.97)_100%)] text-[#fff8ee] shadow-[0_24px_70px_rgba(0,0,0,0.68),0_0_32px_rgba(245,213,148,0.18)]"
    : "border-violet-300/45 bg-[linear-gradient(180deg,rgba(20,16,52,0.95)_0%,rgba(9,10,30,0.97)_100%)] text-white shadow-[0_24px_70px_rgba(0,0,0,0.72),0_0_32px_rgba(139,92,246,0.24)]";

  const accentBadgeClass = isChristmas
    ? "border-[#e6bc73]/50 bg-[#f5d594]/12 text-[#fce6b0]"
    : "border-violet-300/45 bg-violet-400/15 text-violet-200";

  const primaryBtnClass = isChristmas
    ? "christmas-gold-cta text-[#240a0e]"
    : "newyear-hero-cta text-white";

  const progressFillClass = isChristmas
    ? "bg-gradient-to-r from-[#d9ae55] to-[#fce6b0]"
    : "bg-gradient-to-r from-[#9333ea] via-[#6366f1] to-[#38bdf8]";

  const spotlightRingClass = isChristmas
    ? "border-[#f5d594]/90 shadow-[0_0_0_9999px_rgba(5,6,16,0.74),0_0_28px_rgba(245,213,148,0.55)]"
    : "border-violet-300/90 shadow-[0_0_0_9999px_rgba(5,6,16,0.74),0_0_28px_rgba(139,92,246,0.6)]";

  return (
    <div
      className="fixed inset-0 z-[100]"
      aria-live="polite"
      data-testid="onboarding-tutorial-overlay"
    >
      {/* Dimmed overlay with optional smooth spotlight cutout */}
      {spotlight ? (
        <>
          <div
            aria-hidden="true"
            onClick={handleSkip}
            className="fixed inset-0 cursor-pointer"
          />
          <div
            aria-hidden="true"
            style={{
              top: spotlight.top,
              left: spotlight.left,
              width: spotlight.width,
              height: spotlight.height,
            }}
            className={`pointer-events-none fixed rounded-2xl border-2 transition-all duration-300 ease-out motion-reduce:transition-none ${spotlightRingClass}`}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          onClick={handleSkip}
          className="fixed inset-0 bg-[#050610]/76 backdrop-blur-[3px] transition-opacity duration-300"
        />
      )}

      {/* Floating Glass Tutorial Card */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-step-title"
        aria-describedby="onboarding-step-body"
        style={{
          top: position.top,
          left: position.left,
        }}
        className={`fixed z-[101] w-[min(28.75rem,calc(100vw-2rem))] rounded-[26px] border p-6 backdrop-blur-xl transition-all duration-300 ease-out motion-reduce:transition-none sm:p-7 ${surfaceClass}`}
      >
        {/* Top Row: Step Badge + Progress Counter + Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border ${accentBadgeClass}`}
            >
              <StepIcon stepId={currentStep.id} isChristmas={isChristmas} />
            </span>
            <span
              className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] ${accentBadgeClass}`}
            >
              {currentStep.badge}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium tabular-nums text-slate-300">
              {stepIndex + 1} of {totalSteps}
            </span>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip tutorial"
              className="rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Segmented Progress Bar */}
        <div
          aria-hidden="true"
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/12"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out motion-reduce:transition-none ${progressFillClass}`}
            style={{ width: `${((stepIndex + 1) / totalSteps) * 100}%` }}
          />
        </div>

        {/* Step Heading & Description */}
        <div className="mt-5">
          <h2
            id="onboarding-step-title"
            className={`font-display text-2xl font-semibold italic leading-snug sm:text-[26px] ${
              isChristmas ? "text-[#fbe7bc]" : "text-white"
            }`}
          >
            {currentStep.title}
          </h2>
          <p
            id="onboarding-step-body"
            className="mt-2.5 text-sm leading-relaxed text-slate-200/92"
          >
            {currentStep.body}
          </p>

          {currentStep.highlights && currentStep.highlights.length > 0 ? (
            <ul className="mt-4 space-y-2 text-left text-xs leading-relaxed text-slate-200/90">
              {currentStep.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2"
                >
                  <Sparkles
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      isChristmas ? "text-[#f5d594]" : "text-[#c4b5fd]"
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
          {isFirst ? (
            <>
              <button
                type="button"
                onClick={handleSkip}
                className="rounded-full border border-white/18 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
              >
                Skip Tutorial
              </button>
              <button
                ref={primaryBtnRef}
                type="button"
                onClick={handleNext}
                className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${primaryBtnClass}`}
              >
                <span>Start Tutorial</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : isLast ? (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={handleComplete}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-xs font-bold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${primaryBtnClass}`}
            >
              <span>Explore GridSpark</span>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="rounded-full px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
                >
                  Skip
                </button>
              </div>
              <button
                ref={primaryBtnRef}
                type="button"
                onClick={handleNext}
                className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 ${primaryBtnClass}`}
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
