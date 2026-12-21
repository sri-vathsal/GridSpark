"use client";

import { useEffect, useRef, useState, memo } from "react";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";
import { CinematicVideoLayer } from "@/components/cinema/CinematicVideoLayer";

interface Snowflake {
  x: number;
  y: number;
  depth: number; // 0 = distant speck, 1 = closer flake
  size: number;
  speedY: number;
  driftPhase: number;
  opacity: number;
}

/**
 * Pure Christmas snowfall video background with a lightweight animated snowfall
 * particle canvas layered above it. Zero mountains, static scenery, or colored
 * gradient overlays — preserves the original snowfall video colors and clarity.
 */
export const ChristmasFantasyBackdrop = memo(function ChristmasFantasyBackdrop({
  intensity = "showcase",
  enableVideo = false,
  className = "",
}: {
  intensity?: "showcase" | "workspace" | "card";
  playIntro?: boolean;
  enableVideo?: boolean;
  className?: string;
}) {
  const perf = useCinemaPerformance();
  const hasVideo = enableVideo && intensity !== "card";
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(true);

  // Pause snowfall canvas when scrolled offscreen
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Moderate-density natural falling snowfall particles above the video
  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !inView ||
      perf.reducedMotion ||
      perf.isHidden ||
      perf.particleScale <= 0
    ) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    const dpr =
      intensity === "showcase" ? perf.maxDpr : Math.min(perf.maxDpr, 1);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const baseFlakeCount =
      intensity === "showcase" ? 56 : intensity === "workspace" ? 44 : 24;
    const flakeCount = Math.max(10, Math.round(baseFlakeCount * perf.particleScale));

    const flakes: Snowflake[] = Array.from({ length: flakeCount }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        size: 1.0 + depth * 2.8,
        speedY: 0.4 + depth * 1.15,
        driftPhase: Math.random() * Math.PI * 2,
        opacity: 0.28 + depth * 0.52,
      };
    });

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    const minFrameMs =
      intensity === "card"
        ? 34
        : intensity === "workspace"
          ? Math.max(perf.minFrameMs, 28)
          : perf.minFrameMs;

    const frame = (now: number) => {
      if (minFrameMs > 0 && now - lastTs < minFrameMs) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min((now - lastTs) / 16.667, 2.5);
      lastTs = now;
      elapsed += dt * 0.016;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";

      for (const f of flakes) {
        f.y += f.speedY * dt;
        f.x +=
          Math.sin(elapsed * 0.9 + f.driftPhase) *
          (0.24 + f.depth * 0.42) *
          dt;

        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) {
          f.x = -10;
        } else if (f.x < -10) {
          f.x = width + 10;
        }

        ctx.globalAlpha = f.opacity;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [inView, intensity, perf.isHidden, perf.maxDpr, perf.minFrameMs, perf.particleScale, perf.reducedMotion]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`pointer-events-none inset-0 overflow-hidden select-none ${
        intensity === "card" ? "absolute" : "fixed"
      } ${className}`}
    >
      {/* Pure 100% viewport Christmas workspace video (original colors, zero opaque overlays) */}
      {hasVideo ? (
        <CinematicVideoLayer
          desktopSrc="/videos/christmas-workspace.mp4"
          mobileSrc="/videos/christmas-workspace-mobile.mp4"
          posterSrc="/videos/christmas-workspace-poster.jpg"
          videoOpacityClassName="opacity-100"
          posterOpacityClassName="opacity-100"
          overlayClassName="bg-transparent"
        />
      ) : null}

      {/* Separate subtle animated snowfall particle layer above video */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
});
