"use client";

import { useEffect, useRef, useState, memo } from "react";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";
import { CinematicVideoLayer } from "@/components/cinema/CinematicVideoLayer";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  drag: number;
  gravity: number;
  twinkle: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface BurstFlash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  palette: readonly string[];
  distanceScale: number;
  isGrand: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface ConfettiPiece {
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftPhase: number;
  tilt: number;
  tiltSpeed: number;
  color: string;
  opacity: number;
  depth: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  color: string;
  depth: number;
}

const FIREWORK_PALETTES: ReadonlyArray<readonly string[]> = [
  ["#fde68a", "#fbbf24", "#fffbeb"], // Champagne gold
  ["#c4b5fd", "#8b5cf6", "#e9d5ff"], // Luminous violet
  ["#38bdf8", "#22d3ee", "#e0f2fe"], // Electric cyan-blue
  ["#e2e8f0", "#cbd5e1", "#fde68a"], // Silver stardust
  ["#a78bfa", "#38bdf8", "#f8fafc"], // Violet-cyan aurora
];

const FAR_SKYLINE = [
  { x: 0, w: 72, h: 98 },
  { x: 78, w: 58, h: 132 },
  { x: 146, w: 92, h: 108 },
  { x: 248, w: 66, h: 162 },
  { x: 324, w: 80, h: 118 },
  { x: 418, w: 54, h: 148 },
  { x: 486, w: 98, h: 102 },
  { x: 598, w: 68, h: 176 },
  { x: 678, w: 84, h: 126 },
  { x: 774, w: 62, h: 158 },
  { x: 848, w: 92, h: 112 },
  { x: 954, w: 70, h: 168 },
  { x: 1038, w: 82, h: 122 },
  { x: 1134, w: 64, h: 154 },
  { x: 1212, w: 96, h: 106 },
  { x: 1322, w: 66, h: 164 },
  { x: 1396, w: 48, h: 116 },
] as const;

const NEAR_SKYLINE = [
  { x: 14, w: 70, h: 124, spire: false },
  { x: 96, w: 56, h: 184, spire: true },
  { x: 166, w: 84, h: 146, spire: false },
  { x: 262, w: 60, h: 218, spire: true },
  { x: 334, w: 74, h: 160, spire: false },
  { x: 420, w: 48, h: 196, spire: false },
  { x: 480, w: 94, h: 136, spire: false },
  { x: 586, w: 66, h: 230, spire: true },
  { x: 664, w: 80, h: 166, spire: false },
  { x: 756, w: 54, h: 198, spire: false },
  { x: 822, w: 88, h: 144, spire: false },
  { x: 922, w: 62, h: 212, spire: true },
  { x: 996, w: 76, h: 156, spire: false },
  { x: 1084, w: 58, h: 192, spire: false },
  { x: 1154, w: 90, h: 140, spire: false },
  { x: 1256, w: 66, h: 216, spire: true },
  { x: 1334, w: 68, h: 168, spire: false },
  { x: 1408, w: 46, h: 128, spire: false },
] as const;

export const NewYearMidnightBackdrop = memo(function NewYearMidnightBackdrop({
  intensity = "showcase",
  playIntro = false,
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
  const farSkylineRef = useRef<HTMLDivElement | null>(null);
  const nearSkylineRef = useRef<HTMLDivElement | null>(null);
  const lightLayerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);

  // Pause offscreen canvas & parallax when scrolled away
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

  // Multi-layer 3D depth parallax for atmospheric glows & city skyline
  useEffect(() => {
    if (!perf.canHoverTilt || !inView || perf.isHidden || intensity === "card") return;
    let rafId = 0;

    const applyParallax = () => {
      rafId = 0;
      const { x, y } = pointerRef.current;
      if (lightLayerRef.current) {
        lightLayerRef.current.style.transform = `translate3d(${(x * -8).toFixed(1)}px, ${(y * -4).toFixed(1)}px, 0)`;
      }
      if (farSkylineRef.current) {
        farSkylineRef.current.style.transform = `translate3d(${(x * -10).toFixed(1)}px, ${(y * -4).toFixed(1)}px, 0) scale(1.03)`;
      }
      if (nearSkylineRef.current) {
        nearSkylineRef.current.style.transform = `translate3d(${(x * -20).toFixed(1)}px, ${(y * -7).toFixed(1)}px, 0) scale(1.05)`;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.x = e.clientX / Math.max(window.innerWidth, 1) - 0.5;
      pointerRef.current.y = e.clientY / Math.max(window.innerHeight, 1) - 0.5;
      if (!rafId) {
        rafId = requestAnimationFrame(applyParallax);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [perf.canHoverTilt, inView, perf.isHidden, intensity]);

  // Lightweight multi-depth Stars + Fireworks + 3D-fluttering Gold & Silver Confetti
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !inView || perf.reducedMotion || perf.isHidden || perf.particleScale <= 0) {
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

    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    const flashes: BurstFlash[] = [];

    // Subtle twinkling stars across 2 depth planes
    const baseStars =
      intensity === "showcase" ? 56 : intensity === "workspace" ? 36 : 24;
    const starColors = ["#f8fafc", "#e0f2fe", "#ede9fe", "#fde68a"];
    const stars: Star[] = Array.from(
      { length: Math.max(10, Math.round(baseStars * perf.particleScale)) },
      () => ({
        x: Math.random(),
        y: Math.random() * 0.72,
        r: 0.65 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
        color: starColors[Math.floor(Math.random() * starColors.length)],
        depth: 0.4 + Math.random() * 0.6,
      })
    );

    // Floating golden & silver metallic confetti with simulated 3D tumble
    const confettiColors = ["#fde68a", "#f5d08a", "#e2e8f0", "#cbd5e1", "#c4b5fd"];
    const baseConfetti =
      intensity === "showcase" ? 36 : intensity === "workspace" ? 22 : 14;
    const confetti: ConfettiPiece[] = Array.from(
      { length: Math.max(6, Math.round(baseConfetti * perf.particleScale)) },
      () => {
        const depth = 0.55 + Math.random() * 0.75;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: (2.2 + Math.random() * 3.0) * depth,
          speedY: (0.24 + Math.random() * 0.42) * depth,
          driftPhase: Math.random() * Math.PI * 2,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.025 + Math.random() * 0.045,
          color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
          opacity: Math.min(0.85, (0.28 + Math.random() * 0.42) * depth),
          depth,
        };
      }
    );

    const shouldLaunchCanvasRockets = !hasVideo;
    const drawSparkTrails = intensity === "showcase" && perf.particleScale >= 0.75;
    let burstCounter = 0;

    const spawnRocket = (forceGrand = false) => {
      burstCounter += 1;
      const isGrand =
        forceGrand ||
        (intensity !== "card" && burstCounter % 4 === 0);
      const distanceScale = isGrand
        ? 1.0 + Math.random() * 0.28
        : 0.48 + Math.random() * 0.55;
      const palette =
        FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
      rockets.push({
        x: width * (0.12 + Math.random() * 0.76),
        y: height * (intensity === "card" ? 0.94 : 0.84),
        vx: (Math.random() - 0.5) * 1.15,
        vy: -(5.4 + Math.random() * 2.5) * (intensity === "card" ? 0.62 : 1),
        targetY: height * (isGrand ? 0.14 + Math.random() * 0.2 : 0.12 + Math.random() * 0.36),
        palette,
        distanceScale,
        isGrand,
        trail: [],
      });
    };

    const detonate = (r: Rocket) => {
      const baseCount =
        intensity === "showcase" ? 46 : intensity === "workspace" ? 30 : 20;
      const count = Math.max(
        12,
        Math.round(
          baseCount *
            perf.particleScale *
            r.distanceScale *
            (r.isGrand ? 1.32 : 1)
        )
      );

      // Soft atmospheric radial flash bloom
      flashes.push({
        x: r.x,
        y: r.y,
        radius: 6 * r.distanceScale,
        maxRadius: (r.isGrand ? 95 : 58) * r.distanceScale,
        color: r.palette[0],
        life: 0,
        maxLife: r.isGrand ? 28 : 18,
      });

      const isWillow = r.isGrand && Math.random() > 0.4;
      const maxTotalSparks = intensity === "card" ? 110 : 260;

      for (let i = 0; i < count; i += 1) {
        if (sparks.length >= maxTotalSparks) break;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const ringFactor =
          r.isGrand && i % 3 === 0 ? 0.58 : 0.86 + Math.random() * 0.28;
        const speed =
          (1.65 + Math.random() * 2.85) *
          r.distanceScale *
          ringFactor *
          (intensity === "card" ? 0.62 : 1);
        const color = r.palette[i % r.palette.length];
        sparks.push({
          x: r.x,
          y: r.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: (isWillow ? 62 : 44) + Math.random() * 28,
          color,
          size: (1.2 + Math.random() * 1.55) * r.distanceScale,
          drag: isWillow ? 0.978 : 0.985,
          gravity: isWillow ? 0.056 : 0.04,
          twinkle: r.isGrand || i % 4 === 0,
          trail: [],
        });
      }
    };

    if (shouldLaunchCanvasRockets) {
      spawnRocket(intensity === "showcase");
      if (intensity === "showcase") {
        spawnRocket(false);
      }
    }
    let nextLaunchTimer = intensity === "card" ? 85 : 44;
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

      // 1. Subtle sparkling stars with gentle depth parallax
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;
      for (const s of stars) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * s.speed * 2.2 + s.phase));
        const sx = s.x * width - px * 10 * s.depth;
        const sy = s.y * height - py * 5 * s.depth;
        ctx.globalAlpha = twinkle * 0.72;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 2. Spawn continuous fireworks with occasional grand bursts
      if (shouldLaunchCanvasRockets) {
        nextLaunchTimer -= dt;
        const maxRockets = intensity === "showcase" ? 4 : intensity === "workspace" ? 3 : 2;
        if (nextLaunchTimer <= 0 && rockets.length < maxRockets) {
          spawnRocket();
          const baseInterval =
            intensity === "showcase" ? 48 : intensity === "workspace" ? 76 : 92;
          nextLaunchTimer = baseInterval + Math.random() * 68;
        }
      }

      // 3. Soft detonation glow blooms
      for (let i = flashes.length - 1; i >= 0; i -= 1) {
        const f = flashes[i];
        f.life += dt;
        const p = f.life / f.maxLife;
        if (p >= 1) {
          flashes.splice(i, 1);
          continue;
        }
        const r = f.radius + (f.maxRadius - f.radius) * Math.sqrt(p);
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        grad.addColorStop(0, f.color);
        grad.addColorStop(1, "transparent");
        ctx.globalAlpha = (1 - p) * (intensity === "card" ? 0.16 : 0.22);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 4. Rising rockets with glowing trails
      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 6) r.trail.shift();

        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 0.042 * dt;

        if (r.trail.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(r.trail[0].x, r.trail[0].y);
          ctx.lineTo(r.x, r.y);
          ctx.strokeStyle = r.palette[0];
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = (r.isGrand ? 2.1 : 1.5) * r.distanceScale;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.beginPath();
        ctx.arc(r.x, r.y, (r.isGrand ? 2.4 : 1.8) * r.distanceScale, 0, Math.PI * 2);
        ctx.fillStyle = r.palette[2] ?? r.palette[0];
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.35) {
          detonate(r);
          rockets.splice(i, 1);
        }
      }

      // 5. Realistic starburst sparks with gravity droop, trails & twinkling fade
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        if (drawSparkTrails) {
          s.trail.push({ x: s.x, y: s.y });
          if (s.trail.length > 4) s.trail.shift();
        }

        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.pow(s.drag, dt);
        s.vy = s.vy * Math.pow(s.drag, dt) + s.gravity * dt;
        s.life += dt;

        const progress = s.life / s.maxLife;
        if (progress >= 1) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker =
          s.twinkle && progress > 0.45
            ? 0.6 + 0.4 * Math.sin(s.life * 1.9)
            : 1;
        ctx.globalAlpha = Math.max(0, (1 - progress * progress) * flicker);

        if (drawSparkTrails && s.trail.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(s.trail[0].x, s.trail[0].y);
          ctx.lineTo(s.x, s.y);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size * 0.85;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - progress * 0.35), 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 6. Floating golden & silver 3D-fluttering confetti (no save/restore per particle)
      for (const c of confetti) {
        c.y += c.speedY * dt;
        c.x += Math.sin(elapsed * 1.25 + c.driftPhase) * 0.42 * c.depth * dt;
        c.tilt += c.tiltSpeed * dt;

        if (c.y > height + 12) {
          c.y = -12;
          c.x = Math.random() * width;
        }

        const flutter = 0.25 + 0.75 * Math.abs(Math.cos(c.tilt));
        const w = c.size * flutter;
        const h = c.size * 0.58;
        ctx.globalAlpha = c.opacity;
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x - w / 2, c.y - h / 2, w, h);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [hasVideo, inView, intensity, perf.isHidden, perf.maxDpr, perf.minFrameMs, perf.particleScale, perf.reducedMotion]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${
        playIntro ? "cinema-newyear-opening" : ""
      } ${className}`}
    >
      {/* Optional video only when explicitly requested (defaults to false) */}
      {hasVideo ? (
        <CinematicVideoLayer
          desktopSrc="/videos/new-year-fireworks.mp4"
          mobileSrc="/videos/new-year-fireworks-mobile.mp4"
          posterSrc="/videos/new-year-fireworks-poster.jpg"
          blendClassName="mix-blend-screen"
          videoOpacityClassName="opacity-95"
          posterOpacityClassName="opacity-78"
          introClassName={playIntro ? "cinema-video-reveal" : ""}
          overlayClassName="bg-[radial-gradient(ellipse_at_center,rgba(6,8,26,0.14)_0%,rgba(6,8,26,0.42)_72%,rgba(6,8,26,0.78)_100%)]"
        />
      ) : null}

      {/* 1. Atmospheric Midnight Blue, Violet & Cyan Lighting Layers */}
      <div
        ref={lightLayerRef}
        className="absolute inset-0 transition-transform duration-500 ease-out"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 48% at 22% 18%, rgba(124, 58, 237, 0.24) 0%, transparent 65%), radial-gradient(ellipse 58% 46% at 82% 24%, rgba(34, 211, 238, 0.16) 0%, transparent 62%), radial-gradient(ellipse 75% 42% at 50% 88%, rgba(56, 189, 248, 0.15) 0%, rgba(124, 58, 237, 0.12) 45%, transparent 78%)",
          }}
        />
        <div className="cinema-ray-sweep absolute -top-24 left-[14%] h-[420px] w-80 rotate-[18deg] bg-[radial-gradient(ellipse_at_top,rgba(167,139,250,0.22)_0%,rgba(56,189,248,0.08)_48%,transparent_76%)]" />
        <div className="cinema-ray-sweep absolute -top-20 right-[12%] h-[420px] w-80 -rotate-[16deg] bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.16)_0%,rgba(124,58,237,0.1)_48%,transparent_76%)]" />
      </div>

      {/* 2. Canvas: Multi-depth Stars, Continuous Realistic Fireworks & Gold/Silver Confetti */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* 3. Multi-Layer Illuminated City Skyline (3D Depth + Parallax) */}
      {intensity !== "card" ? (
        <>
          {/* Far skyline layer */}
          <div
            ref={farSkylineRef}
            className="absolute inset-x-0 bottom-0 h-[32%] transition-transform duration-300 ease-out"
          >
            <svg
              viewBox="0 0 1440 220"
              preserveAspectRatio="none"
              className="h-full w-full opacity-45"
            >
              <defs>
                <linearGradient id="nyFarSkyline" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#1e2959" />
                  <stop offset="100%" stopColor="#090d24" />
                </linearGradient>
              </defs>
              {FAR_SKYLINE.map((b, i) => (
                <rect
                  key={i}
                  x={b.x}
                  y={220 - b.h}
                  width={b.w}
                  height={b.h}
                  fill="url(#nyFarSkyline)"
                />
              ))}
            </svg>
          </div>

          {/* Near illuminated skyline layer */}
          <div
            ref={nearSkylineRef}
            className={`absolute inset-x-0 bottom-0 h-[36%] transition-transform duration-300 ease-out ${
              playIntro ? "cinema-skyline-reveal" : ""
            }`}
          >
            <svg
              viewBox="0 0 1440 240"
              preserveAspectRatio="none"
              className="h-full w-full opacity-70"
            >
              <defs>
                <linearGradient id="nySkyline" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#13224a" />
                  <stop offset="100%" stopColor="#06081a" />
                </linearGradient>
              </defs>
              {NEAR_SKYLINE.map((b, i) => (
                <g key={i}>
                  <rect
                    x={b.x}
                    y={240 - b.h}
                    width={b.w}
                    height={b.h}
                    fill="url(#nySkyline)"
                  />
                  {/* Roof rim highlight */}
                  <rect
                    x={b.x}
                    y={240 - b.h}
                    width={b.w}
                    height={1.5}
                    fill={i % 3 === 0 ? "rgba(34,211,238,0.45)" : "rgba(167,139,250,0.42)"}
                  />
                  {/* Optional tower spire + beacon */}
                  {b.spire ? (
                    <>
                      <line
                        x1={b.x + b.w / 2}
                        y1={240 - b.h}
                        x2={b.x + b.w / 2}
                        y2={240 - b.h - 24}
                        stroke="rgba(196,181,253,0.55)"
                        strokeWidth={1.2}
                      />
                      <circle
                        cx={b.x + b.w / 2}
                        cy={240 - b.h - 24}
                        r={2}
                        fill={i % 2 === 0 ? "#fde68a" : "#38bdf8"}
                      />
                    </>
                  ) : null}
                  {/* Illuminated window clusters */}
                  <rect
                    x={b.x + 10}
                    y={240 - b.h + 14}
                    width={4}
                    height={6}
                    fill={i % 2 === 0 ? "rgba(253,230,138,0.58)" : "rgba(196,181,253,0.52)"}
                  />
                  <rect
                    x={b.x + 22}
                    y={240 - b.h + 28}
                    width={4}
                    height={6}
                    fill="rgba(253,230,138,0.42)"
                  />
                  <rect
                    x={b.x + b.w - 16}
                    y={240 - b.h + 18}
                    width={4}
                    height={6}
                    fill={i % 3 === 0 ? "rgba(56,189,248,0.54)" : "rgba(253,230,138,0.38)"}
                  />
                  <rect
                    x={b.x + 12}
                    y={240 - b.h + 46}
                    width={4}
                    height={5}
                    fill={i % 2 === 0 ? "rgba(34,211,238,0.36)" : "rgba(196,181,253,0.36)"}
                  />
                </g>
              ))}
            </svg>
            {/* Horizon waterline glow reflection */}
            <div className="absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(180deg,transparent_0%,rgba(124,58,237,0.22)_58%,rgba(34,211,238,0.16)_86%,rgba(253,230,138,0.1)_100%)]" />
          </div>
        </>
      ) : null}

      {/* 4. Non-blocking Midnight Dark Opening Curtain Fade */}
      {playIntro ? (
        <div className="cinema-opening-curtain pointer-events-none absolute inset-0 z-20 bg-[#03040f]" />
      ) : null}
    </div>
  );
});
