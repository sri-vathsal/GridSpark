"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Heart,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  DEFAULT_PREMIERE_EXPERIENCE,
  PREMIERE_REACTION_OPTIONS,
  type PremiereReactionKey,
  type PremiereReactionStored,
  type PremiereSlideSigned,
  type PublicPremiereExperience,
} from "@/lib/premiere-experience";
import { premiereAudio } from "@/lib/premiere-audio";
import { safeApiRequest } from "@/lib/client-api";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";

export interface PremierePlaybackPayload {
  unlocked: boolean;
  hasVideo: boolean;
  photoCount?: number;
  premiereTitle?: string;
  unlockAt: string | null;
  premiereTimezone: string;
  serverNow: string;
  playbackUrl: string | null;
  greetingMessage: string | null;
  durationSeconds: number | null;
  slides?: PremiereSlideSigned[];
  experience?: PublicPremiereExperience | null;
  reactions?: PremiereReactionStored[];
}

type StoryScene = "opening" | "video" | "reveal" | "montage" | "finale";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  gravity: number;
}

const GOLD_FIREWORKS = ["#f5d58a", "#fde68a", "#fff8e8", "#e2b963", "#ffffff"];

const REVEAL_LAYOUTS = [
  "items-center justify-center",
  "items-center justify-center sm:justify-start sm:pl-8",
  "items-center justify-center sm:justify-end sm:pr-8",
  "items-center justify-center",
] as const;

const MONTAGE_TRANSITIONS = [
  "scale-[1.04]",
  "-translate-x-2 scale-[1.03]",
  "translate-x-2 scale-[1.03]",
  "scale-100",
] as const;

export function MidnightPremiereCinema({
  ownerName,
  playback,
  shareCode,
  passcode,
  hasPasscode,
  isPreview = false,
  onExitPreview,
  onRequestRefreshPlayback,
  onReactionsUpdated,
}: {
  ownerName: string;
  playback: PremierePlaybackPayload | null;
  shareCode?: string;
  passcode?: string;
  hasPasscode?: boolean;
  isPreview?: boolean;
  onExitPreview?: () => void;
  onRequestRefreshPlayback?: () => void | Promise<void>;
  onReactionsUpdated?: (next: PremiereReactionStored[]) => void;
}) {
  const experience = useMemo<PublicPremiereExperience>(
    () => playback?.experience ?? DEFAULT_PREMIERE_EXPERIENCE,
    [playback?.experience]
  );
  const slides = useMemo<PremiereSlideSigned[]>(
    () => playback?.slides ?? [],
    [playback?.slides]
  );
  const title = playback?.premiereTitle || experience.premiere_title;
  const openingMsg = experience.opening_message;
  const finalMsg =
    experience.final_message ||
    "Some moments become memories. Some people become forever.";
  const isUnlocked = isPreview || Boolean(playback?.unlocked);
  const hasVideo = Boolean(playback?.playbackUrl);
  const hasPhotos = slides.length > 0;

  const scenes = useMemo<Array<{ key: StoryScene; label: string }>>(() => {
    const list: Array<{ key: StoryScene; label: string }> = [
      { key: "opening", label: "Opening" },
    ];
    if (hasVideo) list.push({ key: "video", label: "Video" });
    if (hasPhotos) {
      list.push({ key: "reveal", label: "Photo Reveal" });
      list.push({ key: "montage", label: "Montage" });
    }
    list.push({ key: "finale", label: "Final Scene" });
    return list;
  }, [hasVideo, hasPhotos]);

  const perf = useCinemaPerformance();
  const [inView, setInView] = useState(true);
  const [scene, setScene] = useState<StoryScene>("opening");
  const [curtainsOpen, setCurtainsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const theaterRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Countdown (synced to serverNow offset)
  const serverClockOffsetRef = useRef(0);
  const autoUnlockedRef = useRef(false);
  const lastTickSecondRef = useRef<number | null>(null);
  const [countdown, setCountdown] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    reachedZero: boolean;
  } | null>(null);

  // Video state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);

  // Photo Reveal state
  const [revealIdx, setRevealIdx] = useState(0);
  const [revealPlaying, setRevealPlaying] = useState(true);

  // Montage state
  const [montageIdx, setMontageIdx] = useState(0);
  const [montagePlaying, setMontagePlaying] = useState(true);

  // Reactions state
  const [reactions, setReactions] = useState<PremiereReactionStored[]>(
    playback?.reactions ?? []
  );
  const [guestName, setGuestName] = useState("");
  const [submittingReaction, setSubmittingReaction] =
    useState<PremiereReactionKey | null>(null);
  const [reactionStatus, setReactionStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (playback?.reactions) {
      setReactions(playback.reactions);
    }
  }, [playback?.reactions]);

  // Ambient music manager (custom HTTPS MP3 URL or gentle built-in Web Audio chords)
  useEffect(() => {
    const shouldPlayMusic =
      isUnlocked &&
      soundEnabled &&
      scene !== "video" &&
      experience.music_track !== "none";

    const audioEl = audioElRef.current;
    if (experience.music_url && audioEl) {
      premiereAudio.stopAmbient();
      if (shouldPlayMusic) {
        void audioEl.play().catch(() => {});
      } else {
        audioEl.pause();
      }
    } else {
      if (audioEl) audioEl.pause();
      if (shouldPlayMusic) {
        premiereAudio.startAmbient(experience.music_track, true);
      } else {
        premiereAudio.stopAmbient();
      }
    }

    return () => {
      premiereAudio.stopAmbient();
      audioEl?.pause();
    };
  }, [isUnlocked, soundEnabled, scene, experience.music_track, experience.music_url]);

  // Server clock offset sync
  useEffect(() => {
    if (playback?.serverNow) {
      const srv = Date.parse(playback.serverNow);
      if (Number.isFinite(srv)) {
        serverClockOffsetRef.current = srv - Date.now();
      }
    }
  }, [playback?.serverNow]);

  // Live countdown tick
  useEffect(() => {
    if (isUnlocked || !playback?.unlockAt) {
      setCountdown(null);
      return;
    }
    const targetMs = Date.parse(playback.unlockAt);
    if (!Number.isFinite(targetMs)) return;

    const tick = () => {
      const remaining = targetMs - (Date.now() + serverClockOffsetRef.current);
      if (remaining <= 0) {
        setCountdown({
          days: 0,
          hours: 0,
          minutes: 0,
          seconds: 0,
          reachedZero: true,
        });
        if (!autoUnlockedRef.current && onRequestRefreshPlayback) {
          autoUnlockedRef.current = true;
          premiereAudio.playRevealChime(soundEnabled);
          void onRequestRefreshPlayback();
        }
        return;
      }
      const totalSecs = Math.floor(remaining / 1000);
      const sec = totalSecs % 60;
      if (
        lastTickSecondRef.current !== null &&
        lastTickSecondRef.current !== sec &&
        totalSecs <= 30
      ) {
        premiereAudio.playTick(soundEnabled);
      }
      lastTickSecondRef.current = sec;
      setCountdown({
        days: Math.floor(totalSecs / 86400),
        hours: Math.floor((totalSecs % 86400) / 3600),
        minutes: Math.floor((totalSecs % 3600) / 60),
        seconds: sec,
        reachedZero: false,
      });
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isUnlocked, playback?.unlockAt, onRequestRefreshPlayback, soundEnabled]);

  // Pause canvas & GPU work when theater scrolls offscreen
  useEffect(() => {
    const el = theaterRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { rootMargin: "120px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Golden dust particles & Final Scene golden fireworks (adaptive for mid-range laptops)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !inView || perf.reducedMotion || perf.isHidden || perf.particleScale <= 0) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    const minFrameMs = Math.max(perf.minFrameMs, 26);
    const dustCount = Math.max(10, Math.round(40 * perf.particleScale));
    const dpr = Math.min(perf.maxDpr, 1);

    const resize = () => {
      const w = canvas.offsetWidth || 800;
      const h = canvas.offsetHeight || 520;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const dust = Array.from({ length: dustCount }, () => ({
      x: Math.random() * (canvas.width / dpr),
      y: Math.random() * (canvas.height / dpr),
      r: Math.random() * 1.9 + 0.5,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * 0.32 + 0.08),
      a: Math.random() * 0.5 + 0.18,
    }));

    const sparks: Spark[] = [];
    let timer = 0;

    const launchGoldenBurst = () => {
      const cw = canvas.width / dpr;
      const ch = canvas.height / dpr;
      const cx = cw * (0.16 + Math.random() * 0.68);
      const cy = ch * (0.14 + Math.random() * 0.42);
      const color =
        GOLD_FIREWORKS[Math.floor(Math.random() * GOLD_FIREWORKS.length)];
      const count = Math.max(14, Math.round(36 * perf.particleScale));
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.14;
        const speed = 1.5 + Math.random() * 2.7;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.012,
          size: 1.4 + Math.random() * 1.8,
          color,
          gravity: 0.04,
        });
      }
    };

    const draw = (now: number) => {
      if (now - lastTs < minFrameMs) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      lastTs = now;
      const cw = canvas.width / dpr;
      const ch = canvas.height / dpr;
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = "#f5d58a";

      for (const p of dust) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -6) {
          p.y = ch + 6;
          p.x = Math.random() * cw;
        }
        if (p.x < -6) p.x = cw + 6;
        if (p.x > cw + 6) p.x = -6;
        ctx.globalAlpha = p.a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (scene === "finale") {
        timer++;
        if (timer >= 28) {
          timer = 0;
          launchGoldenBurst();
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += s.gravity;
        s.alpha -= s.decay;
        if (s.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(draw);
    };

    if (scene === "finale") launchGoldenBurst();
    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [scene, inView, perf.isHidden, perf.maxDpr, perf.minFrameMs, perf.particleScale, perf.reducedMotion]);

  // Photo Reveal auto-advance
  useEffect(() => {
    if (scene !== "reveal" || !revealPlaying || !hasPhotos) return;
    const id = window.setInterval(() => {
      setRevealIdx((prev) => {
        if (prev + 1 >= slides.length) {
          setScene("montage");
          setMontageIdx(0);
          setMontagePlaying(true);
          return 0;
        }
        return prev + 1;
      });
    }, 4400);
    return () => window.clearInterval(id);
  }, [scene, revealPlaying, hasPhotos, slides.length]);

  // Memory Montage auto-advance (quicker cinematic rhythm)
  useEffect(() => {
    if (scene !== "montage" || !montagePlaying || !hasPhotos) return;
    const id = window.setInterval(() => {
      setMontageIdx((prev) => {
        if (prev + 1 >= slides.length) {
          setScene("finale");
          premiereAudio.playRevealChime(soundEnabled);
          return 0;
        }
        return prev + 1;
      });
    }, 2200);
    return () => window.clearInterval(id);
  }, [scene, montagePlaying, hasPhotos, slides.length, soundEnabled]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    const el = theaterRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) await el.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // Optional fullscreen
    }
  };

  const goToNextScene = useCallback(() => {
    const idx = scenes.findIndex((s) => s.key === scene);
    const next = scenes[idx + 1];
    if (!next) return;
    setScene(next.key);
    if (next.key === "reveal") {
      setRevealIdx(0);
      setRevealPlaying(true);
    }
    if (next.key === "montage") {
      setMontageIdx(0);
      setMontagePlaying(true);
    }
    if (next.key === "finale") {
      premiereAudio.playRevealChime(soundEnabled);
    }
  }, [scene, scenes, soundEnabled]);

  const handleOpenCurtains = () => {
    setCurtainsOpen(true);
    premiereAudio.playCurtainOpen(soundEnabled);
  };

  const handleReplay = () => {
    setScene("opening");
    setCurtainsOpen(false);
    setRevealIdx(0);
    setRevealPlaying(true);
    setMontageIdx(0);
    setMontagePlaying(true);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.pause();
    }
  };

  const handleSubmitReaction = async (key: PremiereReactionKey) => {
    if (submittingReaction) return;
    setReactionStatus(null);

    if (isPreview || !shareCode) {
      const opt = PREMIERE_REACTION_OPTIONS.find((o) => o.key === key);
      setReactionStatus({
        type: "ok",
        text: `Preview mode: recipients clicking ${opt?.emoji ?? "✨"} ${opt?.label ?? ""} will save directly to your workspace!`,
      });
      return;
    }

    setSubmittingReaction(key);
    const res = await safeApiRequest<{
      reaction?: PremiereReactionStored;
      reactions?: PremiereReactionStored[];
      error?: string;
    }>(`/api/guest/${encodeURIComponent(shareCode)}/premiere-reaction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reaction_key: key,
        guest_name: guestName.trim() || "Your Friend",
        ...(hasPasscode ? { passcode } : {}),
      }),
    });
    setSubmittingReaction(null);

    if (!res.ok || !res.data?.reaction) {
      setReactionStatus({
        type: "err",
        text: res.error ?? "Unable to save your reaction right now.",
      });
      return;
    }
    const nextList = res.data.reactions ?? [res.data.reaction, ...reactions];
    setReactions(nextList);
    onReactionsUpdated?.(nextList);
    const opt = PREMIERE_REACTION_OPTIONS.find((o) => o.key === key);
    setReactionStatus({
      type: "ok",
      text: `Saved! Your reaction (${opt?.emoji ?? "✨"} ${opt?.label ?? ""}) was delivered to ${ownerName}.`,
    });
    premiereAudio.playRevealChime(soundEnabled);
  };

  const handleExitPreview = async () => {
    premiereAudio.stopAmbient();
    audioElRef.current?.pause();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore fullscreen exit rejection
      }
    }
    onExitPreview?.();
  };

  const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, "0");
  const activeRevealSlide = slides[revealIdx] ?? null;
  const activeMontageSlide = slides[montageIdx] ?? null;

  return (
    <div
      ref={theaterRef}
      className={`relative isolate overflow-hidden rounded-[28px] border border-[#d9ae55]/35 bg-[#040406] text-[#fff8e8] shadow-[0_32px_100px_-24px_rgba(0,0,0,0.95)] ${
        isFullscreen
          ? "flex min-h-screen flex-col justify-between rounded-none border-0"
          : "min-h-[580px]"
      }`}
    >
      {experience.music_url ? (
        <audio ref={audioElRef} src={experience.music_url} loop preload="none" />
      ) : null}

      {/* Deep Cinematic Spotlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 48% at 50% 0%, rgba(217,174,85,0.18) 0%, rgba(120,16,32,0.1) 42%, rgba(4,4,6,0.98) 80%)",
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top Cinema Control Bar */}
      <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 border-b border-[#d9ae55]/20 bg-black/80 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f5d58a]">
          {isPreview && onExitPreview ? (
            <button
              type="button"
              onClick={() => void handleExitPreview()}
              aria-label="Exit Preview"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f5d58a]/45 bg-[#f5d58a]/10 px-3 py-1.5 text-[11px] font-semibold normal-case tracking-normal text-[#fff8e8] transition hover:border-[#f5d58a] hover:bg-[#f5d58a]/25"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#f5d58a]" aria-hidden="true" />
              <span>Exit Preview</span>
            </button>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            <span>{isPreview ? "Our Story Preview" : "Our Story"}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/30 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-[#fff8e8] transition hover:bg-white/10"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#f5d58a]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{soundEnabled ? "Sound On" : "Sound Off"}</span>
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="inline-flex items-center gap-1 rounded-full border border-[#d9ae55]/30 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-[#fff8e8] transition hover:bg-white/10"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? "Exit" : "Fullscreen"}
            </span>
          </button>
          {isPreview && onExitPreview ? (
            <button
              type="button"
              onClick={() => void handleExitPreview()}
              aria-label="Close Preview"
              title="Close Preview (Esc)"
              className="group ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#f5d58a]/50 bg-black/70 text-[#fff8e8] shadow-[0_0_16px_rgba(217,174,85,0.2)] transition duration-200 hover:scale-105 hover:border-[#f5d58a] hover:bg-[#d9ae55]/25 hover:text-[#f5d58a] hover:shadow-[0_0_24px_rgba(245,213,138,0.45)] focus:outline-none focus:ring-2 focus:ring-[#f5d58a]/70"
            >
              <X
                className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90"
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>
      </div>

      {/* LOCKED STATE — Private Theater Lobby */}
      {!isUnlocked ? (
        <div className="relative z-20 flex flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-20">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[#f5d58a]/45 bg-[#d9ae55]/10 shadow-[0_0_45px_rgba(217,174,85,0.28)]">
            <Lock className="h-7 w-7 text-[#f5d58a]" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#f5d58a]/90">
            Sealed Until Premiere Time
          </p>
          <h2 className="font-display mt-3 max-w-2xl text-4xl italic tracking-tight text-white sm:text-5xl">
            {title}
          </h2>
          <p className="mt-3 max-w-md text-sm text-slate-300">
            Created by {ownerName} — doors open automatically when the clock hits zero.
          </p>

          {countdown ? (
            <div className="mt-8 grid grid-cols-4 gap-2.5 sm:gap-4">
              {(
                [
                  ["Days", countdown.days],
                  ["Hours", countdown.hours],
                  ["Minutes", countdown.minutes],
                  ["Seconds", countdown.seconds],
                ] as const
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="min-w-[68px] rounded-2xl border border-[#d9ae55]/35 bg-white/[0.04] px-3 py-4 backdrop-blur-md sm:min-w-[96px] sm:px-5"
                >
                  <div className="font-display text-3xl font-semibold tabular-nums text-[#f5d58a] sm:text-5xl">
                    {pad2(val)}
                  </div>
                  <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-slate-400">
                    {label}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 text-xs text-slate-400">
            {playback?.hasVideo ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1">
                <Film className="h-3.5 w-3.5 text-[#f5d58a]" /> Personal Video Ready
              </span>
            ) : null}
            {(playback?.photoCount ?? 0) > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1">
                <ImageIcon className="h-3.5 w-3.5 text-[#f5d58a]" />{" "}
                {playback?.photoCount} Photo{playback?.photoCount === 1 ? "" : "s"} Inside
              </span>
            ) : null}
          </div>

          {playback?.unlockAt ? (
            <p className="mt-5 text-xs text-[#f5d58a]/80">
              Premiere begins:{" "}
              {new Intl.DateTimeFormat("en-IN", {
                timeZone: playback.premiereTimezone || "Asia/Kolkata",
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(playback.unlockAt))}{" "}
              ({playback.premiereTimezone})
            </p>
          ) : (
            <p className="mt-5 text-xs text-slate-400">
              This private premiere remains sealed until {ownerName} opens the curtains.
            </p>
          )}
        </div>
      ) : (
        /* UNLOCKED STATE — One Unified Cinematic Movie: Our Story */
        <div className="relative z-20 flex flex-1 flex-col">
          {/* Scene Switcher */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-b border-white/10 bg-black/45 px-4 py-2.5">
            {scenes.map((s, idx) => {
              const active = scene === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setScene(s.key);
                    if (s.key === "reveal") setRevealIdx(0);
                    if (s.key === "montage") setMontageIdx(0);
                    if (s.key === "finale") {
                      premiereAudio.playRevealChime(soundEnabled);
                    }
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    active
                      ? "bg-[#d9ae55] text-slate-950 shadow-[0_0_20px_rgba(217,174,85,0.4)]"
                      : "bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {idx + 1}. {s.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 p-5 sm:p-8 lg:p-10">
            {/* SCENE 1: OPENING SCENE */}
            {scene === "opening" ? (
              <div className="relative flex min-h-[430px] flex-col items-center justify-center overflow-hidden rounded-3xl border border-[#d9ae55]/30 bg-black px-6 py-16 text-center">
                {/* Velvet Red Curtains */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 transition-transform duration-[1400ms] ease-out"
                  style={{
                    transform: curtainsOpen ? "translateX(-90%)" : "translateX(0%)",
                    background:
                      "repeating-linear-gradient(90deg, #470713 0px, #770d1e 18px, #37040d 36px, #630a19 54px)",
                    borderRight: "4px solid #d9ae55",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-1/2 transition-transform duration-[1400ms] ease-out"
                  style={{
                    transform: curtainsOpen ? "translateX(90%)" : "translateX(0%)",
                    background:
                      "repeating-linear-gradient(90deg, #630a19 0px, #37040d 18px, #770d1e 36px, #470713 54px)",
                    borderLeft: "4px solid #d9ae55",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-2.5 bg-gradient-to-r from-[#8c6422] via-[#f5d58a] to-[#8c6422]"
                />

                <div className="relative z-10 max-w-2xl space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.36em] text-[#f5d58a]">
                    A Private Film By {ownerName}
                  </p>
                  <h2 className="font-display text-5xl italic leading-tight text-white drop-shadow-[0_6px_32px_rgba(0,0,0,0.95)] sm:text-6xl">
                    Our Story
                  </h2>
                  <p className="text-base tracking-wide text-[#f5d58a]/95 sm:text-lg">
                    {title}
                  </p>
                  {curtainsOpen && openingMsg ? (
                    <p className="mx-auto max-w-md pt-1 text-sm italic text-[#fff1cc]/90">
                      &ldquo;{openingMsg}&rdquo;
                    </p>
                  ) : null}

                  <div className="pt-4">
                    {!curtainsOpen ? (
                      <button
                        type="button"
                        onClick={handleOpenCurtains}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f5d58a] via-[#e2b963] to-[#c8963e] px-8 py-3 text-sm font-bold text-slate-950 shadow-[0_0_36px_rgba(245,213,138,0.45)] transition hover:scale-[1.03]"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>Open the Curtains</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={goToNextScene}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f5d58a] via-[#e2b963] to-[#c8963e] px-8 py-3 text-sm font-bold text-slate-950 shadow-[0_0_36px_rgba(245,213,138,0.45)] transition hover:scale-[1.03]"
                      >
                        <Play className="h-4 w-4" />
                        <span>Begin Our Story</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {/* OPTIONAL FEATURE VIDEO (preserved seamlessly) */}
            {scene === "video" && hasVideo ? (
              <div className="mx-auto max-w-4xl space-y-5 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#f5d58a]">
                  Personal Video Screening
                </p>
                {playback?.greetingMessage ? (
                  <p className="mx-auto max-w-xl text-sm italic text-[#fff1cc]/90">
                    &ldquo;{playback.greetingMessage}&rdquo;
                  </p>
                ) : null}
                <div className="overflow-hidden rounded-3xl border border-[#d9ae55]/40 bg-black shadow-[0_0_60px_rgba(217,174,85,0.18)]">
                  <video
                    ref={videoRef}
                    src={playback?.playbackUrl ?? undefined}
                    controls
                    playsInline
                    muted={videoMuted}
                    controlsList="nodownload"
                    onContextMenu={(e) => e.preventDefault()}
                    onPlay={() => setVideoPlaying(true)}
                    onPause={() => setVideoPlaying(false)}
                    onEnded={() => setVideoPlaying(false)}
                    className="max-h-[60vh] w-full bg-black"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (v.paused) void v.play();
                      else v.pause();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#d9ae55] px-5 py-2 text-xs font-bold text-slate-950"
                  >
                    {videoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{videoPlaying ? "Pause" : "Play"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      v.currentTime = 0;
                      void v.play();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Replay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoMuted((m) => !m)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                  >
                    {videoMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{videoMuted ? "Unmute" : "Mute"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToNextScene}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/55 bg-[#d9ae55]/15 px-5 py-2 text-xs font-semibold text-[#f5d58a]"
                  >
                    <span>Continue to Our Photos</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* SCENE 2: PHOTO REVEAL (one-by-one, varied aspect-ratio-preserving layouts) */}
            {scene === "reveal" && activeRevealSlide ? (
              <div className="mx-auto max-w-5xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold uppercase tracking-[0.26em] text-[#f5d58a]">
                    Photo Reveal · {revealIdx + 1} / {slides.length}
                  </span>
                  <span className="text-slate-400">
                    Original aspect ratios preserved
                  </span>
                </div>

                <div
                  key={activeRevealSlide.id}
                  className={`relative flex min-h-[380px] overflow-hidden rounded-3xl border border-[#d9ae55]/35 bg-[#09090d] p-4 shadow-[0_28px_80px_-20px_rgba(0,0,0,0.9)] sm:min-h-[480px] sm:p-8 ${REVEAL_LAYOUTS[revealIdx % REVEAL_LAYOUTS.length]}`}
                >
                  {/* Soft ambient blurred backdrop matching the actual photo */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeRevealSlide.url}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-105 transform-gpu object-cover opacity-20 blur-lg"
                  />
                  {/* Main undistorted photograph */}
                  <div className="relative z-10 flex max-h-[420px] max-w-full flex-col items-center justify-center rounded-2xl border border-[#f5d58a]/40 bg-black/50 p-2.5 shadow-[0_24px_65px_rgba(0,0,0,0.85)] transition-all duration-1000">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeRevealSlide.url}
                      alt={`Our Story moment ${revealIdx + 1}`}
                      className="max-h-[390px] w-auto max-w-full rounded-xl object-contain transition-transform duration-[4200ms] ease-out hover:scale-[1.03]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setRevealIdx((p) => (p - 1 + slides.length) % slides.length)
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealPlaying((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#d9ae55] px-5 py-2 text-xs font-bold text-slate-950"
                  >
                    {revealPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{revealPlaying ? "Pause Reveal" : "Play Reveal"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealIdx((p) => (p + 1) % slides.length)}
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goToNextScene}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/55 bg-[#d9ae55]/15 px-5 py-2 text-xs font-semibold text-[#f5d58a]"
                  >
                    <span>Start Montage</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* SCENE 3: MEMORY MONTAGE */}
            {scene === "montage" && activeMontageSlide ? (
              <div className="mx-auto max-w-5xl space-y-5 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#f5d58a]">
                  Memory Montage · {montageIdx + 1} / {slides.length}
                </p>

                <div
                  key={activeMontageSlide.id}
                  className="relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-3xl border border-[#d9ae55]/40 bg-black p-4 shadow-[0_0_70px_rgba(217,174,85,0.18)] sm:min-h-[460px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeMontageSlide.url}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-105 transform-gpu object-cover opacity-25 blur-lg"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeMontageSlide.url}
                    alt={`Montage memory ${montageIdx + 1}`}
                    className={`relative z-10 max-h-[400px] w-auto max-w-full rounded-2xl border border-[#f5d58a]/35 object-contain shadow-2xl transition-all duration-[1800ms] ease-out ${MONTAGE_TRANSITIONS[montageIdx % MONTAGE_TRANSITIONS.length]}`}
                  />
                </div>

                {/* Progress Strip */}
                <div className="mx-auto flex max-w-md gap-1.5">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setMontageIdx(idx)}
                      aria-label={`Jump to photo ${idx + 1}`}
                      className={`h-1.5 flex-1 rounded-full transition ${
                        idx <= montageIdx ? "bg-[#f5d58a]" : "bg-white/15"
                      }`}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMontagePlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#d9ae55] px-5 py-2 text-xs font-bold text-slate-950"
                  >
                    {montagePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{montagePlaying ? "Pause Montage" : "Resume Montage"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMontageIdx(0);
                      setMontagePlaying(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Replay Montage</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToNextScene}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/55 bg-[#d9ae55]/15 px-5 py-2 text-xs font-semibold text-[#f5d58a]"
                  >
                    <span>Final Scene</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* SCENE 4: FINAL SCENE — ALL PHOTOS COMPOSITION, GOLDEN FIREWORKS & REACTIONS */}
            {scene === "finale" ? (
              <div className="mx-auto max-w-4xl space-y-8 py-4 text-center">
                {hasPhotos ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {slides.map((slide, idx) => (
                      <div
                        key={slide.id}
                        className="flex items-center justify-center overflow-hidden rounded-2xl border border-[#f5d58a]/35 bg-black/70 p-2 shadow-[0_12px_36px_rgba(0,0,0,0.85)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={slide.url}
                          alt={`Memory ${idx + 1}`}
                          className="max-h-40 w-auto max-w-full rounded-lg object-contain"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-3xl border border-[#d9ae55]/25 bg-black/50 p-8 text-xs text-slate-300">
                    Upload photographs in Our Story Studio to fill this final composition with your real memories.
                  </div>
                )}

                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.34em] text-[#f5d58a]">
                    A Little Piece of Forever
                  </p>
                  <h2 className="font-display mx-auto max-w-3xl bg-gradient-to-b from-white via-[#f5d58a] to-[#c8963e] bg-clip-text text-3xl italic leading-snug text-transparent drop-shadow-[0_0_32px_rgba(245,213,138,0.35)] sm:text-5xl">
                    &ldquo;{finalMsg}&rdquo;
                  </h2>
                </div>

                {/* Recipient Reactions */}
                <div className="mx-auto max-w-2xl space-y-4 rounded-3xl border border-[#d9ae55]/30 bg-black/50 p-5 backdrop-blur-md">
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#f5d58a]">
                    <Heart className="h-3.5 w-3.5" />
                    <span>How Did That Feel?</span>
                  </div>

                  <input
                    type="text"
                    maxLength={32}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your name (optional)"
                    className="mx-auto block w-full max-w-xs rounded-full border border-white/15 bg-black/50 px-4 py-2 text-center text-xs text-white placeholder:text-slate-500"
                  />

                  <div className="flex flex-wrap justify-center gap-2">
                    {PREMIERE_REACTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={Boolean(submittingReaction)}
                        onClick={() => void handleSubmitReaction(opt.key)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#d9ae55]/35 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white transition hover:scale-105 hover:border-[#f5d58a] hover:bg-[#d9ae55]/20 disabled:opacity-50"
                      >
                        <span>{opt.emoji}</span>
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  {reactionStatus ? (
                    <p
                      role="status"
                      className={`text-xs ${
                        reactionStatus.type === "ok"
                          ? "text-emerald-200"
                          : "text-rose-300"
                      }`}
                    >
                      {reactionStatus.text}
                    </p>
                  ) : null}

                  {reactions.length > 0 ? (
                    <div className="border-t border-white/10 pt-3 text-left">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Saved Reactions ({reactions.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {reactions.slice(0, 12).map((r) => {
                          const meta = PREMIERE_REACTION_OPTIONS.find(
                            (o) => o.key === r.reaction_key
                          );
                          return (
                            <span
                              key={r.id}
                              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-200"
                            >
                              <span>{meta?.emoji ?? "✨"}</span>
                              <span className="font-medium text-white">
                                {r.guest_name}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex items-center gap-2 rounded-full border border-[#d9ae55]/55 bg-white/[0.05] px-7 py-2.5 text-xs font-semibold text-[#f5d58a] hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Replay Our Story</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default MidnightPremiereCinema;
