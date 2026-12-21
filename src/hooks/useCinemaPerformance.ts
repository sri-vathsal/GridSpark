"use client";

import { useSyncExternalStore } from "react";

export interface CinemaPerformanceProfile {
  reducedMotion: boolean;
  isMobile: boolean;
  isHidden: boolean;
  canHoverTilt: boolean;
  particleScale: number;
  maxDpr: number;
  minFrameMs: number;
}

const SERVER_SNAPSHOT: CinemaPerformanceProfile = {
  reducedMotion: false,
  isMobile: false,
  isHidden: false,
  canHoverTilt: false,
  particleScale: 1,
  maxDpr: 1,
  minFrameMs: 0,
};

let currentSnapshot: CinemaPerformanceProfile = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();
let cleanupListeners: (() => void) | null = null;

function computeSnapshot(): CinemaPerformanceProfile {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  const canHoverFine = window.matchMedia(
    "(hover: hover) and (pointer: fine)"
  ).matches;
  const isHidden = document.visibilityState === "hidden";
  const cores = navigator.hardwareConcurrency ?? 8;
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  const lowPowerCores = cores <= 4;
  // Mid-range / 8 GB RAM laptops (e.g. Intel i5 H-series with integrated graphics)
  const constrainedMemory =
    typeof deviceMemory === "number" && deviceMemory <= 8;

  let particleScale = 1;
  let maxDpr = 1.25;
  let minFrameMs = 16;

  if (reducedMotion) {
    particleScale = 0;
    maxDpr = 1;
    minFrameMs = 0;
  } else if (isMobile) {
    particleScale = 0.42;
    maxDpr = 1;
    minFrameMs = 32;
  } else if (lowPowerCores) {
    particleScale = 0.68;
    maxDpr = 1;
    minFrameMs = 28;
  } else if (constrainedMemory) {
    particleScale = 0.78;
    maxDpr = 1;
    minFrameMs = 22;
  }

  return {
    reducedMotion,
    isMobile,
    isHidden,
    canHoverTilt: !reducedMotion && !isMobile && canHoverFine,
    particleScale,
    maxDpr,
    minFrameMs,
  };
}

function snapshotsEqual(
  a: CinemaPerformanceProfile,
  b: CinemaPerformanceProfile
): boolean {
  return (
    a.reducedMotion === b.reducedMotion &&
    a.isMobile === b.isMobile &&
    a.isHidden === b.isHidden &&
    a.canHoverTilt === b.canHoverTilt &&
    a.particleScale === b.particleScale &&
    a.maxDpr === b.maxDpr &&
    a.minFrameMs === b.minFrameMs
  );
}

function refreshSnapshot() {
  const next = computeSnapshot();
  if (!snapshotsEqual(currentSnapshot, next)) {
    currentSnapshot = next;
    for (const listener of listeners) {
      listener();
    }
  }
}

function ensureSharedListeners() {
  if (cleanupListeners || typeof window === "undefined") {
    return;
  }

  currentSnapshot = computeSnapshot();

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobileQuery = window.matchMedia("(max-width: 767px)");
  const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

  motionQuery.addEventListener("change", refreshSnapshot);
  mobileQuery.addEventListener("change", refreshSnapshot);
  hoverQuery.addEventListener("change", refreshSnapshot);
  document.addEventListener("visibilitychange", refreshSnapshot);

  cleanupListeners = () => {
    motionQuery.removeEventListener("change", refreshSnapshot);
    mobileQuery.removeEventListener("change", refreshSnapshot);
    hoverQuery.removeEventListener("change", refreshSnapshot);
    document.removeEventListener("visibilitychange", refreshSnapshot);
    cleanupListeners = null;
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  ensureSharedListeners();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && cleanupListeners) {
      cleanupListeners();
    }
  };
}

function getSnapshot(): CinemaPerformanceProfile {
  if (typeof window !== "undefined" && listeners.size === 0 && currentSnapshot === SERVER_SNAPSHOT) {
    currentSnapshot = computeSnapshot();
  }
  return currentSnapshot;
}

function getServerSnapshot(): CinemaPerformanceProfile {
  return SERVER_SNAPSHOT;
}

/**
 * Shared singleton adaptive performance & accessibility profile for cinematic animations.
 * Registers a single shared set of media/visibility listeners across the whole app,
 * keeps CPU/GPU usage smooth on Intel i5 H-series laptops and mobile devices,
 * pauses canvas loops when hidden, and honors prefers-reduced-motion.
 */
export function useCinemaPerformance(): CinemaPerformanceProfile {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
