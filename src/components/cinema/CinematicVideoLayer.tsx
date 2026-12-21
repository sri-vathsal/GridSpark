"use client";

import { useEffect, useRef, useState } from "react";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";

export interface CinematicVideoLayerProps {
  desktopSrc: string;
  mobileSrc: string;
  posterSrc: string;
  blendClassName?: string;
  videoOpacityClassName?: string;
  posterOpacityClassName?: string;
  introClassName?: string;
  overlayClassName?: string;
}

/**
 * Ambient Hollywood-style full-bleed background video layer.
 * - Selects 1080p desktop vs 720p mobile MP4 dynamically on client mount
 * - Honors prefers-reduced-motion (renders static poster fallback only)
 * - Lazy-loads when in viewport and pauses automatically when tab is hidden
 * - Handles autoplay rejections gracefully with zero controls or UI chrome
 */
export function CinematicVideoLayer({
  desktopSrc,
  mobileSrc,
  posterSrc,
  blendClassName = "",
  videoOpacityClassName = "opacity-85",
  posterOpacityClassName = "opacity-75",
  introClassName = "",
  overlayClassName = "",
}: CinematicVideoLayerProps) {
  const perf = useCinemaPerformance();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [mounted, setMounted] = useState(false);
  const [inView, setInView] = useState(false);
  const [preferLightVideo, setPreferLightVideo] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setMounted(true);
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    const saveData = Boolean(nav.connection?.saveData);
    const slowNet =
      nav.connection?.effectiveType === "2g" ||
      nav.connection?.effectiveType === "slow-2g";
    setPreferLightVideo(saveData || slowNet);
  }, []);

  // Lazy-load & pause when offscreen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
          } else {
            // Keep mounted once loaded, but pause if scrolled completely out of view
            if (videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
            }
          }
        }
      },
      { rootMargin: "120px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const shouldRenderVideo =
    mounted &&
    inView &&
    !perf.reducedMotion &&
    !hasError &&
    !autoplayBlocked;

  const activeSrc = perf.isMobile || preferLightVideo ? mobileSrc : desktopSrc;

  // Pause when browser tab is hidden; resume cleanly when visible
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldRenderVideo) return;

    // Ensure muted attribute is strictly enforced in DOM for autoplay policies
    video.muted = true;
    video.defaultMuted = true;

    if (video.readyState >= 2) {
      setIsReady(true);
    }

    if (perf.isHidden) {
      if (!video.paused) {
        video.pause();
      }
      return;
    }

    if (inView) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err: unknown) => {
          const name = err instanceof Error ? err.name : "";
          if (name === "NotAllowedError") {
            setAutoplayBlocked(true);
          }
        });
      }
    }
  }, [activeSrc, inView, perf.isHidden, shouldRenderVideo]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${introClassName}`}
    >
      {/* Static poster fallback (renders immediately and stays visible on reduced-motion or autoplay block) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={posterSrc}
        alt=""
        decoding="async"
        className={`h-full w-full object-cover object-center transition-opacity duration-700 ${blendClassName} ${
          isReady && shouldRenderVideo ? "opacity-0" : posterOpacityClassName
        }`}
      />

      {/* Ambient optimized H.264 video background */}
      {shouldRenderVideo ? (
        <video
          ref={videoRef}
          key={activeSrc}
          src={activeSrc}
          poster={posterSrc}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          disablePictureInPicture
          disableRemotePlayback
          tabIndex={-1}
          onLoadedData={() => setIsReady(true)}
          onCanPlay={() => {
            setIsReady(true);
            const v = videoRef.current;
            if (v && !perf.isHidden && v.paused) {
              const p = v.play();
              if (p && typeof p.catch === "function") {
                p.catch((err: unknown) => {
                  const name = err instanceof Error ? err.name : "";
                  if (name === "NotAllowedError") {
                    setAutoplayBlocked(true);
                  }
                });
              }
            }
          }}
          onPlaying={() => setIsReady(true)}
          onError={() => setHasError(true)}
          className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ease-out ${blendClassName} ${
            isReady ? videoOpacityClassName : "opacity-0"
          }`}
        />
      ) : null}

      {/* Optional gradient scrim overlay for typography contrast */}
      {overlayClassName ? (
        <div className={`absolute inset-0 ${overlayClassName}`} />
      ) : null}
    </div>
  );
}
