"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Check,
  CloudSnow,
  Edit3,
  Eye,
  Gift,
  Heart,
  Lightbulb,
  Loader2,
  Move,
  Palette,
  Plus,
  RefreshCw,
  Snowflake,
  Sparkles,
  Star,
  Trash2,
  TreePine,
  Users,
  X,
} from "lucide-react";
import type {
  VirtualTreeConfigRow,
  VirtualTreeDecorationRow,
  VirtualTreeDecorationShape,
  VirtualTreeDecorationType,
  VirtualTreeTheme,
} from "@/types/database";
import type { SafeOwnerSpace } from "@/types/domain";
import { safeApiRequest } from "@/lib/client-api";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";
import {
  DEFAULT_STAR_GREETING,
  VIRTUAL_DECORATION_TYPES,
  VIRTUAL_TREE_THEMES,
  getDecorationColorMeta,
  getThemeMeta,
  pickDefaultDecorationPosition,
} from "@/lib/virtual-tree";

function getDefaultDecorationLook(decType: VirtualTreeDecorationType): {
  shape: VirtualTreeDecorationShape;
  color: "crimson" | "gold" | "emerald" | "candy";
} {
  switch (decType) {
    case "bell":
      return { shape: "bell", color: "gold" };
    case "star":
      return { shape: "star", color: "gold" };
    case "ribbon":
      return { shape: "ribbon", color: "candy" };
    case "gift_box":
      return { shape: "gift", color: "emerald" };
    default:
      return { shape: "bauble", color: "crimson" };
  }
}

function DecorationGlyph({
  shape,
  className,
}: {
  shape: VirtualTreeDecorationShape;
  className?: string;
}) {
  switch (shape) {
    case "star":
      return <Star className={className} fill="currentColor" aria-hidden="true" />;
    case "bell":
      return <Bell className={className} fill="currentColor" aria-hidden="true" />;
    case "heart":
      return <Heart className={className} fill="currentColor" aria-hidden="true" />;
    case "snowflake":
      return <Snowflake className={className} aria-hidden="true" />;
    case "gift":
      return <Gift className={className} aria-hidden="true" />;
    case "ribbon":
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return (
        <span
          className={`inline-block rounded-full bg-current ${className ?? "h-3.5 w-3.5"}`}
          aria-hidden="true"
        />
      );
  }
}

const STRING_LIGHT_BULBS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 46, y: 24 },
  { x: 54, y: 25 },
  { x: 40, y: 36 },
  { x: 50, y: 38 },
  { x: 60, y: 37 },
  { x: 32, y: 50 },
  { x: 44, y: 52 },
  { x: 56, y: 51 },
  { x: 68, y: 52 },
  { x: 26, y: 65 },
  { x: 39, y: 67 },
  { x: 51, y: 66 },
  { x: 63, y: 67 },
  { x: 74, y: 65 },
  { x: 22, y: 78 },
  { x: 36, y: 79 },
  { x: 50, y: 80 },
  { x: 64, y: 79 },
  { x: 78, y: 78 },
];

const SNOWFLAKE_SPOTS = [
  { left: "8%", delay: "0s" },
  { left: "21%", delay: "1.3s" },
  { left: "37%", delay: "0.6s" },
  { left: "54%", delay: "2.1s" },
  { left: "71%", delay: "0.9s" },
  { left: "86%", delay: "1.7s" },
] as const;

export function VirtualChristmasTreeWorkspace({
  space,
  role,
  currentUserId,
  ownerName,
  partnerName,
  config,
  decorations,
  migrationPending,
  apiBasePath,
  onConfigChange,
  onDecorationsChange,
}: {
  space: SafeOwnerSpace;
  role: "owner" | "partner";
  currentUserId: string;
  currentUserName: string;
  ownerName: string;
  partnerName: string | null;
  config: VirtualTreeConfigRow | null;
  decorations: VirtualTreeDecorationRow[];
  migrationPending?: boolean;
  apiBasePath?: string;
  onConfigChange: (next: VirtualTreeConfigRow) => void;
  onDecorationsChange: (next: VirtualTreeDecorationRow[]) => void;
}) {
  const treeApiBase = apiBasePath ?? `/api/spaces/${space.id}/virtual-tree`;
  const [createdInSessionIds, setCreatedInSessionIds] = useState<string[]>([]);
  const isOwnDecoration = (dec: VirtualTreeDecorationRow) =>
    apiBasePath
      ? dec.author_user_id !== "owner" && createdInSessionIds.includes(dec.id)
      : dec.author_user_id === currentUserId;
  const perf = useCinemaPerformance();
  const stageTiltRef = useRef<HTMLDivElement | null>(null);
  const effectiveTheme: VirtualTreeTheme = config?.theme ?? "classic_christmas";
  const lightsOn = config?.lights_on ?? true;
  const snowfallOn = config?.snowfall_on ?? true;
  const starGreeting = config?.star_greeting ?? DEFAULT_STAR_GREETING;
  const themeMeta = getThemeMeta(effectiveTheme);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [starOpen, setStarOpen] = useState(false);
  const [starDraft, setStarDraft] = useState(starGreeting);
  const [editingStar, setEditingStar] = useState(false);
  const [previewCleanMode, setPreviewCleanMode] = useState(false);
  const [placingOnClick, setPlacingOnClick] = useState(false);
  const [movingDecorationId, setMovingDecorationId] = useState<string | null>(
    null
  );

  // Add decoration form state
  const [decType, setDecType] =
    useState<VirtualTreeDecorationType>("ornament");
  const [message, setMessage] = useState("");
  const [posX, setPosX] = useState<number>(50);
  const [posY, setPosY] = useState<number>(48);

  // Edit own decoration state
  const [editingDec, setEditingDec] =
    useState<VirtualTreeDecorationRow | null>(null);
  const [editMsg, setEditMsg] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [updatingConfig, setUpdatingConfig] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDecoration = useMemo(
    () => decorations.find((d) => d.id === selectedId) ?? null,
    [decorations, selectedId]
  );

  const bothParticipated = useMemo(() => {
    const authors = new Set(
      decorations.map((d) => d.author_user_id).filter(Boolean)
    );
    return authors.size >= 2;
  }, [decorations]);

  const treeComplete = decorations.length >= 6 || bothParticipated;

  const onConfigChangeRef = useRef(onConfigChange);
  const onDecorationsChangeRef = useRef(onDecorationsChange);
  const refreshingRef = useRef(false);

  useEffect(() => {
    onConfigChangeRef.current = onConfigChange;
  }, [onConfigChange]);

  useEffect(() => {
    onDecorationsChangeRef.current = onDecorationsChange;
  }, [onDecorationsChange]);

  // Keep star greeting draft synced with shared saved config when not actively editing
  useEffect(() => {
    if (!editingStar) {
      setStarDraft(starGreeting);
    }
  }, [starGreeting, editingStar]);

  const reloadTree = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await safeApiRequest<{
        config?: VirtualTreeConfigRow | null;
        decorations?: VirtualTreeDecorationRow[];
      }>(treeApiBase, { cache: "no-store" });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Unable to refresh Our Virtual Christmas Tree.");
        return;
      }
      if (res.data.config) onConfigChangeRef.current(res.data.config);
      if (res.data.decorations) onDecorationsChangeRef.current(res.data.decorations);
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [treeApiBase]);

  // Automatically sync the shared saved theme & decorations on mount and tab focus
  useEffect(() => {
    void reloadTree();
    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void reloadTree();
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [reloadTree]);

  const patchTreeConfig = async (
    patch: Partial<{
      theme: VirtualTreeTheme;
      lights_on: boolean;
      snowfall_on: boolean;
      star_greeting: string;
    }>
  ) => {
    if (updatingConfig) return;
    setUpdatingConfig(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const res = await safeApiRequest<{ config?: VirtualTreeConfigRow }>(
      treeApiBase,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: config?.version ?? 1,
          ...patch,
        }),
      }
    );
    setUpdatingConfig(false);

    if (res.status === 409) {
      setErrorMsg(
        res.error ?? "Your friend updated the tree settings. Syncing latest!"
      );
      await reloadTree();
      return;
    }
    if (!res.ok || !res.data?.config) {
      setErrorMsg(res.error ?? "Could not update tree settings.");
      return;
    }
    onConfigChange(res.data.config);
    setEditingStar(false);
    setStatusMsg("Tree appearance updated for both friends!");
  };

  const handleTreeCanvasClick = async (
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const clampedX = Math.max(10, Math.min(90, Math.round(rawX * 10) / 10));
    const clampedY = Math.max(12, Math.min(93, Math.round(rawY * 10) / 10));

    // If moving an existing decoration owned by currentUserId
    if (movingDecorationId) {
      const target = decorations.find((d) => d.id === movingDecorationId);
      setMovingDecorationId(null);
      if (!target || !isOwnDecoration(target)) return;

      const res = await safeApiRequest<{
        decoration?: VirtualTreeDecorationRow;
      }>(`${treeApiBase}/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: target.version,
          pos_x: clampedX,
          pos_y: clampedY,
        }),
      });
      if (res.status === 409) {
        setErrorMsg("Decoration updated concurrently. Refreshing latest.");
        await reloadTree();
        return;
      }
      if (!res.ok || !res.data?.decoration) {
        setErrorMsg(res.error ?? "Unable to move decoration.");
        return;
      }
      onDecorationsChange(
        decorations.map((d) =>
          d.id === target.id ? res.data!.decoration! : d
        )
      );
      setSelectedId(target.id);
      setStatusMsg("Moved decoration on the shared tree!");
      return;
    }

    if (placingOnClick) {
      setPosX(clampedX);
      setPosY(clampedY);
      setPlacingOnClick(false);
      setStatusMsg(`Tree spot selected (${Math.round(clampedX)}%, ${Math.round(clampedY)}%). Add your message and click Hang on Tree!`);
    }
  };

  const handleAddDecoration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const defaultLook = getDefaultDecorationLook(decType);
    const res = await safeApiRequest<{
      decoration?: VirtualTreeDecorationRow;
    }>(treeApiBase, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decoration_type: decType,
        shape: defaultLook.shape,
        color: defaultLook.color,
        message,
        pos_x: posX,
        pos_y: posY,
      }),
    });

    setSubmitting(false);
    if (!res.ok || !res.data?.decoration) {
      setErrorMsg(res.error ?? "Unable to add decoration to the tree.");
      return;
    }

    const nextList = [...decorations, res.data.decoration];
    if (apiBasePath) {
      const newId = res.data.decoration.id;
      setCreatedInSessionIds((prev) =>
        prev.includes(newId) ? prev : [...prev, newId]
      );
    }
    onDecorationsChange(nextList);
    setSelectedId(res.data.decoration.id);
    setMessage("");
    const nextDefault = pickDefaultDecorationPosition(decType, nextList.length);
    setPosX(nextDefault.pos_x);
    setPosY(nextDefault.pos_y);
    setStatusMsg("Decoration hung on Our Virtual Christmas Tree!");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDec || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    const res = await safeApiRequest<{ decoration?: VirtualTreeDecorationRow }>(
      `${treeApiBase}/${editingDec.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: editingDec.version,
          message: editMsg,
        }),
      }
    );
    setSubmitting(false);

    if (res.status === 409) {
      setErrorMsg(res.error ?? "Conflict detected. Syncing latest tree state.");
      setEditingDec(null);
      await reloadTree();
      return;
    }
    if (!res.ok || !res.data?.decoration) {
      setErrorMsg(res.error ?? "Unable to update your decoration.");
      return;
    }
    onDecorationsChange(
      decorations.map((d) =>
        d.id === editingDec.id ? res.data!.decoration! : d
      )
    );
    setSelectedId(res.data.decoration.id);
    setEditingDec(null);
    setStatusMsg("Updated your decoration on the shared tree!");
  };

  const handleDeleteDecoration = async (dec: VirtualTreeDecorationRow) => {
    if (!isOwnDecoration(dec)) return;
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `${treeApiBase}/${dec.id}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to remove decoration.");
      return;
    }
    onDecorationsChange(decorations.filter((d) => d.id !== dec.id));
    if (selectedId === dec.id) setSelectedId(null);
    setStatusMsg("Removed decoration from the tree.");
  };

  const giftBoxDecorations = decorations.filter(
    (d) => d.decoration_type === "gift_box"
  );

  return (
    <div className="space-y-6">
      {migrationPending ? (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-500/15 p-4 text-xs text-amber-100">
          Our Virtual Christmas Tree requires database migration 0008 on `dear-2027-test`.
        </div>
      ) : null}

      {/* Header & Shared Controls */}
      <div
        className="rounded-[28px] border px-5 pb-6 pt-8 sm:px-7 space-y-4 shadow-[0_18px_38px_-20px_rgba(4,16,10,0.72),inset_0_1px_0_rgba(255,236,200,0.22)] transition-colors duration-300"
        style={{
          background: `linear-gradient(165deg, ${themeMeta.panelFrom} 0%, ${themeMeta.panelTo} 100%)`,
          borderColor: themeMeta.borderHex,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <TreePine
              className="h-6 w-6"
              style={{ color: themeMeta.accentHex }}
            />
            <div>
              <h3 className="font-display text-2xl italic text-white">
                Our Virtual Christmas Tree 🎄
              </h3>
              <p className="text-xs text-[#dbeafe]/85">
                {role === "owner" ? "Host" : "Friend"} · Decorating together:{" "}
                <strong style={{ color: themeMeta.accentHex }}>{ownerName}</strong> &amp;{" "}
                <strong style={{ color: themeMeta.accentHex }}>
                  {partnerName ?? "Waiting for your invited friend"}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => patchTreeConfig({ lights_on: !lightsOn })}
              disabled={updatingConfig}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                lightsOn
                  ? "border-amber-300 bg-amber-400/20 text-amber-100"
                  : "border-white/20 bg-white/[0.07] text-slate-300"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Lights: {lightsOn ? "ON" : "OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => patchTreeConfig({ snowfall_on: !snowfallOn })}
              disabled={updatingConfig}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                snowfallOn
                  ? "border-sky-300 bg-sky-400/20 text-sky-100"
                  : "border-white/20 bg-white/[0.07] text-slate-300"
              }`}
            >
              <CloudSnow className="h-3.5 w-3.5" />
              <span>Snowfall: {snowfallOn ? "ON" : "OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewCleanMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                previewCleanMode
                  ? "border-[#f5d594] bg-[#f5d594]/25 text-[#fde8bd]"
                  : "border-white/20 bg-white/[0.07] text-slate-200 hover:bg-white/10"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{previewCleanMode ? "Exit Preview" : "Preview Tree"}</span>
            </button>

            <button
              type="button"
              onClick={reloadTree}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.07] px-3.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/10"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Sync</span>
            </button>
          </div>
        </div>

        {/* 5 Theme Pills */}
        <div className="space-y-1.5">
          <p
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: themeMeta.accentHex }}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Tree Theme</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {VIRTUAL_TREE_THEMES.map((t) => {
              const active = effectiveTheme === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  disabled={updatingConfig}
                  onClick={() => patchTreeConfig({ theme: t.key })}
                  style={
                    active
                      ? {
                          borderColor: themeMeta.accentHex,
                          backgroundColor: `${themeMeta.accentHex}38`,
                        }
                      : undefined
                  }
                  className={`rounded-full border px-3.5 py-1 text-xs transition ${
                    active
                      ? "font-semibold text-white"
                      : "border-white/15 bg-white/[0.07] text-slate-200 hover:bg-white/10"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {treeComplete ? (
          <div className="rounded-2xl border border-[#bae6fd]/45 bg-gradient-to-r from-[#0d2244]/80 via-[#0f3842]/80 to-[#0d2244]/80 px-4 py-2.5 text-xs font-semibold text-[#eef6ff]">
            🎉 Tree Celebration!{" "}
            {bothParticipated
              ? `${ownerName} and ${partnerName ?? "Friend"} decorated this shared Christmas tree together (${decorations.length} decorations)!`
              : `${decorations.length} glowing decorations hung on Our Virtual Christmas Tree!`}
          </div>
        ) : null}

        {errorMsg ? (
          <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
            {errorMsg}
          </p>
        ) : null}
        {statusMsg ? (
          <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-100">
            {statusMsg}
          </p>
        ) : null}
      </div>

      {/* Main Split: Interactive Evergreen Tree Canvas + Decorator Controls */}
      <div
        className={`grid gap-6 ${previewCleanMode ? "lg:grid-cols-1" : "lg:grid-cols-12"}`}
      >
        {/* Interactive Tree Stage */}
        <div
          style={{
            background: `linear-gradient(180deg, ${themeMeta.stageFrom} 0%, ${themeMeta.stageVia} 50%, ${themeMeta.stageTo} 100%)`,
            borderColor: themeMeta.borderHex,
          }}
          className={`${previewCleanMode ? "mx-auto w-full max-w-2xl" : "lg:col-span-7"} rounded-3xl border relative overflow-hidden p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition-colors duration-300`}
        >
          {/* Subtle accessible snowfall */}
          {snowfallOn ? (
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              aria-hidden="true"
            >
              {SNOWFLAKE_SPOTS.map((s, idx) => (
                <Snowflake
                  key={idx}
                  className="animate-snowfall absolute top-0 h-3.5 w-3.5 text-white/35"
                  style={{ left: s.left, animationDelay: s.delay }}
                />
              ))}
            </div>
          ) : null}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`rounded-full border px-3 py-0.5 font-medium ${themeMeta.accentBadge}`}>
              {themeMeta.label} · {decorations.length} decoration
              {decorations.length === 1 ? "" : "s"}
            </span>
            {placingOnClick ? (
              <span className="rounded-full bg-amber-400 px-3 py-0.5 font-semibold text-slate-950">
                Tap anywhere on the tree to choose placement!
              </span>
            ) : movingDecorationId ? (
              <span className="rounded-full bg-emerald-400 px-3 py-0.5 font-semibold text-slate-950">
                Tap a new spot on the tree to move your decoration!
              </span>
            ) : (
              <span className="text-[11px] text-[#dbeafe]/75">
                Tap the top star, ornaments, or gift boxes to read notes
              </span>
            )}
          </div>

          {/* Interactive 4:5 3D-Inspired SVG Tree + Positioned Decoration Layer */}
          <div
            ref={stageTiltRef}
            onPointerMove={(e) => {
              if (
                !perf.canHoverTilt ||
                placingOnClick ||
                movingDecorationId ||
                !stageTiltRef.current
              ) {
                return;
              }
              const rect = stageTiltRef.current.getBoundingClientRect();
              const px = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
              const py = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
              stageTiltRef.current.style.transform = `perspective(1200px) rotateX(${(-py * 3.5).toFixed(2)}deg) rotateY(${(px * 4.5).toFixed(2)}deg)`;
            }}
            onPointerLeave={() => {
              if (stageTiltRef.current) {
                stageTiltRef.current.style.transform = "";
              }
            }}
            onClick={handleTreeCanvasClick}
            className={`relative mx-auto aspect-[4/5] w-full max-w-[460px] select-none overflow-hidden rounded-2xl border border-sky-100/20 bg-[#071022]/16 shadow-[0_18px_42px_rgba(0,0,0,0.36),inset_0_1px_0_rgba(255,255,255,0.12)] transition-transform duration-300 ease-out ${
              placingOnClick || movingDecorationId ? "cursor-crosshair" : ""
            }`}
          >
            {/* Warm Radial Glow Behind Tree (follows selected theme) */}
            {lightsOn ? (
              <div
                style={{
                  background: `radial-gradient(circle, ${themeMeta.glowRgba} 0%, transparent 72%)`,
                }}
                className="pointer-events-none absolute inset-4 rounded-full"
                aria-hidden="true"
              />
            ) : null}

            {/* Crisp Multi-Tier 3D-Shaded Evergreen SVG */}
            <svg
              viewBox="0 0 400 500"
              className="pointer-events-none h-full w-full drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]"
              role="img"
              aria-label="Our Virtual Christmas Tree"
            >
              <defs>
                <radialGradient id="treeMoonGlow" cx="50%" cy="18%" r="46%">
                  <stop offset="0%" stopColor="rgba(254, 240, 199, 0.28)" />
                  <stop offset="100%" stopColor="rgba(254, 240, 199, 0)" />
                </radialGradient>
                <radialGradient id="snowGroundReflect" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(255, 250, 242, 0.96)" />
                  <stop offset="72%" stopColor="rgba(235, 224, 212, 0.85)" />
                  <stop offset="100%" stopColor="rgba(200, 188, 178, 0.55)" />
                </radialGradient>
              </defs>

              <circle cx="200" cy="110" r="145" fill="url(#treeMoonGlow)" />
              {/* Distant snow ridge horizon inside stage */}
              <path
                d="M0 440 Q100 412 200 434 Q300 412 400 438 L400 500 L0 500 Z"
                fill="rgba(255,250,244,0.12)"
              />

              {/* Snowy ground ellipse with soft reflection */}
              <ellipse
                cx="200"
                cy="468"
                rx="168"
                ry="24"
                fill="url(#snowGroundReflect)"
              />
              {/* Ground drop shadow beneath tree */}
              <ellipse
                cx="200"
                cy="462"
                rx="118"
                ry="12"
                fill="rgba(6, 18, 12, 0.32)"
              />
              {/* Trunk */}
              <rect
                x="178"
                y="410"
                width="44"
                height="56"
                rx="6"
                fill={themeMeta.trunkHex}
              />
              {/* Bottom Tier */}
              <path
                d="M200 220 L58 416 Q200 434 342 416 Z"
                fill={themeMeta.treeDeep}
              />
              <path
                d="M200 220 L200 426 Q272 426 342 416 Z"
                fill="rgba(0,0,0,0.16)"
              />
              {/* Middle-Lower Tier */}
              <path
                d="M200 155 L82 342 Q200 358 318 342 Z"
                fill={themeMeta.treeSecondary}
              />
              <path
                d="M200 155 L200 351 Q260 351 318 342 Z"
                fill="rgba(0,0,0,0.14)"
              />
              {/* Middle-Upper Tier */}
              <path
                d="M200 96 L108 260 Q200 274 292 260 Z"
                fill={themeMeta.treePrimary}
              />
              <path
                d="M200 96 L200 267 Q246 267 292 260 Z"
                fill="rgba(0,0,0,0.12)"
              />
              {/* Top Tier */}
              <path
                d="M200 44 L138 175 Q200 186 262 175 Z"
                fill={themeMeta.treePrimary}
              />
              <path
                d="M200 44 L200 180 Q232 180 262 175 Z"
                fill="rgba(0,0,0,0.1)"
              />

              {/* Garland Curves */}
              <path
                d="M150 148 Q200 176 250 148"
                fill="none"
                stroke={themeMeta.garlandColor}
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M122 232 Q200 268 278 232"
                fill="none"
                stroke={themeMeta.garlandColor}
                strokeWidth="4.5"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M94 322 Q200 364 306 322"
                fill="none"
                stroke={themeMeta.garlandColor}
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M74 398 Q200 432 326 398"
                fill="none"
                stroke={themeMeta.garlandColor}
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.85"
              />

              {/* Twinkling String Light Bulbs */}
              {STRING_LIGHT_BULBS.map((bulb, idx) => {
                const bulbColor =
                  themeMeta.lightColors[idx % themeMeta.lightColors.length];
                const cx = (bulb.x / 100) * 400;
                const cy = (bulb.y / 100) * 500;
                return (
                  <g key={idx}>
                    {lightsOn ? (
                      <circle
                        cx={cx}
                        cy={cy}
                        r="12"
                        fill={bulbColor}
                        opacity="0.28"
                      />
                    ) : null}
                    <circle
                      cx={cx}
                      cy={cy}
                      r="4.8"
                      fill={lightsOn ? bulbColor : "#475569"}
                      className={
                        lightsOn ? "motion-safe:animate-pulse" : undefined
                      }
                    />
                  </g>
                );
              })}

              {/* Decorative Static Gift Anchors at Base (follow selected theme) */}
              <rect
                x="110"
                y="428"
                width="34"
                height="28"
                rx="4"
                fill={themeMeta.giftLeftHex}
              />
              <rect x="124" y="428" width="6" height="28" fill={themeMeta.garlandColor} />
              <rect
                x="256"
                y="426"
                width="38"
                height="30"
                rx="4"
                fill={themeMeta.giftRightHex}
              />
              <rect x="272" y="426" width="6" height="30" fill={themeMeta.garlandColor} />
            </svg>

            {/* Interactive Top Star Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setStarOpen((prev) => !prev);
                setSelectedId(null);
              }}
              aria-label="Open Christmas Top Star Greeting"
              style={{
                left: "50%",
                top: "7.5%",
                ...(lightsOn
                  ? {
                      backgroundColor: themeMeta.glowRgba,
                      boxShadow: `0 0 32px ${themeMeta.starColor}`,
                    }
                  : {}),
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-2.5 transition duration-300 hover:scale-115 focus:outline-none focus:ring-2 focus:ring-[#f5d594] ${
                lightsOn ? "" : "bg-white/[0.07]"
              }`}
            >
              <Star
                className="h-6 w-6 sm:h-7 sm:w-7"
                style={{
                  color: themeMeta.starColor,
                  filter: lightsOn
                    ? `drop-shadow(0 2px 10px ${themeMeta.starColor})`
                    : undefined,
                }}
                fill="currentColor"
              />
            </button>

            {/* Positioned 3D-Glossed Shared Decorations */}
            {decorations.map((dec) => {
              const colorMeta = getDecorationColorMeta(dec.color);
              const isSelected = selectedId === dec.id;
              return (
                <button
                  key={dec.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (placingOnClick || movingDecorationId) return;
                    setSelectedId(dec.id);
                    setStarOpen(false);
                  }}
                  style={{
                    left: `${dec.pos_x}%`,
                    top: `${dec.pos_y}%`,
                    background: `radial-gradient(circle at 30% 26%, rgba(255,255,255,0.48) 0%, ${colorMeta.hex} 46%, rgba(0,0,0,0.28) 100%)`,
                    borderColor: isSelected ? "#ffffff" : colorMeta.ring,
                  }}
                  aria-label={`${dec.author_name}'s ${dec.decoration_type}: ${dec.message.slice(0, 30)}`}
                  className={`cinema-ornament-sway group absolute -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-2 text-white shadow-[0_8px_18px_rgba(0,0,0,0.52),inset_0_2px_4px_rgba(255,255,255,0.35)] transition hover:scale-115 ${
                    isSelected
                      ? "z-20 scale-125 ring-4 ring-[#f5d594]/85"
                      : "z-10"
                  }`}
                >
                  {/* Golden Ornament Cap */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1.5 h-1.5 w-2.5 rounded-t-sm bg-[#f5d594]"
                  />
                  <DecorationGlyph
                    shape={dec.shape}
                    className="h-4 w-4 sm:h-5 sm:w-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]"
                  />
                  {dec.author_initials ? (
                    <span className="absolute -bottom-1.5 -right-1 rounded-full border border-[#e6bc73]/60 bg-black/90 px-1 text-[9px] font-bold text-[#fde8bd]">
                      {dec.author_initials}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {/* Visual Placement Crosshair Marker when placing */}
            {!previewCleanMode ? (
              <div
                style={{ left: `${posX}%`, top: `${posY}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border-2 border-dashed border-[#fde68a] bg-amber-300/20"
                title="Next decoration placement preview"
              />
            ) : null}
          </div>

          {/* Interactive Star Greeting Card */}
          {starOpen ? (
            <div className="mt-4 rounded-2xl border border-[#f5d594]/55 bg-[#071022]/32 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#f5d594]">
                  ⭐ Christmas Top Star Greeting
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStarDraft(starGreeting);
                      setEditingStar((prev) => !prev);
                    }}
                    className="text-[#f5d58a] hover:underline"
                  >
                    {editingStar ? "Cancel" : "Edit Greeting"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStarOpen(false)}
                    aria-label="Close star greeting"
                    className="text-slate-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {editingStar ? (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={starDraft}
                    onChange={(e) => setStarDraft(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-[#071022]/36 p-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={updatingConfig}
                    onClick={() =>
                      patchTreeConfig({ star_greeting: starDraft.trim() })
                    }
                    className="christmas-gold-cta rounded-full px-4 py-1 text-xs font-semibold"
                  >
                    Save Star Greeting
                  </button>
                </div>
              ) : (
                <p className="text-sm italic text-[#fdf6ea]">
                  &ldquo;{starGreeting}&rdquo;
                </p>
              )}
            </div>
          ) : null}

          {/* Selected Ornament / Gift Box Note Reveal */}
          {selectedDecoration ? (
            <div className="mt-4 rounded-2xl border border-[#f5d594]/50 bg-[#071022]/36 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f5d594]">
                    {selectedDecoration.decoration_type.replace("_", " ")} ·{" "}
                    {selectedDecoration.shape}
                  </span>
                  <p className="mt-1.5 text-sm text-white">
                    {selectedDecoration.message}
                  </p>
                  <p className="mt-1 text-[11px] text-[#dbeafe]/75">
                    Added by{" "}
                    <strong className="text-[#fde8bd]">
                      {selectedDecoration.author_name}
                    </strong>{" "}
                    ·{" "}
                    {new Date(selectedDecoration.created_at).toLocaleString(
                      "en-IN",
                      { dateStyle: "medium", timeStyle: "short" }
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {isOwnDecoration(selectedDecoration) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMovingDecorationId(selectedDecoration.id);
                          setPlacingOnClick(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-white/10"
                      >
                        <Move className="h-3 w-3" />
                        <span>Move</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDec(selectedDecoration);
                          setEditMsg(selectedDecoration.message);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-[11px] text-white hover:bg-white/10"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteDecoration(selectedDecoration)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Close decoration details"
                    className="rounded-full p-1 text-slate-300 hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {selectedDecoration.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedDecoration.photo_url}
                  alt="Shared Christmas decoration memory"
                  className="mt-2 max-h-52 w-full rounded-xl object-cover"
                />
              ) : null}

              {editingDec?.id === selectedDecoration.id ? (
                <form
                  onSubmit={handleSaveEdit}
                  className="mt-3 space-y-2.5 border-t border-white/15 pt-3"
                >
                  <p className="font-semibold text-[#f5d594]">
                    Edit Your Decoration
                  </p>
                  <textarea
                    required
                    rows={2}
                    maxLength={400}
                    value={editMsg}
                    onChange={(e) => setEditMsg(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-[#071022]/36 p-2 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="christmas-gold-cta inline-flex items-center gap-1 rounded-full px-4 py-1 text-xs font-semibold"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save Changes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDec(null)}
                      className="rounded-full border border-white/20 px-4 py-1 text-xs text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Decorator Studio Form */}
        {!previewCleanMode ? (
          <form
            onSubmit={handleAddDecoration}
            style={{
              background: `linear-gradient(155deg, ${themeMeta.panelFrom} 0%, ${themeMeta.panelTo} 100%)`,
              borderColor: themeMeta.borderHex,
            }}
            className="lg:col-span-5 rounded-[28px] border p-5 sm:p-6 space-y-4 self-start shadow-[0_18px_38px_-20px_rgba(4,16,10,0.72),inset_0_1px_0_rgba(255,236,200,0.22)] transition-colors duration-300"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-[#f5d594]" />
                <h4 className="font-display text-xl italic text-white">
                  Decorate Together
                </h4>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-[#fde8bd]">
                <Users className="h-3 w-3" />
                <span>2-Friend Tree</span>
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#f5d594]">
                Decoration Type
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {VIRTUAL_DECORATION_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => {
                      setDecType(t.value);
                      const def = pickDefaultDecorationPosition(
                        t.value,
                        decorations.length
                      );
                      setPosX(def.pos_x);
                      setPosY(def.pos_y);
                    }}
                    className={`rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                      decType === t.value
                        ? "border-[#f5d594] bg-[#f5d594]/20 font-semibold text-white"
                        : "border-white/15 bg-white/[0.07] text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    {t.emoji} {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="vtree-msg"
                className="block text-xs font-medium text-[#f5d594]"
              >
                Personal Message or Memory (1–400 chars)
              </label>
              <textarea
                id="vtree-msg"
                required
                minLength={1}
                maxLength={400}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a warm Christmas note to hang on this branch..."
                className="mt-1 w-full rounded-xl border border-white/20 bg-[#071022]/28 p-3 text-xs text-white placeholder:text-slate-400"
              />
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#fde8bd]">
                <span>
                  Position ({Math.round(posX)}%, {Math.round(posY)}%)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMovingDecorationId(null);
                    setPlacingOnClick((prev) => !prev);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                    placingOnClick
                      ? "border-amber-300 bg-amber-400 text-slate-950"
                      : "border-white/25 text-white hover:bg-white/10"
                  }`}
                >
                  {placingOnClick ? "Click Tree Now..." : "Pick Spot on Tree"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-300">
                <label className="block">
                  Horizontal ({Math.round(posX)}%)
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={posX}
                    onChange={(e) => setPosX(Number(e.target.value))}
                    className="mt-0.5 w-full"
                  />
                </label>
                <label className="block">
                  Height ({Math.round(posY)}%)
                  <input
                    type="range"
                    min={12}
                    max={93}
                    value={posY}
                    onChange={(e) => setPosY(Number(e.target.value))}
                    className="mt-0.5 w-full"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="christmas-gold-cta inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>
                {submitting ? "Hanging on Tree..." : "Hang Decoration on Tree"}
              </span>
            </button>
          </form>
        ) : null}
      </div>

      {/* Gift Boxes Under Tree Shortcut Notes */}
      {giftBoxDecorations.length > 0 ? (
        <div className="poly-gift-vault p-5 sm:p-6 space-y-3">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#f5d594]">
            <Gift className="h-4 w-4" />
            <span>Gift Boxes Under Our Tree ({giftBoxDecorations.length})</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {giftBoxDecorations.map((gift) => (
              <button
                key={gift.id}
                type="button"
                onClick={() => {
                  setSelectedId(gift.id);
                  setStarOpen(false);
                }}
                className={`poly-snow-parchment p-3.5 text-left transition ${
                  selectedId === gift.id
                    ? "ring-2 ring-[#f5d594]"
                    : "hover:brightness-110"
                }`}
              >
                <p className="text-xs font-semibold text-[#fde8bd]">
                  🎁 Gift from {gift.author_name}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-100">
                  {gift.message}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* OUR CHRISTMAS MEMORIES GALLERY */}
      <div
        style={{
          background: `linear-gradient(155deg, ${themeMeta.panelFrom} 0%, ${themeMeta.panelTo} 100%)`,
          borderColor: themeMeta.borderHex,
        }}
        className="rounded-[24px] border p-5 sm:p-6 space-y-4 shadow-[0_18px_38px_-20px_rgba(4,16,10,0.72),inset_0_1px_0_rgba(255,236,200,0.22)] transition-colors duration-300"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-2xl italic text-white">
              Our Christmas Memories
            </h4>
            <p className="text-xs text-[#dbeafe]/80">
              Click any memory card below to highlight its ornament on the tree.
            </p>
          </div>
          <span className="rounded-full border border-[#e6bc73]/40 bg-[#f5d594]/10 px-3 py-1 text-xs font-medium text-[#f5d594]">
            {decorations.length} Memory Card
            {decorations.length === 1 ? "" : "s"}
          </span>
        </div>

        {decorations.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-white/[0.06] p-6 text-center text-xs text-slate-300">
            Your shared tree is ready for its first ornament! Hang a decoration above and it will appear here in Our Christmas Memories.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {decorations.map((dec) => {
              const cMeta = getDecorationColorMeta(dec.color);
              const active = selectedId === dec.id;
              return (
                <button
                  key={dec.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(dec.id);
                    setStarOpen(false);
                  }}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-[#f5d594] bg-[#f5d594]/15 shadow-[0_0_18px_rgba(245,213,148,0.22)]"
                      : "border-white/15 bg-white/[0.07] hover:border-[#f5d594]/50 hover:bg-[#071022]/32"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        style={{ backgroundColor: cMeta.hex }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/40 text-white"
                      >
                        <DecorationGlyph
                          shape={dec.shape}
                          className="h-3.5 w-3.5"
                        />
                      </span>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#fde8bd]">
                        {dec.decoration_type.replace("_", " ")}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-white">
                      {dec.message}
                    </p>

                    {dec.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={dec.photo_url}
                        alt="Christmas tree ornament memory"
                        className="h-32 w-full rounded-xl object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-[#dbeafe]/75">
                    <span>
                      Added by{" "}
                      <strong className="text-[#fde8bd]">
                        {dec.author_name}
                        {dec.author_initials ? ` (${dec.author_initials})` : ""}
                      </strong>
                    </span>
                    <span>
                      {new Date(dec.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
