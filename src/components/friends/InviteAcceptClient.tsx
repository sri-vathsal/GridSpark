"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Sparkles, TreePine, UserPlus } from "lucide-react";
import { safeApiRequest } from "@/lib/client-api";
import { VisitorTracker } from "@/components/share/VisitorTracker";
import type { FriendParticipantProfile } from "@/types/domain";

export function InviteAcceptClient({
  inviteCode,
  inviter,
  isAuthenticated,
  isSelf,
  migrationPending,
}: {
  inviteCode: string;
  inviter: FriendParticipantProfile | null;
  isAuthenticated: boolean;
  isSelf: boolean;
  migrationPending: boolean;
}) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async () => {
    if (accepting) return;
    setAccepting(true);
    setError(null);
    try {
      const res = await safeApiRequest<{
        accepted?: boolean;
        friendshipId?: string;
        alreadyFriends?: boolean;
      }>("/api/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_code: inviteCode }),
      });
      if (!res.ok || !res.data?.friendshipId) {
        setError(res.error ?? "Unable to accept invitation right now.");
        return;
      }
      router.push(`/friends/${encodeURIComponent(res.data.friendshipId)}`);
      router.refresh();
    } finally {
      setAccepting(false);
    }
  };

  if (migrationPending) {
    return (
      <section className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-3xl border border-amber-400/40 bg-[#0e1330]/90 p-8 text-center text-sm text-amber-100">
          Multi-friend invitations require migration 0009 to be applied to
          Supabase.
        </div>
      </section>
    );
  }

  if (!inviter) {
    return (
      <section className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-3xl border border-white/15 bg-[#0e1330]/90 p-8 text-center space-y-4">
          <h1 className="font-display text-3xl italic text-white">
            Invitation Not Found
          </h1>
          <p className="text-sm text-slate-300">
            This invitation link is invalid or no longer active.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2 text-xs font-medium text-white hover:bg-white/10"
          >
            Return Home
          </Link>
        </div>
      </section>
    );
  }

  const initial = (inviter.display_name.trim().charAt(0) || "G").toUpperCase();

  return (
    <section className="mx-auto flex min-h-[calc(100vh-80px)] max-w-lg items-center px-4 py-12">
      {!isSelf ? (
        <VisitorTracker sourceType="invite_link" sourceCode={inviteCode} />
      ) : null}
      <div className="w-full rounded-3xl border border-[#e6bc73]/40 bg-[#0e1330]/90 p-8 text-center shadow-2xl space-y-5">
        {inviter.avatar_url && inviter.avatar_url.startsWith("https://") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={inviter.avatar_url}
            alt={inviter.display_name}
            className="mx-auto h-20 w-20 rounded-full border-2 border-[#e6bc73]/60 object-cover"
          />
        ) : (
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#e6bc73]/60 bg-[linear-gradient(135deg,#440916_0%,#1e1b4b_100%)] text-2xl font-bold text-[#fde8bd]">
            {initial}
          </div>
        )}

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#fde8bd]">
            GridSpark Invitation
          </p>
          <h1 className="font-display mt-2 text-3xl italic text-white">
            {inviter.display_name} invited you
          </h1>
          <p className="mt-1 text-xs text-slate-300">@{inviter.username}</p>
        </div>

        <p className="text-sm text-slate-200/90">
          Accept this invite to unlock your own private shared workspace with{" "}
          <strong>{inviter.display_name}</strong> — completely separate from
          everyone else.
        </p>

        <div className="flex flex-wrap justify-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/35 bg-[#440916]/60 px-3 py-1 text-[#fde8bd]">
            <TreePine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Christmas 2026</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-950/60 px-3 py-1 text-violet-100">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Year 2027</span>
          </span>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
          >
            {error}
          </p>
        ) : null}

        {!isAuthenticated ? (
          <Link
            href={`/auth/login?next=${encodeURIComponent(`/invite/${inviteCode}`)}`}
            className="christmas-gold-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Sign in to Accept Invitation</span>
          </Link>
        ) : isSelf ? (
          <div className="space-y-3">
            <p className="text-xs text-amber-200">
              This is your own personal invitation link. Share it with friends!
            </p>
            <Link
              href="/friends"
              className="newyear-hero-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white"
            >
              <span>Open My Friends</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <button
            type="button"
            disabled={accepting}
            onClick={handleAccept}
            className="christmas-gold-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold disabled:opacity-50"
          >
            {accepting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{accepting ? "Connecting..." : "Accept Invitation"}</span>
          </button>
        )}
      </div>
    </section>
  );
}
