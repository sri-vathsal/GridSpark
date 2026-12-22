"use client";

import { useState } from "react";
import {
  Award,
  Eye,
  EyeOff,
  Flag,
  Gift,
  Heart,
  Loader2,
  Send,
  Trash2,
  TreePine,
} from "lucide-react";
import type {
  ChristmasEntryRow,
  FriendshipAwardRow,
  VirtualTreeConfigRow,
  VirtualTreeDecorationRow,
} from "@/types/database";
import type {
  ChristmasSubTabKey,
  SafeOwnerSpace,
  UnboxingLinkWithReplies,
} from "@/types/domain";
import dynamic from "next/dynamic";
import { safeApiRequest } from "@/lib/client-api";

function WorkspaceTabFallback() {
  return (
    <div className="poly-snow-arch p-8 text-center text-xs text-slate-300">
      Loading Christmas experience...
    </div>
  );
}

const VirtualChristmasTreeWorkspace = dynamic(
  () =>
    import("@/components/dashboard/VirtualChristmasTreeWorkspace").then(
      (m) => m.VirtualChristmasTreeWorkspace
    ),
  { ssr: false, loading: WorkspaceTabFallback }
);

const FriendshipAwardsWorkspace = dynamic(
  () =>
    import("@/components/dashboard/FriendshipAwardsWorkspace").then(
      (m) => m.FriendshipAwardsWorkspace
    ),
  { ssr: false, loading: WorkspaceTabFallback }
);

const ChristmasUnboxingOwnerPanel = dynamic(
  () =>
    import("@/components/dashboard/ChristmasUnboxingOwnerPanel").then(
      (m) => m.ChristmasUnboxingOwnerPanel
    ),
  { ssr: false, loading: WorkspaceTabFallback }
);

export interface ChristmasConnectionInfo {
  inviteCode: string | null;
  ownerProfile: { id: string; display_name: string; username: string };
  partnerProfile: { id: string; display_name: string; username: string } | null;
}

export function ChristmasInboxPanel({
  space,
  role,
  currentUserId,
  currentUserName,
  entries,
  virtualTreeConfig,
  virtualTreeDecorations,
  awards,
  unboxingLinks,
  connection,
  migration0007Pending,
  migration0008Pending,
  initialSubTab,
  onEntriesChange,
  onVirtualTreeConfigChange,
  onVirtualTreeDecorationsChange,
  onAwardsChange,
  onUnboxingLinksChange,
  onSpaceUpdated,
  onReportTarget,
}: {
  space: SafeOwnerSpace;
  role: "owner" | "partner";
  currentUserId: string;
  currentUserName: string;
  entries: ChristmasEntryRow[];
  virtualTreeConfig: VirtualTreeConfigRow | null;
  virtualTreeDecorations: VirtualTreeDecorationRow[];
  awards: FriendshipAwardRow[];
  unboxingLinks: UnboxingLinkWithReplies[];
  connection: ChristmasConnectionInfo | null;
  migration0007Pending?: boolean;
  migration0008Pending?: boolean;
  initialSubTab?: ChristmasSubTabKey;
  onEntriesChange: (next: ChristmasEntryRow[]) => void;
  onVirtualTreeConfigChange: (next: VirtualTreeConfigRow) => void;
  onVirtualTreeDecorationsChange: (next: VirtualTreeDecorationRow[]) => void;
  onAwardsChange: (next: FriendshipAwardRow[]) => void;
  onUnboxingLinksChange: (next: UnboxingLinkWithReplies[]) => void;
  onSpaceUpdated: (updated: SafeOwnerSpace) => void;
  onReportTarget: (
    targetTable: "christmas_entries",
    targetId: string
  ) => void;
}) {
  const isOwner = role === "owner";

  const availableTabs: ReadonlyArray<{
    key: ChristmasSubTabKey;
    label: string;
  }> = [
    { key: "unsaid_chapter", label: "The Unsaid Chapter" },
    { key: "virtual_christmas_tree", label: "Our Virtual Christmas Tree 🎄" },
    { key: "friendship_awards", label: "Friendship Awards" },
    { key: "christmas_unboxing", label: "Christmas Unboxing" },
  ];

  const defaultTab: ChristmasSubTabKey =
    initialSubTab && availableTabs.some((t) => t.key === initialSubTab)
      ? initialSubTab
      : "unsaid_chapter";

  const [activeTab, setActiveTab] = useState<ChristmasSubTabKey>(defaultTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [noteMessage, setNoteMessage] = useState("");
  const [noteTag, setNoteTag] = useState("");
  const [sendingNote, setSendingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  const isDateUnlocked =
    space.unboxing_unlocked ||
    (space.unlock_at !== null && Date.parse(space.unlock_at) <= Date.now());

  const unsaidEntries = entries.filter(
    (entry) => entry.feature_key === "unsaid_chapter"
  );

  const handleUpdateEntry = async (
    entryId: string,
    patch: { is_opened?: boolean; is_hidden?: boolean }
  ) => {
    setBusyId(entryId);
    setStatusText(null);
    try {
      const res = await safeApiRequest<{ entry?: ChristmasEntryRow }>(
        `/api/christmas-entries/${entryId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      if (!res.ok || !res.data?.entry) {
        setStatusText(res.error ?? "Unable to update entry.");
        return;
      }
      onEntriesChange(
        entries.map((item) => (item.id === entryId ? res.data!.entry! : item))
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setBusyId(entryId);
    setStatusText(null);
    try {
      const res = await safeApiRequest<{ deleted?: boolean }>(
        `/api/christmas-entries/${entryId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setStatusText(res.error ?? "Unable to delete entry.");
        return;
      }
      onEntriesChange(entries.filter((item) => item.id !== entryId));
    } finally {
      setBusyId(null);
    }
  };

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || sendingNote) return;
    const trimmed = noteMessage.trim();
    if (trimmed.length < 2) {
      setNoteError("Write at least a couple of words for your friend.");
      return;
    }
    setSendingNote(true);
    setNoteError(null);
    setStatusText(null);
    try {
      const res = await safeApiRequest<{ entry?: ChristmasEntryRow }>(
        `/api/spaces/${encodeURIComponent(space.id)}/unsaid`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            ...(noteTag.trim() ? { tag: noteTag.trim() } : {}),
          }),
        }
      );
      if (!res.ok || !res.data?.entry) {
        setNoteError(res.error ?? "Unable to send your note.");
        return;
      }
      onEntriesChange([res.data.entry, ...entries]);
      setNoteMessage("");
      setNoteTag("");
      setStatusText("Your private note has been sealed and delivered inside this workspace.");
    } finally {
      setSendingNote(false);
    }
  };

  const ownerName =
    connection?.ownerProfile.display_name ??
    space.owner_display_name ??
    "Space Host";
  const partnerName =
    connection?.partnerProfile?.display_name ??
    space.partner_display_name ??
    null;
  const otherParticipantName = isOwner ? partnerName : ownerName;

  return (
    <div className="space-y-6">
      {/* Christmas Feature Tabs — Large tactile cards on mobile, sleek pills on sm+ */}
      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:gap-2">
        {availableTabs.map((tab) => {
          const active = activeTab === tab.key;
          const isUnsaid = tab.key === "unsaid_chapter";
          const mobileSubtitle =
            tab.key === "unsaid_chapter"
              ? "Heartfelt private notes & keepsake letters"
              : tab.key === "virtual_christmas_tree"
                ? "Decorate your shared festive tree together"
                : tab.key === "friendship_awards"
                  ? "Give & reveal special friendship titles"
                  : "Wrap & schedule Christmas Day surprises";
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setStatusText(null);
              }}
              className={`group flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.985] sm:min-h-0 sm:w-auto sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2 sm:text-xs sm:font-semibold ${
                active
                  ? "christmas-nav-pill-active text-[#fff6e5] shadow-[0_10px_28px_rgba(230,188,115,0.22)] sm:shadow-none"
                  : isUnsaid
                    ? "border border-[#e6bc73]/45 bg-[linear-gradient(135deg,rgba(79,11,26,0.75)_0%,rgba(13,66,45,0.45)_100%)] text-[#fff6e5] shadow-[0_8px_22px_rgba(230,188,115,0.12)] sm:border-white/15 sm:bg-white/5 sm:bg-none sm:text-slate-200 sm:shadow-none sm:hover:bg-white/10"
                    : "border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/10 sm:bg-white/5 sm:text-slate-200"
              }`}
            >
              <span
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border sm:h-auto sm:w-auto sm:rounded-none sm:border-0 sm:bg-transparent ${
                  active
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
                  {tab.label}
                </span>
                <span className="mt-0.5 block text-xs font-normal text-slate-200/80 sm:hidden">
                  {mobileSubtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {statusText ? (
        <p role="status" className="text-xs text-rose-200">
          {statusText}
        </p>
      ) : null}

      {/* 1. THE UNSAID CHAPTER (Two-Way Private Friendship Messaging) */}
      {activeTab === "unsaid_chapter" ? (
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#e6bc73]/45 bg-[linear-gradient(155deg,rgba(79,11,26,0.92)_0%,rgba(13,66,45,0.65)_100%)] p-5 shadow-[0_14px_36px_rgba(230,188,115,0.16)] sm:p-6">
            <div className="flex items-center gap-3.5 sm:gap-3">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#e6bc73]/50 bg-[#e6bc73]/18 shadow-[0_0_20px_rgba(230,188,115,0.2)] sm:h-10 sm:w-10 sm:rounded-full">
                <Heart className="h-5 w-5 text-rose-200 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-2xl italic text-white">
                  The Unsaid Chapter
                </h3>
                <p className="text-[13px] leading-snug text-slate-200/90 sm:text-xs sm:text-slate-200/85">
                  Private Christmas notes visible only inside this shared
                  friendship workspace.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSendNote}
              className="mt-5 space-y-3 border-t border-white/15 pt-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-[#fbe8c2]">
                <span className="text-slate-300/80">
                  {noteMessage.length}/1200
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={1200}
                value={noteMessage}
                onChange={(e) => setNoteMessage(e.target.value)}
                placeholder={
                  isOwner
                    ? "Write a heartfelt note inside The Unsaid Chapter..."
                    : "Write a reply or Christmas note back..."
                }
                className="w-full rounded-2xl border border-white/15 bg-black/40 p-3 text-sm text-white placeholder:text-slate-400 focus:border-[#e6bc73]/60 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  placeholder="Optional label (e.g., Gratitude, Memory)"
                  className="flex-1 min-w-[180px] rounded-full border border-white/15 bg-black/40 px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:border-[#e6bc73]/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingNote || noteMessage.trim().length < 2}
                  className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  {sendingNote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {sendingNote
                      ? "Sending..."
                      : isOwner
                        ? "Send Private Note"
                        : "Send Reply"}
                  </span>
                </button>
              </div>
              {noteError ? (
                <p role="alert" className="text-xs text-rose-200">
                  {noteError}
                </p>
              ) : null}
            </form>
          </div>

          {unsaidEntries.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-[#24060d]/60 p-8 text-center text-sm text-slate-200/85">
              {isOwner
                ? "No personal notes in The Unsaid Chapter yet. Write the first Christmas note above!"
                : "No notes have been placed in The Unsaid Chapter yet."}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {unsaidEntries.map((entry) => {
                const payload = entry.payload as Record<string, unknown>;
                const tagLabel =
                  typeof payload?.tag === "string" ? payload.tag : null;
                const isSentByMe = entry.sender_user_id === currentUserId;
                const revealed = isSentByMe || entry.is_opened || isDateUnlocked;
                const canDelete = entry.sender_user_id
                  ? isSentByMe
                  : isOwner;

                return (
                  <article
                    key={entry.id}
                    className={`rounded-3xl border border-[#e6bc73]/35 bg-[linear-gradient(160deg,rgba(56,9,20,0.86)_0%,rgba(12,51,36,0.52)_100%)] p-5 sm:p-6 ${
                      entry.is_hidden ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Heart className="h-3.5 w-3.5 text-rose-300" />
                        <span className="font-semibold text-[#fde8bd]">
                          Private Note
                        </span>
                        {tagLabel ? (
                          <span className="inline-block rounded-full border border-[#e6bc73]/40 px-2 py-0.5 text-[10px] text-[#fbe8c2]">
                            {tagLabel}
                          </span>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-300/75">
                        {new Date(entry.created_at).toLocaleDateString("en-IN")}
                      </span>
                    </div>

                    {revealed ? (
                      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#fff8ee]">
                        {entry.message}
                      </p>
                    ) : (
                      <div className="mt-3 rounded-2xl border border-[#e6bc73]/35 bg-black/30 p-4 text-center">
                        <p className="text-xs text-amber-100/90">
                          A sealed Christmas note is waiting inside
                        </p>
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() =>
                            handleUpdateEntry(entry.id, { is_opened: true })
                          }
                          className="christmas-gold-cta mt-2.5 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open Note</span>
                        </button>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <span className="text-[10px] uppercase tracking-wider text-slate-300/75">
                        {entry.is_opened ? "Opened" : "Sealed"}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {isOwner ? (
                          <button
                            type="button"
                            disabled={busyId === entry.id}
                            onClick={() =>
                              handleUpdateEntry(entry.id, {
                                is_hidden: !entry.is_hidden,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                          >
                            {entry.is_hidden ? (
                              <>
                                <Eye className="h-3 w-3" />
                                <span>Unhide</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" />
                                <span>Hide</span>
                              </>
                            )}
                          </button>
                        ) : null}
                        {isOwner && !isSentByMe ? (
                          <button
                            type="button"
                            onClick={() =>
                              onReportTarget("christmas_entries", entry.id)
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[11px] text-amber-200 hover:bg-white/10"
                          >
                            <Flag className="h-3 w-3" />
                            <span>Report</span>
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            disabled={busyId === entry.id}
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 px-3 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* 2. OUR VIRTUAL CHRISTMAS TREE (Shared Two-Friend Interactive Tree) */}
      {activeTab === "virtual_christmas_tree" ? (
        <VirtualChristmasTreeWorkspace
          space={space}
          role={role}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          ownerName={ownerName}
          partnerName={partnerName}
          config={virtualTreeConfig}
          decorations={virtualTreeDecorations}
          migrationPending={migration0008Pending}
          onConfigChange={onVirtualTreeConfigChange}
          onDecorationsChange={onVirtualTreeDecorationsChange}
        />
      ) : null}

      {/* 3. FRIENDSHIP AWARDS (Two-Sided + Custom + Certificates + Reveal + Gallery) */}
      {activeTab === "friendship_awards" ? (
        <FriendshipAwardsWorkspace
          space={space}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          otherParticipantName={otherParticipantName}
          awards={awards}
          migrationPending={migration0007Pending}
          onAwardsChange={onAwardsChange}
        />
      ) : null}

      {/* 4. CHRISTMAS UNBOXING (One-way owner-to-friend gifts — no separate share link required) */}
      {activeTab === "christmas_unboxing" ? (
        <ChristmasUnboxingOwnerPanel
          space={space}
          role={role}
          links={unboxingLinks}
          migrationPending={migration0007Pending}
          onLinksChange={onUnboxingLinksChange}
          onSpaceUpdated={onSpaceUpdated}
        />
      ) : null}
    </div>
  );
}
