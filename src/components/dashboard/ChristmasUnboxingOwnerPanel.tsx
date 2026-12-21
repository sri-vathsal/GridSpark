"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Gift,
  Heart,
  Loader2,
  Lock,
  MailOpen,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { SafeOwnerSpace, UnboxingLinkWithReplies } from "@/types/domain";
import { safeApiRequest } from "@/lib/client-api";

interface GiftReply {
  id: string;
  sender_alias: string;
  reply_message: string;
  created_at: string;
}

export interface WorkspaceGift {
  id: string;
  recipient_label: string;
  gift_message: string | null;
  unlock_at: string | null;
  status: "not_opened" | "opened" | "replied";
  is_sender: boolean;
  is_unlocked: boolean;
  first_opened_at: string | null;
  replied_at: string | null;
  created_at: string;
  replies: GiftReply[];
}

type UnwrapPhase = "idle" | "untying" | "opening" | "revealed";

function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = Math.max(0, Date.parse(targetIso) - nowMs);
  if (diff <= 0) return "Ready to open!";
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m ${secs}s`;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

/**
 * 3D-inspired luxury Christmas present with velvet burgundy wrap,
 * forest-green lining, champagne-gold cross ribbon, sculpted bow,
 * and staged ribbon-untie + lid-lift + paper-unfold animation.
 */
function WrappedGiftBox({
  phase,
  locked,
  variant = "burgundy",
  compact = false,
}: {
  phase: UnwrapPhase;
  locked: boolean;
  variant?: "burgundy" | "forest";
  compact?: boolean;
}) {
  const isUntying = phase === "untying";
  const isOpening = phase === "opening";
  const isRevealed = phase === "revealed";

  const boxBaseClass =
    variant === "burgundy"
      ? "bg-[linear-gradient(145deg,#7a1126_0%,#4e0a19_55%,#350510_100%)] border-[#e6bc73]/45"
      : "bg-[linear-gradient(145deg,#125338_0%,#0c3a27_55%,#08261a_100%)] border-[#e6bc73]/45";

  const lidClass =
    variant === "burgundy"
      ? "bg-[linear-gradient(155deg,#8f1830_0%,#5c0e1e_65%,#3e0713_100%)] border-[#e6bc73]/55"
      : "bg-[linear-gradient(155deg,#176645_0%,#0f452e_65%,#0a2e1e_100%)] border-[#e6bc73]/55";

  return (
    <div
      className={`relative mx-auto flex items-center justify-center ${
        compact ? "h-32 w-40" : "h-44 w-52 sm:h-48 sm:w-56"
      }`}
      aria-hidden="true"
    >
      {/* Warm ambient glow beneath & behind the present */}
      <div
        className={`pointer-events-none absolute inset-x-4 bottom-2 h-24 rounded-full blur-2xl ${
          locked
            ? "bg-amber-400/15"
            : isOpening || isRevealed
              ? "bg-[#f5d58a]/45"
              : "gift-ambient-glow bg-[#e6bc73]/28"
        }`}
      />

      {/* Base shadow */}
      <div className="pointer-events-none absolute bottom-2 h-4 w-[78%] rounded-full bg-black/55 blur-md" />

      {/* Present Body */}
      <div
        className={`relative ${
          compact ? "h-24 w-32" : "h-32 w-40 sm:h-36 sm:w-44"
        }`}
        style={{ perspective: "750px" }}
      >
        {/* Warm golden interior light when opening/revealed */}
        <div
          className={`absolute inset-x-2 top-0 h-16 rounded-t-lg bg-[radial-gradient(ellipse_at_bottom,rgba(255,236,179,0.9)_0%,rgba(230,188,115,0.28)_55%,transparent_100%)] transition-opacity duration-500 ${
            isOpening || isRevealed ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Box Base */}
        <div
          className={`absolute inset-x-0 bottom-0 overflow-hidden rounded-b-xl border shadow-[0_18px_36px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,244,214,0.2)] ${boxBaseClass} ${
            compact ? "top-5" : "top-7"
          }`}
        >
          {/* Wrapping paper side flaps that unfold on opening */}
          <div
            className={`absolute inset-y-0 left-0 w-1/2 border-r border-[#e6bc73]/25 bg-black/15 ${
              isOpening ? "gift-flap-left-opening" : ""
            } ${isRevealed ? "opacity-0" : ""}`}
          />
          <div
            className={`absolute inset-y-0 right-0 w-1/2 border-l border-[#e6bc73]/25 bg-black/10 ${
              isOpening ? "gift-flap-right-opening" : ""
            } ${isRevealed ? "opacity-0" : ""}`}
          />

          {/* Subtle champagne diagonal sheen */}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,transparent_28%,rgba(255,244,214,0.1)_48%,transparent_66%)]" />

          {/* Vertical gold ribbon on body */}
          <div
            className={`absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 bg-[linear-gradient(90deg,#b78436_0%,#f7db9a_45%,#fff3d1_52%,#d9ae55_62%,#9e6f28_100%)] shadow-[0_0_12px_rgba(245,213,138,0.28)] ${
              isUntying || isOpening ? "gift-ribbon-v-untying" : ""
            } ${isRevealed ? "opacity-0" : ""}`}
          />

          {/* Horizontal gold ribbon on body */}
          <div
            className={`absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-[linear-gradient(180deg,#b78436_0%,#f7db9a_45%,#fff3d1_52%,#d9ae55_62%,#9e6f28_100%)] shadow-[0_0_10px_rgba(245,213,138,0.22)] ${
              isUntying || isOpening ? "gift-ribbon-h-untying" : ""
            } ${isRevealed ? "opacity-0" : ""}`}
          />

          {/* Locked clasp badge when scheduled */}
          {locked ? (
            <div className="absolute left-1/2 top-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#f5d58a]/75 bg-[#24060d]/95 text-[#fde8bd] shadow-[0_0_16px_rgba(245,213,138,0.35)]">
              <Lock className="h-3.5 w-3.5" />
            </div>
          ) : null}
        </div>

        {/* Box Lid */}
        <div
          className={`absolute -inset-x-1.5 top-0 z-10 rounded-t-lg rounded-b-sm border shadow-[0_10px_18px_-8px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,244,214,0.28)] ${lidClass} ${
            compact ? "h-6" : "h-8"
          } ${isOpening ? "gift-lid-opening" : ""} ${
            isRevealed ? "pointer-events-none opacity-0" : ""
          }`}
        >
          {/* Vertical ribbon across lid */}
          <div
            className={`absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 bg-[linear-gradient(90deg,#b78436_0%,#f7db9a_45%,#fff3d1_52%,#d9ae55_62%,#9e6f28_100%)] ${
              isUntying || isOpening ? "gift-ribbon-v-untying" : ""
            }`}
          />
        </div>

        {/* Sculpted Champagne-Gold Bow */}
        <div
          className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 ${
            compact ? "-top-5 w-16 h-8" : "-top-7 w-24 h-10"
          } ${isUntying || isOpening ? "gift-bow-untying" : ""} ${
            isRevealed ? "opacity-0" : ""
          }`}
        >
          {/* Left bow loop */}
          <div
            className={`absolute bottom-1 left-1 rounded-full border-2 border-[#f5d58a] bg-[linear-gradient(135deg,#fff0c8_0%,#d9ae55_55%,#9e6f28_100%)] shadow-[0_4px_12px_rgba(0,0,0,0.45)] -rotate-18 ${
              compact ? "h-5 w-7" : "h-7 w-10"
            }`}
          />
          {/* Right bow loop */}
          <div
            className={`absolute bottom-1 right-1 rounded-full border-2 border-[#f5d58a] bg-[linear-gradient(225deg,#fff0c8_0%,#d9ae55_55%,#9e6f28_100%)] shadow-[0_4px_12px_rgba(0,0,0,0.45)] rotate-18 ${
              compact ? "h-5 w-7" : "h-7 w-10"
            }`}
          />
          {/* Small holly berries & pine sprig accent */}
          <div className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
            <span className="h-2.5 w-2.5 rounded-full border border-[#fff2cf] bg-[#e6bc73] shadow-[0_0_8px_rgba(245,213,138,0.6)]" />
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChristmasUnboxingOwnerPanel({
  space,
  role = "owner",
  apiBasePath,
  initialGifts,
  initialServerNow,
}: {
  space: SafeOwnerSpace;
  role?: "owner" | "partner";
  apiBasePath?: string;
  initialGifts?: WorkspaceGift[];
  initialServerNow?: string;
  links?: UnboxingLinkWithReplies[];
  migrationPending?: boolean;
  onLinksChange?: (next: UnboxingLinkWithReplies[]) => void;
  onSpaceUpdated?: (updated: SafeOwnerSpace) => void;
}) {
  const isOwner = role === "owner";
  const giftsApiBase =
    apiBasePath ?? `/api/spaces/${encodeURIComponent(space.id)}/gifts`;
  const [gifts, setGifts] = useState<WorkspaceGift[]>(initialGifts ?? []);
  const [loading, setLoading] = useState(!initialGifts);
  const [migration0012Pending, setMigration0012Pending] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(() => {
    if (!initialServerNow) return 0;
    const ts = Date.parse(initialServerNow);
    return Number.isFinite(ts) ? ts - Date.now() : 0;
  });
  const [nowMs, setNowMs] = useState(() => {
    if (!initialServerNow) return Date.now();
    const ts = Date.parse(initialServerNow);
    return Number.isFinite(ts) ? ts : Date.now();
  });

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [unlockAtDraft, setUnlockAtDraft] = useState("");
  const [creating, setCreating] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [phases, setPhases] = useState<Record<string, UnwrapPhase>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const busyRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, []);

  const loadGifts = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    const res = await safeApiRequest<{
      gifts?: WorkspaceGift[];
      serverNow?: string;
      migrationPending?: boolean;
    }>(giftsApiBase, {
      cache: "no-store",
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Unable to load Christmas gifts.");
      setLoading(false);
      return;
    }
    if (res.data?.serverNow) {
      const serverTs = Date.parse(res.data.serverNow);
      if (Number.isFinite(serverTs)) {
        setServerOffsetMs(serverTs - Date.now());
        setNowMs(serverTs);
      }
    }
    setMigration0012Pending(Boolean(res.data?.migrationPending));
    setGifts(res.data?.gifts ?? []);
    setLoading(false);
  }, [giftsApiBase]);

  useEffect(() => {
    if (initialGifts) return;
    void loadGifts();
  }, [loadGifts, initialGifts]);

  // Live 1s clock synced to server time for scheduled gift countdowns
  useEffect(() => {
    const hasLocked = gifts.some(
      (g) => g.unlock_at && Date.parse(g.unlock_at) > Date.now() + serverOffsetMs
    );
    if (!hasLocked) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => window.clearInterval(id);
  }, [gifts, serverOffsetMs]);

  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || creating || busyRef.current) return;
    if (!title.trim() || !message.trim()) {
      setErrorText("Please enter both a gift title and message.");
      return;
    }
    setCreating(true);
    busyRef.current = true;
    setErrorText(null);
    setStatusText(null);
    try {
      const res = await safeApiRequest<{ gift?: WorkspaceGift }>(
        giftsApiBase,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipient_label: title.trim(),
            gift_message: message.trim(),
            unlock_at: unlockAtDraft
              ? new Date(unlockAtDraft).toISOString()
              : null,
          }),
        }
      );
      if (!res.ok || !res.data?.gift) {
        setErrorText(res.error ?? "Unable to wrap gift.");
        return;
      }
      setGifts((prev) => [res.data!.gift!, ...prev]);
      setTitle("");
      setMessage("");
      setUnlockAtDraft("");
      setShowForm(false);
      setStatusText(
        "Your gift is wrapped and waiting inside this shared Christmas workspace."
      );
    } finally {
      setCreating(false);
      busyRef.current = false;
    }
  };

  const handleOpenGift = async (gift: WorkspaceGift) => {
    if (busyId || busyRef.current) return;
    busyRef.current = true;
    setBusyId(gift.id);
    setErrorText(null);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    try {
      // Request server-verified unlock & reveal first
      const apiPromise = safeApiRequest<{
        opened?: boolean;
        status?: "opened" | "replied";
        gift_message?: string | null;
        first_opened_at?: string;
        serverNow?: string;
      }>(
        `${giftsApiBase}/${encodeURIComponent(gift.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "open" }),
        }
      );

      if (!prefersReducedMotion) {
        setPhases((prev) => ({ ...prev, [gift.id]: "untying" }));
      }

      const res = await apiPromise;
      if (!res.ok || !res.data?.opened) {
        setPhases((prev) => ({ ...prev, [gift.id]: "idle" }));
        setErrorText(res.error ?? "Unable to unwrap gift.");
        busyRef.current = false;
        setBusyId(null);
        return;
      }

      if (res.data.serverNow) {
        const ts = Date.parse(res.data.serverNow);
        if (Number.isFinite(ts)) {
          setServerOffsetMs(ts - Date.now());
          setNowMs(ts);
        }
      }

      const commitReveal = () => {
        setPhases((prev) => ({ ...prev, [gift.id]: "revealed" }));
        setGifts((prev) =>
          prev.map((g) =>
            g.id === gift.id
              ? {
                  ...g,
                  status: res.data!.status ?? "opened",
                  gift_message: res.data!.gift_message ?? g.gift_message,
                  first_opened_at:
                    res.data!.first_opened_at ?? g.first_opened_at,
                  is_unlocked: true,
                }
              : g
          )
        );
        setBusyId(null);
        busyRef.current = false;
      };

      if (prefersReducedMotion) {
        commitReveal();
        return;
      }

      // Stage 2: Lift lid & unfold wrapping paper
      const t1 = window.setTimeout(() => {
        setPhases((prev) => ({ ...prev, [gift.id]: "opening" }));
      }, 550);
      // Stage 3: Final golden reveal
      const t2 = window.setTimeout(commitReveal, 1250);
      timersRef.current.push(t1, t2);
    } catch {
      setPhases((prev) => ({ ...prev, [gift.id]: "idle" }));
      setErrorText("Unable to unwrap gift right now.");
      setBusyId(null);
      busyRef.current = false;
    }
  };

  const handleReply = async (giftId: string) => {
    const draft = (replyDrafts[giftId] ?? "").trim();
    if (!draft || draft.length < 2 || busyId || busyRef.current) return;
    busyRef.current = true;
    setBusyId(giftId);
    setErrorText(null);
    try {
      const res = await safeApiRequest<{
        replied?: boolean;
        reply?: GiftReply;
      }>(
        `${giftsApiBase}/${encodeURIComponent(giftId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reply", reply_message: draft }),
        }
      );
      if (!res.ok || !res.data?.reply) {
        setErrorText(res.error ?? "Unable to send reply.");
        return;
      }
      setGifts((prev) =>
        prev.map((g) =>
          g.id === giftId
            ? {
                ...g,
                status: "replied",
                replied_at: res.data!.reply!.created_at,
                replies: [...g.replies, res.data!.reply!],
              }
            : g
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [giftId]: "" }));
    } finally {
      setBusyId(null);
      busyRef.current = false;
    }
  };

  const handleDeleteGift = async (giftId: string) => {
    if (busyId || busyRef.current) return;
    busyRef.current = true;
    setBusyId(giftId);
    setErrorText(null);
    try {
      const res = await safeApiRequest<{ deleted?: boolean }>(
        `${giftsApiBase}/${encodeURIComponent(giftId)}`,
        { method: "DELETE" }
      );
      if (!res.ok || !res.data?.deleted) {
        setErrorText(res.error ?? "Unable to delete gift.");
        return;
      }
      setGifts((prev) => prev.filter((g) => g.id !== giftId));
    } finally {
      setBusyId(null);
      busyRef.current = false;
    }
  };

  const receivedGifts = gifts.filter((g) => !g.is_sender);
  const sentGifts = gifts.filter((g) => g.is_sender);

  const renderStatusBadge = (g: WorkspaceGift) => {
    const serverUnlocked = !g.unlock_at || Date.parse(g.unlock_at) <= nowMs;
    if (g.status === "replied") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
          <Heart className="h-3 w-3" />
          <span>Replied</span>
        </span>
      );
    }
    if (g.status === "opened") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/40 bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-sky-100">
          <MailOpen className="h-3 w-3" />
          <span>Opened</span>
        </span>
      );
    }
    if (!serverUnlocked) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100">
          <Lock className="h-3 w-3" />
          <span>Scheduled</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/55 bg-[#e6bc73]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#fff3d6]">
        <Sparkles className="h-3 w-3" />
        <span>Ready to Open</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Create Gift */}
      <div className="rounded-3xl border border-[#e6bc73]/40 bg-[linear-gradient(155deg,rgba(79,11,26,0.9)_0%,rgba(13,66,45,0.62)_100%)] p-5 sm:p-6 shadow-[0_24px_48px_-28px_rgba(0,0,0,0.85)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6bc73]/50 bg-[#e6bc73]/15 text-[#fde8bd]">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-2xl italic text-white">
                Christmas Unboxing
              </h3>
              <p className="text-xs text-slate-200/85">
                {isOwner
                  ? "Wrap personalised presents directly inside this shared Christmas workspace — one link for everything."
                  : "Open the Christmas gifts prepared specially for you and leave a warm reply."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadGifts}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-xs text-slate-100 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            {isOwner ? (
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showForm ? "Close" : "Wrap a Gift"}</span>
              </button>
            ) : null}
          </div>
        </div>

        {isOwner && showForm ? (
          <form
            onSubmit={handleCreateGift}
            className="mt-5 space-y-3 border-t border-white/15 pt-4 text-xs"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-[#fde8bd]">
                  Gift Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Midnight Surprise Box"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white placeholder:text-slate-400 focus:border-[#e6bc73]/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-[#fde8bd]">
                  Scheduled Opening Time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={unlockAtDraft}
                  onChange={(e) => setUnlockAtDraft(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white focus:border-[#e6bc73]/60 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#fde8bd]">
                Secret Gift Message *
              </label>
              <textarea
                required
                rows={3}
                maxLength={1200}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write the heartfelt surprise hidden inside the wrapped present..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 p-3 text-white placeholder:text-slate-400 focus:border-[#e6bc73]/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 font-bold disabled:opacity-50"
            >
              {creating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Gift className="h-3.5 w-3.5" />
              )}
              <span>{creating ? "Wrapping..." : "Wrap & Send Gift"}</span>
            </button>
          </form>
        ) : null}
      </div>

      {migration0012Pending ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-400/40 bg-amber-950/35 px-4 py-3 text-xs text-amber-100"
        >
          Apply{" "}
          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
            supabase/migrations/0012_unboxing_gifts_in_workspace.sql
          </code>{" "}
          in your <strong>dear-2027-test</strong> Supabase SQL Editor to enable
          in-workspace gift messages and scheduled reveals.
        </div>
      ) : null}

      {statusText ? (
        <p className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-100">
          <Check className="mr-1.5 inline h-3.5 w-3.5" />
          {statusText}
        </p>
      ) : null}

      {errorText ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
        >
          {errorText}
        </p>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading Christmas gifts...</span>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Received Gifts — Cinematic Unwrap Stage */}
          <div className="space-y-4">
            <h4 className="font-display text-xl italic text-[#fde8bd]">
              Received Gifts ({receivedGifts.length})
            </h4>
            {receivedGifts.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-[#26060e]/55 px-4 py-8 text-center text-xs text-slate-300">
                No wrapped gifts waiting for you yet.
              </p>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {receivedGifts.map((g) => {
                  const serverUnlocked =
                    !g.unlock_at || Date.parse(g.unlock_at) <= nowMs;
                  const alreadyRevealed =
                    g.status === "opened" || g.status === "replied";
                  const phase: UnwrapPhase =
                    phases[g.id] ?? (alreadyRevealed ? "revealed" : "idle");
                  const isAnimating =
                    phase === "untying" || phase === "opening";

                  return (
                    <article
                      key={g.id}
                      className="relative overflow-hidden rounded-3xl border border-[#e6bc73]/45 bg-[linear-gradient(165deg,rgba(66,9,22,0.92)_0%,rgba(13,48,34,0.72)_100%)] p-5 sm:p-6 text-xs shadow-[0_24px_48px_-24px_rgba(0,0,0,0.88)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl italic text-white">
                          {g.recipient_label}
                        </span>
                        {renderStatusBadge(g)}
                      </div>

                      {!alreadyRevealed || isAnimating ? (
                        <div className="mt-4 space-y-4">
                          <WrappedGiftBox
                            phase={phase}
                            locked={!serverUnlocked}
                            variant="burgundy"
                          />

                          {!serverUnlocked && g.unlock_at ? (
                            <div className="flex flex-col items-center gap-1 rounded-2xl border border-amber-300/35 bg-black/35 px-4 py-3 text-center text-amber-100">
                              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-amber-200/90">
                                <Clock className="h-3.5 w-3.5" />
                                <span>Wrapped &amp; Locked Until Opening Time</span>
                              </div>
                              <strong className="font-mono text-base text-[#fff3d6]">
                                {formatCountdown(g.unlock_at, nowMs)}
                              </strong>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === g.id || isAnimating}
                              onClick={() => handleOpenGift(g)}
                              className="christmas-gold-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold shadow-[0_12px_28px_-10px_rgba(245,213,138,0.55)] disabled:opacity-75"
                            >
                              <Sparkles className="h-4 w-4" />
                              <span>
                                {phase === "untying"
                                  ? "Untying the ribbon..."
                                  : phase === "opening"
                                    ? "Opening your present..."
                                    : "Unwrap Your Gift"}
                              </span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="gift-card-reveal mt-4 space-y-3">
                          <div className="rounded-2xl border border-[#e6bc73]/45 bg-[radial-gradient(circle_at_top,rgba(245,213,138,0.16),rgba(0,0,0,0.42)_70%)] p-4 shadow-[0_0_24px_rgba(245,213,138,0.16)]">
                            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#fde8bd]">
                              <Sparkles className="h-3 w-3" />
                              <span>Gift Revealed</span>
                            </div>
                            <p className="whitespace-pre-line text-sm leading-relaxed text-[#fff9ef]">
                              {g.gift_message ?? "Your gift has been opened!"}
                            </p>
                          </div>

                          {g.replies.map((r) => (
                            <div
                              key={r.id}
                              className="rounded-xl border border-emerald-400/25 bg-emerald-950/35 px-3 py-2 text-emerald-100"
                            >
                              <span className="font-semibold">
                                {r.sender_alias}:
                              </span>{" "}
                              {r.reply_message}
                            </div>
                          ))}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={600}
                              value={replyDrafts[g.id] ?? ""}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [g.id]: e.target.value,
                                }))
                              }
                              placeholder="Write a reply or reaction..."
                              className="flex-1 rounded-full border border-white/15 bg-black/40 px-3.5 py-2 text-white placeholder:text-slate-400 focus:border-[#e6bc73]/60 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={
                                busyId === g.id ||
                                (replyDrafts[g.id] ?? "").trim().length < 2
                              }
                              onClick={() => handleReply(g.id)}
                              className="christmas-gold-cta inline-flex items-center gap-1 rounded-full px-4 py-2 font-bold disabled:opacity-40"
                            >
                              <Send className="h-3 w-3" />
                              <span>Reply</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sent Gifts — Owner-Only Wrapped Present Tracking */}
          {isOwner ? (
          <div className="space-y-4">
            <h4 className="font-display text-xl italic text-[#fde8bd]">
              Sent Gifts ({sentGifts.length})
            </h4>
            {sentGifts.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-[#0d3b28]/35 px-4 py-8 text-center text-xs text-slate-300">
                You haven&apos;t wrapped any gifts in this workspace yet.
              </p>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {sentGifts.map((g) => {
                  const locked = Boolean(
                    g.unlock_at && Date.parse(g.unlock_at) > nowMs
                  );
                  return (
                    <article
                      key={g.id}
                      className="space-y-3 rounded-3xl border border-[#e6bc73]/30 bg-[linear-gradient(160deg,rgba(13,58,40,0.78)_0%,rgba(52,8,18,0.68)_100%)] p-5 text-xs shadow-[0_20px_40px_-24px_rgba(0,0,0,0.85)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-lg italic text-white">
                          {g.recipient_label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {renderStatusBadge(g)}
                          <button
                            type="button"
                            disabled={busyId === g.id}
                            onClick={() => handleDeleteGift(g.id)}
                            aria-label={`Delete gift ${g.recipient_label}`}
                            className="rounded-full border border-rose-400/30 p-1 text-rose-200 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <WrappedGiftBox
                        phase="idle"
                        locked={locked}
                        variant="forest"
                        compact
                      />

                      {locked && g.unlock_at ? (
                        <p className="text-center text-amber-200">
                          Opens in{" "}
                          <span className="font-mono font-semibold">
                            {formatCountdown(g.unlock_at, nowMs)}
                          </span>
                        </p>
                      ) : null}

                      <p className="whitespace-pre-line rounded-xl border border-white/10 bg-black/30 p-3 text-slate-100">
                        {g.gift_message}
                      </p>

                      {g.replies.length > 0 ? (
                        <div className="space-y-1.5 border-t border-white/10 pt-2">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                            Recipient Replies
                          </p>
                          {g.replies.map((r) => (
                            <div
                              key={r.id}
                              className="rounded-lg bg-emerald-950/35 px-2.5 py-1.5 text-emerald-100"
                            >
                              <span className="font-semibold">
                                {r.sender_alias}:
                              </span>{" "}
                              {r.reply_message}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
