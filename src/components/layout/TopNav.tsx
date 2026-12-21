"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  ChevronDown,
  Crown,
  Gift,
  HelpCircle,
  Loader2,
  LogOut,
  Menu,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { SHARED_NAV_ITEMS } from "@/lib/editions";
import { dispatchOpenTutorial } from "@/lib/onboarding";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

interface TopNavNotification {
  id: string;
  edition: string;
  feature_key: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

function renderNavIcon(label: string, isChristmas: boolean) {
  if (label === "Christmas") {
    return isChristmas ? null : (
      <Gift className="h-4 w-4 text-rose-200/90" aria-hidden="true" />
    );
  }
  if (label === "New Year") {
    return (
      <Sparkles
        className={`h-4 w-4 ${isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"}`}
        aria-hidden="true"
      />
    );
  }
  if (label === "Premium") {
    return <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />;
  }
  return null;
}

function SantaHatMark() {
  return (
    <svg
      viewBox="0 0 28 24"
      className="pointer-events-none -mr-2.5 -mt-4 h-5 w-6 -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
      aria-hidden="true"
    >
      <path d="M5 17C7 7 15 2 23 7c-3 2-5 6-5 10H5z" fill="#D92638" />
      <rect x="3" y="15.5" width="17" height="4.5" rx="2.25" fill="#FFF8EE" />
      <circle cx="24" cy="7.5" r="2.8" fill="#FFF8EE" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<TopNavNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);

  const [editionOverride, setEditionOverride] = useState<
    "christmas" | "new-year" | null
  >(null);

  useEffect(() => {
    const syncEdition = () => {
      const val = document.documentElement.dataset.gridsparkEdition;
      setEditionOverride(
        val === "christmas" || val === "new-year" ? val : null
      );
    };
    syncEdition();
    window.addEventListener("gridspark:edition-change", syncEdition);
    return () =>
      window.removeEventListener("gridspark:edition-change", syncEdition);
  }, [pathname]);

  const isChristmas =
    pathname === "/" ||
    pathname === "/christmas" ||
    pathname.startsWith("/christmas/") ||
    pathname === "/dashboard/christmas" ||
    pathname.startsWith("/dashboard/christmas/") ||
    (pathname.startsWith("/p/") && editionOverride === "christmas");

  const userIdRef = useRef<string | null>(null);
  const badgeCacheRef = useRef<{
    userId: string;
    fetchedAt: number;
  } | null>(null);

  useEffect(() => {
    userIdRef.current = user?.id ?? null;
  }, [user]);

  useEffect(() => {
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    let mounted = true;

    const syncAuth = async (verifyWithServer: boolean) => {
      const { data: sessionData } = await supabase.auth.getSession();
      const sessionUser = sessionData.session?.user ?? null;
      if (mounted && sessionUser) {
        setUser(sessionUser);
      }

      if (verifyWithServer && (sessionUser || !mounted)) {
        const { data } = await supabase.auth.getUser();
        if (mounted) {
          setUser(data.user ?? null);
        }
      } else if (mounted && !sessionUser) {
        setUser(null);
      }
    };

    void syncAuth(true);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setUser(session?.user ?? null);
        if (!session?.user) {
          badgeCacheRef.current = null;
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Refresh session when navigating onto protected pages only if client state has no user yet
  useEffect(() => {
    if (!pathname?.startsWith("/dashboard") || userIdRef.current) {
      return;
    }
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) return;

    const supabase = createSupabaseBrowserClient();
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session?.user) {
        setUser(data.session.user);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setProfileName(null);
      setUnreadCount(0);
      return;
    }

    let cancelled = false;
    const loadAccountBadges = async (force = false) => {
      const cached = badgeCacheRef.current;
      if (
        !force &&
        cached &&
        cached.userId === userId &&
        Date.now() - cached.fetchedAt < 30_000
      ) {
        return;
      }

      try {
        const [profileRes, notifRes] = await Promise.all([
          fetch("/api/profile", { cache: "no-store" }),
          fetch("/api/notifications?limit=1", { cache: "no-store" }),
        ]);

        if (!cancelled) {
          badgeCacheRef.current = { userId, fetchedAt: Date.now() };
        }
        if (!cancelled && profileRes.ok) {
          const pData = (await profileRes.json()) as {
            profile?: { displayName?: string };
          };
          if (pData.profile?.displayName) {
            setProfileName(pData.profile.displayName);
          }
        }
        if (!cancelled && notifRes.ok) {
          const nData = (await notifRes.json()) as { unreadCount?: number };
          if (typeof nData.unreadCount === "number") {
            setUnreadCount(nData.unreadCount);
          }
        }
      } catch {
        // Non-blocking badge fetch
      }
    };

    void loadAccountBadges(false);
    const handleForceRefresh = () => {
      void loadAccountBadges(true);
    };
    window.addEventListener("dear2027:notifications-updated", handleForceRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(
        "dear2027:notifications-updated",
        handleForceRefresh
      );
    };
  }, [userId]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setProfileMenuOpen(false);
        setNotifMenuOpen(false);
      }
    }
    function handleClickOutside(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
      if (
        notifMenuRef.current &&
        !notifMenuRef.current.contains(event.target as Node)
      ) {
        setNotifMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSignOut = async () => {
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) {
      return;
    }
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setProfileMenuOpen(false);
    setMobileOpen(false);
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
      router.push("/");
    }
    router.refresh();
  };

  const navItems = SHARED_NAV_ITEMS;

  const isRouteActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const loadNotificationsPanel = async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await fetch("/api/notifications?limit=20", {
        cache: "no-store",
      });
      if (res.status === 401) {
        setNotifError("Your session has expired. Please sign in again.");
        setNotifications([]);
        return;
      }
      if (!res.ok) {
        setNotifError("Unable to load notifications right now.");
        return;
      }
      const data = (await res.json()) as {
        notifications?: TopNavNotification[];
        unreadCount?: number;
      };
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      if (typeof data.unreadCount === "number") {
        setUnreadCount(data.unreadCount);
      }
    } catch {
      setNotifError("Network error while loading notifications. Please retry.");
    } finally {
      setNotifLoading(false);
    }
  };

  const handleToggleNotifications = () => {
    setProfileMenuOpen(false);
    setMobileOpen(false);
    setNotifMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        void loadNotificationsPanel();
      }
      return next;
    });
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await fetch(
        `/api/notifications/${encodeURIComponent(notificationId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_read: true }),
        }
      );
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (notifBusy || unreadCount === 0) return;
    setNotifBusy(true);
    try {
      const res = await fetch("/api/notifications", { method: "PATCH" });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setUnreadCount(0);
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      const target = notifications.find((n) => n.id === notificationId);
      const res = await fetch(
        `/api/notifications/${encodeURIComponent(notificationId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
        if (target && !target.is_read) {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleClearAllNotifications = async () => {
    if (notifBusy || notifications.length === 0) return;
    setNotifBusy(true);
    try {
      const res = await fetch("/api/notifications", { method: "DELETE" });
      if (res.ok) {
        setNotifications([]);
        setUnreadCount(0);
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const openDashboardSection = (section: "notifications" | "account-settings") => {
    setProfileMenuOpen(false);
    setMobileOpen(false);
    if (section === "notifications") {
      setNotifMenuOpen(true);
      void loadNotificationsPanel();
      return;
    }
    window.dispatchEvent(new Event(`dear2027:open-${section}`));
  };

  const displayLabel =
    profileName ||
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    "Account";

  const focusOutline = isChristmas
    ? "focus-visible:outline-[#f5d594]"
    : "focus-visible:outline-[#a78bfa]";

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-colors duration-300 ${
        isChristmas
          ? "christmas-header"
          : "border-b border-violet-300/20 bg-[#07091b]/88 backdrop-blur-md shadow-[0_6px_28px_rgba(3,5,20,0.62)]"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[78px] lg:px-8">
        <Link
          href="/"
          data-tour="nav-brand"
          className={`font-display flex shrink-0 items-center gap-1.5 text-lg font-semibold tracking-wide focus-visible:outline-2 focus-visible:outline-offset-4 sm:text-xl ${
            isChristmas ? "text-[#fbe8c2]" : "italic text-white"
          } ${focusOutline}`}
        >
          {isChristmas ? <SantaHatMark /> : null}
          <span>GridSpark</span>
          <Sparkles
            className={`h-3.5 w-3.5 ${
              isChristmas ? "text-[#f5d594]" : "text-amber-200/90"
            }`}
            aria-hidden="true"
          />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1.5 lg:flex"
        >
          <div data-tour="nav-editions" className="flex items-center gap-1.5">
            {navItems
              .filter((item) => item.edition !== null)
              .map((item) => {
                const active = isRouteActive(item.href);
                const activeClass = isChristmas
                  ? "christmas-nav-pill-active text-[#fff6e5]"
                  : "nav-pill-active text-white";
                const inactiveClass = isChristmas
                  ? "text-[#fff4e0]/90 hover:bg-white/5 hover:text-[#fde8bd]"
                  : "text-slate-200/85 hover:bg-white/5 hover:text-white";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutline} ${
                      active ? activeClass : inactiveClass
                    }`}
                  >
                    {renderNavIcon(item.label, isChristmas)}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
          </div>
          {navItems
            .filter((item) => item.edition === null)
            .map((item) => {
              const active = isRouteActive(item.href);
              const activeClass = isChristmas
                ? "christmas-nav-pill-active text-[#fff6e5]"
                : "nav-pill-active text-white";
              const inactiveClass = isChristmas
                ? "text-[#fff4e0]/90 hover:bg-white/5 hover:text-[#fde8bd]"
                : "text-slate-200/85 hover:bg-white/5 hover:text-white";

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-tour={item.href === "/friends" ? "nav-friends" : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutline} ${
                    active ? activeClass : inactiveClass
                  }`}
                >
                  {renderNavIcon(item.label, isChristmas)}
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </nav>

        <div data-tour="nav-auth" className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={dispatchOpenTutorial}
            title="Replay tutorial"
            aria-label="Replay tutorial"
            className={`hidden h-9 w-9 items-center justify-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 sm:inline-flex ${focusOutline} ${
              isChristmas
                ? "border-[#e6bc73]/40 bg-[#420711]/75 text-[#fbe8c2] hover:border-[#f5d594]"
                : "border-white/15 bg-white/5 text-slate-200 hover:border-violet-400/60 hover:text-white"
            }`}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </button>
          {user ? (
            <>
              <div ref={notifMenuRef} className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  aria-expanded={notifMenuOpen}
                  aria-haspopup="dialog"
                  aria-label={
                    unreadCount > 0
                      ? `Notifications (${unreadCount} unread)`
                      : "Notifications"
                  }
                  className={`relative inline-flex h-9 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutline} ${
                    isChristmas
                      ? "border-[#e6bc73]/45 bg-[#420711]/85 text-[#eef6ff] hover:border-[#f5d594]"
                      : "border-white/15 bg-white/5 text-slate-200 hover:border-violet-400/60 hover:text-white"
                  }`}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden xl:inline">Notifications</span>
                  {unreadCount > 0 ? (
                    <span
                      aria-hidden="true"
                      className={`flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                        isChristmas
                          ? "bg-[#fce6b0] text-[#240a0e]"
                          : "bg-[#a78bfa] text-white"
                      }`}
                    >
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  ) : null}
                </button>

                {notifMenuOpen ? (
                  <div
                    role="dialog"
                    aria-label="Notifications panel"
                    className={`absolute right-0 mt-2.5 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border shadow-2xl z-50 ${
                      isChristmas
                        ? "border-[#e6bc73]/45 bg-[#2a060e]/98 text-[#fff8ee]"
                        : "border-violet-400/40 bg-[#0c1028]/98 text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold">Notifications</p>
                        <p className="text-[11px] text-slate-300/80">
                          {unreadCount > 0
                            ? `${unreadCount} unread`
                            : "All caught up"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {unreadCount > 0 ? (
                          <button
                            type="button"
                            disabled={notifBusy}
                            onClick={handleMarkAllNotificationsRead}
                            title="Mark all as read"
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[10px] text-slate-200 hover:bg-white/10 disabled:opacity-50"
                          >
                            <CheckCheck className="h-3 w-3" />
                            <span>Read all</span>
                          </button>
                        ) : null}
                        {notifications.length > 0 ? (
                          <button
                            type="button"
                            disabled={notifBusy}
                            onClick={handleClearAllNotifications}
                            title="Clear all notifications"
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 px-2.5 py-1 text-[10px] text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Clear</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setNotifMenuOpen(false)}
                          aria-label="Close notifications"
                          className="rounded-full p-1 text-slate-300 hover:bg-white/10"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-white/10">
                      {notifLoading ? (
                        <div className="flex items-center justify-center gap-2 px-4 py-8 text-xs text-slate-300">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Loading notifications...</span>
                        </div>
                      ) : notifError ? (
                        <div className="space-y-2 px-4 py-6 text-center text-xs text-rose-200">
                          <p>{notifError}</p>
                          <button
                            type="button"
                            onClick={() => void loadNotificationsPanel()}
                            className="rounded-full border border-white/20 px-3 py-1 text-[11px] text-white hover:bg-white/10"
                          >
                            Retry
                          </button>
                        </div>
                      ) : notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-slate-300">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`px-4 py-3 text-xs transition ${
                              n.is_read ? "opacity-75" : "bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="flex items-center gap-1.5 font-semibold text-white">
                                  {!n.is_read ? (
                                    <span
                                      aria-label="Unread"
                                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                                        isChristmas
                                          ? "bg-[#f5d594]"
                                          : "bg-violet-400"
                                      }`}
                                    />
                                  ) : null}
                                  <span className="truncate">{n.title}</span>
                                </p>
                                <p className="text-[11px] leading-snug text-slate-300">
                                  {n.body}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {new Date(n.created_at).toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {!n.is_read ? (
                                  <button
                                    type="button"
                                    disabled={notifBusy}
                                    onClick={() => handleMarkNotificationRead(n.id)}
                                    title="Mark as read"
                                    aria-label="Mark notification as read"
                                    className="rounded-full p-1 text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40"
                                  >
                                    <CheckCheck className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={notifBusy}
                                  onClick={() => handleDeleteNotification(n.id)}
                                  title="Delete notification"
                                  aria-label="Delete notification"
                                  className="rounded-full p-1 text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Profile menu"
                  className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutline} ${
                    isChristmas
                      ? "border-[#e6bc73]/50 bg-[#580d1a]/85 hover:border-[#f5d594]"
                      : "border-violet-400/45 bg-violet-500/15 hover:border-violet-400/80 hover:bg-violet-500/25"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      isChristmas
                        ? "bg-gradient-to-br from-[#fce6b0] to-[#deab52] text-[#240a0e]"
                        : "bg-gradient-to-br from-[#a78bfa] to-[#a78bfa] text-white"
                    }`}
                  >
                    {String(displayLabel).charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[110px] truncate sm:inline">
                    {displayLabel}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 ${
                      isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {profileMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Profile controls"
                    className={`absolute right-0 mt-2 w-52 rounded-2xl p-1.5 shadow-xl ${
                      isChristmas ? "christmas-card-burgundy" : "newyear-card"
                    }`}
                  >
                    <Link
                      href="/#account-settings"
                      role="menuitem"
                      onClick={() => openDashboardSection("account-settings")}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/10"
                    >
                      <User
                        className={`h-4 w-4 ${
                          isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                        }`}
                        aria-hidden="true"
                      />
                      <span>Profile &amp; Account Settings</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        dispatchOpenTutorial();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-100 transition hover:bg-white/10"
                    >
                      <HelpCircle
                        className={`h-4 w-4 ${
                          isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                        }`}
                        aria-hidden="true"
                      />
                      <span>Replay Tutorial</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-200 transition hover:bg-white/10"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : isChristmas ? (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login?edition=christmas"
                className={`christmas-login-pill hidden h-9 items-center rounded-full px-4 text-xs font-medium transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 sm:inline-flex ${focusOutline}`}
              >
                Log in
              </Link>
              <Link
                href="/auth/login?edition=christmas"
                className={`christmas-gold-cta inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-4 ${focusOutline}`}
              >
                <span className="hidden sm:inline">Create My Page</span>
                <span className="sm:hidden">Log in</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login"
                className="hidden h-9 items-center rounded-full border border-white/15 bg-white/5 px-4 text-xs font-medium text-slate-100 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a78bfa] sm:inline-flex"
              >
                Log in
              </Link>
              <Link
                href="/auth/login"
                className="newyear-hero-cta inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a78bfa] sm:px-4"
              >
                <span className="hidden sm:inline">Create My Page</span>
                <span className="sm:hidden">Log in</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition lg:hidden ${
              isChristmas
                ? "border-[#e6bc73]/50 bg-[#420711]/85 text-[#eef6ff] hover:border-[#f5d594]"
                : "border-white/15 bg-white/5 text-slate-200 hover:text-white"
            }`}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          className={`pointer-events-auto mx-auto mt-2 max-w-7xl rounded-[28px] border px-4 py-3.5 shadow-2xl backdrop-blur-xl lg:hidden ${
            isChristmas
              ? "border-[#c4b5fd]/35 bg-[#09152c]/94"
              : "border-white/15 bg-[#0a0d28]/92"
          }`}
        >
          <div className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const active = isRouteActive(item.href);
              const activeClass = isChristmas
                ? "christmas-nav-pill-active text-[#fff6e5]"
                : "nav-pill-active text-white";
              const inactiveClass = isChristmas
                ? "text-[#e2ecf8] hover:bg-white/5 hover:text-[#fde8bd]"
                : "text-slate-200 hover:bg-white/5 hover:text-white";

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-full px-4 py-2 text-sm font-medium transition ${
                    active ? activeClass : inactiveClass
                  }`}
                >
                  {renderNavIcon(item.label, isChristmas)}
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="mt-2 border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  dispatchOpenTutorial();
                }}
                className="mb-1.5 flex w-full items-center gap-2.5 rounded-full px-4 py-2 text-left text-sm font-medium text-slate-100 hover:bg-white/5"
              >
                <HelpCircle
                  className={`h-4 w-4 ${
                    isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                  }`}
                  aria-hidden="true"
                />
                <span>Replay Tutorial</span>
              </button>
              {user ? (
                <div className="flex flex-col gap-1.5">
                  <Link
                    href="/#notifications"
                    onClick={() => openDashboardSection("notifications")}
                    className="flex items-center justify-between rounded-full px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell
                        className={`h-4 w-4 ${
                          isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                        }`}
                        aria-hidden="true"
                      />
                      <span>Notifications</span>
                    </span>
                    {unreadCount > 0 ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isChristmas
                            ? "bg-[#fce6b0] text-[#240a0e]"
                            : "bg-[#a78bfa] text-white"
                        }`}
                      >
                        {unreadCount}
                      </span>
                    ) : null}
                  </Link>
                  <Link
                    href="/#account-settings"
                    onClick={() => openDashboardSection("account-settings")}
                    className="flex items-center gap-2.5 rounded-full px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/5"
                  >
                    <User
                      className={`h-4 w-4 ${
                        isChristmas ? "text-[#f5d594]" : "text-[#a78bfa]"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Profile ({displayLabel})</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-2.5 rounded-full px-4 py-2 text-left text-sm font-medium text-rose-200 hover:bg-white/5"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : isChristmas ? (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/auth/login?edition=christmas"
                    onClick={() => setMobileOpen(false)}
                    className="christmas-login-pill flex items-center justify-center rounded-full px-4 py-2 text-sm font-medium"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/auth/login?edition=christmas"
                    onClick={() => setMobileOpen(false)}
                    className="christmas-gold-cta flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold"
                  >
                    <span>Create My Page</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/auth/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/auth/login"
                    onClick={() => setMobileOpen(false)}
                    className="newyear-hero-cta flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white"
                  >
                    <span>Create My Page</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
