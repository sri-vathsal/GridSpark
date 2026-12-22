"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  TreePine,
  X,
} from "lucide-react";
import { safeApiRequest } from "@/lib/client-api";
import {
  CHRISTMAS_TOGGLEABLE_FEATURES,
  NEW_YEAR_FEATURES,
} from "@/lib/editions";
import type { ChristmasConnectionInfo } from "@/components/dashboard/ChristmasInboxPanel";

const NewYearMidnightBackdrop = dynamic(
  () =>
    import("@/components/cinema/NewYearMidnightBackdrop").then(
      (m) => m.NewYearMidnightBackdrop
    ),
  { ssr: false }
);

const ChristmasInboxPanel = dynamic(
  () =>
    import("@/components/dashboard/ChristmasInboxPanel").then(
      (m) => m.ChristmasInboxPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="poly-snow-arch p-8 text-center text-xs text-slate-200">
        Opening Christmas workspace...
      </div>
    ),
  }
);

const NewYearWorkspacePanel = dynamic(
  () =>
    import("@/components/dashboard/NewYearWorkspacePanel").then(
      (m) => m.NewYearWorkspacePanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="poly-midnight-arch p-8 text-center text-xs text-slate-200">
        Opening New Year workspace...
      </div>
    ),
  }
);
import type {
  ChristmasSubTabKey,
  NewYearFeatureKey,
  Profile,
  SafeOwnerSpace,
  SeasonalEdition,
  UnboxingLinkWithReplies,
} from "@/types/domain";
import type {
  BestieAttemptRow,
  BestieQuizRow,
  ChristmasEntryRow,
  FriendshipAwardRow,
  MidnightPremiereVideoRow,
  ModerationTargetTable,
  PredictionBingoBoardRow,
  PredictionBingoStampRow,
  ResolutionRow,
  VirtualTreeConfigRow,
  VirtualTreeDecorationRow,
  WrappedContributionRow,
} from "@/types/database";

interface InboxPayload {
  edition: SeasonalEdition;
  role?: "owner" | "partner";
  christmasEntries?: ChristmasEntryRow[];
  virtualTreeConfig?: VirtualTreeConfigRow | null;
  virtualTreeDecorations?: VirtualTreeDecorationRow[];
  friendshipAwards?: FriendshipAwardRow[];
  unboxingLinks?: UnboxingLinkWithReplies[];
  connection?: ChristmasConnectionInfo | null;
  migration0007Pending?: boolean;
  migration0008Pending?: boolean;
  bestieQuiz?: BestieQuizRow | null;
  bestieAttempts?: BestieAttemptRow[];
  wrappedContributions?: WrappedContributionRow[];
  bingoBoard?: PredictionBingoBoardRow | null;
  bingoStamps?: PredictionBingoStampRow[];
  resolutions?: ResolutionRow[];
  premiereVideo?: MidnightPremiereVideoRow | null;
  premierePreviewUrl?: string | null;
}

export function EditionWorkspaceClient({
  edition,
  profile,
  initialAllSpaces,
  initialSpaceId,
  initialChristmasTab,
  initialNewYearTab,
  initialJoinCode,
  initialTryYours = false,
  initialFromShareCode,
}: {
  edition: SeasonalEdition;
  profile: Profile;
  initialAllSpaces: SafeOwnerSpace[];
  initialSpaceId?: string;
  initialChristmasTab?: ChristmasSubTabKey;
  initialNewYearTab?: NewYearFeatureKey;
  initialJoinCode?: string;
  initialTryYours?: boolean;
  initialFromShareCode?: string;
}) {
  const router = useRouter();
  const isChristmas = edition === "christmas";

  const [editionSpaces, setEditionSpaces] = useState<SafeOwnerSpace[]>(() =>
    initialAllSpaces.filter((s) => s.edition === edition)
  );
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(() => {
    const filtered = initialAllSpaces.filter((s) => s.edition === edition);
    if (initialSpaceId && filtered.some((s) => s.id === initialSpaceId)) {
      return initialSpaceId;
    }
    return filtered[0]?.id ?? null;
  });

  const selectedSpace =
    editionSpaces.find((s) => s.id === selectedSpaceId) ??
    editionSpaces[0] ??
    null;

  // Inbox loading state + short-lived client cache for instant space switching
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [inbox, setInbox] = useState<InboxPayload | null>(null);
  const inboxCacheRef = useRef(
    new Map<string, { data: InboxPayload; fetchedAt: number }>()
  );

  const patchInbox = useCallback(
    (spaceId: string, updater: (prev: InboxPayload) => InboxPayload) => {
      setInbox((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        inboxCacheRef.current.set(spaceId, {
          data: next,
          fetchedAt: Date.now(),
        });
        return next;
      });
    },
    []
  );

  // Create & Join UI toggles
  const [showCreateForm, setShowCreateForm] = useState(() =>
    Boolean(initialTryYours)
  );
  const [newYear, setNewYear] = useState(isChristmas ? 2026 : 2027);
  const [newTitle, setNewTitle] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [creatingSpace, setCreatingSpace] = useState(false);
  const creatingSpaceRef = useRef(false);

  const [joiningSpace, setJoiningSpace] = useState(false);
  const [autoJoined, setAutoJoined] = useState(false);

  // Settings & Sharing bar
  const [showSpaceSettings, setShowSpaceSettings] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [confirmRevokeLink, setConfirmRevokeLink] = useState(false);
  const [revokingLink, setRevokingLink] = useState(false);
  const [shareModalError, setShareModalError] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [spaceMsg, setSpaceMsg] = useState<string | null>(null);
  const [spaceError, setSpaceError] = useState<string | null>(null);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<SafeOwnerSpace | null>(null);
  const [deletingSpace, setDeletingSpace] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingSpaceRef = useRef(false);

  const openDeleteDialog = useCallback((space: SafeOwnerSpace) => {
    setDeleteError(null);
    setDeleteTarget(space);
  }, []);

  const closeDeleteDialog = useCallback(() => {
    if (deletingSpaceRef.current) return;
    setDeleteTarget(null);
    setDeleteError(null);
  }, []);

  // Keep editionSpaces synchronized when server props refresh (e.g., router.refresh() or navigation)
  useEffect(() => {
    const fresh = initialAllSpaces.filter((s) => s.edition === edition);
    setEditionSpaces(fresh);
    setSelectedSpaceId((prev) => {
      if (prev && fresh.some((s) => s.id === prev)) return prev;
      return fresh[0]?.id ?? null;
    });
  }, [initialAllSpaces, edition]);

  // Moderation report
  const [reportDraft, setReportDraft] = useState<{
    target_table: Extract<
      ModerationTargetTable,
      "christmas_entries" | "bestie_attempts" | "wrapped_contributions" | "prediction_bingo_stamps"
    >;
    target_id: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const lastFocusRefreshRef = useRef(0);
  const loadInbox = useCallback(
    async (spaceId: string, force = false, silent = false) => {
      const cached = inboxCacheRef.current.get(spaceId);
      const cacheTtlMs = isChristmas ? 45_000 : 10_000;
      const cacheValid = cached && Date.now() - cached.fetchedAt < cacheTtlMs;
      if (!force && cacheValid) {
        setInboxError(null);
        setInbox(cached.data);
        setInboxLoading(false);
        return;
      }

      if (!silent) {
        setInboxLoading(true);
      }
      setInboxError(null);
      const result = await safeApiRequest<InboxPayload>(
        `/api/spaces/${spaceId}/inbox`,
        { cache: "no-store" }
      );
      if (!result.ok || !result.data) {
        if (!silent) {
          setInboxError(result.error ?? "Unable to load workspace data.");
          setInboxLoading(false);
        }
        return;
      }
      inboxCacheRef.current.set(spaceId, {
        data: result.data,
        fetchedAt: Date.now(),
      });
      setInbox(result.data);
      if (!silent) {
        setInboxLoading(false);
      }
    },
    [isChristmas]
  );

  useEffect(() => {
    if (selectedSpace?.id) {
      void loadInbox(selectedSpace.id);
    } else {
      setInbox(null);
    }
  }, [selectedSpace?.id, loadInbox]);

  // Keep New Year owner workspace synced with fresh friend submissions on tab focus
  useEffect(() => {
    if (isChristmas || !selectedSpace?.id) return;
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 15_000) return;
      lastFocusRefreshRef.current = now;
      void loadInbox(selectedSpace.id, true, true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isChristmas, selectedSpace?.id, loadInbox]);

  const joinFriendSpaceByCode = useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed || joiningSpace) return;
      let inviteCode = trimmed;
      try {
        if (trimmed.includes("join=")) {
          const u = new URL(
            trimmed.startsWith("http")
              ? trimmed
              : `https://dear2027.local/${trimmed.replace(/^\/+/, "")}`
          );
          inviteCode = u.searchParams.get("join") ?? trimmed;
        }
      } catch {
        inviteCode = trimmed;
      }

      setJoiningSpace(true);
      setSpaceError(null);
      setSpaceMsg(null);
      try {
        const res = await safeApiRequest<{
          joined?: boolean;
          spaceId?: string;
          alreadyJoined?: boolean;
        }>("/api/spaces/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invite_code: inviteCode }),
        });
        if (!res.ok || !res.data?.spaceId) {
          setSpaceError(res.error ?? "Unable to join shared Christmas space.");
          return;
        }
        const refreshRes = await safeApiRequest<{ spaces?: SafeOwnerSpace[] }>(
          "/api/spaces",
          { cache: "no-store" }
        );
        if (refreshRes.ok && Array.isArray(refreshRes.data?.spaces)) {
          setEditionSpaces(
            refreshRes.data.spaces.filter((s) => s.edition === "christmas")
          );
        }
        setSelectedSpaceId(res.data.spaceId);
        setSpaceMsg(
          res.data.alreadyJoined
            ? "Opened your shared Christmas space!"
            : "Joined your friend's shared Christmas space!"
        );
        router.refresh();
      } finally {
        setJoiningSpace(false);
      }
    },
    [joiningSpace, router]
  );

  useEffect(() => {
    if (isChristmas && initialJoinCode && !autoJoined) {
      setAutoJoined(true);
      void joinFriendSpaceByCode(initialJoinCode);
    }
  }, [isChristmas, initialJoinCode, autoJoined, joinFriendSpaceByCode]);

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingSpace || creatingSpaceRef.current) return;
    creatingSpaceRef.current = true;
    setCreatingSpace(true);
    setSpaceMsg(null);
    setSpaceError(null);
    try {
      const result = await safeApiRequest<{ space?: SafeOwnerSpace }>(
        "/api/spaces",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            edition,
            season_year: newYear,
            title: newTitle.trim() || null,
            passcode: newPasscode.trim() || null,
          }),
        }
      );
      if (!result.ok || !result.data?.space) {
        setSpaceError(result.error ?? "Could not create workspace.");
        return;
      }
      const created = result.data.space;
      setEditionSpaces((prev) => [created, ...prev]);
      setSelectedSpaceId(created.id);
      setNewTitle("");
      setNewPasscode("");
      setShowCreateForm(false);
      setSpaceMsg("Workspace created! Share your link with friends.");
      if (initialTryYours) {
        router.replace(
          `/dashboard/${edition}?space=${encodeURIComponent(created.id)}`
        );
      } else {
        router.refresh();
      }
    } finally {
      creatingSpaceRef.current = false;
      setCreatingSpace(false);
    }
  };

  const handleConfirmDeleteSpace = async () => {
    if (!deleteTarget || deletingSpace || deletingSpaceRef.current) return;
    const target = deleteTarget;
    deletingSpaceRef.current = true;
    setDeletingSpace(true);
    setDeleteError(null);
    try {
      const result = await safeApiRequest<{ deleted?: boolean }>(
        `/api/spaces/${encodeURIComponent(target.id)}`,
        { method: "DELETE" }
      );
      if (!result.ok || !result.data?.deleted) {
        // On 404 (stale or already-deleted space), refresh the workspace list from the server
        if (result.status === 404) {
          const listRes = await safeApiRequest<{ spaces?: SafeOwnerSpace[] }>(
            "/api/spaces",
            { cache: "no-store" }
          );
          if (listRes.ok && listRes.data?.spaces) {
            const fresh = listRes.data.spaces.filter(
              (s) => s.edition === edition
            );
            inboxCacheRef.current.delete(target.id);
            setEditionSpaces(fresh);
            if (selectedSpace?.id === target.id) {
              setSelectedSpaceId(fresh[0]?.id ?? null);
              if (fresh.length === 0) setInbox(null);
            }
            setDeleteTarget(null);
            setDeleteError(null);
            setSpaceError(
              "That workspace was already removed or is no longer available. The list has been refreshed."
            );
            router.refresh();
            return;
          }
          setDeleteError(
            "Workspace not found. It may have already been deleted or you may not have permission to delete it."
          );
          return;
        }
        setDeleteError(result.error ?? "Unable to delete workspace.");
        return;
      }
      inboxCacheRef.current.delete(target.id);
      const remaining = editionSpaces.filter((s) => s.id !== target.id);
      setEditionSpaces(remaining);
      if (selectedSpace?.id === target.id) {
        setSelectedSpaceId(remaining[0]?.id ?? null);
        if (remaining.length === 0) setInbox(null);
      }
      setDeleteTarget(null);
      setDeleteError(null);
      setSpaceError(null);
      setSpaceMsg("Workspace deleted.");
      router.refresh();
    } finally {
      deletingSpaceRef.current = false;
      setDeletingSpace(false);
    }
  };

  const handleSpacePatched = (updated: SafeOwnerSpace) => {
    setEditionSpaces((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
  };

  const handleToggleAccepting = async () => {
    if (!selectedSpace) return;
    setSpaceError(null);
    const result = await safeApiRequest<{ space?: SafeOwnerSpace }>(
      `/api/spaces/${selectedSpace.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accepting_responses: !selectedSpace.accepting_responses,
        }),
      }
    );
    if (!result.ok || !result.data?.space) {
      setSpaceError(result.error ?? "Unable to update response status.");
      return;
    }
    handleSpacePatched(result.data.space);
  };

  const handleSavePasscode = async (clear = false) => {
    if (!selectedSpace) return;
    setSpaceError(null);
    setSpaceMsg(null);
    const result = await safeApiRequest<{ space?: SafeOwnerSpace }>(
      `/api/spaces/${selectedSpace.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passcode: clear ? null : passcodeInput.trim(),
        }),
      }
    );
    if (!result.ok || !result.data?.space) {
      setSpaceError(result.error ?? "Unable to update passcode.");
      return;
    }
    handleSpacePatched(result.data.space);
    setPasscodeInput("");
    setSpaceMsg(clear ? "Group passcode removed." : "Group passcode updated.");
  };

  const handleToggleFeature = async (
    featureKey: SafeOwnerSpace["features"][number]["feature_key"],
    isEnabled: boolean
  ) => {
    if (!selectedSpace) return;
    setSpaceError(null);
    const result = await safeApiRequest<{
      feature?: SafeOwnerSpace["features"][number];
    }>(`/api/spaces/${selectedSpace.id}/features`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feature_key: featureKey, is_enabled: isEnabled }),
    });
    if (!result.ok || !result.data?.feature) {
      setSpaceError(result.error ?? "Unable to update feature setting.");
      return;
    }
    const updatedFeature = result.data.feature;
    handleSpacePatched({
      ...selectedSpace,
      features: selectedSpace.features.some(
        (f) => f.feature_key === featureKey
      )
        ? selectedSpace.features.map((f) =>
            f.feature_key === featureKey ? updatedFeature : f
          )
        : [...selectedSpace.features, updatedFeature],
    });
  };

  const handleOwnerReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportDraft) return;
    setReportFeedback(null);
    const result = await safeApiRequest<unknown>("/api/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...reportDraft,
        reason: reportReason,
      }),
    });
    if (!result.ok) {
      setReportFeedback(result.error ?? "Unable to submit report.");
      return;
    }
    setReportReason("");
    setReportDraft(null);
    setSpaceMsg("Moderation report submitted for review.");
  };

  const copyShareUrl = async () => {
    if (!selectedSpace) return;
    const url = `${window.location.origin}/p/${selectedSpace.share_code}`;
    await navigator.clipboard.writeText(url);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleNativeShareWorkspace = async () => {
    if (!selectedSpace) return;
    const url = `${window.location.origin}/p/${selectedSpace.share_code}`;
    const label = isChristmas ? "Christmas 2026" : "New Year 2027";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: selectedSpace.title || `My ${label} Workspace`,
          text: `Open my ${label} workspace on GridSpark — no account required!`,
          url,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await copyShareUrl();
  };

  const handleRevokeShareLink = async () => {
    if (!selectedSpace || selectedSpace.role === "partner" || revokingLink) {
      return;
    }
    setRevokingLink(true);
    setShareModalError(null);
    try {
      const res = await safeApiRequest<{ share_code?: string }>(
        `/api/spaces/${encodeURIComponent(selectedSpace.id)}/share-link`,
        { method: "POST" }
      );
      if (!res.ok || !res.data?.share_code) {
        setShareModalError(
          res.error ?? "Unable to revoke sharing link right now."
        );
        return;
      }
      handleSpacePatched({ ...selectedSpace, share_code: res.data.share_code });
      setConfirmRevokeLink(false);
      setSpaceMsg("Previous share link revoked and a new link was generated.");
    } finally {
      setRevokingLink(false);
    }
  };

  const getSpaceDisplayLabel = useCallback(
    (s: SafeOwnerSpace) => {
      if (s.title) return s.title;
      const base = `${isChristmas ? "Christmas" : "New Year"} ${s.season_year}`;
      const sameUntitledCount = editionSpaces.filter(
        (item) => !item.title && item.season_year === s.season_year
      ).length;
      if (sameUntitledCount > 1) {
        return `${base} · ${s.share_code.slice(-4)}`;
      }
      return base;
    },
    [editionSpaces, isChristmas]
  );

  const headerSurface = isChristmas
    ? "poly-snow-island border-[#ebc27a]/55"
    : "poly-midnight-capsule border-violet-300/40";

  return (
    <div
      className={`relative isolate min-h-[calc(100vh-64px)] overflow-hidden ${
        isChristmas
          ? "bg-[linear-gradient(160deg,#440916_0%,#2d060f_52%,#1c0409_100%)]"
          : "bg-[radial-gradient(ellipse_at_top_left,rgba(124,58,237,0.18)_0%,transparent_52%),radial-gradient(ellipse_at_bottom_right,rgba(56,189,248,0.12)_0%,transparent_50%),linear-gradient(180deg,#090d24_0%,#07091b_100%)]"
      }`}
    >
      {!isChristmas ? (
        <NewYearMidnightBackdrop intensity="workspace" />
      ) : null}
      <section className="relative z-10 mx-auto w-[94%] max-w-[1560px] space-y-6 py-8">
        {/* Edition Workspace Header + Back to GridSpark */}
        <div className={`${headerSurface} p-5 sm:p-7 space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                isChristmas
                  ? "border-sky-100/25 bg-white/[0.06] text-[#fbe8c2] hover:bg-white/[0.12]"
                  : "border-white/20 bg-white/5 text-[#ede9fe] hover:bg-white/10"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to GridSpark</span>
            </Link>

            <div className="flex items-center gap-3 pt-1">
              {isChristmas ? (
                <TreePine className="h-5 w-5 text-[#f5d594]" aria-hidden="true" />
              ) : (
                <Sparkles className="h-6 w-6 text-amber-200" aria-hidden="true" />
              )}
              <div>
                <h1 className="font-display text-2xl italic text-white sm:text-3xl">
                  {isChristmas
                    ? "Christmas 2026 Workspace"
                    : "New Year Edition Workspace"}
                </h1>
                <p className="text-xs text-slate-200/85">
                  {isChristmas
                    ? "Manage The Unsaid Chapter, Our Virtual Christmas Tree, Friendship Awards, and Christmas Unboxing."
                    : "Manage your Bestie Check, Prediction Bingo, 2027 Resolutions, and Midnight Premiere reveal."}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedSpace && !isChristmas ? (
              <button
                type="button"
                disabled={inboxLoading}
                onClick={() => void loadInbox(selectedSpace.id, true, false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/40 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-[#ede9fe] transition hover:bg-violet-500/25 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${inboxLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{inboxLoading ? "Syncing..." : "Refresh"}</span>
              </button>
            ) : null}
            {selectedSpace && selectedSpace.role !== "partner" ? (
              <button
                type="button"
                onClick={() => {
                  setShareModalError(null);
                  setConfirmRevokeLink(false);
                  setShowShareModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/60 bg-[#e6bc73]/15 px-4 py-2 text-xs font-semibold text-[#fff3d6] transition hover:bg-[#e6bc73]/25"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share My Workspace</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                isChristmas
                  ? "christmas-gold-cta"
                  : "newyear-hero-cta text-white"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {showCreateForm
                  ? "Close Form"
                  : isChristmas
                    ? "Create Christmas Space"
                    : "Create New Year Space"}
              </span>
            </button>
          </div>
        </div>

        {/* Status / Error Alerts */}
        {spaceMsg ? (
          <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100">
            {spaceMsg}
          </p>
        ) : null}
        {spaceError ? (
          <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100">
            {spaceError}
          </p>
        ) : null}

        {/* Optional Create New Space Form */}
        {showCreateForm ? (
          <form
            onSubmit={handleCreateSpace}
            data-testid="create-space-form"
            className="space-y-3 rounded-2xl border border-white/15 bg-black/30 p-4"
          >
            {initialTryYours ? (
              <div
                data-testid="try-yours-creation-banner"
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isChristmas
                    ? "border-[#e6bc73]/45 bg-[#e6bc73]/12 text-[#fff3d6]"
                    : "border-violet-300/40 bg-violet-500/15 text-[#ede9fe]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-200" aria-hidden="true" />
                  <span>
                    <strong>Create your own {isChristmas ? "Christmas 2026" : "New Year 2027"} workspace</strong>
                    {initialFromShareCode
                      ? " — completely private and independent from the link you just viewed."
                      : "."}
                  </span>
                </div>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <div>
              <label className="block text-[11px] font-medium text-slate-200">
                Season Year
              </label>
              <input
                type="number"
                min={2026}
                max={2100}
                value={newYear}
                onChange={(e) => setNewYear(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-200">
                Workspace Title (Optional)
              </label>
              <input
                type="text"
                maxLength={60}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  isChristmas
                    ? "e.g., Winter Friends Circle"
                    : "e.g., My 2027 Circle"
                }
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-200">
                Group Passcode (Optional)
              </label>
              <input
                type="password"
                maxLength={32}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="4-32 chars"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white"
              />
            </div>
              <button
                type="submit"
                disabled={creatingSpace}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50 ${
                  isChristmas ? "christmas-gold-cta" : "newyear-hero-cta text-white"
                }`}
              >
                {creatingSpace ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {creatingSpace
                    ? "Creating..."
                    : initialTryYours
                      ? "Create My Workspace"
                      : "Create Space"}
                </span>
              </button>
            </div>
          </form>
        ) : null}

        {/* Edition-Scoped Workspace Selector + Join Friend Bar (Christmas) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {editionSpaces.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {editionSpaces.map((s) => {
                const active = selectedSpace?.id === s.id;
                const label = getSpaceDisplayLabel(s);
                return (
                  <div
                    key={s.id}
                    className={`inline-flex items-center gap-1 rounded-full border pl-3.5 pr-1.5 py-1 text-xs transition ${
                      active
                        ? isChristmas
                          ? "christmas-nav-pill-active text-[#fff6e5]"
                          : "border-[#a78bfa] bg-violet-500/25 font-semibold text-white"
                        : "border-white/15 bg-black/30 text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSpaceId(s.id)}
                      className="text-left"
                    >
                      {label}
                      {s.role === "partner" ? " · Shared" : ""}
                    </button>
                    {s.role !== "partner" ? (
                      <button
                        type="button"
                        onClick={() => openDeleteDialog(s)}
                        aria-label={`Delete ${label}`}
                        className="rounded-full p-1 text-rose-200/75 hover:bg-rose-500/25 hover:text-rose-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-300">
              No {isChristmas ? "Christmas" : "New Year"} workspaces created yet. Click above to start one!
            </p>
          )}
        </div>

        {/* Share Link & Passcode Controls (Owner Only) */}
        {selectedSpace && selectedSpace.role !== "partner" ? (
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-300">Share Link:</span>
                <code className="rounded-lg bg-black/50 px-2.5 py-1 text-amber-100">
                  /p/{selectedSpace.share_code}
                </code>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 text-xs text-white hover:bg-white/10"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
                <Link
                  href={`/p/${selectedSpace.share_code}`}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 text-xs text-[#ede9fe] hover:bg-white/10"
                >
                  <span>Preview Guest Page</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAccepting}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    selectedSpace.accepting_responses
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                      : "border-amber-400/40 bg-amber-500/15 text-amber-200"
                  }`}
                >
                  {selectedSpace.accepting_responses
                    ? "Accepting Responses ✓"
                    : "Responses Paused"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSpaceSettings((v) => !v)}
                  className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200 hover:bg-white/10"
                >
                  {showSpaceSettings ? "Hide Settings" : "Settings & Passcode"}
                </button>
              </div>
            </div>

            {showSpaceSettings ? (
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    maxLength={32}
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder={
                      selectedSpace.has_passcode
                        ? "Change passcode (4-32 chars)"
                        : "Set optional passcode (4-32 chars)"
                    }
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={passcodeInput.trim().length < 4}
                    onClick={() => handleSavePasscode(false)}
                    className="rounded-full border border-white/25 px-3.5 py-1.5 text-xs text-white disabled:opacity-40"
                  >
                    Save Passcode
                  </button>
                  {selectedSpace.has_passcode ? (
                    <button
                      type="button"
                      onClick={() => handleSavePasscode(true)}
                      className="rounded-full border border-rose-400/40 px-3.5 py-1.5 text-xs text-rose-200"
                    >
                      Remove Passcode
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(isChristmas
                    ? CHRISTMAS_TOGGLEABLE_FEATURES
                    : NEW_YEAR_FEATURES
                  ).map((meta) => {
                    const row = selectedSpace.features.find(
                      (f) => f.feature_key === meta.key
                    );
                    const enabled = row ? row.is_enabled : true;
                    return (
                      <button
                        key={meta.key}
                        type="button"
                        onClick={() => handleToggleFeature(meta.key, !enabled)}
                        className={`rounded-full border px-3 py-1 text-xs ${
                          enabled
                            ? "border-emerald-300/45 bg-emerald-500/20 text-white"
                            : "border-white/10 bg-black/30 text-slate-400"
                        }`}
                      >
                        {meta.title}: {enabled ? "On" : "Off"}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Report Modal / Inline Panel */}
      {reportDraft ? (
        <form
          onSubmit={handleOwnerReportSubmit}
          className="poly-midnight-capsule border-rose-400/40 p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-rose-200">
            <ShieldAlert className="h-5 w-5" />
            <h3 className="text-sm font-semibold">
              Report Submission for Moderation Review
            </h3>
          </div>
          <textarea
            required
            minLength={3}
            maxLength={200}
            rows={2}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Describe why you are reporting this submission (3-200 chars)..."
            className="w-full rounded-xl border border-white/15 bg-black/40 p-3 text-xs text-white"
          />
          {reportFeedback ? (
            <p className="text-xs text-rose-300">{reportFeedback}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setReportDraft(null);
                setReportReason("");
              }}
              className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white"
            >
              Submit Report
            </button>
          </div>
        </form>
      ) : null}

      {/* Edition Workspace Body */}
      {selectedSpace ? (
        inboxLoading ? (
          <div className="poly-orbital-pill p-8 text-center text-sm text-slate-300">
            Loading your {isChristmas ? "Christmas" : "New Year"} workspace...
          </div>
        ) : inboxError ? (
          <div className="poly-orbital-pill p-8 text-center text-sm text-rose-300">
            {inboxError}
          </div>
        ) : isChristmas && inbox ? (
          <ChristmasInboxPanel
            key={selectedSpace.id}
            space={selectedSpace}
            role={inbox.role ?? selectedSpace.role ?? "owner"}
            currentUserId={profile.id}
            currentUserName={profile.displayName}
            entries={inbox.christmasEntries ?? []}
            virtualTreeConfig={inbox.virtualTreeConfig ?? null}
            virtualTreeDecorations={inbox.virtualTreeDecorations ?? []}
            awards={inbox.friendshipAwards ?? []}
            unboxingLinks={inbox.unboxingLinks ?? []}
            connection={inbox.connection ?? null}
            migration0007Pending={inbox.migration0007Pending}
            migration0008Pending={inbox.migration0008Pending}
            initialSubTab={initialChristmasTab}
            onEntriesChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                christmasEntries: next,
              }))
            }
            onVirtualTreeConfigChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                virtualTreeConfig: next,
              }))
            }
            onVirtualTreeDecorationsChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                virtualTreeDecorations: next,
              }))
            }
            onAwardsChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                friendshipAwards: next,
              }))
            }
            onUnboxingLinksChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                unboxingLinks: next,
              }))
            }
            onSpaceUpdated={handleSpacePatched}
            onReportTarget={(target_table, target_id) =>
              setReportDraft({ target_table, target_id })
            }
          />
        ) : !isChristmas && inbox ? (
          <NewYearWorkspacePanel
            key={selectedSpace.id}
            space={selectedSpace}
            quiz={inbox.bestieQuiz ?? null}
            attempts={inbox.bestieAttempts ?? []}
            board={inbox.bingoBoard ?? null}
            stamps={inbox.bingoStamps ?? []}
            resolutions={inbox.resolutions ?? []}
            premiereVideo={inbox.premiereVideo ?? null}
            premierePreviewUrl={inbox.premierePreviewUrl ?? null}
            initialSubTab={
              initialNewYearTab === "wrapped_2026"
                ? undefined
                : initialNewYearTab
            }
            onPremiereVideoUpdated={(v, previewUrl) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                premiereVideo: v,
                premierePreviewUrl: previewUrl,
              }))
            }
            onQuizUpdated={(q) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                bestieQuiz: q,
              }))
            }
            onAttemptsChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                bestieAttempts: next,
              }))
            }
            onBoardUpdated={(b) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                bingoBoard: b,
              }))
            }
            onStampsChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                bingoStamps: next,
              }))
            }
            onResolutionsChange={(next) =>
              patchInbox(selectedSpace.id, (prev) => ({
                ...prev,
                resolutions: next,
              }))
            }
            onSpaceUpdated={handleSpacePatched}
            onReportTarget={(target_table, target_id) =>
              setReportDraft({ target_table, target_id })
            }
          />
        ) : null
      ) : (
        <div className="poly-midnight-arch p-8 text-center space-y-3">
          <p className="text-sm text-slate-200">
            Create your first {isChristmas ? "Christmas" : "New Year"} workspace using the button above to unlock all features.
          </p>
        </div>
      )}

      {/* Delete Workspace Confirmation Dialog */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edition-delete-workspace-title"
        >
          <div className="poly-midnight-capsule w-full max-w-md border-rose-400/45 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20">
                <Trash2 className="h-5 w-5 text-rose-200" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="edition-delete-workspace-title"
                  className="font-display text-xl italic text-white"
                >
                  Delete Workspace?
                </h3>
                <p className="mt-1 text-xs text-slate-200">
                  Are you sure you want to delete{" "}
                  <span className="font-semibold text-white">
                    {getSpaceDisplayLabel(deleteTarget)}
                  </span>
                  ? This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingSpace}
                onClick={closeDeleteDialog}
                aria-label="Cancel"
                className="ml-auto text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {deleteError ? (
              <p role="alert" className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
                {deleteError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingSpace}
                onClick={closeDeleteDialog}
                className="rounded-full border border-white/25 px-4 py-1.5 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingSpace}
                onClick={handleConfirmDeleteSpace}
                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                {deletingSpace ? "Deleting..." : "Delete Workspace"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Share My Workspace Dialog (Owner Only) */}
      {showShareModal && selectedSpace && selectedSpace.role !== "partner" ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-8 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-workspace-title"
        >
          <div className="w-full max-w-lg space-y-5 rounded-3xl border border-[#e6bc73]/45 bg-[#0c1026] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="share-workspace-title"
                  className="font-display text-2xl italic text-white"
                >
                  Share My Workspace
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Anyone with this link can view your selected{" "}
                  {isChristmas ? "Christmas 2026" : "New Year 2027"} content
                  without logging in. Private messages and account details are
                  never exposed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowShareModal(false);
                  setConfirmRevokeLink(false);
                  setShareModalError(null);
                }}
                aria-label="Close share dialog"
                className="rounded-full p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Public URL & Share Actions */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-black/35 p-3.5 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#fde8bd]">
                Public Viewing Link
              </p>
              <code className="block truncate rounded-lg bg-black/50 px-3 py-2 font-mono text-[#fff3d6]">
                {typeof window !== "undefined"
                  ? `${window.location.origin}/p/${selectedSpace.share_code}`
                  : `/p/${selectedSpace.share_code}`}
              </code>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 font-semibold text-white hover:bg-white/15"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNativeShareWorkspace}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/40 bg-violet-500/20 px-3.5 py-1.5 font-semibold text-violet-100 hover:bg-violet-500/30"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Check out my ${isChristmas ? "Christmas 2026" : "New Year 2027"} workspace on GridSpark: ${
                      typeof window !== "undefined"
                        ? `${window.location.origin}/p/${selectedSpace.share_code}`
                        : `/p/${selectedSpace.share_code}`
                    }`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-600/25 px-3.5 py-1.5 font-semibold text-emerald-100 hover:bg-emerald-600/35"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
                <Link
                  href={`/p/${encodeURIComponent(selectedSpace.share_code)}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 text-slate-200 hover:bg-white/10"
                >
                  <span>Preview</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            {/* Public Visibility Toggles */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  Visible Sections on Public Link
                </span>
                <button
                  type="button"
                  onClick={handleToggleAccepting}
                  className={`rounded-full border px-3 py-0.5 text-[11px] font-medium ${
                    selectedSpace.accepting_responses
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                      : "border-amber-400/40 bg-amber-500/15 text-amber-200"
                  }`}
                >
                  {selectedSpace.accepting_responses
                    ? "Accepting Responses"
                    : "Responses Paused"}
                </button>
              </div>
              <div className="space-y-1.5">
                {(isChristmas
                  ? CHRISTMAS_TOGGLEABLE_FEATURES
                  : NEW_YEAR_FEATURES
                ).map((feat) => {
                  const row = selectedSpace.features.find(
                    (f) => f.feature_key === feat.key
                  );
                  const isEnabled = row ? row.is_enabled : true;
                  return (
                    <label
                      key={feat.key}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 hover:bg-white/[0.06]"
                    >
                      <span className="text-slate-100">{feat.title}</span>
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={(e) =>
                          handleToggleFeature(feat.key, e.target.checked)
                        }
                        className="h-4 w-4 rounded border-white/30 accent-[#e6bc73]"
                      />
                    </label>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Private inbox letters, unboxing replies, passcodes, and account
                info always remain hidden from public visitors.
              </p>
            </div>

            {shareModalError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
              >
                {shareModalError}
              </p>
            ) : null}

            {/* Revoke & Regenerate Link */}
            <div className="border-t border-white/10 pt-3.5 text-xs">
              {!confirmRevokeLink ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">
                    Need to stop access to the old link?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeLink(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Revoke &amp; Regenerate Link</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-2xl border border-rose-400/40 bg-rose-950/35 p-3">
                  <p className="text-rose-100">
                    Revoking will immediately break the previous sharing link
                    and create a brand-new URL. Your workspace content stays
                    intact.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={revokingLink}
                      onClick={() => setConfirmRevokeLink(false)}
                      className="rounded-full border border-white/20 px-3.5 py-1 text-[11px] text-slate-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={revokingLink}
                      onClick={handleRevokeShareLink}
                      className="rounded-full bg-rose-600 px-3.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      {revokingLink ? "Revoking..." : "Confirm Revoke"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
      </section>
    </div>
  );
}
