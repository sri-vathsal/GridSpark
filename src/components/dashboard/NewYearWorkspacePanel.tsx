"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Clapperboard,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  Eye,
  Film,
  Grid3X3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  Users,
  X,
} from "lucide-react";
import type {
  BestieAttemptRow,
  BestieQuestionOptionIndex,
  BestieQuizQuestion,
  BestieQuizRow,
  BingoPredictionCategory,
  MidnightPremiereVideoRow,
  ModerationTargetTable,
  PredictionBingoBoardRow,
  PredictionBingoStampRow,
  PredictionBingoTile,
  ResolutionCategory,
  ResolutionRow,
} from "@/types/database";
import type { SafeOwnerSpace } from "@/types/domain";
import {
  DEFAULT_PREMIERE_DATE,
  DEFAULT_PREMIERE_TIME,
  DEFAULT_PREMIERE_TIMEZONE,
  PREMIERE_TIMEZONE_OPTIONS,
  formatFileSizeMB,
  formatScheduledInTimezone,
  formatVideoDuration,
  utcIsoToWallClock,
  validatePremiereFileCandidate,
  wallClockToUtcIso,
} from "@/lib/premiere-video";
import {
  BESTIE_GENZ_QUESTION_BANK,
  BESTIE_QUESTION_CATEGORIES,
  type BestieQuestionCategory,
  generateBestieQuestions,
  getBestieScoreReaction,
  replaceSingleBestieQuestion,
} from "@/lib/bestie-bank";
import {
  BINGO_EMOJI_CHOICES,
  BINGO_PREDICTION_CATEGORIES,
  BINGO_PREDICTION_LIBRARY,
  detectCompletedBingoLines,
  generateBalancedBingoBoard,
  replaceSingleBingoTile,
} from "@/lib/bingo-bank";
import { safeApiRequest } from "@/lib/client-api";
import { retryDynamicImport } from "@/lib/lazy-import";
import { ChunkErrorBoundary } from "@/components/common/ChunkErrorBoundary";

const PremiereExperienceStudio = dynamic(
  () =>
    retryDynamicImport(() =>
      import("@/components/premiere/PremiereExperienceStudio").then(
        (m) => m.PremiereExperienceStudio
      )
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-[28px] border border-[#d9ae55]/30 bg-[#06060a]/90 p-8 text-center text-xs text-[#f5d58a]">
        Loading Our Story Studio...
      </div>
    ),
  }
);

type NewYearSubTab =
  | "bestie_check"
  | "prediction_bingo"
  | "resolution_2027"
  | "midnight_premiere";

function makeDeterministicStarterQuestions(): BestieQuizQuestion[] {
  return BESTIE_GENZ_QUESTION_BANK.slice(0, 10).map((q) => ({
    prompt: q.prompt,
    options: [...q.options] as [string, string, string, string],
    correctIndex: 0,
  }));
}

function makeDefaultBingoTiles(): PredictionBingoTile[] {
  // Deterministic 16-tile starter across categories for SSR hydration safety;
  // randomized cleanly on client mount when no saved board exists yet.
  const picked: PredictionBingoTile[] = [];
  const used = new Set<string>();
  for (const cat of BINGO_PREDICTION_CATEGORIES) {
    const items = BINGO_PREDICTION_LIBRARY.filter((i) => i.category === cat).slice(0, 3);
    for (const item of items) {
      if (picked.length >= 16) break;
      if (!used.has(item.label)) {
        used.add(item.label);
        picked.push({
          index: picked.length,
          label: item.label,
          emoji: item.emoji,
          category: item.category,
          is_completed_by_owner: false,
        });
      }
    }
  }
  return picked.slice(0, 16);
}

export function NewYearWorkspacePanel({
  space,
  quiz,
  attempts,
  board,
  stamps,
  resolutions,
  premiereVideo,
  premierePreviewUrl,
  initialSubTab,
  onQuizUpdated,
  onAttemptsChange,
  onBoardUpdated,
  onStampsChange,
  onResolutionsChange,
  onPremiereVideoUpdated,
  onSpaceUpdated,
  onReportTarget,
}: {
  space: SafeOwnerSpace;
  quiz: BestieQuizRow | null;
  attempts: BestieAttemptRow[];
  board: PredictionBingoBoardRow | null;
  stamps: PredictionBingoStampRow[];
  resolutions: ResolutionRow[];
  premiereVideo?: MidnightPremiereVideoRow | null;
  premierePreviewUrl?: string | null;
  initialSubTab?: NewYearSubTab;
  onQuizUpdated: (q: BestieQuizRow) => void;
  onAttemptsChange: (next: BestieAttemptRow[]) => void;
  onBoardUpdated: (b: PredictionBingoBoardRow) => void;
  onStampsChange: (next: PredictionBingoStampRow[]) => void;
  onResolutionsChange: (next: ResolutionRow[]) => void;
  onPremiereVideoUpdated?: (
    video: MidnightPremiereVideoRow | null,
    previewUrl: string | null
  ) => void;
  onSpaceUpdated: (s: SafeOwnerSpace) => void;
  onReportTarget: (
    targetTable: Extract<
      ModerationTargetTable,
      "bestie_attempts" | "prediction_bingo_stamps"
    >,
    targetId: string
  ) => void;
}) {
  const [tab, setTab] = useState<NewYearSubTab>(
    initialSubTab ?? "bestie_check"
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [quizDirty, setQuizDirty] = useState(false);
  const [boardDirty, setBoardDirty] = useState(false);
  const [quizSyncState, setQuizSyncState] = useState<
    "idle" | "saving" | "saved" | "error"
  >(() => (quiz ? "saved" : "idle"));
  const [quizSyncError, setQuizSyncError] = useState<string | null>(null);
  const [boardSyncState, setBoardSyncState] = useState<
    "idle" | "saving" | "saved" | "error"
  >(() => (board ? "saved" : "idle"));
  const [boardSyncError, setBoardSyncError] = useState<string | null>(null);
  const quizUpdatedAtRef = useRef<string | null>(quiz?.updated_at ?? null);
  const boardUpdatedAtRef = useRef<string | null>(board?.updated_at ?? null);
  const quizSavingRef = useRef(false);
  const boardSavingRef = useRef(false);
  const lastSavedQuizJsonRef = useRef<string | null>(
    quiz && quiz.questions.length > 0
      ? JSON.stringify({
          title: quiz.title.trim(),
          questions: quiz.questions.map((q) => ({
            prompt: q.prompt.trim(),
            options: q.options.map((o) => o.trim()),
            correctIndex: q.correctIndex,
          })),
        })
      : null
  );
  const lastSavedBoardJsonRef = useRef<string | null>(
    board && board.tiles.length === 16
      ? JSON.stringify(
          board.tiles
            .slice()
            .sort((a, b) => a.index - b.index)
            .map((t) => ({ ...t, label: t.label.trim() }))
        )
      : null
  );
  const quizReadyToAutoSaveRef = useRef(Boolean(quiz));
  const boardReadyToAutoSaveRef = useRef(Boolean(board));

  // Bestie Quiz Builder Draft
  const [quizTitle, setQuizTitle] = useState(quiz?.title ?? "Bestie Check");
  const [questions, setQuestions] = useState<BestieQuizQuestion[]>(
    quiz?.questions.length
      ? quiz.questions
      : makeDeterministicStarterQuestions()
  );
  const [questionCount, setQuestionCount] = useState<5 | 10 | 15>(() => {
    const len = quiz?.questions.length ?? 10;
    if (len === 5 || len === 10 || len === 15) return len;
    return 10;
  });
  const [surpriseMe, setSurpriseMe] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState<
    BestieQuestionCategory[]
  >([]);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(
    null
  );
  const [confirmQuizRegenerate, setConfirmQuizRegenerate] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [customOptions, setCustomOptions] = useState<[string, string, string, string]>([
    "",
    "",
    "",
    "",
  ]);
  const [customCorrectIndex, setCustomCorrectIndex] =
    useState<BestieQuestionOptionIndex>(0);
  const [showCustomQuestionForm, setShowCustomQuestionForm] = useState(false);
  const didAutoInitQuizRef = useRef(false);

  // Bingo Board Draft
  const [tiles, setTiles] = useState<PredictionBingoTile[]>(
    board?.tiles.length === 16
      ? board.tiles
          .slice()
          .sort((a, b) => a.index - b.index)
      : makeDefaultBingoTiles()
  );
  const [customizeBingoMode, setCustomizeBingoMode] = useState(false);
  const [bingoRegenerateDialogOpen, setBingoRegenerateDialogOpen] =
    useState(false);
  const [customBingoLabel, setCustomBingoLabel] = useState("");
  const [customBingoEmoji, setCustomBingoEmoji] = useState("✨");
  const [customBingoCategory, setCustomBingoCategory] =
    useState<BingoPredictionCategory>("PERSONAL LIFE");
  const [customBingoSlotIndex, setCustomBingoSlotIndex] = useState<number>(0);
  const didAutoInitBoardRef = useRef(false);

  // Randomize fresh unsaved Bestie quiz / Bingo board after client hydration so SSR stays deterministic
  useEffect(() => {
    if (!quiz && !didAutoInitQuizRef.current) {
      didAutoInitQuizRef.current = true;
      setQuestions(generateBestieQuestions({ count: 10, categories: "surprise" }));
      quizReadyToAutoSaveRef.current = true;
    } else if (quiz) {
      quizReadyToAutoSaveRef.current = true;
    }
    if (!board && !didAutoInitBoardRef.current) {
      didAutoInitBoardRef.current = true;
      setTiles(generateBalancedBingoBoard());
      boardReadyToAutoSaveRef.current = true;
    } else if (board) {
      boardReadyToAutoSaveRef.current = true;
    }
  }, [quiz, board]);

  // Sync saved server quiz/board updates into local drafts when user has no unsaved edits
  useEffect(() => {
    if (quiz && !quizDirty) {
      quizUpdatedAtRef.current = quiz.updated_at;
      const canonical = JSON.stringify({
        title: quiz.title.trim(),
        questions: quiz.questions.map((q) => ({
          prompt: q.prompt.trim(),
          options: q.options.map((o) => o.trim()),
          correctIndex: q.correctIndex,
        })),
      });
      lastSavedQuizJsonRef.current = canonical;
      setQuizTitle(quiz.title);
      if (quiz.questions.length > 0) {
        setQuestions(quiz.questions);
      }
      setQuizSyncState("saved");
    }
  }, [quiz, quizDirty]);

  useEffect(() => {
    if (board && board.tiles.length === 16 && !boardDirty) {
      boardUpdatedAtRef.current = board.updated_at;
      const sorted = board.tiles.slice().sort((a, b) => a.index - b.index);
      lastSavedBoardJsonRef.current = JSON.stringify(
        sorted.map((t) => ({ ...t, label: t.label.trim() }))
      );
      setTiles(sorted);
      setBoardSyncState("saved");
    }
  }, [board, boardDirty]);

  const completedBingoIndices = useMemo(
    () =>
      new Set(
        tiles.filter((t) => t.is_completed_by_owner).map((t) => t.index)
      ),
    [tiles]
  );

  const bingoLineStatus = useMemo(
    () => detectCompletedBingoLines(completedBingoIndices),
    [completedBingoIndices]
  );

  // Resolution Draft
  const [resTitle, setResTitle] = useState("");
  const [resCategory, setResCategory] =
    useState<ResolutionCategory>("personal");
  const [resPrivate, setResPrivate] = useState(true);

  // Premiere Video & Schedule Draft
  const initialTz =
    premiereVideo?.reveal_timezone ??
    space.premiere_timezone ??
    DEFAULT_PREMIERE_TIMEZONE;
  const initialWall = space.unlock_at
    ? utcIsoToWallClock(space.unlock_at, initialTz)
    : { date: DEFAULT_PREMIERE_DATE, time: DEFAULT_PREMIERE_TIME };

  const [scheduleDate, setScheduleDate] = useState(initialWall.date);
  const [scheduleTime, setScheduleTime] = useState(initialWall.time);
  const [scheduleTimezone, setScheduleTimezone] = useState(initialTz);
  const [videoGreeting, setVideoGreeting] = useState(
    premiereVideo?.greeting_message ??
      "Happy New Year 2027! Thank you for making 2026 unforgettable."
  );
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [localVideoPreviewUrl, setLocalVideoPreviewUrl] = useState<string | null>(
    null
  );
  const [localVideoDuration, setLocalVideoDuration] = useState<number | null>(
    null
  );
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [confirmDeleteVideoOpen, setConfirmDeleteVideoOpen] = useState(false);
  const [previewRecipientOpen, setPreviewRecipientOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const scheduleSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (localVideoPreviewUrl) {
        URL.revokeObjectURL(localVideoPreviewUrl);
      }
    };
  }, [localVideoPreviewUrl]);

  const handleCopyShareUrl = async () => {
    if (typeof window === "undefined") return;
    // Flush any pending auto-saves so the shared link immediately serves the latest edits
    await Promise.all([persistQuizNow(), persistBoardNow()]);
    const url = `${window.location.origin}/p/${space.share_code}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setStatusMsg(`Copied share link: ${url}`);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setStatusMsg(`Share link: ${url}`);
    }
  };

  const applyGeneratedQuestions = (countOverride?: 5 | 10 | 15) => {
    const targetCount = countOverride ?? questionCount;
    const next = generateBestieQuestions({
      count: targetCount,
      categories: surpriseMe ? "surprise" : selectedCategories,
      excludePrompts: questions.map((q) => q.prompt),
    });
    setQuestions(next);
    setQuizDirty(true);
    setEditingQuestionIdx(null);
    setConfirmQuizRegenerate(false);
    setStatusMsg(
      `Generated ${next.length} fun, simple-English questions! Pick your true answers — everything saves automatically.`
    );
  };

  const handleToggleBestieCategory = (cat: BestieQuestionCategory) => {
    setSurpriseMe(false);
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleReplaceBestieQuestion = (targetIdx: number) => {
    const replacement = replaceSingleBestieQuestion(
      questions,
      targetIdx,
      surpriseMe ? "surprise" : selectedCategories
    );
    if (!replacement) {
      setStatusMsg("No other unique question left in the bank right now.");
      return;
    }
    setQuestions((prev) =>
      prev.map((item, idx) => (idx === targetIdx ? replacement : item))
    );
    setQuizDirty(true);
    setStatusMsg(`Replaced Question ${targetIdx + 1} with a fresh one!`);
  };

  const handleAddCustomBestieQuestion = () => {
    const trimmedPrompt = customPrompt.trim();
    const trimmedOpts = customOptions.map((o) => o.trim());
    if (trimmedPrompt.length < 3 || trimmedPrompt.length > 200) {
      setStatusMsg("Custom question prompt must be 3 to 200 characters.");
      return;
    }
    if (trimmedOpts.some((o) => o.length === 0 || o.length > 100)) {
      setStatusMsg("All 4 answer options must be filled in (max 100 chars).");
      return;
    }
    const lowerPrompt = trimmedPrompt.toLowerCase();
    if (questions.some((q) => q.prompt.trim().toLowerCase() === lowerPrompt)) {
      setStatusMsg("That question is already in your quiz.");
      return;
    }
    if (questions.length >= 20) {
      setStatusMsg("Bestie Check supports up to 20 questions per quiz.");
      return;
    }

    setQuestions((prev) => [
      ...prev,
      {
        prompt: trimmedPrompt,
        options: trimmedOpts as [string, string, string, string],
        correctIndex: customCorrectIndex,
      },
    ]);
    setQuizDirty(true);
    setCustomPrompt("");
    setCustomOptions(["", "", "", ""]);
    setCustomCorrectIndex(0);
    setShowCustomQuestionForm(false);
    setStatusMsg("Custom question added! Saving automatically...");
  };

  const persistQuizNow = useCallback(async (): Promise<boolean> => {
    if (quizSavingRef.current) return false;

    const cleanTitle = quizTitle.trim();
    if (cleanTitle.length < 1 || cleanTitle.length > 80 || questions.length === 0) {
      return false;
    }
    const seen = new Set<string>();
    const normalizedQuestions = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const p = q.prompt.trim();
      if (p.length < 3 || p.length > 200) return false;
      if (q.options.some((opt) => opt.trim().length === 0)) return false;
      const key = p.toLowerCase();
      if (seen.has(key)) {
        setQuizSyncState("error");
        setQuizSyncError(`Question ${i + 1} is a duplicate — replace or remove it to auto-save.`);
        return false;
      }
      seen.add(key);
      normalizedQuestions.push({
        prompt: p,
        options: q.options.map((o) => o.trim()),
        correctIndex: q.correctIndex,
      });
    }

    const payloadJson = JSON.stringify({
      title: cleanTitle,
      questions: normalizedQuestions,
    });
    if (payloadJson === lastSavedQuizJsonRef.current) {
      setQuizDirty(false);
      setQuizSyncState("saved");
      setQuizSyncError(null);
      return true;
    }

    quizSavingRef.current = true;
    setQuizSyncState("saving");
    setQuizSyncError(null);
    try {
      const res = await safeApiRequest<{
        quiz?: BestieQuizRow;
        error?: string;
      }>(`/api/spaces/${space.id}/bestie-quiz`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          questions: normalizedQuestions,
          expected_updated_at: quizUpdatedAtRef.current,
        }),
      });
      if (!res.ok || !res.data?.quiz) {
        setQuizSyncState("error");
        setQuizSyncError(res.error ?? "Auto-save failed. Will retry when you edit or click Retry.");
        return false;
      }
      quizUpdatedAtRef.current = res.data.quiz.updated_at;
      lastSavedQuizJsonRef.current = payloadJson;
      setQuizDirty(false);
      setQuizSyncState("saved");
      setQuizSyncError(null);
      onQuizUpdated(res.data.quiz);
      return true;
    } finally {
      quizSavingRef.current = false;
    }
  }, [onQuizUpdated, questions, quizTitle, space.id]);

  // Debounced automatic saving whenever Bestie Check title, questions, or correct answers change
  useEffect(() => {
    if (!quizReadyToAutoSaveRef.current) return;
    const cleanTitle = quizTitle.trim();
    if (cleanTitle.length < 1 || cleanTitle.length > 80 || questions.length === 0) return;
    const currentCanonical = JSON.stringify({
      title: cleanTitle,
      questions: questions.map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()),
        correctIndex: q.correctIndex,
      })),
    });
    if (currentCanonical === lastSavedQuizJsonRef.current) return;

    setQuizDirty(true);
    const delay = lastSavedQuizJsonRef.current === null ? 250 : 700;
    const id = window.setTimeout(() => {
      void persistQuizNow();
    }, delay);
    return () => window.clearTimeout(id);
  }, [quizTitle, questions, persistQuizNow]);

  const handleQuizFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void persistQuizNow();
  };

  const handleToggleAttemptHide = async (attempt: BestieAttemptRow) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ attempt?: BestieAttemptRow }>(
      `/api/bestie-attempts/${attempt.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_hidden: !attempt.is_hidden }),
      }
    );
    if (!res.ok || !res.data?.attempt) {
      setErrorMsg(res.error ?? "Unable to update score visibility.");
      return;
    }
    onAttemptsChange(
      attempts.map((a) => (a.id === attempt.id ? res.data!.attempt! : a))
    );
  };

  const handleDeleteAttempt = async (id: string) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `/api/bestie-attempts/${id}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to delete score.");
      return;
    }
    onAttemptsChange(attempts.filter((a) => a.id !== id));
  };

  const applyRegeneratedBoard = (preserveCompleted: boolean) => {
    const nextTiles = generateBalancedBingoBoard({
      preserveCompletedIndices: preserveCompleted
        ? completedBingoIndices
        : new Set<number>(),
      previousLabels: tiles.map((t) => t.label),
    });
    setTiles(nextTiles);
    setBoardDirty(true);
    setBingoRegenerateDialogOpen(false);
    setStatusMsg(
      preserveCompleted
        ? "Generated a fresh 4×4 board while preserving your completed stamps! Saving automatically..."
        : "Generated a fresh 4×4 Prediction Bingo board! Saving automatically..."
    );
  };

  const handleRequestGenerateOrRegenerateBoard = () => {
    const hasSavedOrProgress =
      board !== null ||
      stamps.length > 0 ||
      tiles.some((t) => t.is_completed_by_owner);

    if (hasSavedOrProgress) {
      setBingoRegenerateDialogOpen(true);
      return;
    }
    applyRegeneratedBoard(false);
  };

  const handleReplaceBingoTile = (targetIndex: number) => {
    const replacement = replaceSingleBingoTile(tiles, targetIndex);
    if (!replacement) {
      setStatusMsg("All available library predictions are already on this board.");
      return;
    }
    setTiles((prev) =>
      prev.map((t) => (t.index === targetIndex ? replacement : t))
    );
    setBoardDirty(true);
    setStatusMsg(`Replaced tile #${targetIndex + 1} with a fresh prediction!`);
  };

  const handleApplyCustomBingoTile = () => {
    const clean = customBingoLabel.trim();
    if (clean.length < 1 || clean.length > 80) {
      setStatusMsg("Custom prediction must be 1 to 80 characters.");
      return;
    }
    const lower = clean.toLowerCase();
    if (
      tiles.some(
        (t) =>
          t.index !== customBingoSlotIndex &&
          t.label.trim().toLowerCase() === lower
      )
    ) {
      setStatusMsg("That prediction already exists on another tile.");
      return;
    }
    setTiles((prev) =>
      prev.map((t) =>
        t.index === customBingoSlotIndex
          ? {
              ...t,
              label: clean,
              emoji: customBingoEmoji || "✨",
              category: customBingoCategory,
            }
          : t
      )
    );
    setBoardDirty(true);
    setCustomBingoLabel("");
    setStatusMsg(
      `Updated Tile #${customBingoSlotIndex + 1} with your custom prediction! Saving automatically...`
    );
  };

  const persistBoardNow = useCallback(async (): Promise<boolean> => {
    if (boardSavingRef.current) return false;
    if (tiles.length !== 16) return false;

    const seenLabels = new Set<string>();
    const normalizedTiles = [];
    for (const t of tiles) {
      const clean = t.label.trim();
      if (!clean || clean.length > 80) return false;
      const key = clean.toLowerCase();
      if (seenLabels.has(key)) {
        setBoardSyncState("error");
        setBoardSyncError(
          `Tile #${t.index + 1} duplicates another prediction — edit or replace it to auto-save.`
        );
        return false;
      }
      seenLabels.add(key);
      normalizedTiles.push({ ...t, label: clean });
    }
    normalizedTiles.sort((a, b) => a.index - b.index);

    const payloadJson = JSON.stringify(normalizedTiles);
    if (payloadJson === lastSavedBoardJsonRef.current) {
      setBoardDirty(false);
      setBoardSyncState("saved");
      setBoardSyncError(null);
      return true;
    }

    boardSavingRef.current = true;
    setBoardSyncState("saving");
    setBoardSyncError(null);
    try {
      const res = await safeApiRequest<{
        board?: PredictionBingoBoardRow;
        error?: string;
      }>(`/api/spaces/${space.id}/bingo-board`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tiles: normalizedTiles,
          expected_updated_at: boardUpdatedAtRef.current,
        }),
      });
      if (!res.ok || !res.data?.board) {
        setBoardSyncState("error");
        setBoardSyncError(
          res.error ?? "Auto-save failed. Will retry when you edit or click Retry."
        );
        return false;
      }
      boardUpdatedAtRef.current = res.data.board.updated_at;
      lastSavedBoardJsonRef.current = payloadJson;
      setBoardDirty(false);
      setBoardSyncState("saved");
      setBoardSyncError(null);
      onBoardUpdated(res.data.board);
      return true;
    } finally {
      boardSavingRef.current = false;
    }
  }, [onBoardUpdated, space.id, tiles]);

  // Debounced automatic saving whenever any Prediction Bingo tile changes
  useEffect(() => {
    if (!boardReadyToAutoSaveRef.current || tiles.length !== 16) return;
    const sortedCanonical = JSON.stringify(
      tiles
        .slice()
        .sort((a, b) => a.index - b.index)
        .map((t) => ({ ...t, label: t.label.trim() }))
    );
    if (sortedCanonical === lastSavedBoardJsonRef.current) return;

    setBoardDirty(true);
    const delay = lastSavedBoardJsonRef.current === null ? 250 : 700;
    const id = window.setTimeout(() => {
      void persistBoardNow();
    }, delay);
    return () => window.clearTimeout(id);
  }, [tiles, persistBoardNow]);

  const handleToggleStampHide = async (stamp: PredictionBingoStampRow) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ stamp?: PredictionBingoStampRow }>(
      `/api/bingo-stamps/${stamp.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_hidden: !stamp.is_hidden }),
      }
    );
    if (!res.ok || !res.data?.stamp) {
      setErrorMsg(res.error ?? "Unable to update Bingo stamp visibility.");
      return;
    }
    onStampsChange(
      stamps.map((s) => (s.id === stamp.id ? res.data!.stamp! : s))
    );
  };

  const handleDeleteStamp = async (id: string) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `/api/bingo-stamps/${id}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to delete Bingo stamp.");
      return;
    }
    onStampsChange(stamps.filter((s) => s.id !== id));
  };

  const handleAddResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const nextSort =
        resolutions.length > 0
          ? Math.max(...resolutions.map((r) => r.sort_order)) + 1
          : 0;
      const res = await safeApiRequest<{
        resolution?: ResolutionRow;
      }>(`/api/spaces/${space.id}/resolutions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: resTitle,
          category: resCategory,
          is_private: resPrivate,
          sort_order: nextSort,
        }),
      });
      if (!res.ok || !res.data?.resolution) {
        setErrorMsg(res.error ?? "Unable to add resolution.");
        return;
      }
      onResolutionsChange([...resolutions, res.data.resolution]);
      setResTitle("");
      setStatusMsg("2027 resolution saved!");
    } finally {
      setSaving(false);
    }
  };

  const handlePatchResolution = async (
    id: string,
    patch: { is_completed?: boolean; is_private?: boolean; sort_order?: number }
  ) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ resolution?: ResolutionRow }>(
      `/api/resolutions/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }
    );
    if (!res.ok || !res.data?.resolution) {
      setErrorMsg(res.error ?? "Unable to update resolution.");
      return;
    }
    onResolutionsChange(
      resolutions
        .map((r) => (r.id === id ? res.data!.resolution! : r))
        .sort((a, b) => a.sort_order - b.sort_order)
    );
  };

  const handleSwapResolutionOrder = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= resolutions.length) return;
    setErrorMsg(null);
    const current = resolutions[idx];
    const target = resolutions[targetIdx];
    const targetOrder =
      current.sort_order === target.sort_order
        ? target.sort_order + dir
        : target.sort_order;
    const currentOrder = current.sort_order;
    const [r1, r2] = await Promise.all([
      safeApiRequest<{ resolution?: ResolutionRow }>(
        `/api/resolutions/${current.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: targetOrder }),
        }
      ),
      safeApiRequest<{ resolution?: ResolutionRow }>(
        `/api/resolutions/${target.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: currentOrder }),
        }
      ),
    ]);
    if (!r1.ok || !r2.ok) {
      setErrorMsg(r1.error ?? r2.error ?? "Unable to reorder resolutions.");
      return;
    }
    onResolutionsChange(
      resolutions
        .map((r) =>
          r.id === current.id && r1.data?.resolution
            ? r1.data.resolution
            : r.id === target.id && r2.data?.resolution
              ? r2.data.resolution
              : r
        )
        .sort((a, b) => a.sort_order - b.sort_order)
    );
  };

  const handleDeleteResolution = async (id: string) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `/api/resolutions/${id}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to delete resolution.");
      return;
    }
    onResolutionsChange(resolutions.filter((r) => r.id !== id));
  };

  const schedulePreviewUtcIso = useMemo(
    () => wallClockToUtcIso(scheduleDate, scheduleTime, scheduleTimezone),
    [scheduleDate, scheduleTime, scheduleTimezone]
  );

  const handleSelectVideoFile = (file: File | null) => {
    setVideoError(null);
    if (!file) return;
    const valid = validatePremiereFileCandidate({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!valid.ok) {
      setVideoError(valid.error);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (localVideoPreviewUrl) {
      URL.revokeObjectURL(localVideoPreviewUrl);
    }
    const objUrl = URL.createObjectURL(file);
    setSelectedVideoFile(file);
    setLocalVideoPreviewUrl(objUrl);
    setLocalVideoDuration(null);

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setLocalVideoDuration(Math.round(probe.duration * 100) / 100);
      }
    };
    probe.src = objUrl;
  };

  const handleCancelUpload = () => {
    if (activeUploadXhrRef.current) {
      activeUploadXhrRef.current.abort();
      activeUploadXhrRef.current = null;
    }
    setUploadingVideo(false);
    setUploadProgress(0);
    setStatusMsg("Video upload cancelled.");
  };

  const handleUploadAndSaveVideo = async () => {
    if (!selectedVideoFile || uploadingVideo) return;
    setUploadingVideo(true);
    setUploadProgress(0);
    setVideoError(null);
    setStatusMsg(null);

    try {
      // 1. Get short-lived signed upload URL for owner's workspace
      const initRes = await safeApiRequest<{
        uploadUrl?: string;
        path?: string;
      }>(`/api/spaces/${space.id}/premiere-video/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: selectedVideoFile.name,
          mime_type: "video/mp4",
          file_size_bytes: selectedVideoFile.size,
        }),
      });

      if (!initRes.ok || !initRes.data?.uploadUrl || !initRes.data.path) {
        setVideoError(initRes.error ?? "Unable to start secure video upload.");
        setUploadingVideo(false);
        return;
      }

      const uploadUrl = initRes.data.uploadUrl;
      const storagePath = initRes.data.path;

      // 2. PUT file directly to Supabase Storage signed upload URL with progress + cancel support
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        activeUploadXhrRef.current = xhr;
        xhr.open("PUT", uploadUrl, true);
        xhr.setRequestHeader("Content-Type", "video/mp4");
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setUploadProgress(100);
            resolve();
          } else {
            reject(new Error(`Storage upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error uploading video."));
        xhr.onabort = () => reject(new Error("ABORTED"));
        xhr.send(selectedVideoFile);
      });

      activeUploadXhrRef.current = null;

      // 3. Persist verified video metadata in PostgreSQL & get signed owner preview URL
      const saveRes = await safeApiRequest<{
        video?: MidnightPremiereVideoRow;
        signedPreviewUrl?: string | null;
      }>(`/api/spaces/${space.id}/premiere-video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storage_path: storagePath,
          original_filename: selectedVideoFile.name,
          mime_type: "video/mp4",
          file_size_bytes: selectedVideoFile.size,
          duration_seconds: localVideoDuration,
          greeting_message: videoGreeting.trim() || null,
          reveal_timezone: scheduleTimezone,
        }),
      });

      if (!saveRes.ok || !saveRes.data?.video) {
        setVideoError(
          saveRes.error ?? "Uploaded file could not be saved to Premiere."
        );
        return;
      }

      onPremiereVideoUpdated?.(
        saveRes.data.video,
        saveRes.data.signedPreviewUrl ?? null
      );
      setSelectedVideoFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatusMsg(
        "Surprise MP4 video uploaded securely and saved for your Midnight Premiere!"
      );
    } catch (err) {
      if (err instanceof Error && err.message === "ABORTED") {
        setVideoError(null);
      } else {
        setVideoError(
          err instanceof Error
            ? err.message
            : "Video upload failed. Please try again."
        );
      }
    } finally {
      activeUploadXhrRef.current = null;
      setUploadingVideo(false);
    }
  };

  const handlePremiereUpdate = async (nextUnlocked: boolean) => {
    setSaving(true);
    setStatusMsg(null);
    setVideoError(null);
    try {
      const res = await safeApiRequest<{
        space?: SafeOwnerSpace;
        video?: MidnightPremiereVideoRow | null;
      }>(`/api/spaces/${space.id}/premiere-video`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unboxing_unlocked: nextUnlocked,
          unlock_at: schedulePreviewUtcIso,
          reveal_timezone: scheduleTimezone,
          greeting_message: videoGreeting.trim() || null,
        }),
      });
      if (!res.ok || !res.data?.space) {
        setVideoError(res.error ?? "Unable to update Midnight Premiere schedule.");
        return;
      }
      onSpaceUpdated(res.data.space);
      if (res.data.video) {
        onPremiereVideoUpdated?.(
          res.data.video,
          premierePreviewUrl ?? null
        );
      }
      setStatusMsg("Midnight Premiere schedule and greeting saved!");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePremiereVideo = async () => {
    if (saving) return;
    setSaving(true);
    setVideoError(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `/api/spaces/${space.id}/premiere-video`,
      { method: "DELETE" }
    );
    setSaving(false);
    setConfirmDeleteVideoOpen(false);
    if (!res.ok) {
      setVideoError(res.error ?? "Unable to delete uploaded video.");
      return;
    }
    onPremiereVideoUpdated?.(null, null);
    setStatusMsg("Surprise video permanently deleted before reveal.");
  };

  const isPremiereUnlocked =
    space.unboxing_unlocked ||
    (space.unlock_at !== null && Date.parse(space.unlock_at) <= Date.now());

  const premiereStatusLabel = isPremiereUnlocked
    ? "Revealed"
    : space.unlock_at && premiereVideo
      ? "Scheduled"
      : space.unlock_at
        ? "Locked"
        : "Draft";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:gap-2">
        {(
          [
            [
              "bestie_check",
              `Bestie Check (${attempts.length})`,
              "Fun friendship challenge & live score",
            ],
            [
              "prediction_bingo",
              `Prediction Bingo (${stamps.length})`,
              "Interactive 2027 bingo predictions",
            ],
            [
              "resolution_2027",
              `2027 Resolutions (${resolutions.length})`,
              "Goals, dreams & shared promises",
            ],
            [
              "midnight_premiere",
              "Midnight Premiere",
              "Our Story cinematic photo & video reveal",
            ],
          ] as const
        ).map(([key, label, subtitle]) => {
          const selected = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setStatusMsg(null);
                setErrorMsg(null);
              }}
              className={`group flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.985] sm:min-h-0 sm:w-auto sm:rounded-full sm:px-4 sm:py-1.5 sm:text-xs sm:font-semibold ${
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
                {key === "bestie_check" ? (
                  <ClipboardCheck className="h-5 w-5 text-violet-200" aria-hidden="true" />
                ) : key === "prediction_bingo" ? (
                  <Grid3X3 className="h-5 w-5 text-cyan-200" aria-hidden="true" />
                ) : key === "resolution_2027" ? (
                  <Sparkles className="h-5 w-5 text-amber-200" aria-hidden="true" />
                ) : (
                  <Clapperboard className="h-5 w-5 text-[#f5d58a]" aria-hidden="true" />
                )}
              </span>
              <span className="min-w-0 flex-1 sm:flex-none">
                <span className="block text-[15px] font-bold leading-snug sm:text-xs sm:font-semibold">
                  {label}
                </span>
                <span className="mt-0.5 block text-xs font-normal text-slate-200/80 sm:hidden">
                  {subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/45 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100"
        >
          {errorMsg}
        </div>
      ) : null}

      {statusMsg ? (
        <div
          role="status"
          className="rounded-2xl border border-violet-400/40 bg-violet-500/15 px-4 py-2.5 text-xs text-[#ede9fe]"
        >
          {statusMsg}
        </div>
      ) : null}

      {/* BESTIE CHECK */}
      {tab === "bestie_check" ? (
        <div className="space-y-6">
          <form
            onSubmit={handleQuizFormSubmit}
            className="poly-midnight-capsule p-5 sm:p-7 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-[#a78bfa]" />
                <div>
                  <h3 className="font-display text-2xl italic text-white">
                    Bestie Check Quiz Builder
                  </h3>
                  <p className="text-xs text-slate-300">
                    Pick fun questions &amp; true answers — changes save automatically and sync to your share link!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {quizSyncState === "saving" ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/35 bg-violet-500/15 px-3 py-1.5 text-[11px] font-medium text-[#ede9fe]"
                  >
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </span>
                ) : quizSyncState === "error" ? (
                  <button
                    type="button"
                    onClick={() => void persistQuizNow()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/25"
                  >
                    <span>Save failed · Retry</span>
                  </button>
                ) : quizSyncState === "saved" ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-medium text-emerald-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Saved</span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{shareCopied ? "Link Copied!" : "Copy Share Link"}</span>
                </button>
              </div>
            </div>
            {quizSyncError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100"
              >
                {quizSyncError}
              </p>
            ) : null}

            {/* Auto-Generator Controls */}
            <div className="rounded-2xl border border-violet-400/25 bg-violet-500/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#a78bfa]">
                    Bestie Question Generator (120 Simple Questions) ✨
                  </p>
                  <p className="text-xs text-slate-300">
                    Pick 5, 10, or 15 questions — 50% favourites, 20% memories, 15% funny &amp; 15% habits!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {([5, 10, 15] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        questionCount === cnt
                          ? "border-[#a78bfa] bg-violet-500/40 text-white"
                          : "border-white/15 bg-black/30 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {cnt} Questions
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSurpriseMe(true);
                    setSelectedCategories([]);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    surpriseMe
                      ? "border-amber-300/70 bg-amber-400/20 text-amber-100"
                      : "border-white/15 bg-black/30 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Shuffle className="h-3 w-3" />
                  <span>Surprise Me</span>
                </button>
                {BESTIE_QUESTION_CATEGORIES.map((cat) => {
                  const active = !surpriseMe && selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleBestieCategory(cat)}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        active
                          ? "border-[#a78bfa] bg-violet-500/35 font-medium text-white"
                          : "border-white/15 bg-black/30 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (quiz) {
                      setConfirmQuizRegenerate(true);
                    } else {
                      applyGeneratedQuestions();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#a78bfa] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#a78bfa]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Questions</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (quiz) {
                      setConfirmQuizRegenerate(true);
                    } else {
                      applyGeneratedQuestions();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/30 px-4 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Regenerate All</span>
                </button>
                <span className="text-xs text-slate-300">
                  Showing {questions.length} question{questions.length === 1 ? "" : "s"}
                </span>
              </div>

              {confirmQuizRegenerate ? (
                <div className="rounded-xl border border-amber-300/40 bg-amber-500/15 p-3 text-xs text-amber-100 space-y-2">
                  <p className="font-medium">
                    Replace your current quiz with {questionCount} newly generated questions? Changes save automatically.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyGeneratedQuestions()}
                      className="rounded-full bg-amber-400 px-3.5 py-1 text-xs font-semibold text-slate-950"
                    >
                      Yes, Generate New Questions
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmQuizRegenerate(false)}
                      className="rounded-full border border-white/25 px-3.5 py-1 text-xs text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a78bfa]">
                Quiz Title (1-80 chars)
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={quizTitle}
                onChange={(e) => {
                  setQuizTitle(e.target.value);
                  setQuizDirty(true);
                }}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div className="space-y-4">
              {questions.map((q, qIdx) => {
                const isEditing = editingQuestionIdx === qIdx;
                return (
                  <div
                    key={qIdx}
                    className="rounded-2xl border border-white/10 bg-black/25 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#a78bfa]">
                        Question {qIdx + 1} · Pick your correct answer
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReplaceBestieQuestion(qIdx)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#ede9fe] hover:bg-white/15"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Replace Question</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingQuestionIdx(isEditing ? null : qIdx)
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
                            isEditing
                              ? "border-[#a78bfa] bg-violet-500/30 text-white"
                              : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
                          }`}
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>{isEditing ? "Done Editing" : "Edit Question"}</span>
                        </button>
                        {questions.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setQuestions((prev) =>
                                prev.filter((_, idx) => idx !== qIdx)
                              );
                              setQuizDirty(true);
                              if (editingQuestionIdx === qIdx) {
                                setEditingQuestionIdx(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove Question</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {isEditing ? (
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={200}
                        value={q.prompt}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx ? { ...item, prompt: val } : item
                            )
                          );
                        }}
                        placeholder="Question prompt..."
                        className="w-full rounded-xl border border-violet-400/40 bg-black/50 px-3 py-2 text-sm text-white"
                      />
                    ) : (
                      <p className="text-sm font-semibold text-white">
                        {q.prompt}
                      </p>
                    )}

                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelectedCorrect = q.correctIndex === oIdx;
                        return (
                          <div
                            key={oIdx}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition ${
                              isSelectedCorrect
                                ? "border-emerald-400/60 bg-emerald-500/15"
                                : "border-white/15 bg-black/30"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={isSelectedCorrect}
                              onChange={() =>
                                setQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          correctIndex:
                                            oIdx as BestieQuestionOptionIndex,
                                        }
                                      : item
                                  )
                                )
                              }
                              aria-label={`Mark option ${oIdx + 1} correct`}
                            />
                            {isEditing ? (
                              <input
                                type="text"
                                required
                                maxLength={100}
                                value={opt}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuestions((prev) =>
                                    prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      const nextOpts = [...item.options] as [
                                        string,
                                        string,
                                        string,
                                        string,
                                      ];
                                      nextOpts[oIdx] = val;
                                      return { ...item, options: nextOpts };
                                    })
                                  );
                                }}
                                placeholder={`Option ${oIdx + 1}`}
                                className="w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-xs text-white"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx
                                        ? {
                                            ...item,
                                            correctIndex:
                                              oIdx as BestieQuestionOptionIndex,
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="flex w-full items-center justify-between text-left text-xs text-slate-100"
                              >
                                <span>{opt}</span>
                                {isSelectedCorrect ? (
                                  <span className="ml-2 shrink-0 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                                    True Answer
                                  </span>
                                ) : null}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {questions.length < 20 ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setShowCustomQuestionForm((prev) => !prev)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Custom Question ({questions.length}/20)</span>
                </button>

                {showCustomQuestionForm ? (
                  <div className="rounded-2xl border border-violet-400/30 bg-black/35 p-4 space-y-3">
                    <p className="text-xs font-semibold text-[#a78bfa]">
                      Create Your Own Bestie Question
                    </p>
                    <input
                      type="text"
                      maxLength={200}
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder="e.g., Where did we meet for the first time?"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      {customOptions.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="custom-correct"
                            checked={customCorrectIndex === oIdx}
                            onChange={() =>
                              setCustomCorrectIndex(
                                oIdx as BestieQuestionOptionIndex
                              )
                            }
                            aria-label={`Mark custom option ${oIdx + 1} correct`}
                          />
                          <input
                            type="text"
                            maxLength={100}
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomOptions((prev) => {
                                const next = [...prev] as [
                                  string,
                                  string,
                                  string,
                                  string,
                                ];
                                next[oIdx] = val;
                                return next;
                              });
                            }}
                            placeholder={`Option ${oIdx + 1}`}
                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleAddCustomBestieQuestion}
                        className="rounded-full bg-[#a78bfa] px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        Add to Quiz
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCustomQuestionForm(false)}
                        className="rounded-full border border-white/20 px-4 py-1.5 text-xs text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </form>

          {/* Attempts Scoreboard */}
          <div className="poly-orbital-pill p-6 space-y-3">
            <h4 className="font-display text-xl italic text-white">
              Friend Scores ({attempts.length})
            </h4>
            {attempts.length === 0 ? (
              <p className="text-xs text-slate-300">
                No friend attempts yet. Publish your quiz and share your link!
              </p>
            ) : (
              <div className="space-y-2.5">
                {attempts.map((a) => {
                  const summary = getBestieScoreReaction(
                    a.score,
                    a.total_questions
                  );
                  return (
                    <div
                      key={a.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 ${
                        a.is_hidden ? "opacity-60" : ""
                      }`}
                    >
                      <div>
                        <span className="font-semibold text-white">
                          {a.guest_name}
                        </span>
                        <span className="ml-3 rounded-full bg-violet-500/25 px-2.5 py-0.5 text-xs text-[#ede9fe]">
                          {a.score} / {a.total_questions} ({summary.percentage}%)
                        </span>
                        <p className="mt-1 text-xs text-violet-300/90">
                          {summary.reaction}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleAttemptHide(a)}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-slate-200"
                        >
                          {a.is_hidden ? "Unhide" : "Hide"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onReportTarget("bestie_attempts", a.id)}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-amber-200"
                        >
                          Report
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttempt(a.id)}
                          className="rounded-full border border-rose-400/35 px-3 py-1 text-[11px] text-rose-200"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* 2027 PREDICTION BINGO */}
      {tab === "prediction_bingo" ? (
        <div className="space-y-6">
          <div className="poly-midnight-capsule p-3.5 sm:p-5 lg:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Grid3X3 className="h-5 w-5 text-[#a78bfa]" />
                <div>
                  <h3 className="font-display text-2xl italic text-white">
                    2027 Prediction Bingo (4×4)
                  </h3>
                  <p className="text-xs text-slate-300">
                    One click fills 16 balanced predictions across 6 categories. Tap tiles as they happen!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {boardSyncState === "saving" ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/35 bg-violet-500/15 px-3 py-1.5 text-[11px] font-medium text-[#ede9fe]"
                  >
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </span>
                ) : boardSyncState === "error" ? (
                  <button
                    type="button"
                    onClick={() => void persistBoardNow()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/25"
                  >
                    <span>Save failed · Retry</span>
                  </button>
                ) : boardSyncState === "saved" ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-medium text-emerald-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Saved</span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{shareCopied ? "Link Copied!" : "Share Board"}</span>
                </button>
              </div>
            </div>
            {boardSyncError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100"
              >
                {boardSyncError}
              </p>
            ) : null}

            {/* Progress & Bingo Action Controls */}
            <div className="rounded-2xl border border-violet-400/25 bg-violet-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#a78bfa]">
                      Board Progress: {bingoLineStatus.completedCount}/16 completed
                    </span>
                    {bingoLineStatus.completedLines.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                        <Trophy className="h-3 w-3" />
                        <span>
                          {bingoLineStatus.isFullBoard
                            ? "FULL BOARD BLACKOUT!"
                            : `${bingoLineStatus.completedLines.length} BINGO LINE${bingoLineStatus.completedLines.length > 1 ? "S" : ""}!`}
                        </span>
                      </span>
                    ) : null}
                  </div>
                  <div className="h-2 w-56 max-w-full overflow-hidden rounded-full bg-black/40">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#a78bfa] via-[#a78bfa] to-amber-300 transition-all duration-300"
                      style={{
                        width: `${Math.round((bingoLineStatus.completedCount / 16) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRequestGenerateOrRegenerateBoard}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#a78bfa] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#a78bfa]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Generate My Board</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestGenerateOrRegenerateBoard}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/30 px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomizeBingoMode((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      customizeBingoMode
                        ? "border-amber-300 bg-amber-400/20 text-amber-100"
                        : "border-white/20 bg-black/30 text-slate-100 hover:bg-white/10"
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>
                      {customizeBingoMode ? "Done Customizing" : "Customize Board"}
                    </span>
                  </button>
                </div>
              </div>

              {bingoLineStatus.isFullBoard ? (
                <div className="rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-500/25 via-[#a78bfa]/20 to-emerald-500/25 p-3 text-xs font-semibold text-amber-100">
                  🎉 UNREAL! All 16/16 predictions came true — full 2027 Prediction Bingo blackout! 🏆✨
                </div>
              ) : bingoLineStatus.completedLines.length > 0 ? (
                <div className="rounded-xl border border-emerald-300/50 bg-emerald-500/15 p-3 text-xs font-semibold text-emerald-100">
                  🎊 BINGO! Completed: {bingoLineStatus.completedLines.join(", ")}! Keep going for 16/16!
                </div>
              ) : null}

              {bingoRegenerateDialogOpen ? (
                <div
                  role="dialog"
                  aria-label="Confirm Bingo Board Regeneration"
                  className="rounded-xl border border-amber-300/50 bg-amber-500/15 p-3.5 space-y-2.5 text-xs text-amber-100"
                >
                  <p className="font-semibold">
                    Regenerate your existing Prediction Bingo board?
                  </p>
                  <p className="text-amber-100/90">
                    Choose whether to preserve your completed stamps ({bingoLineStatus.completedCount}/16) or reset progress before saving.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyRegeneratedBoard(true)}
                      className="rounded-full bg-emerald-400 px-3.5 py-1.5 font-semibold text-slate-950"
                    >
                      Preserve Progress &amp; Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => applyRegeneratedBoard(false)}
                      className="rounded-full bg-amber-400 px-3.5 py-1.5 font-semibold text-slate-950"
                    >
                      Reset Progress &amp; Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => setBingoRegenerateDialogOpen(false)}
                      className="rounded-full border border-white/25 px-3.5 py-1.5 text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {customizeBingoMode ? (
              <div className="rounded-2xl border border-white/15 bg-black/30 p-4 space-y-3">
                <p className="text-xs font-semibold text-amber-200">
                  Add Custom Prediction to a Tile Slot
                </p>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    type="text"
                    maxLength={80}
                    value={customBingoLabel}
                    onChange={(e) => setCustomBingoLabel(e.target.value)}
                    placeholder="e.g., Goes skydiving in summer"
                    className="sm:col-span-2 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={customBingoCategory}
                    onChange={(e) =>
                      setCustomBingoCategory(
                        e.target.value as BingoPredictionCategory
                      )
                    }
                    className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                  >
                    {BINGO_PREDICTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={customBingoEmoji}
                      onChange={(e) => setCustomBingoEmoji(e.target.value)}
                      className="rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs text-white"
                      aria-label="Choose custom prediction emoji"
                    >
                      {BINGO_EMOJI_CHOICES.map((em) => (
                        <option key={em} value={em}>
                          {em}
                        </option>
                      ))}
                    </select>
                    <select
                      value={customBingoSlotIndex}
                      onChange={(e) =>
                        setCustomBingoSlotIndex(Number(e.target.value))
                      }
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs text-white"
                      aria-label="Select target tile slot"
                    >
                      {tiles.map((t) => (
                        <option key={t.index} value={t.index}>
                          Tile #{t.index + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleApplyCustomBingoTile}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Apply Custom Prediction</span>
                </button>
              </div>
            ) : null}

            <div
              data-testid="owner-bingo-grid"
              className={
                customizeBingoMode
                  ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  : "mx-auto grid w-full max-w-[440px] grid-cols-4 gap-1.5 sm:max-w-[560px] sm:gap-2.5 lg:max-w-none lg:gap-3"
              }
            >
              {tiles.map((tile) => {
                const inWinningLine =
                  bingoLineStatus.highlightedTileIndices.has(tile.index);
                const toggleTile = () => {
                  setBoardDirty(true);
                  setTiles((prev) =>
                    prev.map((t) =>
                      t.index === tile.index
                        ? {
                            ...t,
                            is_completed_by_owner: !t.is_completed_by_owner,
                          }
                        : t
                    )
                  );
                };
                const cellTone = inWinningLine
                  ? "border-amber-300 bg-gradient-to-br from-emerald-500/30 via-[#a78bfa]/25 to-amber-500/25 shadow-[0_0_20px_rgba(251,191,36,0.3)] ring-1 ring-amber-300/70"
                  : tile.is_completed_by_owner
                    ? "border-emerald-400/75 bg-emerald-500/20 shadow-[0_0_14px_rgba(52,211,153,0.2)]"
                    : "border-white/15 bg-black/35 hover:border-violet-300/45 hover:bg-white/[0.06]";

                if (customizeBingoMode) {
                  return (
                    <div
                      key={tile.index}
                      className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${cellTone}`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="rounded-full bg-white/10 px-2 py-0.5 font-medium text-[#a78bfa]">
                            {tile.category ?? "CUSTOM"}
                          </span>
                          <button
                            type="button"
                            onClick={toggleTile}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                              tile.is_completed_by_owner
                                ? "border-emerald-300 bg-emerald-400/25 text-emerald-100"
                                : "border-white/15 text-white hover:bg-white/10"
                            }`}
                          >
                            {tile.is_completed_by_owner ? "Happened ✓" : "Stamp"}
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={tile.emoji ?? "✨"}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBoardDirty(true);
                                setTiles((prev) =>
                                  prev.map((t) =>
                                    t.index === tile.index
                                      ? { ...t, emoji: val }
                                      : t
                                  )
                                );
                              }}
                              aria-label={`Emoji for tile ${tile.index + 1}`}
                              className="rounded-lg border border-white/15 bg-black/50 px-1.5 py-1 text-xs text-white"
                            >
                              {BINGO_EMOJI_CHOICES.map((em) => (
                                <option key={em} value={em}>
                                  {em}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              maxLength={80}
                              value={tile.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBoardDirty(true);
                                setTiles((prev) =>
                                  prev.map((t) =>
                                    t.index === tile.index
                                      ? { ...t, label: val }
                                      : t
                                  )
                                );
                              }}
                              className="w-full rounded-lg border border-white/15 bg-black/45 px-2.5 py-1 text-xs text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">
                        <span className="text-[10px] text-slate-400">
                          #{tile.index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReplaceBingoTile(tile.index)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-[#ede9fe] hover:bg-white/10"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>Replace Prediction</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={tile.index}
                    data-testid="owner-bingo-cell"
                    className={`relative flex aspect-square min-w-0 flex-col justify-between overflow-hidden rounded-xl border transition-all duration-200 lg:aspect-auto lg:min-h-[144px] lg:rounded-2xl ${cellTone}`}
                  >
                    {/* Compact square 4x4 Bingo cell for mobile & tablet (< lg) */}
                    <button
                      type="button"
                      aria-pressed={tile.is_completed_by_owner}
                      aria-label={`Tile ${tile.index + 1}: ${tile.label}${tile.is_completed_by_owner ? " (completed)" : ""}`}
                      onClick={toggleTile}
                      className="flex h-full w-full flex-col items-center justify-center gap-0.5 p-1 text-center transition-transform duration-150 motion-safe:active:scale-95 sm:gap-1.5 sm:p-2 lg:hidden"
                    >
                      {inWinningLine || tile.is_completed_by_owner ? (
                        <span
                          aria-hidden="true"
                          className={`absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold sm:right-1.5 sm:top-1.5 sm:h-4 sm:w-4 sm:text-[9px] ${
                            inWinningLine
                              ? "bg-amber-300 text-slate-950 shadow-[0_0_8px_rgba(251,191,36,0.65)]"
                              : "bg-emerald-400 text-slate-950"
                          }`}
                        >
                          {inWinningLine ? "★" : "✓"}
                        </span>
                      ) : null}
                      <span className="shrink-0 text-sm leading-none min-[360px]:text-base sm:text-xl">
                        {tile.emoji ?? "✨"}
                      </span>
                      <span className="line-clamp-3 w-full break-words pb-[1px] text-[7.5px] font-medium leading-[1.22] text-white min-[360px]:text-[8.5px] min-[400px]:text-[9.5px] sm:text-[11px] sm:leading-tight">
                        {tile.label}
                      </span>
                    </button>

                    {/* Preserved rich desktop 4-column card (lg+) */}
                    <div className="hidden h-full flex-col justify-between p-3.5 lg:flex">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="rounded-full bg-white/10 px-2 py-0.5 font-medium text-[#a78bfa]">
                            {tile.category ?? "CUSTOM"}
                          </span>
                          <button
                            type="button"
                            onClick={toggleTile}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                              tile.is_completed_by_owner
                                ? "border-emerald-300 bg-emerald-400/25 text-emerald-100"
                                : "border-white/15 text-white hover:bg-white/10"
                            }`}
                          >
                            {tile.is_completed_by_owner ? "Happened ✓" : "Stamp"}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={toggleTile}
                          className="w-full text-left"
                        >
                          <div className="text-xl leading-none">
                            {tile.emoji ?? "✨"}
                          </div>
                          <p className="mt-1.5 text-xs font-medium leading-snug text-white">
                            {tile.label}
                          </p>
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2">
                        <span className="text-[10px] text-slate-400">
                          #{tile.index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReplaceBingoTile(tile.index)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-[#ede9fe] hover:bg-white/10"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>Replace Prediction</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="poly-orbital-pill p-6 space-y-3">
            <h4 className="font-display text-xl italic text-white">
              Friend Bingo Stamps ({stamps.length})
            </h4>
            {stamps.length === 0 ? (
              <p className="text-xs text-slate-300">
                No stamps submitted yet. Save your 16 tiles and share your link!
              </p>
            ) : (
              <div className="space-y-3">
                {stamps.map((s) => (
                  <div
                    key={s.id}
                    className={`rounded-2xl border border-white/10 bg-black/25 p-4 ${
                      s.is_hidden ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {s.guest_alias} stamped {s.selected_indices.length} tile(s)
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleStampHide(s)}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-slate-200"
                        >
                          {s.is_hidden ? "Unhide" : "Hide"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onReportTarget("prediction_bingo_stamps", s.id)
                          }
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-amber-200"
                        >
                          Report
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStamp(s.id)}
                          className="rounded-full border border-rose-400/35 px-3 py-1 text-[11px] text-rose-200"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.selected_indices.map((idx) => (
                        <span
                          key={idx}
                          className="rounded-full border border-violet-400/30 bg-violet-500/20 px-2.5 py-0.5 text-[11px] text-[#ede9fe]"
                        >
                          {tiles.find((t) => t.index === idx)?.label ?? `#${idx + 1}`}
                        </span>
                      ))}
                    </div>
                    {s.custom_prediction ? (
                      <p className="mt-2 text-xs text-amber-200">
                        Bonus prediction: {s.custom_prediction}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* 2027 RESOLUTIONS */}
      {tab === "resolution_2027" ? (
        <div className="poly-midnight-arch px-6 pb-7 pt-9 sm:px-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#a78bfa]" />
            <h3 className="font-display text-2xl italic text-white">
              My 2027 Resolutions
            </h3>
          </div>

          <form
            onSubmit={handleAddResolution}
            className="grid gap-3 rounded-2xl border border-white/10 bg-black/25 p-4 sm:grid-cols-12"
          >
            <input
              type="text"
              required
              maxLength={120}
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="Write a 2027 resolution (1-120 chars)..."
              className="rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-sm text-white sm:col-span-6"
            />
            <select
              value={resCategory}
              onChange={(e) =>
                setResCategory(e.target.value as ResolutionCategory)
              }
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white sm:col-span-3"
            >
              <option value="personal">Personal</option>
              <option value="academics">Learning</option>
              <option value="health">Health</option>
              <option value="career">Career</option>
              <option value="friendships">Friendships</option>
              <option value="creative">Creative</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="newyear-hero-cta inline-flex items-center justify-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold text-white sm:col-span-3"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Goal</span>
            </button>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 sm:col-span-12">
              <input
                type="checkbox"
                checked={resPrivate}
                onChange={(e) => setResPrivate(e.target.checked)}
              />
              <span>Keep Strictly Private</span>
            </label>
          </form>

          {resolutions.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-300">
              No resolutions added yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {resolutions.map((r, idx) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchResolution(r.id, {
                          is_completed: !r.is_completed,
                        })
                      }
                      aria-label="Toggle completed"
                      className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                        r.is_completed
                          ? "border-emerald-400 bg-emerald-500/30 text-emerald-200"
                          : "border-white/25 text-transparent"
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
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
                        {r.category} · {r.is_private ? "Private" : "Shared Vault"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchResolution(r.id, {
                          is_private: !r.is_private,
                        })
                      }
                      className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      {r.is_private ? "Private" : "Public-Ready"}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleSwapResolutionOrder(idx, -1)}
                      aria-label="Move up"
                      className="rounded-full border border-white/15 p-1 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === resolutions.length - 1}
                      onClick={() => handleSwapResolutionOrder(idx, 1)}
                      aria-label="Move down"
                      className="rounded-full border border-white/15 p-1 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteResolution(r.id)}
                      aria-label="Delete resolution"
                      className="rounded-full border border-rose-400/35 p-1 text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* MIDNIGHT PREMIERE */}
      {tab === "midnight_premiere" ? (
        <div className="space-y-6">
          {/* Upload Your Surprise Video */}
          <div className="poly-midnight-arch px-5 pb-7 pt-9 sm:px-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Clapperboard className="h-6 w-6 text-amber-200" />
                <div>
                  <h3 className="font-display text-2xl italic text-white">
                    Midnight Premiere Reveal
                  </h3>
                  <p className="text-xs text-slate-300">
                    Upload a private MP4 surprise video and reveal it automatically when the clock strikes midnight.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => handlePremiereUpdate(!space.unboxing_unlocked)}
                className="newyear-hero-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {space.unboxing_unlocked ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Lock Premiere</span>
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Unlock Premiere Now</span>
                  </>
                )}
              </button>
            </div>

            {videoError ? (
              <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100">
                {videoError}
              </div>
            ) : null}

            {/* Hidden MP4 File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,.mp4"
              onChange={(e) =>
                handleSelectVideoFile(e.target.files?.[0] ?? null)
              }
              className="hidden"
              aria-label="Select MP4 surprise video"
            />

            <div className="rounded-2xl border border-amber-300/30 bg-gradient-to-br from-[#12163b]/80 via-[#0d1130]/90 to-[#1a1545]/80 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                    Private Video Vault
                  </p>
                  <p className="text-xs text-slate-300">
                    Supports MP4 (H.264 / AAC) · Max file size: <strong className="text-white">50 MB</strong> · Stored privately until reveal
                  </p>
                </div>
                <button
                  type="button"
                  disabled={uploadingVideo}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
                >
                  <Film className="h-4 w-4" />
                  <span>
                    {premiereVideo
                      ? "🎬 Replace Surprise Video"
                      : "🎬 Upload Your Surprise Video"}
                  </span>
                </button>
              </div>

              {selectedVideoFile ? (
                <div className="rounded-2xl border border-white/15 bg-black/35 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {selectedVideoFile.name}
                      </p>
                      <p className="text-slate-300">
                        Size: {formatFileSizeMB(selectedVideoFile.size)} · Duration:{" "}
                        {formatVideoDuration(localVideoDuration)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={uploadingVideo}
                      onClick={() => {
                        setSelectedVideoFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="rounded-full border border-white/20 px-3 py-1 text-[11px] text-slate-200"
                    >
                      Clear File
                    </button>
                  </div>

                  {localVideoPreviewUrl ? (
                    <video
                      src={localVideoPreviewUrl}
                      controls
                      playsInline
                      className="max-h-64 w-full rounded-xl bg-black"
                    />
                  ) : null}

                  <div>
                    <label className="block text-xs font-medium text-[#a78bfa]">
                      New Year Greeting Shown With Video (optional, max 500)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={videoGreeting}
                      onChange={(e) => setVideoGreeting(e.target.value)}
                      placeholder="Write a warm midnight message for your recipient..."
                      className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 p-2.5 text-xs text-white"
                    />
                  </div>

                  {uploadingVideo ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-amber-200">
                        <span>Uploading securely... {uploadProgress}%</span>
                        <button
                          type="button"
                          onClick={handleCancelUpload}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 px-3 py-0.5 text-[11px] text-rose-200 hover:bg-rose-500/20"
                        >
                          <X className="h-3 w-3" />
                          <span>Cancel Upload</span>
                        </button>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-black/50">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-300 to-[#a78bfa] transition-all"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleUploadAndSaveVideo}
                      className="newyear-hero-cta inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Save Surprise Video for Premiere</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {/* When Should Your Surprise Premiere Begin? */}
            <div
              ref={scheduleSectionRef}
              className="rounded-2xl border border-white/15 bg-black/30 p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-amber-200" />
                <h4 className="font-display text-xl italic text-white">
                  When Should Your Surprise Premiere Begin?
                </h4>
              </div>
              <p className="text-xs text-slate-300">
                Suggested default: <strong className="text-amber-200">January 1, 2027 — 12:00 AM</strong>. Verified securely on the server so recipients cannot bypass the countdown.
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#a78bfa]">
                    Reveal Date
                  </label>
                  <input
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#a78bfa]">
                    Reveal Time
                  </label>
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#a78bfa]">
                    Timezone
                  </label>
                  <select
                    value={scheduleTimezone}
                    onChange={(e) => setScheduleTimezone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs text-white"
                  >
                    {PREMIERE_TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-amber-200" />
                  <span>
                    Scheduled Preview:{" "}
                    <strong className="text-amber-100">
                      {formatScheduledInTimezone(
                        schedulePreviewUtcIso,
                        scheduleTimezone
                      )}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving || !schedulePreviewUtcIso}
                  onClick={() => handlePremiereUpdate(space.unboxing_unlocked)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#a78bfa] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#a78bfa] disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Save Schedule</span>
                </button>
              </div>
            </div>
          </div>

          {/* Our Story – A Little Piece of Forever (Photo-Driven Cinematic Premiere Studio) */}
          <ChunkErrorBoundary title="Couldn't load Our Story Studio">
            <PremiereExperienceStudio
              spaceId={space.id}
              ownerName={space.owner_display_name || "You"}
              premierePreviewUrl={premierePreviewUrl ?? null}
              videoGreeting={videoGreeting.trim() || null}
              unlockAt={space.unlock_at}
              premiereTimezone={scheduleTimezone}
            />
          </ChunkErrorBoundary>

          {/* Your Premiere Setup Summary */}
          <div className="poly-midnight-capsule p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-display text-2xl italic text-white">
                Your Premiere Setup
              </h4>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  premiereStatusLabel === "Revealed"
                    ? "border border-emerald-300/60 bg-emerald-500/20 text-emerald-100"
                    : premiereStatusLabel === "Scheduled"
                      ? "border border-amber-300/60 bg-amber-500/20 text-amber-100"
                      : premiereStatusLabel === "Locked"
                        ? "border border-violet-400/60 bg-violet-500/20 text-[#ede9fe]"
                        : "border border-white/20 bg-white/10 text-slate-200"
                }`}
              >
                Status: {premiereStatusLabel}
              </span>
            </div>

            {premiereVideo ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  {premierePreviewUrl ? (
                    <video
                      src={premierePreviewUrl}
                      controls
                      playsInline
                      controlsList="nodownload"
                      onContextMenu={(e) => e.preventDefault()}
                      className="max-h-72 w-full rounded-2xl border border-white/15 bg-black"
                    />
                  ) : (
                    <div className="flex h-48 items-center justify-center rounded-2xl border border-white/15 bg-black/40 text-xs text-slate-300">
                      Video uploaded securely. Refresh to regenerate preview link.
                    </div>
                  )}
                </div>
                <div className="lg:col-span-6 flex flex-col justify-between space-y-3 text-xs">
                  <div className="grid gap-2 rounded-2xl border border-white/10 bg-black/30 p-4">
                    <p>
                      <span className="text-slate-400">Upload Status:</span>{" "}
                      <strong className="text-emerald-200">Uploaded &amp; Encrypted in Private Vault</strong>
                    </p>
                    <p>
                      <span className="text-slate-400">Filename:</span>{" "}
                      <strong className="text-white">
                        {premiereVideo.original_filename}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-400">Video Size:</span>{" "}
                      <strong className="text-white">
                        {formatFileSizeMB(premiereVideo.file_size_bytes)}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-400">Duration:</span>{" "}
                      <strong className="text-white">
                        {formatVideoDuration(premiereVideo.duration_seconds)}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-400">Reveal Date &amp; Time:</span>{" "}
                      <strong className="text-amber-100">
                        {formatScheduledInTimezone(
                          space.unlock_at,
                          scheduleTimezone
                        )}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        scheduleSectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3.5 py-1.5 text-xs text-slate-100 hover:bg-white/10"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit Schedule</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3.5 py-1.5 text-xs text-slate-100 hover:bg-white/10"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Replace Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewRecipientOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/25"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Preview Recipient Experience</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteVideoOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1.5 text-xs text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Video</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-white/10 bg-black/25 p-5 text-xs text-slate-300">
                No surprise video uploaded yet. Click{" "}
                <strong className="text-amber-200">
                  🎬 Upload Your Surprise Video
                </strong>{" "}
                above to add your Midnight Premiere gift! Reveal schedule:{" "}
                <strong className="text-white">
                  {formatScheduledInTimezone(space.unlock_at, scheduleTimezone)}
                </strong>
                .
              </p>
            )}
          </div>

          {confirmDeleteVideoOpen ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Delete Surprise Video Confirmation"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
            >
              <div className="poly-midnight-capsule w-full max-w-md border-rose-400/45 p-6 space-y-4">
                <h4 className="font-display text-xl italic text-white">
                  Delete Surprise Video?
                </h4>
                <p className="text-xs text-slate-200">
                  Are you sure you want to delete this uploaded Midnight Premiere video? Your scheduled date and time will stay intact, and the video file will be permanently removed from private storage.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteVideoOpen(false)}
                    className="rounded-full border border-white/25 px-4 py-1.5 text-xs text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDeletePremiereVideo}
                    className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Delete Video
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {previewRecipientOpen ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Preview Recipient Experience"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
            >
              <div className="poly-midnight-arch w-full max-w-2xl border-amber-300/45 px-6 pb-7 pt-9 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-widest text-amber-200">
                    🎬 IT&apos;S PREMIERE TIME! (Owner Preview)
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewRecipientOpen(false)}
                    aria-label="Close preview"
                    className="text-slate-300 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="text-sm text-white">
                  Your special New Year surprise is finally here!
                </p>
                {videoGreeting ? (
                  <p className="rounded-xl border border-white/10 bg-black/35 p-3 text-xs italic text-amber-100">
                    &ldquo;{videoGreeting}&rdquo;
                  </p>
                ) : null}
                {premierePreviewUrl ? (
                  <video
                    src={premierePreviewUrl}
                    controls
                    playsInline
                    controlsList="nodownload"
                    onContextMenu={(e) => e.preventDefault()}
                    className="max-h-80 w-full rounded-2xl bg-black"
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          {isPremiereUnlocked ? (
            <div className="poly-orbital-pill p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-2 text-amber-200">
                <Sparkles className="h-5 w-5" />
                <h4 className="font-display text-2xl italic text-white">
                  Your 2027 Grand Premiere
                </h4>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex flex-col items-center justify-center rounded-full border border-amber-300/30 bg-black/35 p-5 text-center">
                  <p className="text-[11px] uppercase tracking-wider text-[#a78bfa]">Bestie Check</p>
                  <p className="font-display mt-1 text-2xl font-bold text-white">
                    {attempts.length} friends
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-xs text-[#a78bfa]">Bingo Predictions</p>
                  <p className="mt-1 text-2xl font-bold text-white">
                    {stamps.length} stamps
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <p className="text-xs text-[#a78bfa]">2027 Resolutions</p>
                  <p className="mt-1 text-2xl font-bold text-white">
                    {resolutions.filter((r) => r.is_completed).length}/
                    {resolutions.length} done
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
