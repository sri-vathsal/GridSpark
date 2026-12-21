"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Eye,
  Heart,
  ImagePlus,
  Loader2,
  Music,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { safeApiRequest } from "@/lib/client-api";
import { retryDynamicImport } from "@/lib/lazy-import";
import { ChunkErrorBoundary } from "@/components/common/ChunkErrorBoundary";
import {
  DEFAULT_PREMIERE_EXPERIENCE,
  MAX_PREMIERE_SLIDES,
  PREMIERE_MUSIC_TRACKS,
  PREMIERE_REACTION_OPTIONS,
  type PremiereExperienceConfig,
  type PremiereMusicTrack,
  type PremiereReactionStored,
  type PremiereSlideSigned,
} from "@/lib/premiere-experience";

const MidnightPremiereCinema = dynamic(
  () =>
    retryDynamicImport(
      () => import("@/components/premiere/MidnightPremiereCinema")
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[420px] items-center justify-center rounded-[28px] border border-[#d9ae55]/30 bg-[#040406] text-xs text-[#f5d58a]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
        Preparing cinema preview...
      </div>
    ),
  }
);

export function PremiereExperienceStudio({
  spaceId,
  ownerName,
  premierePreviewUrl,
  videoGreeting,
  unlockAt,
  premiereTimezone,
}: {
  spaceId: string;
  ownerName: string;
  premierePreviewUrl: string | null;
  videoGreeting: string | null;
  unlockAt: string | null;
  premiereTimezone: string;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cinemaPreviewOpen, setCinemaPreviewOpen] = useState(false);

  const [form, setForm] = useState<PremiereExperienceConfig>(
    DEFAULT_PREMIERE_EXPERIENCE
  );
  const [slides, setSlides] = useState<PremiereSlideSigned[]>([]);
  const [reactions, setReactions] = useState<PremiereReactionStored[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pushedHistoryRef = useRef(false);

  const openPreview = useCallback(() => {
    if (typeof window !== "undefined" && !pushedHistoryRef.current) {
      window.history.pushState({ ourStoryPreview: true }, "");
      pushedHistoryRef.current = true;
    }
    setCinemaPreviewOpen(true);
  }, []);

  const closePreview = useCallback((fromPopState = false) => {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setCinemaPreviewOpen(false);
    if (!fromPopState && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      if (typeof window !== "undefined" && window.history.state?.ourStoryPreview) {
        window.history.back();
      }
    } else {
      pushedHistoryRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!cinemaPreviewOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closePreview(false);
      }
    };
    const handlePopState = () => {
      closePreview(true);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [cinemaPreviewOpen, closePreview]);

  const loadExperience = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await safeApiRequest<{
      experience?: PremiereExperienceConfig;
      slides?: PremiereSlideSigned[];
      reactions?: PremiereReactionStored[];
    }>(`/api/spaces/${encodeURIComponent(spaceId)}/premiere-experience`, {
      cache: "no-store",
    });
    setLoading(false);
    if (!res.ok || !res.data?.experience) {
      setErrorMsg(res.error ?? "Unable to load Our Story settings.");
      return;
    }
    setForm(res.data.experience);
    setSlides(res.data.slides ?? []);
    setReactions(res.data.reactions ?? []);
  }, [spaceId]);

  useEffect(() => {
    void loadExperience();
  }, [loadExperience]);

  const handleSaveExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);

    const res = await safeApiRequest<{
      experience?: PremiereExperienceConfig;
    }>(`/api/spaces/${encodeURIComponent(spaceId)}/premiere-experience`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        premiere_title: form.premiere_title,
        opening_message: form.opening_message,
        final_message: form.final_message,
        music_track: form.music_track,
        music_url: form.music_url.trim(),
        slide_order: slides.map((s) => s.id),
      }),
    });
    setSaving(false);

    if (!res.ok || !res.data?.experience) {
      setErrorMsg(res.error ?? "Unable to save Our Story premiere.");
      return;
    }
    setForm(res.data.experience);
    setReactions(res.data.experience.reactions ?? reactions);
    setStatusMsg("Our Story saved! Your friend will see this exact premiere.");
  };

  const handleUploadPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || uploadingCount > 0) return;
    const remainingSlots = MAX_PREMIERE_SLIDES - slides.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`You can add up to ${MAX_PREMIERE_SLIDES} photos to Our Story.`);
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setUploadingCount(files.length);
    setErrorMsg(null);
    setStatusMsg(null);

    let added = 0;
    const uploadedSlides: PremiereSlideSigned[] = [];
    for (const file of files) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(
          `/api/spaces/${encodeURIComponent(spaceId)}/premiere-photos`,
          {
            method: "POST",
            body: fd,
          }
        );
        const data = (await res.json()) as {
          slide?: PremiereSlideSigned;
          error?: string;
        };
        if (!res.ok || !data.slide) {
          setErrorMsg(data.error ?? `Unable to upload "${file.name}".`);
          continue;
        }
        uploadedSlides.push(data.slide);
        added++;
      } catch {
        setErrorMsg(`Network error while uploading "${file.name}".`);
      }
    }

    if (uploadedSlides.length > 0) {
      setSlides((prev) => [...prev, ...uploadedSlides]);
      setStatusMsg(
        `Added ${added} photo${added === 1 ? "" : "s"} to Our Story!`
      );
    }
    if (photoInputRef.current) photoInputRef.current.value = "";
    setUploadingCount(0);
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setStatusMsg("Photo order updated — click Save Our Story to keep it.");
  };

  const handleDeletePhoto = async (slideId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `/api/spaces/${encodeURIComponent(spaceId)}/premiere-photos`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slide_id: slideId }),
      }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to remove photo.");
      return;
    }
    setSlides((prev) => prev.filter((s) => s.id !== slideId));
    setStatusMsg("Photo removed from Our Story.");
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveExperience}
        className="rounded-[28px] border border-[#d9ae55]/35 bg-[#06060a]/95 p-5 sm:p-7 space-y-6 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.85)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="h-5 w-5 text-[#f5d58a]" />
            <div>
              <h4 className="font-display text-2xl italic text-[#fff8e8]">
                Our Story – A Little Piece of Forever
              </h4>
              <p className="text-xs text-slate-300">
                Upload your favourite photographs and automatically turn them into a cinematic private movie.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openPreview}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/50 bg-[#d9ae55]/15 px-4 py-2 text-xs font-semibold text-[#f5d58a] transition hover:bg-[#d9ae55]/25"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview Our Story</span>
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f5d58a] to-[#c8963e] px-5 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? "Saving..." : "Save Our Story"}</span>
            </button>
          </div>
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-100"
          >
            {errorMsg}
          </p>
        ) : null}
        {statusMsg ? (
          <p
            role="status"
            className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs text-emerald-100"
          >
            {statusMsg}
          </p>
        ) : null}

        {loading ? (
          <p className="py-4 text-xs text-slate-300">Loading Our Story...</p>
        ) : (
          <div className="space-y-6">
            {/* Simple Story Customization */}
            <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#f5d58a]">
                  Premiere Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={form.premiere_title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, premiere_title: e.target.value }))
                  }
                  placeholder="Our Story – A Little Piece of Forever"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#f5d58a]">
                  Opening Message
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.opening_message}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, opening_message: e.target.value }))
                  }
                  placeholder="Every photograph holds a moment we will never forget."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#f5d58a]">
                  Final Message
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.final_message}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, final_message: e.target.value }))
                  }
                  placeholder="Some moments become memories. Some people become forever."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#f5d58a]">
                  <Music className="h-3.5 w-3.5" />
                  <span>Background Music (optional)</span>
                </label>
                <select
                  value={form.music_track}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      music_track: e.target.value as PremiereMusicTrack,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                >
                  {PREMIERE_MUSIC_TRACKS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#f5d58a]">
                  Custom Audio URL (optional HTTPS MP3)
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={form.music_url}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, music_url: e.target.value }))
                  }
                  placeholder="https://example.com/our-song.mp3"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Owner Photo Uploader & Ordering */}
            <div className="space-y-4 rounded-2xl border border-[#d9ae55]/25 bg-white/[0.02] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f5d58a]">
                    Your Photographs ({slides.length}/{MAX_PREMIERE_SLIDES})
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    JPG, PNG, or WebP · Max 5 MB each · Kept private until reveal.
                  </p>
                </div>

                <input
                  ref={photoInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleUploadPhotos(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={
                    uploadingCount > 0 || slides.length >= MAX_PREMIERE_SLIDES
                  }
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-full border border-[#d9ae55]/55 bg-[#d9ae55]/15 px-5 py-2 text-xs font-semibold text-[#f5d58a] transition hover:bg-[#d9ae55]/25 disabled:opacity-40"
                >
                  {uploadingCount > 0 ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {uploadingCount > 0
                      ? `Uploading ${uploadingCount}...`
                      : "Upload Photographs"}
                  </span>
                </button>
              </div>

              {slides.length === 0 ? (
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#d9ae55]/35 bg-black/40 px-6 py-10 text-center transition hover:border-[#f5d58a]/60 hover:bg-black/55"
                >
                  <ImagePlus className="h-7 w-7 text-[#f5d58a]/80" />
                  <span className="text-sm font-medium text-[#fff8e8]">
                    Select your favourite photos to build Our Story
                  </span>
                  <span className="text-xs text-slate-400">
                    Only the real photos you upload will appear in the cinematic premiere.
                  </span>
                </button>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {slides.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className="overflow-hidden rounded-2xl border border-white/12 bg-black/55"
                    >
                      <div className="relative flex h-44 items-center justify-center bg-[#09090d] p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={slide.url}
                          alt={`Our Story photo ${idx + 1}`}
                          className="max-h-full max-w-full rounded-lg object-contain"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-[#f5d58a]">
                          #{idx + 1}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2.5 py-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSlide(idx, -1)}
                            aria-label="Move photo earlier"
                            className="rounded-lg border border-white/15 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === slides.length - 1}
                            onClick={() => handleMoveSlide(idx, 1)}
                            aria-label="Move photo later"
                            className="rounded-lg border border-white/15 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeletePhoto(slide.id)}
                          aria-label="Remove photo"
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </form>

      {/* Owner Reactions Inbox */}
      <div className="rounded-3xl border border-[#d9ae55]/30 bg-[#06060a]/95 p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-[#f5d58a]" />
            <h4 className="font-display text-xl italic text-white">
              Recipient Reactions ({reactions.length})
            </h4>
          </div>
          <button
            type="button"
            onClick={() => void loadExperience()}
            className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 text-[11px] text-slate-200 hover:bg-white/10"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Refresh</span>
          </button>
        </div>

        {reactions.length === 0 ? (
          <p className="text-xs text-slate-400">
            No reactions yet. Once your friend watches Our Story and reacts, they&apos;ll appear here!
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {reactions.map((r) => {
              const meta = PREMIERE_REACTION_OPTIONS.find(
                (o) => o.key === r.reaction_key
              );
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs"
                >
                  <span>
                    <span className="mr-1.5">{meta?.emoji ?? "✨"}</span>
                    <strong className="text-white">{r.guest_name}</strong>{" "}
                    <span className="text-slate-300">{meta?.label}</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(r.created_at).toLocaleString("en-IN", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Cinema Owner Preview Modal */}
      {cinemaPreviewOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Our Story Cinema Preview"
          className="fixed inset-0 z-50 overflow-y-auto bg-black/95 p-3 backdrop-blur-md sm:p-6"
        >
          <div className="mx-auto max-w-5xl">
            <ChunkErrorBoundary
              title="Couldn't open Our Story preview"
              onExit={() => closePreview(false)}
              exitLabel="Exit Preview"
            >
              <MidnightPremiereCinema
                ownerName={ownerName}
                isPreview
                onExitPreview={() => closePreview(false)}
                playback={{
                  unlocked: true,
                  hasVideo: Boolean(premierePreviewUrl),
                  photoCount: slides.length,
                  premiereTitle: form.premiere_title,
                  unlockAt,
                  premiereTimezone,
                  serverNow: new Date().toISOString(),
                  playbackUrl: premierePreviewUrl,
                  greetingMessage: videoGreeting,
                  durationSeconds: null,
                  slides,
                  experience: {
                    premiere_title: form.premiere_title,
                    opening_message: form.opening_message,
                    final_message: form.final_message,
                    music_track: form.music_track,
                    music_url: form.music_url,
                  },
                  reactions,
                }}
              />
            </ChunkErrorBoundary>
          </div>
        </div>
      ) : null}
    </div>
  );
}
