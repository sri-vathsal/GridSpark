"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clapperboard,
  Flag,
  Gift,
  Grid3X3,
  Heart,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  TreePine,
  Unlock,
  Users,
} from "lucide-react";
import type {
  ChristmasSubTabKey,
  FeatureKey,
  NewYearFeatureKey,
  PublicSpaceSnapshot,
} from "@/types/domain";
import type {
  BestieQuestionOptionIndex,
  ModerationTargetTable,
} from "@/types/database";
import { CHRISTMAS_FEATURES, NEW_YEAR_FEATURES } from "@/lib/editions";
import {
  getBestiePickReaction,
  getBestieQuestionCategory,
  getBestieScoreReaction,
} from "@/lib/bestie-bank";
import { detectCompletedBingoLines } from "@/lib/bingo-bank";
import type { PremierePlaybackPayload } from "@/components/premiere/MidnightPremiereCinema";
import { safeApiRequest } from "@/lib/client-api";
import { retryDynamicImport } from "@/lib/lazy-import";
import { ChunkErrorBoundary } from "@/components/common/ChunkErrorBoundary";
import { TryYoursCta } from "@/components/share/TryYoursCta";
import { VisitorTracker } from "@/components/share/VisitorTracker";
import { SharedVisitorHero } from "@/components/share/SharedVisitorHero";
import { DEFAULT_STAR_GREETING } from "@/lib/virtual-tree";
import { DEFAULT_PREMIERE_EXPERIENCE } from "@/lib/premiere-experience";

const MidnightPremiereCinema = dynamic(
  () =>
    retryDynamicImport(
      () => import("@/components/premiere/MidnightPremiereCinema")
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center gap-2 rounded-3xl border border-[#d9ae55]/25 bg-black/80 py-14 text-xs text-[#f5d58a]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Loading Our Story cinema...</span>
      </div>
    ),
  }
);

const NewYearMidnightBackdrop = dynamic(
  () =>
    import("@/components/cinema/NewYearMidnightBackdrop").then(
      (m) => m.NewYearMidnightBackdrop
    ),
  { ssr: false }
);

interface LocalUnboxingReceipt {
  id: string;
  sender_alias: string;
  reply_message: string;
  created_at: string;
}

import type { PublicChristmasExperience } from "@/lib/christmas-features";

const ChristmasSharedExperience = dynamic(
  () =>
    import("@/components/share/ChristmasSharedExperience").then(
      (m) => m.ChristmasSharedExperience
    ),
  {
    ssr: false,
    loading: () => (
      <div className="poly-snow-arch p-8 text-center text-xs text-slate-200">
        Loading Christmas experience...
      </div>
    ),
  }
);

export function GuestShareClient({
  snapshot,
  giftToken,
  christmasExperience = null,
  isAuthenticated = false,
}: {
  snapshot: PublicSpaceSnapshot;
  giftToken?: string;
  christmasExperience?: PublicChristmasExperience | null;
  isAuthenticated?: boolean;
}) {
  const { space, owner, features, bestieQuiz, bingoBoard } = snapshot;
  const isChristmas = space.edition === "christmas";

  const featureMetaList = isChristmas ? CHRISTMAS_FEATURES : NEW_YEAR_FEATURES;
  const featureConfigMap = useMemo(() => {
    const map = new Map<
      FeatureKey,
      { is_enabled: boolean; custom_prompt: string | null }
    >();
    for (const f of features) {
      map.set(f.feature_key, {
        is_enabled: f.is_enabled,
        custom_prompt: f.custom_prompt,
      });
    }
    return map;
  }, [features]);

  const availableTabs = useMemo(
    () =>
      featureMetaList.filter((meta) => {
        if (meta.key === "virtual_christmas_tree") return true;
        const cfg = featureConfigMap.get(meta.key);
        return cfg ? cfg.is_enabled : true;
      }),
    [featureConfigMap, featureMetaList]
  );

  const [activeTab, setActiveTab] = useState<
    ChristmasSubTabKey | NewYearFeatureKey
  >(() => {
    if (
      giftToken &&
      availableTabs.some((tab) => tab.key === "christmas_unboxing")
    ) {
      return "christmas_unboxing";
    }
    return availableTabs[0]?.key ?? (isChristmas ? "unsaid_chapter" : "bestie_check");
  });

  // Passcode state
  const [passcode, setPasscode] = useState("");
  const [passcodeUnlocked, setPasscodeUnlocked] = useState(!space.has_passcode);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [verifyingPasscode, setVerifyingPasscode] = useState(false);

  // Christmas Unboxing genuine-open tracking state
  const openRecordedRef = useRef(false);
  const [, setULocalReceipts] = useState<LocalUnboxingReceipt[]>([]);

  // Live New Year synced state (loaded from Supabase SSR when no passcode, and refreshable via API)
  const [liveBestieQuizTitle, setLiveBestieQuizTitle] = useState(
    bestieQuiz?.title ?? "Bestie Check"
  );
  const [liveBestieQuizId, setLiveBestieQuizId] = useState<string | null>(
    bestieQuiz?.id ?? null
  );
  const [savedBestieAttempts, setSavedBestieAttempts] = useState(
    snapshot.bestieAttempts ?? []
  );
  const [liveBingoBoard, setLiveBingoBoard] = useState(bingoBoard);
  const [savedBingoStamps, setSavedBingoStamps] = useState(
    snapshot.bingoStamps ?? []
  );
  const [publicResolutions, setPublicResolutions] = useState(
    snapshot.publicResolutions ?? []
  );
  const [newYearSyncing, setNewYearSyncing] = useState(false);
  const [newYearSyncError, setNewYearSyncError] = useState<string | null>(null);

  // Bestie Check state
  const [loadedQuestions, setLoadedQuestions] = useState(
    bestieQuiz?.questions ?? []
  );
  const [quizLoading, setQuizLoading] = useState(false);
  const [bName, setBName] = useState("");
  const [bCurrentIndex, setBCurrentIndex] = useState(0);
  const [bAnswers, setBAnswers] = useState<
    Record<number, BestieQuestionOptionIndex>
  >({});
  const [bResult, setBResult] = useState<{
    score: number;
    total_questions: number;
  } | null>(null);

  // Bingo state
  const [gAlias, setGAlias] = useState("");
  const [gSelected, setGSelected] = useState<number[]>([]);
  const [gCustomPrediction, setGCustomPrediction] = useState("");

  // Midnight Premiere state (server-verified unlock, playback URL, slideshow, letter, surprise & reactions)
  const [premiereLoading, setPremiereLoading] = useState(false);
  const [premierePlayback, setPremierePlayback] =
    useState<PremierePlaybackPayload | null>(() =>
      snapshot.midnightPremiere
        ? {
            unlocked: snapshot.midnightPremiere.isUnlocked,
            hasVideo: snapshot.midnightPremiere.hasVideo,
            photoCount: snapshot.midnightPremiere.photoCount,
            premiereTitle: snapshot.midnightPremiere.premiereTitle ?? undefined,
            unlockAt: snapshot.midnightPremiere.unlockAt,
            premiereTimezone: snapshot.midnightPremiere.premiereTimezone,
            serverNow: snapshot.midnightPremiere.serverNow,
            playbackUrl: null,
            greetingMessage: snapshot.midnightPremiere.greetingMessage ?? null,
            durationSeconds: null,
            slides: [],
            experience: snapshot.midnightPremiere.openingMessage
              ? {
                  ...DEFAULT_PREMIERE_EXPERIENCE,
                  premiere_title:
                    snapshot.midnightPremiere.premiereTitle ??
                    DEFAULT_PREMIERE_EXPERIENCE.premiere_title,
                  opening_message: snapshot.midnightPremiere.openingMessage,
                }
              : null,
            reactions: [],
          }
        : null
    );

  // Shared submission status
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Guest Report state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportTarget, setReportTarget] = useState<{
    table: Extract<
      ModerationTargetTable,
      "user_spaces" | "bestie_quizzes" | "prediction_bingo_boards"
    >;
    id: string;
  }>({ table: "user_spaces", id: space.id });
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  const cardSurface = isChristmas ? "poly-snow-island" : "poly-midnight-capsule";
  const ctaClass = isChristmas
    ? "christmas-gold-cta poly-btn-3d"
    : "newyear-hero-cta poly-btn-3d text-white";
  const featureSurface =
    activeTab === "unsaid_chapter"
      ? "poly-snow-parchment"
      : activeTab === "christmas_unboxing"
        ? "poly-gift-vault"
        : activeTab === "virtual_christmas_tree"
          ? "poly-snow-arch"
          : activeTab === "friendship_awards"
            ? "poly-snow-island"
            : activeTab === "midnight_premiere" || activeTab === "resolution_2027"
                ? "poly-midnight-arch"
                : "poly-midnight-capsule";
  const activeCustomPrompt =
    isChristmas || activeTab === "virtual_christmas_tree"
      ? null
      : featureConfigMap.get(activeTab)?.custom_prompt;

  const availableTabKeys = useMemo(
    () => availableTabs.map((t) => t.key),
    [availableTabs]
  );

  const sealedNotesCount = useMemo(
    () =>
      isChristmas && christmasExperience
        ? christmasExperience.unsaidNotes.filter((n) => !n.is_opened).length
        : 0,
    [isChristmas, christmasExperience]
  );

  const giftsCount = useMemo(
    () =>
      isChristmas && christmasExperience
        ? christmasExperience.gifts.length
        : 0,
    [isChristmas, christmasExperience]
  );

  const { personalMessage, personalMessageSourceLabel } = useMemo(() => {
    if (isChristmas) {
      const openedNote = christmasExperience?.unsaidNotes.find(
        (n) => n.is_opened && Boolean(n.message?.trim())
      );
      if (openedNote?.message) {
        return {
          personalMessage: openedNote.message,
          personalMessageSourceLabel: "From The Unsaid Chapter",
        };
      }
      const treeGreeting =
        christmasExperience?.virtualTreeConfig?.star_greeting?.trim();
      if (treeGreeting) {
        return {
          personalMessage: treeGreeting,
          personalMessageSourceLabel: "Christmas Star Greeting",
        };
      }
      return {
        personalMessage: DEFAULT_STAR_GREETING,
        personalMessageSourceLabel: "Christmas Greeting",
      };
    }

    const premiereGreeting =
      premierePlayback?.greetingMessage?.trim() ||
      snapshot.midnightPremiere?.greetingMessage?.trim();
    if (premiereGreeting) {
      return {
        personalMessage: premiereGreeting,
        personalMessageSourceLabel: "Midnight Premiere Greeting",
      };
    }

    const premiereOpening =
      premierePlayback?.experience?.opening_message?.trim() ||
      snapshot.midnightPremiere?.openingMessage?.trim();
    if (premiereOpening) {
      return {
        personalMessage: premiereOpening,
        personalMessageSourceLabel: "Our Story Opening Message",
      };
    }

    const customPromptFeature = availableTabs.find((t) => {
      if (t.key === "virtual_christmas_tree") return false;
      return Boolean(featureConfigMap.get(t.key)?.custom_prompt?.trim());
    });
    const customPrompt =
      customPromptFeature && customPromptFeature.key !== "virtual_christmas_tree"
        ? featureConfigMap.get(customPromptFeature.key)?.custom_prompt?.trim()
        : null;
    if (customPrompt) {
      return {
        personalMessage: customPrompt,
        personalMessageSourceLabel: `${customPromptFeature?.title ?? "Personal"} Note`,
      };
    }

    return {
      personalMessage: `Wishing you an unforgettable ${space.season_year}! I put together this special space with memories, predictions, and surprises just for us.`,
      personalMessageSourceLabel: `New Year ${space.season_year} Note`,
    };
  }, [
    availableTabs,
    christmasExperience,
    featureConfigMap,
    isChristmas,
    premierePlayback,
    snapshot.midnightPremiere,
    space.season_year,
  ]);

  const handleSelectExperience = (
    key: ChristmasSubTabKey | NewYearFeatureKey
  ) => {
    setActiveTab(key);
    setFeedback(null);
    if (typeof document !== "undefined") {
      const target = document.getElementById("shared-experience-workspace");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  // Tell TopNav to render the exact burgundy Christmas header on Christmas share links
  useEffect(() => {
    document.documentElement.dataset.gridsparkEdition = isChristmas
      ? "christmas"
      : "new-year";
    window.dispatchEvent(new Event("gridspark:edition-change"));
    return () => {
      delete document.documentElement.dataset.gridsparkEdition;
      window.dispatchEvent(new Event("gridspark:edition-change"));
    };
  }, [isChristmas]);

  // Load this browser's own unboxing reply confirmations on refresh (never from public API)
  const receiptStorageKey = `dear2027:unboxing_receipts:${space.share_code}:${giftToken ?? "default"}`;
  useEffect(() => {
    if (!isChristmas) return;
    try {
      const saved = sessionStorage.getItem(receiptStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as LocalUnboxingReceipt[];
        if (Array.isArray(parsed)) {
          setULocalReceipts(parsed);
        }
      }
    } catch {
      // Non-blocking storage check
    }
  }, [isChristmas, receiptStorageKey]);

  const fetchPremierePlayback = async () => {
    setPremiereLoading(true);
    const res = await safeApiRequest<PremierePlaybackPayload>(
      `/api/guest/${encodeURIComponent(space.share_code)}/premiere-playback`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(space.has_passcode ? { passcode } : {}),
      }
    );
    setPremiereLoading(false);
    if (res.ok && res.data) {
      setPremierePlayback(res.data);
    }
  };

  useEffect(() => {
    if (isChristmas || !passcodeUnlocked) {
      return;
    }
    const shouldPrefetchUnlockedPremiere =
      space.has_passcode &&
      Boolean(snapshot.midnightPremiere?.isUnlocked) &&
      availableTabKeys.includes("midnight_premiere") &&
      !premierePlayback?.greetingMessage &&
      !premierePlayback?.experience;
    if (activeTab !== "midnight_premiere" && !shouldPrefetchUnlockedPremiere) {
      return;
    }
    void fetchPremierePlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChristmas, activeTab, passcodeUnlocked, space.share_code]);

  // Record a genuine client-side open ONLY for legacy ?gift= links (new in-workspace gifts
  // stay wrapped until the recipient explicitly clicks "Unwrap Your Gift").
  useEffect(() => {
    if (
      !isChristmas ||
      christmasExperience ||
      activeTab !== "christmas_unboxing" ||
      !passcodeUnlocked ||
      openRecordedRef.current
    ) {
      return;
    }

    openRecordedRef.current = true;
    void safeApiRequest<{ ok?: boolean }>(
      `/api/guest/${encodeURIComponent(space.share_code)}/unboxing-open`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(giftToken ? { link_token: giftToken } : {}),
          ...(space.has_passcode ? { passcode } : {}),
        }),
      }
    );
  }, [
    activeTab,
    christmasExperience,
    giftToken,
    isChristmas,
    passcode,
    passcodeUnlocked,
    space.has_passcode,
    space.share_code,
  ]);

  const refreshNewYearState = async (silent = false) => {
    if (isChristmas || !passcodeUnlocked) return;
    if (!silent) {
      setNewYearSyncing(true);
    }
    setNewYearSyncError(null);
    const res = await safeApiRequest<{
      bestieQuiz: {
        id: string;
        title: string;
        updated_at?: string;
        questions: typeof loadedQuestions;
      } | null;
      bestieAttempts: typeof savedBestieAttempts;
      bingoBoard: typeof liveBingoBoard;
      bingoStamps: typeof savedBingoStamps;
      publicResolutions: typeof publicResolutions;
    }>(`/api/guest/${encodeURIComponent(space.share_code)}/new-year-state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(space.has_passcode ? { passcode } : {}),
    });
    if (!silent) {
      setNewYearSyncing(false);
    }
    if (!res.ok || !res.data) {
      setNewYearSyncError(
        res.error ?? "Could not refresh latest saved data. Showing last loaded state."
      );
      return;
    }
    if (res.data.bestieQuiz) {
      setLiveBestieQuizId(res.data.bestieQuiz.id);
      setLiveBestieQuizTitle(res.data.bestieQuiz.title);
      if (Array.isArray(res.data.bestieQuiz.questions)) {
        setLoadedQuestions(res.data.bestieQuiz.questions);
      }
    } else {
      setLiveBestieQuizId(null);
      setLoadedQuestions([]);
    }
    if (Array.isArray(res.data.bestieAttempts)) {
      setSavedBestieAttempts(res.data.bestieAttempts);
    }
    setLiveBingoBoard(res.data.bingoBoard ?? null);
    if (Array.isArray(res.data.bingoStamps)) {
      setSavedBingoStamps(res.data.bingoStamps);
    }
    if (Array.isArray(res.data.publicResolutions)) {
      setPublicResolutions(res.data.publicResolutions);
    }
  };

  // Load saved New Year state automatically after unlocking a passcode-protected link
  const syncedAfterUnlockRef = useRef(false);
  useEffect(() => {
    if (
      isChristmas ||
      !passcodeUnlocked ||
      !space.has_passcode ||
      syncedAfterUnlockRef.current
    ) {
      return;
    }
    syncedAfterUnlockRef.current = true;
    void refreshNewYearState(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChristmas, passcodeUnlocked, space.has_passcode, space.share_code]);

  useEffect(() => {
    if (
      isChristmas ||
      !bestieQuiz ||
      !passcodeUnlocked ||
      loadedQuestions.length > 0
    ) {
      return;
    }

    let cancelled = false;
    setQuizLoading(true);
    fetch(`/api/guest/${encodeURIComponent(space.share_code)}/quiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(space.has_passcode ? { passcode } : {}),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            quiz?: { questions?: typeof loadedQuestions };
          } | null
        ) => {
          if (!cancelled && data?.quiz?.questions) {
            setLoadedQuestions(data.quiz.questions);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setQuizLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    bestieQuiz,
    isChristmas,
    loadedQuestions.length,
    passcode,
    passcodeUnlocked,
    space.has_passcode,
    space.share_code,
  ]);

  const handleUnlockPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    setVerifyingPasscode(true);
    try {
      const res = await fetch(
        `/api/guest/${encodeURIComponent(space.share_code)}/verify-passcode`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passcode }),
        }
      );
      const data = (await res.json()) as { verified?: boolean; error?: string };
      if (!res.ok || !data.verified) {
        setPasscodeError(data.error ?? "Incorrect passcode.");
        return;
      }
      setPasscodeUnlocked(true);
    } catch {
      setPasscodeError("Could not verify passcode right now.");
    } finally {
      setVerifyingPasscode(false);
    }
  };

  const handleBestieSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !bestieQuiz || loadedQuestions.length === 0) return;

    const answers: BestieQuestionOptionIndex[] = [];
    for (let i = 0; i < loadedQuestions.length; i++) {
      const picked = bAnswers[i];
      if (picked === undefined) {
        setBCurrentIndex(i);
        setFeedback({
          type: "error",
          text: `Please answer Question ${i + 1} before submitting.`,
        });
        return;
      }
      answers.push(picked);
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await safeApiRequest<{
        attempt?: {
          id: string;
          guest_name?: string;
          score: number;
          total_questions: number;
          created_at: string;
        };
        error?: string;
      }>(`/api/guest/${encodeURIComponent(space.share_code)}/bestie-attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guest_name: bName,
          answers,
          ...(space.has_passcode ? { passcode } : {}),
        }),
      });
      if (!res.ok || !res.data?.attempt) {
        setFeedback({
          type: "error",
          text: res.error ?? "Could not submit your quiz.",
        });
        return;
      }
      const saved = res.data.attempt;
      setBResult({
        score: saved.score,
        total_questions: saved.total_questions,
      });
      setSavedBestieAttempts((prev) => [
        {
          id: saved.id,
          guest_name: saved.guest_name ?? bName.trim(),
          score: saved.score,
          total_questions: saved.total_questions,
          created_at: saved.created_at,
        },
        ...prev.filter((item) => item.id !== saved.id),
      ]);
      setFeedback({
        type: "success",
        text: `Saved! Scored ${saved.score}/${saved.total_questions} — persisted in Supabase for both of you.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleBingoIndex = (index: number) => {
    setGSelected((prev) =>
      prev.includes(index)
        ? prev.filter((item) => item !== index)
        : prev.length < 16
          ? [...prev, index]
          : prev
    );
  };

  const handleBingoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (gSelected.length === 0) {
      setFeedback({
        type: "error",
        text: "Tap at least 1 square on the Bingo grid first.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await safeApiRequest<{
        ok?: boolean;
        id?: string;
        stamp?: {
          id: string;
          guest_alias: string;
          selected_indices: number[];
          custom_prediction: string | null;
          created_at: string;
        };
        error?: string;
      }>(
        `/api/guest/${encodeURIComponent(space.share_code)}/bingo-stamp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guest_alias: gAlias,
            selected_indices: gSelected,
            custom_prediction: gCustomPrediction.trim() || null,
            ...(space.has_passcode ? { passcode } : {}),
          }),
        }
      );
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Could not stamp Bingo card.",
        });
        return;
      }
      const savedStamp = res.data?.stamp ?? {
        id: res.data?.id ?? `local-${Date.now()}`,
        guest_alias: gAlias.trim(),
        selected_indices: gSelected.slice(),
        custom_prediction: gCustomPrediction.trim() || null,
        created_at: new Date().toISOString(),
      };
      setSavedBingoStamps((prev) => [
        savedStamp,
        ...prev.filter((item) => item.id !== savedStamp.id),
      ]);
      setGSelected([]);
      setGCustomPrediction("");
      setGAlias("");
      setFeedback({
        type: "success",
        text: `Saved! ${savedStamp.guest_alias}'s ${savedStamp.selected_indices.length} Bingo prediction(s) are stored permanently for both of you.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportStatus(null);
    try {
      const res = await fetch(
        `/api/guest/${encodeURIComponent(space.share_code)}/report`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target_table: reportTarget.table,
            target_id: reportTarget.id,
            reason: reportReason,
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setReportStatus(data.error ?? "Unable to submit report.");
        return;
      }
      setReportReason("");
      setReportStatus("Thank you. Your report has been recorded for review.");
    } catch {
      setReportStatus("Unable to submit report right now.");
    }
  };

  return (
    <div
      className={`relative isolate min-h-[calc(100vh-64px)] overflow-x-hidden pb-20 sm:pb-10 ${
        isChristmas ? "bg-[#22050b] lg:min-h-[calc(100vh-78px)]" : "bg-[#07091b] px-3 py-4 sm:px-0 sm:py-8"
      }`}
    >
      <VisitorTracker sourceType="share_link" sourceCode={space.share_code} />
      {isChristmas ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(160deg, #440916 0%, #2d060f 52%, #1c0409 100%)",
          }}
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(165deg, #07091b 0%, #0d1233 48%, #06091a 100%)",
            }}
          />
          <NewYearMidnightBackdrop intensity="workspace" />
        </>
      )}

      <div
        className={
          isChristmas
            ? "relative z-10 mx-auto w-[94%] max-w-[1560px] space-y-5 py-4 sm:space-y-6 sm:py-8"
            : "relative z-10 mx-auto w-full max-w-[1560px] space-y-5 sm:w-[94%] sm:space-y-6"
        }
      >
        {/* Header Island — matches EditionWorkspaceClient.tsx 1:1 on Christmas */}
        {isChristmas ? (
          <div className="poly-snow-island border-[#ebc27a]/55 p-4 sm:p-7 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-100/25 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-[#fbe8c2] transition hover:bg-white/[0.12]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to GridSpark</span>
                </Link>

                <div className="flex items-center gap-3 pt-1">
                  <TreePine
                    className="h-5 w-5 text-[#f5d594]"
                    aria-hidden="true"
                  />
                  <div>
                    <h1 className="font-display text-2xl italic text-white sm:text-3xl">
                      Christmas 2026 Workspace
                    </h1>
                    <p className="text-xs text-slate-200/85">
                      {space.title || `${owner.display_name}'s Space`} · Hosted by{" "}
                      {owner.display_name} — The Unsaid Chapter, Our Virtual
                      Christmas Tree, Friendship Awards, and Christmas Unboxing.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/45 bg-[#e6bc73]/12 px-3.5 py-1.5 text-xs font-semibold text-[#fff3d6]">
                  <TreePine className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>{space.title || `${owner.display_name}'s Space`}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReportOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.12] hover:text-white"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report</span>
                </button>
              </div>
            </div>

            {reportOpen ? (
              <form
                onSubmit={handleGuestReport}
                className="rounded-2xl border border-rose-300/30 bg-black/30 p-4 text-left"
              >
                <p className="text-xs font-semibold text-rose-200">
                  Report inappropriate content on this share link
                </p>
                <textarea
                  required
                  minLength={3}
                  maxLength={200}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Briefly describe what seems unsafe or abusive (3-200 chars)..."
                  className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 p-2.5 text-xs text-white placeholder:text-slate-400"
                  rows={2}
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-300">
                    {reportStatus ?? ""}
                  </span>
                  <button
                    type="submit"
                    className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            ) : null}

            <TryYoursCta
              edition="christmas"
              shareCode={space.share_code}
              isAuthenticated={isAuthenticated}
              ownerName={owner.display_name}
            />
          </div>
        ) : (
        <div className={`${cardSurface} cinema-beat-1 p-4 sm:p-8`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-widest ${
                  isChristmas
                    ? "border-[#c4b5fd]/45 bg-[#0c1f40]/80 text-[#eef6ff]"
                    : "border-violet-400/45 bg-violet-500/15 text-[#ede9fe]"
                }`}
              >
                {isChristmas ? (
                  <TreePine className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                )}
                <span>
                  {isChristmas ? "Christmas 2026" : "New Year Edition"} ·{" "}
                  {space.season_year}
                </span>
              </span>
              <h1 className="font-display mt-3 text-3xl italic text-white sm:text-4xl">
                {space.title || `${owner.display_name}'s GridSpark Page`}
              </h1>
              <p className="mt-1 text-sm text-slate-200/85">
                Hosted by <span className="font-semibold text-white">{owner.display_name}</span>{" "}
                <span className="text-slate-300/80">(@{owner.username})</span>
                {owner.student_tag ? (
                  <span className="ml-2 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-slate-200">
                    {owner.student_tag}
                  </span>
                ) : null}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {passcodeUnlocked ? (
                <button
                  type="button"
                  disabled={newYearSyncing}
                  onClick={() => void refreshNewYearState(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/35 bg-violet-500/15 px-3.5 py-1.5 text-xs font-medium text-[#ede9fe] transition hover:bg-violet-500/25 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${newYearSyncing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{newYearSyncing ? "Syncing..." : "Refresh"}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setReportOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Report</span>
              </button>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-300/90">
            No account needed for guest activities. Private messages are exclusive to The Unsaid Chapter.
          </p>

          <div className="mt-4">
            <TryYoursCta
              edition="new-year"
              shareCode={space.share_code}
              isAuthenticated={isAuthenticated}
              ownerName={owner.display_name}
            />
          </div>

          {reportOpen ? (
            <form
              onSubmit={handleGuestReport}
              className="mt-4 rounded-2xl border border-rose-300/30 bg-black/30 p-4 text-left"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-rose-200">
                  Report inappropriate content on this share link
                </p>
                {bestieQuiz || bingoBoard ? (
                  <select
                    aria-label="Target item"
                    value={reportTarget.table}
                    onChange={(e) => {
                      const val = e.target.value as
                        | "user_spaces"
                        | "bestie_quizzes"
                        | "prediction_bingo_boards";
                      const id =
                        val === "bestie_quizzes" && bestieQuiz
                          ? bestieQuiz.id
                          : val === "prediction_bingo_boards" && bingoBoard
                            ? bingoBoard.id
                            : space.id;
                      setReportTarget({ table: val, id });
                    }}
                    className="rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-xs text-white"
                  >
                    <option value="user_spaces">Overall Page</option>
                    {bestieQuiz ? (
                      <option value="bestie_quizzes">Bestie Check Quiz</option>
                    ) : null}
                    {bingoBoard ? (
                      <option value="prediction_bingo_boards">
                        2027 Bingo Board
                      </option>
                    ) : null}
                  </select>
                ) : null}
              </div>
              <textarea
                required
                minLength={3}
                maxLength={200}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Briefly describe what seems unsafe or abusive (3-200 chars)..."
                className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 p-2.5 text-xs text-white placeholder:text-slate-400"
                rows={2}
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300">
                  {reportStatus ?? ""}
                </span>
                <button
                  type="submit"
                  className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Submit Report
                </button>
              </div>
            </form>
          ) : null}
        </div>
        )}

        {/* Paused Banner (New Year anonymous forms only) or Passcode Gate */}
        {!isChristmas && !space.accepting_responses ? (
          <div className={`${cardSurface} p-8 text-center`}>
            <AlertTriangle
              className="mx-auto h-8 w-8 text-amber-300"
              aria-hidden="true"
            />
            <h2 className="font-display mt-3 text-2xl italic text-white">
              Responses Are Currently Paused
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {owner.display_name} has temporarily closed new submissions for this seasonal page.
            </p>
          </div>
        ) : !passcodeUnlocked ? (
          <form
            onSubmit={handleUnlockPasscode}
            className={`${cardSurface} mx-auto max-w-md p-8 text-center`}
          >
            <Lock className="mx-auto h-8 w-8 text-amber-200" aria-hidden="true" />
            <h2 className="font-display mt-3 text-2xl italic text-white">
              Friend-Group Passcode
            </h2>
            <p className="mt-2 text-xs text-slate-300">
              Enter the passcode shared by {owner.display_name} to participate.
            </p>
            <input
              type="password"
              required
              maxLength={32}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode"
              className="poly-input mt-4 w-full rounded-full px-4 py-2.5 text-center text-sm text-white"
            />
            {passcodeError ? (
              <p role="alert" className="mt-2 text-xs text-rose-300">
                {passcodeError}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={verifyingPasscode}
              className={`${ctaClass} mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold`}
            >
              <Unlock className="h-4 w-4" aria-hidden="true" />
              <span>{verifyingPasscode ? "Checking..." : "Unlock Page"}</span>
            </button>
          </form>
        ) : (
          <>
            <SharedVisitorHero
              shareCode={space.share_code}
              edition={space.edition}
              ownerName={owner.display_name}
              spaceTitle={space.title}
              personalMessage={personalMessage}
              personalMessageSourceLabel={personalMessageSourceLabel}
              sealedNotesCount={sealedNotesCount}
              giftsCount={giftsCount}
              premiereLocked={
                !isChristmas && Boolean(snapshot.midnightPremiere && !snapshot.midnightPremiere.isUnlocked)
              }
              availableTabKeys={availableTabKeys}
              activeTab={activeTab}
              onSelectExperience={handleSelectExperience}
            />

            {/* Feature Selector — Large tactile cards on mobile, sleek pills on sm+ */}
            <div
              role="tablist"
              aria-label="Seasonal experiences"
              className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:gap-2"
            >
              {availableTabs.map((tab) => {
                const selected = activeTab === tab.key;
                if (isChristmas) {
                  const isUnsaid = tab.key === "unsaid_chapter";
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveTab(tab.key);
                        setFeedback(null);
                      }}
                      className={`group flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.985] sm:min-h-0 sm:w-auto sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2 sm:text-xs sm:font-semibold ${
                        selected
                          ? "christmas-nav-pill-active text-[#fff6e5] shadow-[0_10px_28px_rgba(230,188,115,0.22)] sm:shadow-none"
                          : isUnsaid
                            ? "border border-[#e6bc73]/45 bg-[linear-gradient(135deg,rgba(79,11,26,0.75)_0%,rgba(13,66,45,0.45)_100%)] text-[#fff6e5] shadow-[0_8px_22px_rgba(230,188,115,0.12)] sm:border-white/15 sm:bg-white/5 sm:bg-none sm:text-slate-200 sm:shadow-none sm:hover:bg-white/10"
                            : "border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/10 sm:bg-white/5 sm:text-slate-200"
                      }`}
                    >
                      <span
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border sm:h-auto sm:w-auto sm:rounded-none sm:border-0 sm:bg-transparent ${
                          selected
                            ? "border-[#e6bc73]/55 bg-[#e6bc73]/20"
                            : "border-white/15 bg-black/25"
                        }`}
                      >
                        {tab.key === "unsaid_chapter" ? (
                          <Heart className="h-5 w-5 text-rose-300 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        ) : tab.key === "virtual_christmas_tree" ? (
                          <TreePine className="h-5 w-5 text-emerald-300 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        ) : tab.key === "friendship_awards" ? (
                          <Award className="h-5 w-5 text-[#f5d594] sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        ) : (
                          <Gift className="h-5 w-5 text-[#f5d594] sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 sm:flex-none">
                        <span className="block text-[15px] font-bold leading-snug sm:text-xs sm:font-semibold">
                          {tab.key === "virtual_christmas_tree"
                            ? "Our Virtual Christmas Tree 🎄"
                            : tab.title}
                        </span>
                        <span className="mt-0.5 block text-xs font-normal text-slate-200/80 sm:hidden">
                          {tab.description}
                        </span>
                      </span>
                    </button>
                  );
                }
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveTab(tab.key);
                      setFeedback(null);
                    }}
                    className={`group flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.985] sm:min-h-0 sm:w-auto sm:rounded-full sm:px-4 sm:py-2 sm:text-sm sm:font-semibold ${
                      selected
                        ? "nav-pill-active text-white shadow-[0_10px_28px_rgba(139,92,246,0.28)] sm:shadow-none"
                        : "border border-violet-300/25 bg-[linear-gradient(135deg,rgba(19,21,54,0.85)_0%,rgba(49,26,92,0.45)_100%)] text-slate-100 hover:bg-white/10 sm:border-white/15 sm:bg-white/5 sm:bg-none sm:text-slate-200"
                    }`}
                  >
                    <span
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border sm:hidden ${
                        selected
                          ? "border-violet-300/55 bg-violet-400/20"
                          : "border-white/15 bg-black/25"
                      }`}
                    >
                      <Sparkles className="h-5 w-5 text-violet-200" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 sm:flex-none">
                      <span className="block text-[15px] font-bold leading-snug sm:text-sm sm:font-semibold">
                        {tab.title}
                      </span>
                      <span className="mt-0.5 block text-xs font-normal text-slate-200/80 sm:hidden">
                        {tab.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {feedback ? (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
                  feedback.type === "success"
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-100"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            ) : null}

            {/* Active Feature Workspace — zero extra outer box on Christmas so every tab matches owner 1:1 */}
            <div
              id="shared-experience-workspace"
              className={
                isChristmas && christmasExperience
                  ? "scroll-mt-4"
                  : `${featureSurface} scroll-mt-4 p-4 sm:p-8 lg:p-10`
              }
            >
              {activeCustomPrompt ? (
                <div className="mb-5 rounded-2xl border border-white/15 bg-black/25 px-4 py-3 text-sm text-amber-100">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-200/80">
                    {owner.display_name}&apos;s Prompt:
                  </span>{" "}
                  {activeCustomPrompt}
                </div>
              ) : null}

              {/* CHRISTMAS 2026: OWNER'S PREPARED EXPERIENCE (Read-only notes, actual tree, actual awards, unwrap + reply gifts) */}
              {isChristmas && christmasExperience ? (
                <ChristmasSharedExperience
                  shareCode={space.share_code}
                  ownerName={owner.display_name}
                  space={{
                    id: space.id,
                    owner_id: space.owner_id,
                    edition: "christmas",
                    season_year: space.season_year,
                    title: space.title,
                    share_code: space.share_code,
                    has_passcode: space.has_passcode,
                    accepting_responses: space.accepting_responses,
                    unboxing_unlocked: space.unboxing_unlocked,
                    unlock_at: space.unlock_at,
                    premiere_timezone: space.premiere_timezone,
                    created_at: "",
                    updated_at: "",
                    features: [],
                    role: "partner",
                  }}
                  activeTab={
                    activeTab === "virtual_christmas_tree" ||
                    activeTab === "friendship_awards" ||
                    activeTab === "christmas_unboxing"
                      ? activeTab
                      : "unsaid_chapter"
                  }
                  experience={christmasExperience}
                />
              ) : null}

              {newYearSyncError && !isChristmas ? (
                <div
                  role="alert"
                  className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{newYearSyncError}</span>
                </div>
              ) : null}

              {/* NEW YEAR: BESTIE CHECK */}
              {!isChristmas && activeTab === "bestie_check" ? (
                <div className="space-y-6">
                  {liveBestieQuizId ? (
                  <form onSubmit={handleBestieSubmit} className="space-y-5">
                    <div className="flex items-center gap-2.5">
                      <Users className="h-5 w-5 text-[#a78bfa]" />
                      <h2 className="font-display text-2xl italic text-white">
                        {liveBestieQuizTitle}
                      </h2>
                    </div>

                    {bResult ? (
                      (() => {
                        const resultSummary = getBestieScoreReaction(
                          bResult.score,
                          bResult.total_questions
                        );
                        return (
                          <div className="rounded-2xl border border-violet-400/40 bg-gradient-to-br from-violet-400/25 via-[#a78bfa]/15 to-amber-500/15 p-6 text-center space-y-2">
                            <p className="text-xs uppercase tracking-widest text-[#a78bfa]">
                              Your Bestie Check Score
                            </p>
                            <p className="font-display text-4xl italic text-white">
                              {bResult.score} / {bResult.total_questions} ({resultSummary.percentage}%)
                            </p>
                            <p className="text-base font-bold text-amber-100">
                              {resultSummary.reaction}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setBResult(null);
                                setBAnswers({});
                                setBCurrentIndex(0);
                              }}
                              className="mt-3 rounded-full border border-white/20 px-4 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                            >
                              Retake Check
                            </button>
                          </div>
                        );
                      })()
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="b-name"
                            className="block text-xs font-medium text-[#a78bfa]"
                          >
                            Your Name (1-32 chars)
                          </label>
                          <input
                            id="b-name"
                            type="text"
                            required
                            maxLength={32}
                            value={bName}
                            onChange={(e) => setBName(e.target.value)}
                            placeholder="e.g., Aarav"
                            className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white"
                          />
                        </div>

                        {quizLoading ? (
                          <p className="py-4 text-xs text-slate-300">
                            Loading quiz questions...
                          </p>
                        ) : loadedQuestions.length > 0 ? (
                          (() => {
                            const safeIdx = Math.min(
                              bCurrentIndex,
                              loadedQuestions.length - 1
                            );
                            const currentQ = loadedQuestions[safeIdx];
                            const currentCategory = getBestieQuestionCategory(
                              currentQ.prompt
                            );
                            const answeredCount = Object.keys(bAnswers).length;
                            const allAnswered =
                              answeredCount === loadedQuestions.length;
                            const chosenForCurrent = bAnswers[safeIdx];
                            return (
                              <div className="space-y-4">
                                {/* Progress Header & Step Navigation */}
                                <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-3.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#a78bfa]">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold">
                                        Question {safeIdx + 1} of{" "}
                                        {loadedQuestions.length}
                                      </span>
                                      {currentCategory ? (
                                        <span className="rounded-full border border-violet-300/35 bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#ede9fe]">
                                          {currentCategory}
                                        </span>
                                      ) : null}
                                    </div>
                                    <span>
                                      {answeredCount}/{loadedQuestions.length}{" "}
                                      answered
                                    </span>
                                  </div>
                                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/50">
                                    <div
                                      className="h-full rounded-full bg-gradient-to-r from-[#8b5cf6] via-[#a78bfa] to-[#38bdf8] transition-all duration-300"
                                      style={{
                                        width: `${Math.round(((safeIdx + 1) / loadedQuestions.length) * 100)}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {loadedQuestions.map((_, dotIdx) => {
                                      const isAnswered =
                                        bAnswers[dotIdx] !== undefined;
                                      const isCurrent = dotIdx === safeIdx;
                                      return (
                                        <button
                                          key={dotIdx}
                                          type="button"
                                          onClick={() =>
                                            setBCurrentIndex(dotIdx)
                                          }
                                          aria-label={`Jump to question ${dotIdx + 1}`}
                                          className={`h-7 min-w-[28px] rounded-full border px-2 text-[11px] font-semibold transition ${
                                            isCurrent
                                              ? "border-[#a78bfa] bg-[#a78bfa] text-white"
                                              : isAnswered
                                                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                                                : "border-white/15 bg-black/30 text-slate-300 hover:bg-white/10"
                                          }`}
                                        >
                                          {dotIdx + 1}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Active Single Question Card */}
                                <fieldset
                                  key={safeIdx}
                                  className="rounded-2xl border border-white/15 bg-black/30 p-4 sm:p-5 transition-all duration-300"
                                >
                                  <legend className="px-1.5 text-sm font-semibold text-white sm:text-base">
                                    {safeIdx + 1}. {currentQ.prompt}
                                  </legend>
                                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                                    {currentQ.options.map((opt, optIdx) => {
                                      const idx =
                                        optIdx as BestieQuestionOptionIndex;
                                      const chosen = bAnswers[safeIdx] === idx;
                                      return (
                                        <button
                                          key={optIdx}
                                          type="button"
                                          onClick={() =>
                                            setBAnswers((prev) => ({
                                              ...prev,
                                              [safeIdx]: idx,
                                            }))
                                          }
                                          className={`rounded-xl border px-3.5 py-2.5 text-left text-xs transition duration-200 active:scale-[0.98] sm:text-sm ${
                                            chosen
                                              ? "border-[#a78bfa] bg-violet-500/35 font-semibold text-white shadow-[0_0_18px_rgba(139,92,246,0.32)]"
                                              : "border-white/15 bg-black/30 text-slate-200 hover:-translate-y-0.5 hover:border-violet-300/40 hover:bg-white/10"
                                          }`}
                                        >
                                          {opt}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {chosenForCurrent !== undefined ? (
                                    <p className="mt-3 text-xs font-medium text-amber-200/95">
                                      {getBestiePickReaction(chosenForCurrent + safeIdx)}
                                    </p>
                                  ) : null}
                                </fieldset>

                                {/* Step Controls */}
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={safeIdx === 0}
                                      onClick={() =>
                                        setBCurrentIndex((i) =>
                                          Math.max(0, i - 1)
                                        )
                                      }
                                      className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40"
                                    >
                                      Previous
                                    </button>
                                    {safeIdx < loadedQuestions.length - 1 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setBCurrentIndex((i) =>
                                            Math.min(
                                              loadedQuestions.length - 1,
                                              i + 1
                                            )
                                          )
                                        }
                                        className="rounded-full bg-violet-500/80 px-4 py-2 text-xs font-semibold text-white hover:bg-[#a78bfa]"
                                      >
                                        Next Question
                                      </button>
                                    ) : null}
                                  </div>

                                  <button
                                    type="submit"
                                    disabled={submitting || !allAnswered}
                                    className={`${ctaClass} inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold disabled:opacity-50`}
                                  >
                                    <Send
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {submitting
                                        ? "Scoring..."
                                        : "Submit Bestie Check"}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            );
                          })()
                        ) : null}
                      </>
                    )}
                  </form>
                  ) : (
                    <p className="py-6 text-center text-sm text-slate-300">
                      {owner.display_name} hasn&apos;t published their Bestie Check questions yet.
                    </p>
                  )}

                  {/* Persisted Friend Scores from Supabase */}
                  {savedBestieAttempts.length > 0 ? (
                    <div className="rounded-2xl border border-violet-400/25 bg-black/25 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl italic text-white">
                          Saved Friend Scores ({savedBestieAttempts.length})
                        </h3>
                        <span className="text-[11px] text-emerald-200/90">
                          Synced from database
                        </span>
                      </div>
                      <div className="space-y-2">
                        {savedBestieAttempts.map((a) => {
                          const summary = getBestieScoreReaction(
                            a.score,
                            a.total_questions
                          );
                          return (
                            <div
                              key={a.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5"
                            >
                              <div>
                                <span className="font-semibold text-white">
                                  {a.guest_name}
                                </span>
                                <span className="ml-2.5 rounded-full bg-violet-500/25 px-2.5 py-0.5 text-xs font-semibold text-[#ede9fe]">
                                  {a.score} / {a.total_questions} ({summary.percentage}%)
                                </span>
                                <p className="mt-0.5 text-xs text-violet-300/90">
                                  {summary.reaction}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {new Date(a.created_at).toLocaleString("en-IN", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                  timeZone: "Asia/Kolkata",
                                })}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* NEW YEAR: 2027 PREDICTION BINGO */}
              {!isChristmas && activeTab === "prediction_bingo" ? (
                <div className="space-y-6">
                  {liveBingoBoard ? (
                  (() => {
                    const sortedTiles = liveBingoBoard.tiles
                      .slice()
                      .sort((a, b) => a.index - b.index);
                    const ownerDoneSet = new Set(
                      sortedTiles
                        .filter((t) => t.is_completed_by_owner)
                        .map((t) => t.index)
                    );
                    const guestLineStatus = detectCompletedBingoLines(
                      new Set(gSelected)
                    );
                    const ownerLineStatus =
                      detectCompletedBingoLines(ownerDoneSet);
                    return (
                      <form onSubmit={handleBingoSubmit} className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <Grid3X3 className="h-5 w-5 text-[#a78bfa]" />
                            <h2 className="font-display text-2xl italic text-white">
                              Stamp 2027 Predictions ({gSelected.length}/16)
                            </h2>
                          </div>
                          {ownerLineStatus.completedCount > 0 ? (
                            <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                              {owner.display_name}&apos;s progress:{" "}
                              {ownerLineStatus.completedCount}/16 happened
                            </span>
                          ) : null}
                        </div>

                        <p className="text-xs text-slate-300">
                          Tap every square you predict will happen for{" "}
                          {owner.display_name} in 2027. Complete rows, columns,
                          or diagonals for Bingo!
                        </p>

                        {guestLineStatus.isFullBoard ? (
                          <div className="rounded-xl border border-amber-300/60 bg-amber-500/20 p-3 text-xs font-semibold text-amber-100">
                            🎉 16/16 FULL BOARD PREDICTION! You believe every single dream will come true! 🏆
                          </div>
                        ) : guestLineStatus.completedLines.length > 0 ? (
                          <div className="rounded-xl border border-violet-400/50 bg-violet-500/20 p-3 text-xs font-semibold text-[#ede9fe]">
                            ✨ BINGO LINE! Completed:{" "}
                            {guestLineStatus.completedLines.join(", ")}!
                          </div>
                        ) : null}

                        <div
                          data-testid="guest-bingo-grid"
                          className="mx-auto grid w-full max-w-[440px] grid-cols-4 gap-1.5 sm:max-w-none sm:gap-2.5 md:gap-3"
                        >
                          {sortedTiles.map((tile) => {
                            const picked = gSelected.includes(tile.index);
                            const inGuestLine =
                              guestLineStatus.highlightedTileIndices.has(
                                tile.index
                              );
                            return (
                              <button
                                key={tile.index}
                                type="button"
                                data-testid="guest-bingo-cell"
                                aria-pressed={picked}
                                aria-label={`Tile ${tile.index + 1}: ${tile.label}${picked ? " (stamped)" : ""}${tile.is_completed_by_owner ? " (happened)" : ""}`}
                                onClick={() => toggleBingoIndex(tile.index)}
                                className={`relative flex aspect-square min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl border p-1 text-center text-xs transition-all duration-200 motion-safe:active:scale-95 sm:aspect-auto sm:min-h-[120px] sm:justify-between sm:rounded-2xl sm:p-3 ${
                                  inGuestLine
                                    ? "border-amber-300 bg-gradient-to-br from-violet-400/50 to-amber-500/30 font-semibold text-white shadow-[0_0_20px_rgba(251,191,36,0.36)] ring-1 ring-amber-300/75"
                                    : picked
                                      ? "border-[#a78bfa] bg-violet-500/35 font-semibold text-white shadow-[0_0_16px_rgba(139,92,246,0.35)]"
                                      : tile.is_completed_by_owner
                                        ? "border-emerald-400/60 bg-emerald-500/18 text-emerald-100 hover:bg-emerald-500/24"
                                        : "border-white/15 bg-black/35 text-slate-200 hover:border-violet-300/45 hover:bg-white/[0.06]"
                                }`}
                              >
                                {inGuestLine || picked || tile.is_completed_by_owner ? (
                                  <span
                                    aria-hidden="true"
                                    className={`absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold sm:hidden ${
                                      inGuestLine
                                        ? "bg-amber-300 text-slate-950"
                                        : picked
                                          ? "bg-[#c4b5fd] text-slate-950"
                                          : "bg-emerald-400 text-slate-950"
                                    }`}
                                  >
                                    {inGuestLine || picked ? "★" : "✓"}
                                  </span>
                                ) : null}
                                <span className="hidden text-[9px] uppercase tracking-wider text-violet-300/80 sm:block">
                                  {tile.category ?? "2027"}
                                </span>
                                <div className="flex w-full flex-col items-center justify-center gap-0.5 sm:my-1 sm:gap-1">
                                  <div className="shrink-0 text-sm leading-none min-[360px]:text-base sm:text-lg">
                                    {tile.emoji ?? "✨"}
                                  </div>
                                  <span className="line-clamp-3 w-full break-words pb-[1px] text-[7.5px] font-medium leading-[1.22] min-[360px]:text-[8.5px] min-[400px]:text-[9.5px] sm:line-clamp-none sm:text-xs sm:leading-snug">
                                    {tile.label}
                                  </span>
                                </div>
                                {tile.is_completed_by_owner ? (
                                  <span className="hidden rounded-full bg-emerald-400/25 px-2 py-0.5 text-[9px] font-semibold text-emerald-100 sm:inline-block">
                                    Happened ✓
                                  </span>
                                ) : (
                                  <span className="hidden text-[9px] text-slate-400 sm:block">
                                    {picked ? "Stamped ★" : "Tap to stamp"}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-[#a78bfa]">
                              Your Name (1-32 chars)
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={32}
                              value={gAlias}
                              onChange={(e) => setGAlias(e.target.value)}
                              placeholder="e.g., Diya"
                              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#a78bfa]">
                              Bonus Custom Prediction (Optional, max 120)
                            </label>
                            <input
                              type="text"
                              maxLength={120}
                              value={gCustomPrediction}
                              onChange={(e) =>
                                setGCustomPrediction(e.target.value)
                              }
                              placeholder="e.g., Wins the hackathon!"
                              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className={`${ctaClass} inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold disabled:opacity-50`}
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {submitting ? "Stamping..." : "Stamp Predictions"}
                          </span>
                        </button>
                      </form>
                    );
                  })()
                  ) : (
                    <p className="py-6 text-center text-sm text-slate-300">
                      {owner.display_name} hasn&apos;t set up their 2027 Bingo board yet.
                    </p>
                  )}

                  {/* Persisted Bingo Predictions from Supabase */}
                  {savedBingoStamps.length > 0 ? (
                    <div className="rounded-2xl border border-violet-400/25 bg-black/25 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl italic text-white">
                          Saved 2027 Predictions ({savedBingoStamps.length})
                        </h3>
                        <span className="text-[11px] text-emerald-200/90">
                          Synced from database
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {savedBingoStamps.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-white">
                                {s.guest_alias} stamped {s.selected_indices.length} tile(s)
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(s.created_at).toLocaleString("en-IN", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                  timeZone: "Asia/Kolkata",
                                })}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {s.selected_indices.map((idx) => (
                                <span
                                  key={idx}
                                  className="rounded-full border border-violet-400/30 bg-violet-500/20 px-2.5 py-0.5 text-[11px] text-[#ede9fe]"
                                >
                                  {liveBingoBoard?.tiles.find((t) => t.index === idx)
                                    ?.label ?? `#${idx + 1}`}
                                </span>
                              ))}
                            </div>
                            {s.custom_prediction ? (
                              <p className="text-xs text-amber-200">
                                Bonus prediction: {s.custom_prediction}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* NEW YEAR: 2027 RESOLUTIONS (only owner-marked Public-Ready resolutions; private ones stay strictly hidden) */}
              {!isChristmas && activeTab === "resolution_2027" ? (
                publicResolutions.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Clapperboard className="h-5 w-5 text-amber-200" />
                        <h2 className="font-display text-2xl italic text-white">
                          {owner.display_name}&apos;s Shared 2027 Resolutions (
                          {publicResolutions.length})
                        </h2>
                      </div>
                      <span className="text-[11px] text-emerald-200/90">
                        Synced from database · Private goals stay hidden
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {publicResolutions.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                                r.is_completed
                                  ? "border-emerald-400 bg-emerald-500/30 text-emerald-200"
                                  : "border-white/25 text-transparent"
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                            <div>
                              <p
                                className={`text-sm font-medium ${
                                  r.is_completed
                                    ? "text-slate-400 line-through"
                                    : "text-white"
                                }`}
                              >
                                {r.title}
                              </p>
                              <span className="text-[11px] uppercase tracking-wider text-violet-300/80">
                                {r.category} · {r.is_completed ? "Completed" : "In Progress"}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 py-4 text-center">
                    <Clapperboard className="mx-auto h-9 w-9 text-amber-200" />
                    <h2 className="font-display text-2xl italic text-white">
                      Private 2027 Resolutions Vault
                    </h2>
                    <p className="mx-auto max-w-md text-sm text-slate-300">
                      {owner.display_name}&apos;s 2027 resolutions are strictly private.
                    </p>
                  </div>
                )
              ) : null}

              {!isChristmas && activeTab === "midnight_premiere" ? (
                premiereLoading && !premierePlayback ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#f5d58a]" />
                    <span>Dimming the lights...</span>
                  </div>
                ) : (
                  <ChunkErrorBoundary title="Couldn't load Our Story cinema">
                    <MidnightPremiereCinema
                      ownerName={owner.display_name}
                      playback={premierePlayback}
                      shareCode={space.share_code}
                      passcode={passcode}
                      hasPasscode={space.has_passcode}
                      onRequestRefreshPlayback={() => void fetchPremierePlayback()}
                      onReactionsUpdated={(next) =>
                        setPremierePlayback((prev) =>
                          prev ? { ...prev, reactions: next } : prev
                        )
                      }
                    />
                  </ChunkErrorBoundary>
                )
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
