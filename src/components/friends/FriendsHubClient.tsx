"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TreePine,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { safeApiRequest } from "@/lib/client-api";
import type {
  AnonymousVisitorSummary,
  DiscoveredVisitorStatus,
  DiscoveredVisitorSummary,
} from "@/lib/visitors";
import type { FriendSummary, Profile } from "@/types/domain";

function formatDisplayDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Recently";
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function formatDisplayDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Recently";
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function getVisitorStatusBadgeClass(status: DiscoveredVisitorStatus): string {
  switch (status) {
    case "Friend":
      return "border-emerald-400/40 bg-emerald-500/15 text-emerald-200";
    case "Workspace Created":
      return "border-[#e6bc73]/45 bg-[#e6bc73]/15 text-[#fde8bd]";
    case "Joined GridSpark":
      return "border-sky-400/40 bg-sky-500/15 text-sky-200";
    default:
      return "border-violet-300/35 bg-violet-500/15 text-violet-200";
  }
}

function formatRelativeDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Recently";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

function FriendAvatar({
  name,
  avatarUrl,
}: {
  name: string;
  avatarUrl: string | null;
}) {
  const initial = (name.trim().charAt(0) || "F").toUpperCase();
  if (avatarUrl && avatarUrl.startsWith("https://")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        className="h-12 w-12 shrink-0 rounded-full border border-[#e6bc73]/40 object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6bc73]/45 bg-[linear-gradient(135deg,#440916_0%,#1e1b4b_100%)] text-base font-bold text-[#fde8bd]"
    >
      {initial}
    </div>
  );
}

export function FriendsHubClient({
  initialFriends,
  initialVisitors = [],
  initialAnonymousVisitors = [],
  migrationPending,
}: {
  profile: Profile;
  initialInviteCode: string | null;
  initialFriends: FriendSummary[];
  initialVisitors?: DiscoveredVisitorSummary[];
  initialAnonymousVisitors?: AnonymousVisitorSummary[];
  migrationPending: boolean;
}) {
  const [friends, setFriends] = useState<FriendSummary[]>(initialFriends);
  const [visitors, setVisitors] =
    useState<DiscoveredVisitorSummary[]>(initialVisitors);
  const [anonymousVisitors, setAnonymousVisitors] = useState<
    AnonymousVisitorSummary[]
  >(initialAnonymousVisitors);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [removingVisitorId, setRemovingVisitorId] = useState<string | null>(
    null
  );
  const [removingAnonId, setRemovingAnonId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "name" | "newest">("recent");

  const [removeTarget, setRemoveTarget] = useState<FriendSummary | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const removingRef = useRef(false);

  const filteredFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = friends.filter((f) => {
      if (!q) return true;
      return (
        f.friend.display_name.toLowerCase().includes(q) ||
        f.friend.username.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "name") {
        return a.friend.display_name.localeCompare(b.friend.display_name);
      }
      if (sortBy === "newest") {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      return Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt);
    });
  }, [friends, search, sortBy]);

  const filteredVisitors = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visitors.filter((v) => {
      if (!q) return true;
      return (
        v.profile.display_name.toLowerCase().includes(q) ||
        v.profile.username.toLowerCase().includes(q) ||
        v.status.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "name") {
        return a.profile.display_name.localeCompare(b.profile.display_name);
      }
      if (sortBy === "newest") {
        return Date.parse(b.firstVisitedAt) - Date.parse(a.firstVisitedAt);
      }
      return Date.parse(b.lastVisitedAt) - Date.parse(a.lastVisitedAt);
    });
  }, [visitors, search, sortBy]);

  const handleRefreshHub = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setLoadError(null);
    try {
      const res = await safeApiRequest<{
        friends?: FriendSummary[];
        visitors?: DiscoveredVisitorSummary[];
        anonymousVisitors?: AnonymousVisitorSummary[];
      }>("/api/friends", { method: "GET" });
      if (!res.ok || !res.data) {
        setLoadError(res.error ?? "Unable to refresh friends and visitors.");
        return;
      }
      if (Array.isArray(res.data.friends)) setFriends(res.data.friends);
      if (Array.isArray(res.data.visitors)) setVisitors(res.data.visitors);
      if (Array.isArray(res.data.anonymousVisitors)) {
        setAnonymousVisitors(res.data.anonymousVisitors);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleRemoveVisitor = async (visitorRecordId: string) => {
    if (removingVisitorId) return;
    setRemovingVisitorId(visitorRecordId);
    try {
      const res = await safeApiRequest<{ removed?: boolean }>(
        `/api/visitors/${encodeURIComponent(visitorRecordId)}`,
        { method: "DELETE" }
      );
      if (res.ok && res.data?.removed) {
        setVisitors((prev) =>
          prev.filter((v) => v.visitorRecordId !== visitorRecordId)
        );
      }
    } finally {
      setRemovingVisitorId(null);
    }
  };

  const handleRemoveAnonymousVisitor = async (anonRecordId: string) => {
    if (removingAnonId) return;
    setRemovingAnonId(anonRecordId);
    try {
      const res = await safeApiRequest<{ removed?: boolean }>(
        `/api/visitors/${encodeURIComponent(anonRecordId)}?kind=anon`,
        { method: "DELETE" }
      );
      if (res.ok && res.data?.removed) {
        setAnonymousVisitors((prev) =>
          prev.filter((v) => v.anonRecordId !== anonRecordId)
        );
      }
    } finally {
      setRemovingAnonId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget || removingRef.current) return;
    removingRef.current = true;
    setRemoving(true);
    setRemoveError(null);
    const target = removeTarget;
    try {
      const res = await safeApiRequest<{ removed?: boolean }>(
        `/api/friends/${encodeURIComponent(target.friendshipId)}`,
        { method: "DELETE" }
      );
      if (!res.ok || !res.data?.removed) {
        setRemoveError(
          res.error ?? "Unable to remove friend. Please try again."
        );
        return;
      }
      setFriends((prev) =>
        prev.filter((f) => f.friendshipId !== target.friendshipId)
      );
      setRemoveTarget(null);
    } finally {
      removingRef.current = false;
      setRemoving(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[radial-gradient(ellipse_at_top_left,rgba(124,58,237,0.16)_0%,transparent_52%),radial-gradient(ellipse_at_top_right,rgba(102,14,29,0.28)_0%,transparent_50%),linear-gradient(180deg,#090d24_0%,#07091b_100%)] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Page Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/40 bg-black/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#fde8bd]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Friends Hub</span>
            </p>
            <h1 className="font-display mt-3 text-3xl italic text-white sm:text-4xl">
              My Friends
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Open your private Christmas 2026 &amp; New Year 2027 workspace
              with any connected friend.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshHub()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              {refreshing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </button>
            <Link
              href="/"
              className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              Back to GridSpark
            </Link>
          </div>
        </header>

        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-100"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void handleRefreshHub()}
              className="rounded-full border border-rose-300/40 bg-rose-500/20 px-3 py-1 font-semibold hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        ) : null}

        {migrationPending ? (
          <div
            role="alert"
            className="rounded-2xl border border-amber-400/45 bg-amber-950/35 p-5 text-sm text-amber-100"
          >
            <p className="font-semibold">Database Migration Required (0009)</p>
            <p className="mt-1 text-xs text-amber-100/85">
              Apply{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
                supabase/migrations/0009_friendships_and_personal_invites.sql
              </code>{" "}
              in your <strong>Supabase SQL Editor</strong> to
              enable personal invitation links and independent per-friend
              workspaces.
            </p>
          </div>
        ) : null}

        {/* Friends Hub */}
        <section aria-labelledby="my-friends-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="my-friends-heading"
              className="font-display text-2xl italic text-white"
            >
              My Friends ({friends.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search friends..."
                  aria-label="Search friends"
                  className="rounded-full border border-white/15 bg-black/40 py-1.5 pl-8 pr-3.5 text-xs text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "recent" | "name" | "newest")
                }
                aria-label="Sort friends"
                className="rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-slate-100 focus:border-violet-400 focus:outline-none"
              >
                <option value="recent">Recent Activity</option>
                <option value="name">Name (A–Z)</option>
                <option value="newest">Newest Friends</option>
              </select>
            </div>
          </div>

          {filteredFriends.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-black/25 p-10 text-center space-y-2">
              <Users className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-medium text-white">
                {friends.length === 0
                  ? "No friends connected yet"
                  : "No friends match your search"}
              </p>
              <p className="text-xs text-slate-300">
                {friends.length === 0
                  ? "Share your personal invitation link above. Once friends accept, each gets their own private workspace here."
                  : "Try a different name or username."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredFriends.map((item) => (
                <article
                  key={item.friendshipId}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/15 bg-[#0e1330]/75 p-5 shadow-lg transition hover:border-violet-300/45"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <FriendAvatar
                        name={item.friend.display_name}
                        avatarUrl={item.friend.avatar_url}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold text-white">
                          {item.friend.display_name}
                        </h3>
                        <p className="truncate text-xs text-slate-300">
                          @{item.friend.username}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          item.status === "accepted"
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                            : "border-amber-300/35 bg-amber-500/15 text-amber-200"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {item.editions.includes("christmas") ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/35 bg-[#440916]/60 px-2.5 py-0.5 text-[#fde8bd]">
                          <TreePine className="h-3 w-3" aria-hidden="true" />
                          <span>Christmas 2026</span>
                        </span>
                      ) : null}
                      {item.editions.includes("new-year") ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-950/60 px-2.5 py-0.5 text-violet-100">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>New Year 2027</span>
                        </span>
                      ) : null}
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Last activity: {formatRelativeDate(item.lastActivityAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/10 pt-3">
                    <Link
                      href={`/friends/${encodeURIComponent(item.friendshipId)}`}
                      className="newyear-hero-cta inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveError(null);
                        setRemoveTarget(item);
                      }}
                      aria-label={`Remove ${item.friend.display_name}`}
                      className="rounded-full border border-rose-400/30 bg-rose-500/10 p-2 text-rose-200 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Automatic Link Visitors Discovery */}
        <section
          aria-labelledby="link-visitors-heading"
          className="space-y-4 border-t border-white/10 pt-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="link-visitors-heading"
                className="font-display text-2xl italic text-white"
              >
                Shared Link Visitors ({visitors.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                People who opened your shared workspace or invite link and
                signed in to GridSpark.
              </p>
            </div>
          </div>

          {filteredVisitors.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-black/25 p-8 text-center space-y-2">
              <Sparkles
                className="mx-auto h-6 w-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-white">
                {visitors.length === 0
                  ? "No signed-in link visitors yet"
                  : "No visitors match your search"}
              </p>
              <p className="text-xs text-slate-300">
                {visitors.length === 0
                  ? "When friends open your shared workspace link and sign in with Google, they will appear here automatically."
                  : "Try a different name, username, or status."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredVisitors.map((visitor) => (
                <article
                  key={visitor.visitorRecordId}
                  data-testid="discovered-visitor-card"
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/15 bg-[#0e1330]/75 p-5 shadow-lg transition hover:border-[#e6bc73]/45"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <FriendAvatar
                        name={visitor.profile.display_name}
                        avatarUrl={visitor.profile.avatar_url}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold text-white">
                          {visitor.profile.display_name}
                        </h3>
                        <p className="truncate text-xs text-slate-300">
                          @{visitor.profile.username}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${getVisitorStatusBadgeClass(visitor.status)}`}
                      >
                        {visitor.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-slate-300">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          First Visit
                        </span>
                        <span className="font-medium text-slate-100">
                          {formatDisplayDate(visitor.firstVisitedAt)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          Last Visit
                        </span>
                        <span className="font-medium text-slate-100">
                          {formatDisplayDate(visitor.lastVisitedAt)}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {visitor.visitCount}{" "}
                      {visitor.visitCount === 1 ? "visit" : "visits"} recorded
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {visitor.christmasShareCode ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/35 bg-[#440916]/60 px-2.5 py-0.5 text-[#fde8bd]">
                          <TreePine className="h-3 w-3" aria-hidden="true" />
                          <span>Christmas 2026</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-400">
                          No Christmas space yet
                        </span>
                      )}
                      {visitor.newYearShareCode ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-950/60 px-2.5 py-0.5 text-violet-100">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>New Year 2027</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-400">
                          No New Year space yet
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    {visitor.christmasShareCode ? (
                      <Link
                        href={`/p/${encodeURIComponent(visitor.christmasShareCode)}`}
                        className="christmas-gold-cta inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold"
                      >
                        <TreePine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Christmas</span>
                      </Link>
                    ) : null}
                    {visitor.newYearShareCode ? (
                      <Link
                        href={`/p/${encodeURIComponent(visitor.newYearShareCode)}`}
                        className="newyear-hero-cta inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open New Year</span>
                      </Link>
                    ) : null}
                    {!visitor.christmasShareCode &&
                    !visitor.newYearShareCode &&
                    visitor.friendshipId ? (
                      <Link
                        href={`/friends/${encodeURIComponent(visitor.friendshipId)}`}
                        className="newyear-hero-cta inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <span>Open Friendship</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      disabled={removingVisitorId === visitor.visitorRecordId}
                      onClick={() =>
                        void handleRemoveVisitor(visitor.visitorRecordId)
                      }
                      aria-label={`Remove visitor ${visitor.profile.display_name}`}
                      className="ml-auto rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Anonymous Visitors (Non-Signed-In) */}
        <section
          aria-labelledby="anonymous-visitors-heading"
          data-testid="anonymous-visitors-section"
          className="space-y-4 pt-2"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="anonymous-visitors-heading"
                className="font-display text-2xl italic text-white"
              >
                Anonymous Visitors ({anonymousVisitors.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                Guest visits on your shared links before signing in. When a
                guest signs in with Google, they move automatically to Shared
                Link Visitors above.
              </p>
            </div>
          </div>

          {refreshing && anonymousVisitors.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-black/25 p-8 text-center text-xs text-slate-300">
              <Loader2
                className="mx-auto mb-2 h-5 w-5 animate-spin text-slate-400"
                aria-hidden="true"
              />
              Loading anonymous visitors...
            </div>
          ) : anonymousVisitors.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-black/25 p-8 text-center space-y-2">
              <Eye
                className="mx-auto h-6 w-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-white">
                No anonymous link visits yet
              </p>
              <p className="text-xs text-slate-300">
                When someone opens your Christmas or New Year share link without
                signing in, their visit count and timestamps will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {anonymousVisitors.map((anon) => (
                <article
                  key={anon.anonRecordId}
                  data-testid="anonymous-visitor-card"
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/15 bg-[#0e1330]/65 p-5 shadow-lg transition hover:border-violet-300/40"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-slate-300"
                      >
                        <UserRound className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold text-white">
                          {anon.label}
                        </h3>
                        <p className="truncate text-xs text-slate-300">
                          {anon.sourceLabel}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-slate-400/35 bg-slate-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200">
                        Not signed in yet
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-slate-300">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          First Visit
                        </span>
                        <span className="font-medium text-slate-100">
                          {formatDisplayDateTime(anon.firstVisitedAt)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                          Last Visit
                        </span>
                        <span className="font-medium text-slate-100">
                          {formatDisplayDateTime(anon.lastVisitedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-slate-200">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {anon.visitCount}{" "}
                          {anon.visitCount === 1 ? "visit" : "visits"}
                        </span>
                      </span>
                      {anon.edition === "christmas" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/35 bg-[#440916]/60 px-2.5 py-0.5 text-[#fde8bd]">
                          <TreePine className="h-3 w-3" aria-hidden="true" />
                          <span>Christmas 2026</span>
                        </span>
                      ) : anon.edition === "new-year" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-950/60 px-2.5 py-0.5 text-violet-100">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>New Year 2027</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-slate-300">
                          <span>Personal Invite</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-3">
                    <span className="text-[11px] text-slate-400">
                      Signed in later: No
                    </span>
                    <button
                      type="button"
                      disabled={removingAnonId === anon.anonRecordId}
                      onClick={() =>
                        void handleRemoveAnonymousVisitor(anon.anonRecordId)
                      }
                      aria-label={`Remove anonymous visitor ${anon.anonRecordId}`}
                      className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Remove Friend Confirmation Dialog */}
      {removeTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-friend-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-400/40 bg-[#0c1026] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20">
                <Trash2 className="h-5 w-5 text-rose-200" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h3
                  id="remove-friend-title"
                  className="font-display text-xl italic text-white"
                >
                  Remove {removeTarget.friend.display_name}?
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  This will remove your connection and delete the shared
                  workspace between you two. Your other friends&apos; workspaces
                  will remain untouched.
                </p>
              </div>
              <button
                type="button"
                disabled={removing}
                onClick={() => {
                  setRemoveTarget(null);
                  setRemoveError(null);
                }}
                aria-label="Cancel"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {removeError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
              >
                {removeError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={removing}
                onClick={() => {
                  setRemoveTarget(null);
                  setRemoveError(null);
                }}
                className="rounded-full border border-white/20 px-4 py-1.5 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={handleConfirmRemove}
                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {removing ? "Removing..." : "Remove Friend"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
