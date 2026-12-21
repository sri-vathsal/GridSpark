"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Heart, Loader2, MailOpen, Trash2, X } from "lucide-react";
import { safeApiRequest } from "@/lib/client-api";
import {
  getReceivedWishCategoryMeta,
  type ReceivedWishRow,
} from "@/lib/received-wishes";
import type { SeasonalEdition } from "@/types/domain";

export function ReceivedWishesPanel({
  spaceId,
  edition,
}: {
  spaceId: string;
  edition: SeasonalEdition;
}) {
  const isChristmas = edition === "christmas";
  const [wishes, setWishes] = useState<ReceivedWishRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReceivedWishRow | null>(null);
  const deletingRef = useRef(false);

  const loadWishes = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await safeApiRequest<{
      wishes?: ReceivedWishRow[];
      migrationPending?: boolean;
    }>(`/api/spaces/${encodeURIComponent(spaceId)}/received-wishes`, {
      cache: "no-store",
    });
    if (!res.ok) {
      setError(res.error ?? "Unable to load received wishes.");
      setLoading(false);
      return;
    }
    setMigrationPending(Boolean(res.data?.migrationPending));
    setWishes(res.data?.wishes ?? []);
    setLoading(false);
  }, [spaceId]);

  useEffect(() => {
    void loadWishes();
  }, [loadWishes]);

  const unreadCount = wishes.filter((w) => !w.is_read).length;

  const handleToggleRead = async (w: ReceivedWishRow) => {
    if (busyId) return;
    setBusyId(w.id);
    setError(null);
    try {
      const res = await safeApiRequest<{ wish?: ReceivedWishRow }>(
        `/api/received-wishes/${encodeURIComponent(w.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_read: !w.is_read }),
        }
      );
      if (!res.ok || !res.data?.wish) {
        setError(res.error ?? "Unable to update wish status.");
        return;
      }
      setWishes((prev) =>
        prev.map((item) => (item.id === w.id ? res.data!.wish! : item))
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setBusyId(deleteTarget.id);
    setError(null);
    const target = deleteTarget;
    try {
      const res = await safeApiRequest<{ deleted?: boolean }>(
        `/api/received-wishes/${encodeURIComponent(target.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok || !res.data?.deleted) {
        setError(res.error ?? "Unable to delete wish.");
        return;
      }
      setWishes((prev) => prev.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
    } finally {
      deletingRef.current = false;
      setBusyId(null);
    }
  };

  const surfaceClass = isChristmas
    ? "rounded-3xl border border-[#e6bc73]/35 bg-[#1f060c]/85 p-5 sm:p-6"
    : "rounded-3xl border border-violet-300/30 bg-[#0d1230]/85 p-5 sm:p-6";

  return (
    <section aria-labelledby="received-wishes-heading" className={`space-y-4 ${surfaceClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Heart
            className={`h-5 w-5 ${isChristmas ? "text-[#f5d594]" : "text-violet-300"}`}
            aria-hidden="true"
          />
          <div>
            <h2
              id="received-wishes-heading"
              className="font-display text-xl italic text-white sm:text-2xl"
            >
              Received Wishes
            </h2>
            <p className="text-[11px] text-slate-300">
              Wishes sent by visitors through your public Share My Workspace
              link (kept separate from private messages).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {unreadCount > 0 ? (
            <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-semibold text-rose-100">
              {unreadCount} New
            </span>
          ) : null}
          <span className="rounded-full border border-white/15 bg-black/35 px-3 py-1 text-slate-200">
            {wishes.length} Total
          </span>
        </div>
      </div>

      {migrationPending ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-950/35 px-4 py-3 text-xs text-amber-100"
        >
          Apply{" "}
          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
            supabase/migrations/0011_received_wishes.sql
          </code>{" "}
          in your <strong>dear-2027-test</strong> Supabase SQL Editor to enable
          visitor wishes.
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Loading received wishes...</span>
        </div>
      ) : wishes.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-8 text-center text-xs text-slate-300">
          No visitor wishes received yet. Share your workspace using{" "}
          <span className="font-semibold text-white">Share My Workspace</span>{" "}
          above!
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {wishes.map((w) => {
            const cat = getReceivedWishCategoryMeta(w.category);
            return (
              <article
                key={w.id}
                className={`space-y-2.5 rounded-2xl border p-4 text-xs transition ${
                  w.is_read
                    ? "border-white/10 bg-black/25 text-slate-300"
                    : isChristmas
                      ? "border-[#e6bc73]/55 bg-[#440916]/60 text-white"
                      : "border-violet-300/50 bg-violet-950/50 text-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {w.sender_name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px]">
                      {cat.emoji} {cat.label}
                    </span>
                    {!w.is_read ? (
                      <span className="rounded-full bg-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-100">
                        Unread
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                  {w.message}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span className="text-[10px] text-slate-400">
                    {new Date(w.created_at).toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() => handleToggleRead(w)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[11px] text-slate-100 hover:bg-white/10 disabled:opacity-50"
                    >
                      {w.is_read ? (
                        <>
                          <MailOpen className="h-3 w-3" />
                          <span>Mark unread</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Mark read</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() => setDeleteTarget(w)}
                      aria-label={`Delete wish from ${w.sender_name}`}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {deleteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete wish"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-rose-400/40 bg-[#0c1026] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <Trash2 className="h-5 w-5 shrink-0 text-rose-200" aria-hidden="true" />
              <div className="flex-1">
                <h3 className="font-display text-xl italic text-white">
                  Delete wish from {deleteTarget.sender_name}?
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteTarget(null)}
                aria-label="Cancel"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-white/20 px-4 py-1.5 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={handleConfirmDelete}
                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busyId === deleteTarget.id ? "Deleting..." : "Delete Wish"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
