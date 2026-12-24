"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Award,
  Clapperboard,
  Gift,
  Grid3X3,
  Heart,
  HelpCircle,
  Lock,
  Quote,
  Sparkles,
  TreePine,
  Users,
  X,
} from "lucide-react";
import type {
  ChristmasSubTabKey,
  NewYearFeatureKey,
  SeasonalEdition,
} from "@/types/domain";
import {
  buildAdaptedInstruction,
  getSharedQuickActions,
} from "@/lib/shared-visitor";

interface SharedVisitorHeroProps {
  shareCode: string;
  edition: SeasonalEdition;
  ownerName: string;
  spaceTitle: string | null;
  personalMessage: string;
  personalMessageSourceLabel?: string;
  sealedNotesCount?: number;
  giftsCount?: number;
  premiereLocked?: boolean;
  availableTabKeys: Array<ChristmasSubTabKey | NewYearFeatureKey>;
  activeTab: ChristmasSubTabKey | NewYearFeatureKey;
  onSelectExperience: (key: ChristmasSubTabKey | NewYearFeatureKey) => void;
}

function getActionIcon(key: ChristmasSubTabKey | NewYearFeatureKey) {
  switch (key) {
    case "unsaid_chapter":
      return <Heart className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "christmas_unboxing":
      return <Gift className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "virtual_christmas_tree":
      return <TreePine className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "friendship_awards":
      return <Award className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "bestie_check":
      return <Users className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "prediction_bingo":
      return <Grid3X3 className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "resolution_2027":
      return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "midnight_premiere":
      return <Clapperboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function SharedVisitorHero({
  shareCode,
  edition,
  ownerName,
  spaceTitle,
  personalMessage,
  personalMessageSourceLabel,
  sealedNotesCount = 0,
  giftsCount = 0,
  premiereLocked = false,
  availableTabKeys,
  activeTab,
  onSelectExperience,
}: SharedVisitorHeroProps) {
  const isChristmas = edition === "christmas";
  const storageKey = `gridspark:guest_guide_v1:${shareCode}`;

  const [guideOpen, setGuideOpen] = useState(false);
  const [guideStep, setGuideStep] = useState(0);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved !== "dismissed") {
        setGuideOpen(true);
      }
    } catch {
      setGuideOpen(true);
    }
  }, [storageKey]);

  const dismissGuide = () => {
    setGuideOpen(false);
    try {
      window.localStorage.setItem(storageKey, "dismissed");
    } catch {
      // Non-blocking storage fallback
    }
  };

  const quickActions = useMemo(
    () =>
      getSharedQuickActions(edition, availableTabKeys, {
        sealedNotesCount,
        giftsCount,
        premiereUnlockedWithMedia: !premiereLocked,
      }),
    [edition, availableTabKeys, sealedNotesCount, giftsCount, premiereLocked]
  );

  const primaryAction =
    quickActions.find((a) => a.isPrimary) ?? quickActions[0] ?? null;
  const secondaryActions = quickActions.filter(
    (a) => a.key !== primaryAction?.key
  );

  const instructionText = useMemo(
    () =>
      buildAdaptedInstruction(edition, ownerName, availableTabKeys, {
        sealedNotesCount,
        giftsCount,
        premiereLocked,
      }),
    [edition, ownerName, availableTabKeys, sealedNotesCount, giftsCount, premiereLocked]
  );

  const guideSteps = useMemo(
    () => [
      {
        title: `Welcome! ${ownerName} sent this to you`,
        body: "Start with their personal message right below — it's the heart of this page.",
      },
      {
        title: "Open what they prepared",
        body: primaryAction
          ? `Tap "${primaryAction.label}" below to jump straight into the main experience.`
          : "Tap any experience button below to explore and join in.",
      },
      {
        title: "Want to make your own?",
        body: 'Tap "Try Yours" anytime to create your own Christmas or New Year space for friends.',
      },
    ],
    [ownerName, primaryAction]
  );

  const tryYoursHref = isChristmas
    ? "/dashboard/christmas"
    : "/dashboard/new-year";

  return (
    <section
      aria-label="Personal message from owner"
      className="space-y-3 sm:space-y-4"
    >
      {/* Simple, non-blocking inline Welcome Guide with visible Skip */}
      {guideOpen ? (
        <div
          role="region"
          aria-label="Quick visitor guide"
          className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 ${
            isChristmas
              ? "border-[#e6bc73]/55 bg-[linear-gradient(135deg,rgba(79,11,26,0.9)_0%,rgba(16,58,41,0.88)_100%)] text-[#fff8ee]"
              : "border-violet-300/45 bg-[linear-gradient(135deg,rgba(30,22,74,0.92)_0%,rgba(12,18,48,0.92)_100%)] text-slate-100"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                    isChristmas
                      ? "bg-[#e6bc73]/20 text-[#fde8bd]"
                      : "bg-violet-500/25 text-violet-200"
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>
                    Quick Guide · {guideStep + 1}/{guideSteps.length}
                  </span>
                </span>
                <p className="text-sm font-semibold text-white">
                  {guideSteps[guideStep].title}
                </p>
              </div>
              <p className="text-xs leading-relaxed text-slate-200/95 sm:text-sm">
                {guideSteps[guideStep].body}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={dismissGuide}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <span>Skip</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {guideSteps.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === guideStep
                      ? isChristmas
                        ? "w-5 bg-[#f5d594]"
                        : "w-5 bg-violet-300"
                      : "w-1.5 bg-white/25"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              {guideStep > 0 ? (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => Math.max(0, s - 1))}
                  className="min-h-[36px] rounded-full border border-white/20 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  Back
                </button>
              ) : null}
              {guideStep < guideSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setGuideStep((s) => Math.min(guideSteps.length - 1, s + 1))
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    isChristmas
                      ? "bg-[#f1ca78] text-[#240a0e] hover:bg-[#fce6b0]"
                      : "bg-violet-500 text-white hover:bg-violet-400"
                  }`}
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dismissGuide}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    isChristmas
                      ? "bg-[#f1ca78] text-[#240a0e] hover:bg-[#fce6b0]"
                      : "bg-violet-500 text-white hover:bg-violet-400"
                  }`}
                >
                  <span>Got it!</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Highlighted Owner Personal Message Card — First & Largest Focal Point */}
      <div
        className={`relative overflow-hidden rounded-3xl border p-5 sm:p-7 lg:p-8 ${
          isChristmas
            ? "border-[#f1ca78]/75 bg-[linear-gradient(150deg,rgba(104,13,30,0.94)_0%,rgba(60,8,19,0.96)_55%,rgba(11,54,36,0.92)_100%)] shadow-[0_22px_50px_-18px_rgba(241,202,120,0.35),inset_0_1px_0_rgba(255,244,214,0.28)]"
            : "border-violet-300/55 bg-[linear-gradient(145deg,rgba(32,20,78,0.94)_0%,rgba(13,16,48,0.96)_58%,rgba(18,32,68,0.94)_100%)] shadow-[0_22px_54px_-18px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(221,214,254,0.26)]"
        }`}
      >
        <div className="relative z-10 space-y-4 sm:space-y-5">
          {/* Owner Greeting & Title */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${
                isChristmas
                  ? "border-[#f1ca78]/60 bg-[#f1ca78]/15 text-[#fde8bd]"
                  : "border-violet-300/50 bg-violet-500/20 text-[#ede9fe]"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  isChristmas ? "text-rose-300" : "text-pink-300"
                }`}
                aria-hidden="true"
              />
              <span>Personal Message from {ownerName}</span>
            </span>

            {!guideOpen ? (
              <button
                type="button"
                onClick={() => {
                  setGuideStep(0);
                  setGuideOpen(true);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show guide</span>
              </button>
            ) : null}
          </div>

          {spaceTitle ? (
            <h2 className="font-display text-2xl italic leading-tight text-white sm:text-3xl lg:text-4xl break-words">
              {spaceTitle}
            </h2>
          ) : null}

          {/* Main Highlighted Message Box */}
          <div
            className={`rounded-2xl border p-4 sm:p-6 ${
              isChristmas
                ? "border-[#f5d594]/45 bg-black/28"
                : "border-violet-300/35 bg-black/30"
            }`}
          >
            <div className="flex items-start gap-3">
              <Quote
                className={`mt-1 h-5 w-5 shrink-0 sm:h-6 sm:w-6 ${
                  isChristmas ? "text-[#f5d594]" : "text-violet-300"
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="whitespace-pre-line break-words text-lg font-medium leading-relaxed text-[#fffaf0] sm:text-xl lg:text-2xl">
                  {personalMessage}
                </p>
                {personalMessageSourceLabel ? (
                  <p className="text-xs font-medium text-slate-300/90">
                    — {ownerName} · {personalMessageSourceLabel}
                  </p>
                ) : (
                  <p className="text-xs font-medium text-slate-300/90">
                    — {ownerName}
                  </p>
                )}
              </div>
            </div>

            {/* Contextual status badges for sealed notes / gifts / premiere */}
            {(sealedNotesCount > 0 || giftsCount > 0 || premiereLocked) ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                {sealedNotesCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/40 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-100">
                    <Heart className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                    <span>
                      {sealedNotesCount}{" "}
                      {sealedNotesCount === 1
                        ? "sealed personal note waiting"
                        : "sealed personal notes waiting"}
                    </span>
                  </span>
                ) : null}
                {giftsCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f1ca78]/45 bg-[#f1ca78]/15 px-3 py-1 text-xs font-semibold text-[#fde8bd]">
                    <Gift className="h-3.5 w-3.5 text-[#f5d594]" aria-hidden="true" />
                    <span>
                      {giftsCount}{" "}
                      {giftsCount === 1
                        ? "surprise gift to unwrap"
                        : "surprise gifts to unwrap"}
                    </span>
                  </span>
                ) : null}
                {premiereLocked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-100">
                    <Lock className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                    <span>Midnight Premiere unlocks on schedule</span>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Clear Adapted Visitor Instruction */}
          <p className="text-sm leading-relaxed text-slate-100/95 sm:text-base">
            {instructionText}
          </p>

          {/* Highlighted Action Buttons */}
          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            {primaryAction ? (
              <button
                type="button"
                onClick={() => onSelectExperience(primaryAction.key)}
                className={`group inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full px-6 py-3 text-base font-bold transition motion-safe:animate-[pulse_2.8s_ease-in-out_infinite] hover:scale-[1.02] active:scale-[0.98] sm:w-auto ${
                  isChristmas
                    ? "christmas-gold-cta shadow-[0_0_28px_rgba(241,202,120,0.48)]"
                    : "newyear-hero-cta text-white shadow-[0_0_28px_rgba(139,92,246,0.55)]"
                }`}
              >
                {getActionIcon(primaryAction.key)}
                <span>{primaryAction.label}</span>
                <ArrowDown
                  className="h-4 w-4 transition-transform group-hover:translate-y-0.5"
                  aria-hidden="true"
                />
              </button>
            ) : null}

            {secondaryActions.map((action) => {
              const isCurrent = activeTab === action.key;
              return (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => onSelectExperience(action.key)}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition sm:w-auto ${
                    isCurrent
                      ? isChristmas
                        ? "border-[#f5d594] bg-[#f5d594]/20 text-[#fff6e5]"
                        : "border-violet-300 bg-violet-500/25 text-white"
                      : "border-white/25 bg-white/10 text-slate-100 hover:bg-white/18"
                  }`}
                >
                  {getActionIcon(action.key)}
                  <span>{action.label}</span>
                </button>
              );
            })}

            <Link
              href={tryYoursHref}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition sm:ml-auto sm:w-auto ${
                isChristmas
                  ? "border-[#e6bc73]/60 bg-[#240a0e]/70 text-[#fde8bd] hover:bg-[#3a0f18]"
                  : "border-violet-300/50 bg-violet-950/70 text-violet-100 hover:bg-violet-900/80"
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Try Yours</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
