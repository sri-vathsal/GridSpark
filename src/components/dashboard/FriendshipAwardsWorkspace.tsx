"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  Download,
  Gift,
  Heart,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import type {
  FriendshipAwardCategory,
  FriendshipAwardRow,
} from "@/types/database";
import type { SafeOwnerSpace } from "@/types/domain";
import {
  AWARD_CATEGORIES,
  PREDEFINED_FRIENDSHIP_AWARDS,
} from "@/lib/awards";
import { safeApiRequest } from "@/lib/client-api";

type AwardsSubTab = "give" | "received" | "gallery";

function categoryBadgeLabel(category: FriendshipAwardCategory): string {
  if (category === "funny") return "Funny Award";
  if (category === "special") return "Special Award";
  return "Friendship Award";
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function downloadAwardCertificatePng(award: FriendshipAwardRow) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 820;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Midnight winter & champagne gold certificate background
  const grad = ctx.createLinearGradient(0, 0, 1200, 820);
  grad.addColorStop(0, "#071226");
  grad.addColorStop(0.5, "#11264a");
  grad.addColorStop(1, "#091730");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 820);

  // Double gold frame
  ctx.strokeStyle = "#e6bc73";
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 1128, 748);
  ctx.strokeStyle = "rgba(251, 232, 194, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, 1096, 716);

  ctx.textAlign = "center";
  ctx.fillStyle = "#f5d594";
  ctx.font = "600 22px Georgia, serif";
  ctx.fillText("GridSpark · FRIENDSHIP AWARDS CERTIFICATE", 600, 120);

  ctx.fillStyle = "#fde9c4";
  ctx.font = "italic 24px Georgia, serif";
  ctx.fillText(categoryBadgeLabel(award.category), 600, 168);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold italic 52px Georgia, serif";
  const titleLines = wrapTextLines(ctx, award.title, 920);
  let y = 248;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, 600, y);
    y += 60;
  }

  ctx.fillStyle = "#fbe8c2";
  ctx.font = "24px sans-serif";
  ctx.fillText("Proudly presented to", 600, y + 24);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(award.recipient_name, 600, y + 76);

  ctx.fillStyle = "#f3e7e6";
  ctx.font = "22px sans-serif";
  const descLines = wrapTextLines(ctx, award.description, 880);
  let dy = y + 132;
  for (const line of descLines.slice(0, 2)) {
    ctx.fillText(line, 600, dy);
    dy += 32;
  }

  if (award.personal_message) {
    ctx.fillStyle = "#fde9c4";
    ctx.font = "italic 24px Georgia, serif";
    const msgLines = wrapTextLines(ctx, `"${award.personal_message}"`, 860);
    let my = dy + 32;
    for (const line of msgLines.slice(0, 3)) {
      ctx.fillText(line, 600, my);
      my += 32;
    }
  }

  const dateText = new Date(award.created_at).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  ctx.fillStyle = "#e6bc73";
  ctx.font = "600 20px sans-serif";
  ctx.fillText(
    `From ${award.sender_name}  ·  ${dateText}`,
    600,
    720
  );

  const link = document.createElement("a");
  link.download = `dear-2027-${award.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function FriendshipAwardsWorkspace({
  space,
  currentUserId,
  currentUserName,
  otherParticipantName,
  awards,
  migrationPending,
  apiBasePath,
  onAwardsChange,
}: {
  space: SafeOwnerSpace;
  currentUserId: string;
  currentUserName: string;
  otherParticipantName: string | null;
  awards: FriendshipAwardRow[];
  migrationPending?: boolean;
  apiBasePath?: string;
  onAwardsChange: (next: FriendshipAwardRow[]) => void;
}) {
  const awardsApiBase =
    apiBasePath ?? `/api/spaces/${space.id}/friendship-awards`;
  const [createdInSessionIds, setCreatedInSessionIds] = useState<string[]>([]);
  const isOwnAward = (award: FriendshipAwardRow) =>
    apiBasePath
      ? award.sender_user_id !== "owner" &&
        createdInSessionIds.includes(award.id)
      : award.sender_user_id === currentUserId;
  const [subTab, setSubTab] = useState<AwardsSubTab>("give");
  const [awardMode, setAwardMode] = useState<"predefined" | "custom">("predefined");
  const [selectedCategory, setSelectedCategory] =
    useState<FriendshipAwardCategory>("funny");
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>(
    PREDEFINED_FRIENDSHIP_AWARDS[0].key
  );
  const [customTitle, setCustomTitle] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [personalMessage, setPersonalMessage] = useState("");
  const [recipientDraft, setRecipientDraft] = useState(
    otherParticipantName ?? ""
  );
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Certificate & Reveal modal state
  const [certificateAward, setCertificateAward] =
    useState<FriendshipAwardRow | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealIndex, setRevealIndex] = useState(0);

  const myGivenAwards = useMemo(
    () =>
      awards.filter((a) =>
        apiBasePath
          ? a.sender_user_id !== "owner" && createdInSessionIds.includes(a.id)
          : a.sender_user_id === currentUserId
      ),
    [awards, currentUserId, apiBasePath, createdInSessionIds]
  );

  const awardsForMe = useMemo(
    () =>
      awards.filter((a) =>
        apiBasePath
          ? a.sender_user_id === "owner" || !createdInSessionIds.includes(a.id)
          : a.sender_user_id !== currentUserId
      ),
    [awards, currentUserId, apiBasePath, createdInSessionIds]
  );

  const unrevealedForMe = useMemo(
    () => awardsForMe.filter((a) => !a.is_revealed),
    [awardsForMe]
  );

  const customAwardsCount = useMemo(
    () => awards.filter((a) => a.is_custom).length,
    [awards]
  );

  const specialAwardsCount = useMemo(
    () => awards.filter((a) => a.category === "special").length,
    [awards]
  );

  const filteredPresets = useMemo(
    () =>
      PREDEFINED_FRIENDSHIP_AWARDS.filter(
        (p) => p.category === selectedCategory
      ),
    [selectedCategory]
  );

  const handleCategoryChange = (cat: FriendshipAwardCategory) => {
    setSelectedCategory(cat);
    const firstInCategory = PREDEFINED_FRIENDSHIP_AWARDS.find(
      (p) => p.category === cat
    );
    if (firstInCategory) {
      setSelectedPresetKey(firstInCategory.key);
    }
  };

  const handleSendAward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const preset = PREDEFINED_FRIENDSHIP_AWARDS.find(
        (p) => p.key === selectedPresetKey
      );
      if (awardMode === "predefined" && !preset) {
        setErrorMsg("Please select an award.");
        return;
      }

      const payload =
        awardMode === "predefined" && preset
          ? {
              award_key: preset.key,
              category: preset.category,
              title: preset.title,
              description: preset.description,
              personal_message: personalMessage.trim() || null,
              recipient_name:
                recipientDraft.trim() || otherParticipantName || "My Dear Friend",
              is_custom: false,
            }
          : {
              award_key: null,
              category: selectedCategory,
              title: customTitle,
              description: customDesc,
              personal_message: personalMessage.trim() || null,
              recipient_name:
                recipientDraft.trim() || otherParticipantName || "My Dear Friend",
              is_custom: true,
            };

      const res = await safeApiRequest<{ award?: FriendshipAwardRow }>(
        awardsApiBase,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok || !res.data?.award) {
        setErrorMsg(res.error ?? "Unable to send award.");
        return;
      }

      if (apiBasePath) {
        const newId = res.data.award.id;
        setCreatedInSessionIds((prev) =>
          prev.includes(newId) ? prev : [...prev, newId]
        );
      }
      onAwardsChange([res.data.award, ...awards]);
      setPersonalMessage("");
      setCustomTitle("");
      setCustomDesc("");
      setStatusMsg(`Awarded "${res.data.award.title}"!`);
    } finally {
      setSending(false);
    }
  };

  const markAwardRevealed = async (award: FriendshipAwardRow) => {
    if (award.is_revealed || isOwnAward(award)) return;
    const res = await safeApiRequest<{ award?: FriendshipAwardRow }>(
      `${awardsApiBase}/${award.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_revealed: true }),
      }
    );
    if (res.ok && res.data?.award) {
      onAwardsChange(
        awards.map((item) => (item.id === award.id ? res.data!.award! : item))
      );
    }
  };

  const startRevealExperience = async () => {
    if (awardsForMe.length === 0) return;
    setRevealIndex(0);
    setRevealOpen(true);
    await markAwardRevealed(awardsForMe[0]);
  };

  const advanceReveal = async () => {
    const nextIdx = revealIndex + 1;
    setRevealIndex(nextIdx);
    if (nextIdx < awardsForMe.length) {
      await markAwardRevealed(awardsForMe[nextIdx]);
    }
  };

  const handleDeleteAward = async (awardId: string) => {
    setErrorMsg(null);
    const res = await safeApiRequest<{ deleted?: boolean }>(
      `${awardsApiBase}/${awardId}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? "Could not delete award.");
      return;
    }
    onAwardsChange(awards.filter((a) => a.id !== awardId));
  };

  return (
    <div className="space-y-6">
      {/* Header + Summary */}
      <div className="poly-snow-island p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="poly-medallion-disc flex h-9 w-9 shrink-0 items-center justify-center">
              <Trophy className="h-5 w-5 text-[#f5d594]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-2xl italic text-white">
                Two-Sided Friendship Awards
              </h3>
              <p className="mt-1 text-xs text-slate-200/90">
                Celebrate each other with 20 curated awards, custom awards,
                printable certificates, and an interactive Award Reveal.
              </p>
            </div>
          </div>

          {awardsForMe.length > 0 ? (
            <button
              type="button"
              onClick={startRevealExperience}
              className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {unrevealedForMe.length > 0
                  ? `Reveal ${unrevealedForMe.length} New Award(s)`
                  : "Replay Award Reveal"}
              </span>
            </button>
          ) : null}
        </div>

        {/* Sub-navigation */}
        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              ["give", "1. My Awards for You"],
              ["received", `2. Your Awards for Me (${awardsForMe.length})`],
              ["gallery", `3. Our Friendship Awards (${awards.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                subTab === key
                  ? "christmas-nav-pill-active text-[#fff6e5]"
                  : "border border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {migrationPending ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-100"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Run migration <code>0007_shared_tree_awards_and_unboxing.sql</code>{" "}
            in Supabase SQL Editor to enable Friendship Awards storage.
          </span>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-100"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {statusMsg ? (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100"
        >
          {statusMsg}
        </div>
      ) : null}

      {/* SECTION 1: MY AWARDS FOR YOU */}
      {subTab === "give" ? (
        <div className="space-y-6">
          <form
            onSubmit={handleSendAward}
            className="christmas-card-green space-y-5 rounded-3xl p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-xl italic text-white">
                  My Awards for You
                </h4>
                <p className="text-xs text-slate-200/85">
                  From {currentUserName} to{" "}
                  {otherParticipantName ?? "your friend"}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAwardMode("predefined")}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                    awardMode === "predefined"
                      ? "christmas-gold-cta"
                      : "border border-white/20 text-slate-200"
                  }`}
                >
                  20 Curated Awards
                </button>
                <button
                  type="button"
                  onClick={() => setAwardMode("custom")}
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold ${
                    awardMode === "custom"
                      ? "christmas-gold-cta"
                      : "border border-white/20 text-slate-200"
                  }`}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Custom Award</span>
                </button>
              </div>
            </div>

            {/* Category Selector */}
            <div className="flex flex-wrap gap-2">
              {AWARD_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleCategoryChange(cat.key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    selectedCategory === cat.key
                      ? "christmas-nav-pill-active text-[#fff6e5]"
                      : "border border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/10"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {awardMode === "predefined" ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPresets.map((preset) => {
                  const chosen = selectedPresetKey === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setSelectedPresetKey(preset.key)}
                      className={`rounded-2xl border p-3.5 text-left transition ${
                        chosen
                          ? "border-[#f5d594] bg-[#122b54]/80 shadow-[0_0_18px_rgba(245,213,148,0.22)]"
                          : "border-white/15 bg-white/[0.06] hover:border-white/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          {preset.title}
                        </span>
                        {chosen ? (
                          <Check className="h-3.5 w-3.5 text-[#f5d594]" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-300">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] text-amber-100">
                    Custom Award Title (2–80 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., Midnight Chai Saviour Award"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#071022]/32 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-amber-100">
                    Custom Description (2–200 chars)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={customDesc}
                    onChange={(e) => setCustomDesc(e.target.value)}
                    placeholder="e.g., Always shows up with snacks and good advice."
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#071022]/32 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] text-amber-100">
                  Recipient Name (for Certificate)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={recipientDraft}
                  onChange={(e) => setRecipientDraft(e.target.value)}
                  placeholder={otherParticipantName ?? "Friend's name"}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#071022]/32 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-amber-100">
                  Optional Personal Message (max 500 chars)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={personalMessage}
                  onChange={(e) => setPersonalMessage(e.target.value)}
                  placeholder="Why you chose this award for them..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#071022]/32 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sending}
                className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{sending ? "Sending Award..." : "Present Award"}</span>
              </button>
            </div>
          </form>

          {/* Awards Given by Me */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-200">
              Awards You Gave ({myGivenAwards.length})
            </h4>
            {myGivenAwards.length === 0 ? (
              <p className="text-xs text-slate-300">
                You haven&apos;t sent any awards yet. Pick one above!
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {myGivenAwards.map((award) => (
                  <article
                    key={award.id}
                    className="poly-snow-parchment flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="rounded-full border border-[#e6bc73]/40 px-2.5 py-0.5 text-[#fbe8c2]">
                          {categoryBadgeLabel(award.category)}
                          {award.is_custom ? " · Custom" : ""}
                        </span>
                        <span className="text-slate-300">
                          To {award.recipient_name}
                        </span>
                      </div>
                      <h5 className="font-display mt-2 text-xl italic text-white">
                        {award.title}
                      </h5>
                      <p className="mt-1 text-xs text-slate-300">
                        {award.description}
                      </p>
                      {award.personal_message ? (
                        <p className="mt-2 rounded-xl bg-white/[0.06] p-2.5 text-xs italic text-[#fbe8c2]">
                          &ldquo;{award.personal_message}&rdquo;
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px]">
                      <span className="text-slate-300">
                        {new Date(award.created_at).toLocaleDateString("en-IN")}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCertificateAward(award)}
                          className="rounded-full border border-[#e6bc73]/50 px-3 py-1 text-[#fbe8c2] hover:bg-white/10"
                        >
                          Certificate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAward(award.id)}
                          aria-label="Delete award"
                          className="rounded-full border border-rose-400/35 p-1.5 text-rose-200 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* SECTION 2: YOUR AWARDS FOR ME */}
      {subTab === "received" ? (
        <div className="space-y-4">
          {awardsForMe.length === 0 ? (
            <div className="poly-snow-arch p-8 text-center text-xs text-slate-200/85">
              No awards received from your friend yet. Once they present an
              award to you, it will appear here for reveal and certificate download!
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {awardsForMe.map((award) => (
                <article
                  key={award.id}
                  className="poly-snow-island flex flex-col justify-between p-6"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/45 bg-white/[0.06] px-2.5 py-0.5 text-[#fbe8c2]">
                        <Trophy className="h-3 w-3 text-[#f5d594]" aria-hidden="true" />
                        {categoryBadgeLabel(award.category)}
                        {award.is_custom ? " · Custom" : ""}
                      </span>
                      <span className="text-slate-300">
                        From {award.sender_name} ·{" "}
                        {new Date(award.created_at).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <h4 className="font-display mt-2.5 text-2xl italic text-white">
                      {award.title}
                    </h4>
                    <p className="mt-1 text-xs text-slate-200">
                      {award.description}
                    </p>
                    {award.personal_message ? (
                      <p className="mt-3 rounded-xl border border-[#e6bc73]/25 bg-[#071022]/26 p-3 text-xs italic text-[#fbe8c2]">
                        &ldquo;{award.personal_message}&rdquo;
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <span className="text-[11px] text-emerald-200">
                      {award.is_revealed ? "Revealed ✓" : "Ready to celebrate"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void markAwardRevealed(award);
                        setCertificateAward(award);
                      }}
                      className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>View &amp; Save Certificate</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* SECTION 3: OUR FRIENDSHIP AWARDS & GALLERY */}
      {subTab === "gallery" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            {[
              ["Total Awards", awards.length],
              ["Awards Given", myGivenAwards.length],
              ["Awards Received", awardsForMe.length],
              ["Custom Awards", customAwardsCount],
              ["Special Awards", specialAwardsCount],
            ].map(([label, count]) => (
              <div
                key={String(label)}
                className="poly-medallion-disc flex h-28 w-28 flex-col items-center justify-center p-3 text-center sm:h-32 sm:w-32"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-100/85">
                  {label}
                </p>
                <p className="font-display mt-1 text-3xl italic text-white">
                  {count}
                </p>
              </div>
            ))}
          </div>

          {awards.length === 0 ? (
            <div className="poly-snow-arch p-8 text-center text-xs text-slate-200/85">
              Your combined Friendship Award gallery is waiting for its first
              trophy!
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {awards.map((award) => {
                const givenByMe = isOwnAward(award);
                return (
                  <article
                    key={award.id}
                    className="poly-snow-drift flex flex-col justify-between p-5 sm:p-6"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e6bc73]/40 bg-white/[0.06] px-2.5 py-0.5 text-[#fbe8c2]">
                          <Heart className="h-3 w-3 text-rose-300" />
                          <span>
                            {award.sender_name} → {award.recipient_name}
                          </span>
                        </span>
                        <span className="text-slate-300">
                          {givenByMe ? "Given" : "Received"}
                          {award.is_custom ? " · Custom" : ""}
                        </span>
                      </div>
                      <h5 className="font-display mt-2.5 text-xl italic text-white">
                        {award.title}
                      </h5>
                      <p className="mt-1 text-xs text-slate-300">
                        {award.description}
                      </p>
                      {award.personal_message ? (
                        <p className="mt-2 text-xs italic text-[#fbe8c2]">
                          &ldquo;{award.personal_message}&rdquo;
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px]">
                      <span className="text-slate-300">
                        {new Date(award.created_at).toLocaleDateString("en-IN")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCertificateAward(award)}
                        className="rounded-full border border-[#e6bc73]/50 px-3 py-1 text-[#fbe8c2] hover:bg-white/10"
                      >
                        Open Certificate
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* AWARD REVEAL EXPERIENCE MODAL */}
      {revealOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Friendship Award Reveal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
        >
          <div className="poly-snow-arch w-full max-w-lg border-[#e6bc73]/70 p-7 text-center shadow-2xl sm:p-9">
            {revealIndex < awardsForMe.length ? (
              (() => {
                const current = awardsForMe[revealIndex];
                return (
                  <div className="space-y-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6bc73]/55 bg-[#071022]/26 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#fbe8c2]">
                      <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Award {revealIndex + 1} of {awardsForMe.length}
                      </span>
                    </span>

                    <h4 className="font-display text-3xl italic text-white sm:text-4xl">
                      {current.title}
                    </h4>

                    <p className="text-xs font-medium text-amber-200">
                      {categoryBadgeLabel(current.category)} · From{" "}
                      {current.sender_name}
                    </p>

                    <p className="text-sm text-slate-100">
                      {current.description}
                    </p>

                    {current.personal_message ? (
                      <blockquote className="rounded-2xl border border-[#e6bc73]/35 bg-[#071022]/32 p-4 text-sm italic text-[#fbe8c2]">
                        &ldquo;{current.personal_message}&rdquo;
                      </blockquote>
                    ) : null}

                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setCertificateAward(current)}
                        className="rounded-full border border-[#e6bc73]/55 px-4 py-2 text-xs font-semibold text-[#fbe8c2] hover:bg-white/10"
                      >
                        View Certificate
                      </button>
                      <button
                        type="button"
                        onClick={advanceReveal}
                        className="christmas-gold-cta rounded-full px-5 py-2 text-xs font-semibold"
                      >
                        {revealIndex + 1 < awardsForMe.length
                          ? "Reveal Next Award →"
                          : "Finish Collection ✨"}
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-4">
                <Trophy
                  className="mx-auto h-7 w-7 text-[#f5d594]"
                  aria-hidden="true"
                />
                <h4 className="font-display text-3xl italic text-white">
                  Your Final Award Collection
                </h4>
                <p className="text-xs text-slate-200">
                  All {awardsForMe.length} awards presented to you are saved in
                  your Friendship Awards gallery with downloadable certificates.
                </p>
                <div className="max-h-52 space-y-2 overflow-y-auto text-left">
                  {awardsForMe.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-white">
                        {a.title}
                      </span>
                      <span className="text-[#fbe8c2]">
                        From {a.sender_name}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setRevealOpen(false)}
                  className="christmas-gold-cta rounded-full px-6 py-2 text-xs font-semibold"
                >
                  Close Reveal
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* PERSONALIZED AWARD CERTIFICATE MODAL */}
      {certificateAward ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Friendship Award Certificate"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
        >
          <div className="christmas-card-burgundy w-full max-w-xl rounded-3xl border-2 border-[#e6bc73]/80 p-6 text-center shadow-2xl sm:p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f5d594]">
              GridSpark · Official Friendship Certificate
            </p>
            <p className="mt-2 text-xs italic text-[#fbe8c2]">
              {categoryBadgeLabel(certificateAward.category)}
            </p>

            <h4 className="font-display mt-3 text-3xl italic text-white sm:text-4xl">
              {certificateAward.title}
            </h4>

            <p className="mt-4 text-xs uppercase tracking-wider text-slate-300">
              Proudly Presented To
            </p>
            <p className="font-display mt-1 text-2xl text-[#fde9c4]">
              {certificateAward.recipient_name}
            </p>

            <p className="mt-3 text-sm text-slate-100">
              {certificateAward.description}
            </p>

            {certificateAward.personal_message ? (
              <p className="mt-4 rounded-2xl border border-[#e6bc73]/30 bg-[#071022]/26 p-3.5 text-xs italic text-[#fbe8c2]">
                &ldquo;{certificateAward.personal_message}&rdquo;
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-amber-100">
              <span>
                From: <strong>{certificateAward.sender_name}</strong>
              </span>
              <span>·</span>
              <span>
                Date:{" "}
                <strong>
                  {new Date(certificateAward.created_at).toLocaleDateString(
                    "en-IN",
                    { dateStyle: "long" }
                  )}
                </strong>
              </span>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => downloadAwardCertificatePng(certificateAward)}
                className="christmas-gold-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Certificate (PNG)</span>
              </button>
              <button
                type="button"
                onClick={() => setCertificateAward(null)}
                className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
