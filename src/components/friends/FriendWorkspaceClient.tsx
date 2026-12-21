"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, TreePine } from "lucide-react";
import { EditionWorkspaceClient } from "@/components/dashboard/EditionWorkspaceClient";
import type {
  FriendshipWorkspaceContext,
  Profile,
  SeasonalEdition,
} from "@/types/domain";

export function FriendWorkspaceClient({
  profile,
  workspace,
  initialEdition,
}: {
  profile: Profile;
  workspace: FriendshipWorkspaceContext;
  initialEdition: SeasonalEdition;
}) {
  const [edition, setEdition] = useState<SeasonalEdition>(initialEdition);
  const initial = (workspace.friend.display_name.trim().charAt(0) || "F").toUpperCase();

  const activeSpace =
    edition === "christmas" ? workspace.christmasSpace : workspace.newYearSpace;

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#07091b]">
      {/* Friend Context & Edition Switcher Bar */}
      <div className="border-b border-white/10 bg-[#0b0f26]/95 px-4 py-3 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/friends"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Friends</span>
            </Link>

            <div className="flex items-center gap-2.5">
              {workspace.friend.avatar_url &&
              workspace.friend.avatar_url.startsWith("https://") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={workspace.friend.avatar_url}
                  alt={workspace.friend.display_name}
                  className="h-9 w-9 rounded-full border border-[#e6bc73]/45 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e6bc73]/45 bg-[linear-gradient(135deg,#440916_0%,#1e1b4b_100%)] text-xs font-bold text-[#fde8bd]">
                  {initial}
                </div>
              )}
              <div>
                <p className="text-sm font-semibold leading-tight text-white">
                  {workspace.friend.display_name}&apos;s Workspace
                </p>
                <p className="text-[11px] text-slate-300">
                  @{workspace.friend.username} · Private shared space
                </p>
              </div>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Workspace Edition"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/40 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={edition === "christmas"}
              onClick={() => setEdition("christmas")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                edition === "christmas"
                  ? "christmas-nav-pill-active text-[#fff6e5]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <TreePine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Christmas 2026</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={edition === "new-year"}
              onClick={() => setEdition("new-year")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                edition === "new-year"
                  ? "bg-violet-500/30 text-white border border-violet-300/40"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Year 2027</span>
            </button>
          </div>
        </div>
      </div>

      {/* Render Existing Edition Workspace Strictly Scoped to This Friendship */}
      {activeSpace ? (
        <EditionWorkspaceClient
          key={`${workspace.friendshipId}:${edition}`}
          edition={edition}
          profile={profile}
          initialAllSpaces={[activeSpace]}
          initialSpaceId={activeSpace.id}
        />
      ) : (
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <p className="text-sm text-slate-300">
            This {edition === "christmas" ? "Christmas 2026" : "New Year 2027"}{" "}
            workspace is not yet available for this friendship.
          </p>
        </div>
      )}
    </div>
  );
}
