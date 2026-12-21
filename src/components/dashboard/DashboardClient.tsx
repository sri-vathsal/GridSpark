"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  LogOut,
  Snowflake,
  Sparkles,
  TreePine,
  User,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { safeApiRequest } from "@/lib/client-api";
import { CHRISTMAS_FEATURES, NEW_YEAR_FEATURES } from "@/lib/editions";
import { ChristmasCardArtwork } from "@/components/editions/ChristmasCardArtwork";
import { NewYearCardArtwork } from "@/components/editions/NewYearCardArtwork";
import { ChristmasFantasyBackdrop } from "@/components/cinema/ChristmasFantasyBackdrop";
import { NewYearMidnightBackdrop } from "@/components/cinema/NewYearMidnightBackdrop";
import { useCinemaPerformance } from "@/hooks/useCinemaPerformance";
import type { Profile, SafeOwnerSpace, SeasonalEdition } from "@/types/domain";
import type { NotificationRow } from "@/types/database";

export function DashboardClient({
  initialProfile,
  initialNotifications,
  initialUnreadCount,
  initialHasMoreNotifications,
}: {
  initialProfile: Profile;
  initialSpaces: SafeOwnerSpace[];
  initialNotifications: NotificationRow[];
  initialUnreadCount: number;
  initialHasMoreNotifications: boolean;
}) {
  const router = useRouter();
  const perf = useCinemaPerformance();
  const [hoveredSide, setHoveredSide] = useState<"christmas" | "new-year" | null>(
    null
  );

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] =
    useState<NotificationRow[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [hasMoreNotifs, setHasMoreNotifs] = useState(
    initialHasMoreNotifications
  );
  const [notifError, setNotifError] = useState<string | null>(null);
  const [deletingNotifIds, setDeletingNotifIds] = useState<string[]>([]);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const deletingIdsRef = useRef<Set<string>>(new Set());
  const clearingAllRef = useRef(false);

  useEffect(() => {
    setNotifications(initialNotifications);
    setUnreadCount(initialUnreadCount);
    setHasMoreNotifs(initialHasMoreNotifications);
  }, [initialNotifications, initialUnreadCount, initialHasMoreNotifications]);

  const [editingProfile, setEditingProfile] = useState(false);
  const [pDisplayName, setPDisplayName] = useState(initialProfile.displayName);
  const [pUsername, setPUsername] = useState(initialProfile.username);
  const [pStudentTag, setPStudentTag] = useState(
    initialProfile.studentTag ?? ""
  );
  const [pPreferredEdition, setPPreferredEdition] = useState<SeasonalEdition>(
    initialProfile.preferredEdition
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Sync TopNav profile dropdown events (Notifications & Account Settings)
  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === "#notifications") {
        setEditingProfile(false);
        setShowNotifications(true);
      } else if (window.location.hash === "#account-settings") {
        setShowNotifications(false);
        setEditingProfile(true);
      }
    };

    syncFromHash();
    const onOpenNotifications = () => {
      setEditingProfile(false);
      setShowNotifications(true);
    };
    const onOpenSettings = () => {
      setShowNotifications(false);
      setEditingProfile(true);
    };

    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener(
      "dear2027:open-notifications",
      onOpenNotifications
    );
    window.addEventListener("dear2027:open-account-settings", onOpenSettings);
    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener(
        "dear2027:open-notifications",
        onOpenNotifications
      );
      window.removeEventListener(
        "dear2027:open-account-settings",
        onOpenSettings
      );
    };
  }, []);

  // Close overlays with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotifications(false);
        setEditingProfile(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileError(null);
    try {
      const result = await safeApiRequest<{ profile?: Profile }>(
        "/api/profile",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            display_name: pDisplayName.trim(),
            username: pUsername.trim().toLowerCase(),
            student_tag: pStudentTag.trim() || null,
            preferred_edition: pPreferredEdition,
          }),
        }
      );
      if (!result.ok || !result.data?.profile) {
        setProfileError(result.error ?? "Unable to save profile.");
        return;
      }
      setProfile(result.data.profile);
      setProfileMsg("Profile updated.");
      setEditingProfile(false);
      window.dispatchEvent(new Event("dear2027:notifications-updated"));
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkNotifRead = async (n: NotificationRow) => {
    const result = await safeApiRequest<{ notification?: NotificationRow }>(
      `/api/notifications/${n.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_read: !n.is_read }),
      }
    );
    if (!result.ok || !result.data?.notification) return;
    const updated = result.data.notification;
    setNotifications((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setUnreadCount((c) => (updated.is_read ? Math.max(0, c - 1) : c + 1));
    window.dispatchEvent(new Event("dear2027:notifications-updated"));
  };

  const handleMarkAllRead = async () => {
    const result = await safeApiRequest<unknown>("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mark_all_read: true }),
    });
    if (!result.ok) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    window.dispatchEvent(new Event("dear2027:notifications-updated"));
  };

  const handleDeleteNotif = async (n: NotificationRow) => {
    if (deletingIdsRef.current.has(n.id) || clearingAllRef.current) return;
    deletingIdsRef.current.add(n.id);
    setDeletingNotifIds((prev) => (prev.includes(n.id) ? prev : [...prev, n.id]));
    setNotifError(null);
    try {
      const result = await safeApiRequest<{ deleted?: boolean }>(
        `/api/notifications/${encodeURIComponent(n.id)}`,
        { method: "DELETE" }
      );
      if (!result.ok || !result.data?.deleted) {
        if (result.status === 404) {
          setNotifications((prev) => prev.filter((item) => item.id !== n.id));
          if (!n.is_read) {
            setUnreadCount((c) => Math.max(0, c - 1));
          }
          setNotifError(
            "This notification was already removed. Your list has been refreshed."
          );
          window.dispatchEvent(new Event("dear2027:notifications-updated"));
          router.refresh();
          return;
        }
        setNotifError(
          result.error ?? "Unable to delete notification. Please try again."
        );
        return;
      }
      setNotifications((prev) => prev.filter((item) => item.id !== n.id));
      if (!n.is_read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      window.dispatchEvent(new Event("dear2027:notifications-updated"));
      router.refresh();
    } finally {
      deletingIdsRef.current.delete(n.id);
      setDeletingNotifIds((prev) => prev.filter((id) => id !== n.id));
    }
  };

  const handleClearAllNotifs = async () => {
    if (clearingAllRef.current || notifications.length === 0) return;
    clearingAllRef.current = true;
    setClearingAll(true);
    setNotifError(null);
    try {
      const result = await safeApiRequest<{
        cleared?: boolean;
        deletedCount?: number;
        unreadCount?: number;
      }>("/api/notifications", { method: "DELETE" });
      if (!result.ok || !result.data?.cleared) {
        setNotifError(
          result.error ?? "Unable to clear notifications. Please try again."
        );
        return;
      }
      setNotifications([]);
      setUnreadCount(0);
      setHasMoreNotifs(false);
      setConfirmClearAll(false);
      window.dispatchEvent(new Event("dear2027:notifications-updated"));
      router.refresh();
    } finally {
      clearingAllRef.current = false;
      setClearingAll(false);
    }
  };

  const handleLoadMoreNotifs = async () => {
    if (notifications.length === 0) return;
    setNotifError(null);
    const result = await safeApiRequest<{
      notifications?: NotificationRow[];
      hasMore?: boolean;
    }>(`/api/notifications?limit=20&offset=${notifications.length}`, {
      cache: "no-store",
    });
    if (!result.ok || !Array.isArray(result.data?.notifications)) {
      setNotifError(result.error ?? "Unable to load older notifications.");
      return;
    }
    setNotifications((prev) => {
      const seen = new Set(prev.map((item) => item.id));
      const next = result.data!.notifications!.filter(
        (item) => !seen.has(item.id)
      );
      return [...prev, ...next];
    });
    setHasMoreNotifs(Boolean(result.data.hasMore));
  };

  const handleSignOut = async () => {
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  const canExpand = perf.canHoverTilt;
  const christmasBasis = !canExpand
    ? "md:basis-1/2"
    : hoveredSide === "christmas"
      ? "md:basis-[58%]"
      : hoveredSide === "new-year"
        ? "md:basis-[42%]"
        : "md:basis-1/2";

  const newYearBasis = !canExpand
    ? "md:basis-1/2"
    : hoveredSide === "new-year"
      ? "md:basis-[58%]"
      : hoveredSide === "christmas"
        ? "md:basis-[42%]"
        : "md:basis-1/2";

  return (
    <main className="relative flex min-h-screen w-full flex-col overflow-hidden bg-[#07091b] md:h-screen md:flex-row">
      {/* LEFT HALF — CHRISTMAS 2026 (Rich Layered Edition Preview) */}
      <Link
        href="/dashboard/christmas"
        aria-label="Explore Christmas 2026 workspace"
        onMouseEnter={() => canExpand && setHoveredSide("christmas")}
        onMouseLeave={() => canExpand && setHoveredSide(null)}
        onFocus={() => canExpand && setHoveredSide("christmas")}
        onBlur={() => canExpand && setHoveredSide(null)}
        className={`group relative flex min-h-[56dvh] w-full shrink-0 flex-col justify-between overflow-hidden border-b border-[#ebc27a]/40 bg-[#3a0610] px-4 pb-6 pt-20 transition-[flex-basis] duration-700 ease-out focus-visible:outline-none sm:px-6 md:h-full md:min-h-screen md:w-auto md:grow-0 md:shrink-0 md:border-b-0 md:border-r md:px-7 md:pb-8 md:pt-20 ${christmasBasis}`}
      >
        {/* Original Christmas village scenery — open middle band reveals cottage, tree & gifts */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        >
          <Image
            src="/images/christmas-hero.webp"
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            priority
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(56,6,14,0.62)_0%,rgba(66,8,18,0.2)_34%,rgba(66,8,18,0.18)_58%,rgba(44,5,12,0.88)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(252,230,176,0.12)_0%,transparent_58%)]" />
        </div>

        {/* Gentle canvas snowfall above the Christmas village (no video) */}
        <ChristmasFantasyBackdrop intensity="card" />

        {/* Warm festive glow corners */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#2a040b]/70 to-transparent"
        />

        {/* Hero Block */}
        <div className="relative z-10 mx-auto flex max-w-lg flex-col items-center pt-1 text-center md:pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/75 bg-[#4a0814]/88 px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#fff6e5] shadow-[0_0_20px_rgba(241,182,102,0.32)]">
            <TreePine className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            <span>Christmas Edition · 2026</span>
          </span>

          <h1 className="font-display mt-3 text-3xl font-semibold italic tracking-tight text-[#fbe7bc] drop-shadow-[0_6px_22px_rgba(28,3,8,0.94)] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
            The Christmas Social Club
          </h1>

          <p className="mt-2 max-w-sm text-xs text-[#fff6eb]/95 drop-shadow-[0_2px_10px_rgba(20,2,6,0.85)] sm:text-sm">
            Secrets, surprises and unforgettable friendships.
          </p>

          <span className="christmas-gold-cta mt-4 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.2em] transition-all duration-300 group-hover:brightness-110">
            <span>Explore Christmas</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </span>
        </div>

        {/* Visual Centrepiece bridging Hero and Feature Cards */}
        <div className="relative z-10 mx-auto my-auto flex w-full max-w-md flex-col items-center py-4 md:py-2">
          <div className="flex w-full items-center gap-2.5">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#e6bc73]/80 to-[#fbe3a4]" />
            <svg
              viewBox="0 0 44 22"
              aria-hidden="true"
              className="h-5 w-11 shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]"
            >
              <path
                d="M22 11C16 3 6 4 9 11c2 4 9 3 13 0zm0 0c6-8 16-7 13 0-2 4-9 3-13 0z"
                fill="#E8BD70"
                stroke="#FFF1CC"
                strokeWidth="1"
              />
              <path d="M20 12l-6 9 4-1 4-7zm4 0l6 9-4-1-4-7z" fill="#D4A24E" />
              <circle cx="22" cy="11" r="2.8" fill="#FCE5AD" stroke="#A17226" strokeWidth="0.8" />
            </svg>
            <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#e6bc73]/80 to-[#fbe3a4]" />
          </div>
          <div className="mt-2.5 hidden flex-wrap items-center justify-center gap-2 rounded-full border border-[#ebc27a]/35 bg-[#36060f]/68 px-4 py-1 text-[10px] font-medium tracking-wider text-[#fce8be]/95 shadow-[0_8px_24px_rgba(16,2,6,0.45)] sm:inline-flex">
            <span>Private Letters</span>
            <span className="text-[#ebc27a]/60">•</span>
            <span>Virtual Tree</span>
            <span className="text-[#ebc27a]/60">•</span>
            <span>20 Awards</span>
            <span className="text-[#ebc27a]/60">•</span>
            <span>Midnight Unboxing</span>
          </div>
        </div>

        {/* Enlarged Alternating Burgundy-Red & Forest-Green Feature Cards */}
        <div className="relative z-10 mx-auto grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          {CHRISTMAS_FEATURES.map((feature, idx) => {
            const isGreen = idx % 2 === 1;
            return (
              <div
                key={feature.key}
                className={`${
                  isGreen ? "christmas-card-green" : "christmas-card-burgundy"
                } relative flex h-full flex-col items-center overflow-hidden rounded-2xl px-3 pb-3.5 pt-3.5 text-center shadow-[0_14px_30px_rgba(16,2,6,0.58)] transition-transform duration-300 group-hover:-translate-y-1`}
              >
                <Snowflake
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-[#fbe3a4]/25"
                />
                <Snowflake
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-2 h-3 w-3 text-[#fbe3a4]/25"
                />
                <div className="flex h-20 w-full items-center justify-center overflow-hidden transition-transform duration-300 group-hover:scale-105 [&_svg]:h-20 [&_svg]:w-auto">
                  <ChristmasCardArtwork featureKey={feature.key} />
                </div>
                <p className="font-display mt-2 line-clamp-2 text-[13px] font-semibold italic leading-snug text-[#fff8ee] drop-shadow">
                  {feature.title}
                </p>
                <p className="mt-1 hidden line-clamp-2 text-[10px] leading-relaxed text-[#f3e7e6]/85 xl:block">
                  {feature.description}
                </p>
                <div className="mt-auto w-full pt-2.5">
                  <span className="christmas-gold-cta inline-flex w-full items-center justify-center rounded-full px-2.5 py-1 text-[10px] font-bold">
                    {feature.ctaLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </Link>

      {/* RIGHT HALF — NEW YEAR 2027 (Rich Layered Edition Preview) */}
      <Link
        href="/dashboard/new-year"
        aria-label="Explore New Year 2027 workspace"
        onMouseEnter={() => canExpand && setHoveredSide("new-year")}
        onMouseLeave={() => canExpand && setHoveredSide(null)}
        onFocus={() => canExpand && setHoveredSide("new-year")}
        onBlur={() => canExpand && setHoveredSide(null)}
        className={`group relative flex min-h-[56dvh] w-full shrink-0 flex-col justify-between overflow-hidden bg-[#07091b] px-4 pb-6 pt-20 transition-[flex-basis] duration-700 ease-out focus-visible:outline-none sm:px-6 md:h-full md:min-h-screen md:w-auto md:grow-0 md:shrink-0 md:px-7 md:pb-8 md:pt-20 ${newYearBasis}`}
      >
        {/* Original New Year fireworks & skyline scenery — open middle reveals bursts, skyline & 2027 reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        >
          <Image
            src="/images/new-year-hero.webp"
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            priority
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,9,27,0.56)_0%,rgba(14,16,48,0.18)_34%,rgba(14,16,48,0.16)_58%,rgba(7,9,27,0.9)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.16)_0%,transparent_58%)]" />
        </div>

        {/* Lightweight Canvas fireworks, twinkling stars & metallic gold/silver confetti */}
        <NewYearMidnightBackdrop intensity="card" />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#07091b]/75 to-transparent"
        />

        {/* Hero Block */}
        <div className="relative z-10 mx-auto flex max-w-lg flex-col items-center pt-1 text-center md:pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/65 bg-[#0e1133]/88 px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#ede9fe] shadow-[0_0_22px_rgba(139,92,246,0.46)]">
            <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
            <span>New Year Edition · 2027</span>
          </span>

          <h2 className="font-display mt-3 text-3xl font-normal tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.88)] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
            The <span className="font-bold italic text-violet-200">2027</span>{" "}
            <span className="italic">Social Universe</span>
          </h2>

          <p className="mt-2 max-w-sm text-xs text-[#e2def8]/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] sm:text-sm">
            Your story, told by your favourite people.
          </p>

          <span className="newyear-hero-cta mt-4 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white transition-all duration-300 group-hover:brightness-110">
            <span>Explore New Year</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </span>
        </div>

        {/* Visual Centrepiece bridging Hero and Feature Cards */}
        <div className="relative z-10 mx-auto my-auto flex w-full max-w-md flex-col items-center py-4 md:py-2">
          <div className="flex w-full items-center gap-2.5">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-violet-300/80 to-sky-300/90" />
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-violet-300/60 bg-[#121642]/80 shadow-[0_0_18px_rgba(139,92,246,0.5)]">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
            </span>
            <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-violet-300/80 to-sky-300/90" />
          </div>
          <div className="mt-2.5 hidden flex-wrap items-center justify-center gap-2 rounded-full border border-violet-300/35 bg-[#0e1236]/68 px-4 py-1 text-[10px] font-medium tracking-wider text-violet-100/95 shadow-[0_8px_24px_rgba(6,8,28,0.5)] sm:inline-flex">
            <span>Bestie Quiz</span>
            <span className="text-violet-300/60">•</span>
            <span>4×4 Bingo</span>
            <span className="text-violet-300/60">•</span>
            <span>Resolutions</span>
            <span className="text-violet-300/60">•</span>
            <span>00:00 Reveal</span>
          </div>
        </div>

        {/* Enlarged 4-Column Glowing Midnight-Blue & Violet Feature Cards */}
        <div className="relative z-10 mx-auto grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          {NEW_YEAR_FEATURES.map((feature) => (
            <div
              key={feature.key}
              className="newyear-card relative flex h-full flex-col items-center overflow-hidden rounded-2xl px-3 pb-3.5 pt-3.5 text-center shadow-[0_14px_32px_rgba(4,5,20,0.62)] transition-transform duration-300 group-hover:-translate-y-1"
            >
              <Sparkles
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-violet-200/30"
              />
              <Sparkles
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-2 h-3 w-3 text-cyan-200/30"
              />
              <div className="flex h-20 w-full items-center justify-center overflow-hidden transition-transform duration-300 group-hover:scale-105 [&_svg]:h-20 [&_svg]:w-auto">
                <NewYearCardArtwork featureKey={feature.key} />
              </div>
              <p className="font-display mt-2 line-clamp-2 text-[13px] font-semibold italic leading-snug text-white drop-shadow">
                {feature.title}
              </p>
              <p className="mt-1 hidden line-clamp-2 text-[10px] leading-relaxed text-[#e2def8]/85 xl:block">
                {feature.description}
              </p>
              <div className="mt-auto w-full pt-2.5">
                <span className="newyear-card-cta inline-flex w-full items-center justify-center rounded-full px-2.5 py-1 text-[10px] font-bold">
                  {feature.ctaLabel}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Link>

      {/* Account Settings Overlay (opened via TopNav profile menu) */}
      {editingProfile ? (
        <div
          id="account-settings"
          role="dialog"
          aria-modal="true"
          aria-label="Account and Profile Settings"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/70 px-4"
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-white/20 bg-[#0b1026]/95 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#f5d594]" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                  Profile &amp; Account Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                aria-label="Close settings"
                className="rounded-full p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-300">
                Display Name
                <input
                  value={pDisplayName}
                  onChange={(e) => setPDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white"
                  required
                />
              </label>
              <label className="text-xs text-slate-300">
                Username
                <input
                  value={pUsername}
                  onChange={(e) => setPUsername(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white"
                  required
                />
              </label>
              <label className="text-xs text-slate-300">
                Student / Vibe Tag
                <input
                  value={pStudentTag}
                  onChange={(e) => setPStudentTag(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-slate-300">
                Default Celebration
                <select
                  value={pPreferredEdition}
                  onChange={(e) =>
                    setPPreferredEdition(e.target.value as SeasonalEdition)
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#0e1430] px-3 py-2 text-xs text-white"
                >
                  <option value="christmas">Christmas 2026</option>
                  <option value="new-year">New Year 2027</option>
                </select>
              </label>
            </div>

            {profileError ? (
              <p className="text-xs text-rose-300">{profileError}</p>
            ) : null}
            {profileMsg ? (
              <p className="text-xs text-emerald-300">{profileMsg}</p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/10 px-4 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-full border border-[#f5d594]/60 bg-[#f5d594]/20 px-5 py-1.5 text-xs font-semibold text-[#fff6e5] hover:bg-[#f5d594]/30 disabled:opacity-50"
                >
                  {savingProfile ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Signed in as @{profile.username}
            </p>
          </form>
        </div>
      ) : null}

      {/* Notifications Overlay (opened via TopNav bell icon) */}
      {showNotifications ? (
        <div
          id="notifications"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/70 px-4"
        >
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-white/20 bg-[#0b1026]/95 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#f5d594]" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                  Notifications ({unreadCount} unread)
                </h2>
              </div>
              <div className="flex items-center gap-3">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={handleMarkAllRead}
                    className="text-xs text-[#f5d594] hover:underline disabled:opacity-50"
                  >
                    Mark all read
                  </button>
                ) : null}
                {notifications.length > 0 ? (
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => {
                      setNotifError(null);
                      setConfirmClearAll(true);
                    }}
                    className="text-xs text-rose-300 hover:underline disabled:opacity-50"
                  >
                    Clear All
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={() => {
                    setShowNotifications(false);
                    setConfirmClearAll(false);
                    setNotifError(null);
                  }}
                  aria-label="Close notifications"
                  className="rounded-full p-1 text-slate-300 hover:bg-white/10 disabled:opacity-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {notifError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
              >
                {notifError}
              </p>
            ) : null}

            {confirmClearAll ? (
              <div
                role="alertdialog"
                aria-modal="false"
                aria-label="Confirm clear all notifications"
                className="space-y-3 rounded-2xl border border-rose-400/40 bg-rose-950/40 p-3.5 text-xs"
              >
                <p className="text-rose-100">
                  Are you sure you want to delete all notifications? This action
                  cannot be undone.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-full border border-white/20 px-3.5 py-1 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={handleClearAllNotifs}
                    className="rounded-full bg-rose-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {clearingAll ? "Clearing..." : "Clear All"}
                  </button>
                </div>
              </div>
            ) : null}

            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-300">
                You&apos;re all caught up — no new activity alerts.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {notifications.map((n) => {
                  const isDeleting = deletingNotifIds.includes(n.id);
                  return (
                    <div
                      key={n.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                        n.is_read
                          ? "border-white/10 bg-white/[0.03] text-slate-300"
                          : "border-[#f5d594]/35 bg-[#f5d594]/10 text-white"
                      }`}
                    >
                      <div>
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-slate-300">{n.body}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isDeleting || clearingAll}
                          onClick={() => handleMarkNotifRead(n)}
                          className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] disabled:opacity-50"
                        >
                          {n.is_read ? "Mark unread" : "Mark read"}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting || clearingAll}
                          onClick={() => handleDeleteNotif(n)}
                          className="rounded-full border border-rose-400/30 px-2.5 py-0.5 text-[11px] text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          {isDeleting ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {hasMoreNotifs ? (
                  <button
                    type="button"
                    onClick={handleLoadMoreNotifs}
                    className="text-xs text-[#f5d594] hover:underline"
                  >
                    Load older notifications
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
