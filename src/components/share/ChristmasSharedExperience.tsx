"use client";

import { useState } from "react";
import { Heart, Loader2 } from "lucide-react";
import type {
  FriendshipAwardRow,
  VirtualTreeConfigRow,
  VirtualTreeDecorationRow,
} from "@/types/database";
import type { SafeOwnerSpace } from "@/types/domain";
import type {
  PublicChristmasExperience,
  PublicChristmasUnsaidNote,
} from "@/lib/christmas-features";
import { VirtualChristmasTreeWorkspace } from "@/components/dashboard/VirtualChristmasTreeWorkspace";
import { FriendshipAwardsWorkspace } from "@/components/dashboard/FriendshipAwardsWorkspace";
import {
  ChristmasUnboxingOwnerPanel,
  type WorkspaceGift,
} from "@/components/dashboard/ChristmasUnboxingOwnerPanel";

/**
 * Shared Christmas 2026 Workspace (/p/[shareCode]).
 * Reuses the EXACT authenticated owner components so both participants see
 * identical layouts, themes, colours, spacing, typography, and animations:
 * - The Unsaid Chapter: owner-to-friend ONLY (read-only cards, zero composer, zero sender/recipient labels).
 * - Our Virtual Christmas Tree: exact VirtualChristmasTreeWorkspace (collaborative, owner decorations protected).
 * - Friendship Awards: exact FriendshipAwardsWorkspace (two-way, owner awards protected).
 * - Christmas Unboxing: exact ChristmasUnboxingOwnerPanel with role="partner" (unwrap & reply only).
 */
export function ChristmasSharedExperience({
  shareCode,
  ownerName,
  space,
  activeTab,
  experience,
}: {
  shareCode: string;
  ownerName: string;
  space: SafeOwnerSpace;
  activeTab:
    | "unsaid_chapter"
    | "virtual_christmas_tree"
    | "friendship_awards"
    | "christmas_unboxing";
  experience: PublicChristmasExperience;
}) {
  // 1. Unsaid Chapter (read-only)
  const [notes, setNotes] = useState<PublicChristmasUnsaidNote[]>(
    experience.unsaidNotes
  );
  const [openingNoteId, setOpeningNoteId] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  // 2. Virtual Christmas Tree (exact owner component)
  const [treeConfig, setTreeConfig] = useState<VirtualTreeConfigRow | null>(
    experience.virtualTreeConfig
  );
  const [decorations, setDecorations] = useState<VirtualTreeDecorationRow[]>(
    experience.virtualTreeDecorations
  );

  // 3. Friendship Awards (exact owner component)
  const [awards, setAwards] = useState<FriendshipAwardRow[]>(experience.awards);

  // 4. Christmas Unboxing (exact owner component in role="partner")
  const initialGifts: WorkspaceGift[] = experience.gifts.map((g) => ({
    ...g,
    is_sender: false,
  }));

  const handleOpenNote = async (noteId: string) => {
    if (openingNoteId) return;
    setOpeningNoteId(noteId);
    setNoteError(null);
    try {
      const res = await fetch(
        `/api/guest/${encodeURIComponent(shareCode)}/unsaid/${encodeURIComponent(noteId)}`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        opened?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.opened) {
        setNoteError(data.error ?? "Unable to open this note right now.");
        return;
      }
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, is_opened: true, message: data.message ?? n.message }
            : n
        )
      );
    } catch {
      setNoteError("Network error while opening this note.");
    } finally {
      setOpeningNoteId(null);
    }
  };

  if (activeTab === "unsaid_chapter") {
    return (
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
        </div>

        {noteError ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100"
          >
            {noteError}
          </p>
        ) : null}

        {notes.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-[#24060d]/60 p-8 text-center text-sm text-slate-200/85">
            No notes have been placed in The Unsaid Chapter yet.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {notes.map((note) => (
              <article
                key={note.id}
                className="rounded-3xl border border-[#e6bc73]/35 bg-[linear-gradient(160deg,rgba(56,9,20,0.86)_0%,rgba(12,51,36,0.52)_100%)] p-5 sm:p-6"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Heart className="h-3.5 w-3.5 text-rose-300" />
                    <span className="font-semibold text-[#fde8bd]">
                      Private Note
                    </span>
                    {note.tag ? (
                      <span className="inline-block rounded-full border border-[#e6bc73]/40 px-2 py-0.5 text-[10px] text-[#fbe8c2]">
                        {note.tag}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-300/75">
                    {new Date(note.created_at).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </div>

                {note.is_opened && note.message ? (
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#fff8ee]">
                    {note.message}
                  </p>
                ) : (
                  <div className="mt-3 rounded-2xl border border-[#e6bc73]/35 bg-black/30 p-4 text-center">
                    <p className="text-xs text-amber-100/90">
                      A sealed Christmas note is waiting inside
                    </p>
                    <button
                      type="button"
                      disabled={openingNoteId === note.id}
                      onClick={() => handleOpenNote(note.id)}
                      className="christmas-gold-cta mt-2.5 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-60"
                    >
                      {openingNoteId === note.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {openingNoteId === note.id ? "Opening..." : "Open Note"}
                      </span>
                    </button>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-[10px] uppercase tracking-wider text-slate-300/75">
                    {note.is_opened ? "Opened" : "Sealed"}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === "virtual_christmas_tree") {
    return (
      <VirtualChristmasTreeWorkspace
        space={space}
        role="partner"
        currentUserId="guest-friend"
        currentUserName="Friend"
        ownerName={ownerName}
        partnerName="Friend"
        config={treeConfig}
        decorations={decorations}
        apiBasePath={`/api/guest/${encodeURIComponent(shareCode)}/virtual-tree`}
        onConfigChange={setTreeConfig}
        onDecorationsChange={setDecorations}
      />
    );
  }

  if (activeTab === "friendship_awards") {
    return (
      <FriendshipAwardsWorkspace
        space={space}
        currentUserId="guest-friend"
        currentUserName="Friend"
        otherParticipantName={ownerName}
        awards={awards}
        apiBasePath={`/api/guest/${encodeURIComponent(shareCode)}/friendship-awards`}
        onAwardsChange={setAwards}
      />
    );
  }

  return (
    <ChristmasUnboxingOwnerPanel
      space={space}
      role="partner"
      apiBasePath={`/api/guest/${encodeURIComponent(shareCode)}/gifts`}
      initialGifts={initialGifts}
      initialServerNow={experience.serverNow}
    />
  );
}
