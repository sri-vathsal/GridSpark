"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";

/**
 * Mouse-responsive 3D perspective tilt card with dynamic cursor spotlight
 * and soft glowing rim shadow. Batches transforms with requestAnimationFrame and
 * caches bounds on pointer enter to avoid layout thrashing on mid-tier laptops.
 */
export function CinemaTiltCard({
  children,
  className = "",
  glowTone = "violet",
  maxTiltDeg = 6,
  id,
}: {
  children: ReactNode;
  className?: string;
  glowTone?: "gold" | "emerald" | "violet";
  maxTiltDeg?: number;
  id?: string;
}) {
  const perf = useCinemaPerformance();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef(0);
  const latestPosRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const spotlightColor =
    glowTone === "gold"
      ? "rgba(252, 224, 162, 0.22)"
      : glowTone === "emerald"
        ? "rgba(110, 231, 183, 0.18)"
        : "rgba(196, 181, 253, 0.22)";

  const handlePointerEnter = () => {
    if (!perf.canHoverTilt || !cardRef.current) return;
    rectRef.current = cardRef.current.getBoundingClientRect();
  };

  const applyTilt = () => {
    rafRef.current = 0;
    const el = cardRef.current;
    if (!el) return;
    const rect = rectRef.current ?? el.getBoundingClientRect();
    rectRef.current = rect;
    const px = (latestPosRef.current.x - rect.left) / Math.max(rect.width, 1);
    const py = (latestPosRef.current.y - rect.top) / Math.max(rect.height, 1);

    const rotY = (px - 0.5) * maxTiltDeg * 2;
    const rotX = (0.5 - py) * maxTiltDeg * 2;

    el.style.transform = `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px)`;
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = "1";
      spotlightRef.current.style.background = `radial-gradient(280px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, ${spotlightColor}, transparent 72%)`;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!perf.canHoverTilt || !cardRef.current) return;
    latestPosRef.current.x = e.clientX;
    latestPosRef.current.y = e.clientY;
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(applyTilt);
    }
  };

  const handlePointerLeave = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    rectRef.current = null;
    if (cardRef.current) {
      cardRef.current.style.transform = "";
    }
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = "0";
    }
  };

  return (
    <div
      id={id}
      ref={cardRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative transition-[transform,box-shadow,border-color] duration-300 ease-out ${className}`}
    >
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 transition-opacity duration-300"
      />
      {children}
    </div>
  );
}
