"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";

/**
 * Lightweight GPU-friendly magnetic interaction wrapper.
 * Tracks pointer offset inside the element bounds via rAF and cached bounds
 * while staying static on touch devices and prefers-reduced-motion.
 */
export function CinemaMagnetic({
  children,
  className = "",
  strength = 7,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef(0);
  const posRef = useRef({ x: 0, y: 0 });
  const perf = useCinemaPerformance();

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function handlePointerEnter() {
    if (!perf.canHoverTilt || !ref.current) return;
    rectRef.current = ref.current.getBoundingClientRect();
  }

  function applyTransform() {
    rafRef.current = 0;
    const el = ref.current;
    if (!el) return;
    const rect = rectRef.current ?? el.getBoundingClientRect();
    rectRef.current = rect;
    if (!rect.width || !rect.height) return;
    const nx = ((posRef.current.x - rect.left) / rect.width - 0.5) * 2;
    const ny = ((posRef.current.y - rect.top) / rect.height - 0.5) * 2;
    el.style.transform = `translate3d(${(nx * strength).toFixed(2)}px, ${(ny * strength).toFixed(2)}px, 0)`;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!perf.canHoverTilt || !ref.current) return;
    posRef.current.x = e.clientX;
    posRef.current.y = e.clientY;
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(applyTransform);
    }
  }

  function handlePointerLeave() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    rectRef.current = null;
    if (!ref.current) return;
    ref.current.style.transform = "translate3d(0px, 0px, 0px)";
  }

  return (
    <div
      ref={ref}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`inline-block transition-transform duration-300 ease-out ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Outer shadow wrapper + inner clipped chamfered shell for polygonal monoliths.
 */
export function PolyChamferCard({
  children,
  className = "",
  innerClassName = "",
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  return (
    <div className={`poly-chamfer-frame ${className}`}>
      <div className="poly-chamfer-panel h-full">
        <div className={`poly-chamfer-inner h-full ${innerClassName}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Dimensional circular orbital dial used by Midnight Premiere countdowns
 * and futuristic time/metric readouts.
 */
export function OrbitalCountdownDial({
  label,
  value,
  max,
  accent = "gold",
}: {
  label: string;
  value: number;
  max: number;
  accent?: "gold" | "violet";
}) {
  const perf = useCinemaPerformance();
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(max, value));
  const ratio = max > 0 ? clamped / max : 0;
  const dashOffset = circumference * (1 - ratio);
  const strokeColor = accent === "gold" ? "#f7d18a" : "#c4b5fd";
  const trackColor =
    accent === "gold"
      ? "rgba(247, 209, 138, 0.16)"
      : "rgba(220, 228, 239, 0.16)";

  return (
    <div className="relative flex flex-col items-center justify-center p-1">
      <div className="relative flex h-20 w-20 items-center justify-center sm:h-24 sm:w-24">
        {/* Subtle rotating outer orbital halo on capable desktop browsers */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border border-dashed ${
            accent === "gold"
              ? "border-amber-300/30"
              : "border-violet-400/30"
          } ${perf.reducedMotion || perf.isMobile ? "" : "poly-orb-spin"}`}
        />

        {/* Core orbital progress SVG ring */}
        <svg
          viewBox="0 0 84 84"
          className="h-full w-full -rotate-90 drop-shadow-[0_0_12px_rgba(247,209,138,0.28)]"
          aria-hidden="true"
        >
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="rgba(7, 9, 26, 0.72)"
            stroke={trackColor}
            strokeWidth="3.5"
          />
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl font-semibold tabular-nums text-white sm:text-3xl">
            {String(value).padStart(2, "0")}
          </span>
        </div>
      </div>
      <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-200/85">
        {label}
      </span>
    </div>
  );
}
