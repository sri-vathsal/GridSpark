# DEAR 2027 — Product & Architecture Specification

**Status:** Phase 1 — Architecture & Foundation (Christmas visual theme pending reference image inspection)  
**Target Audience:** Indian college and school students (ages ~13–24)  
**Tech Stack:** Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL + Auth + optional Storage), Lucide Icons, CSS Animations, GitHub  

---

## 1. Product Vision

**DEAR 2027** is a festive, privacy-first seasonal social web application built for Indian school and college friend circles. It captures end-of-year gratitude, inside jokes, shared memories, and hopeful predictions for 2027 across **two distinct seasonal editions** unified under **one shared account system** and **one shared top navigation**.

---

## 2. Permanent Non-Negotiable Requirements

1. **Responsive Desktop-First Web App:** Full desktop experience with fluid, touch-friendly responsive mobile layouts.
2. **Shared Top Navigation Only:**
   - Must contain exactly: **Home**, **Christmas**, **New Year**, **How it Works**, and **Premium** (plus notification bell and account menu/avatar).
   - Active route/edition is highlighted using the glowing pill navigation style.
   - **No sidebar.**
   - **No journey line or progress timeline.**
   - **No Classverse or group rooms.**
   - **Do not add removed features.**
3. **One Shared Account System:** Single Supabase Auth account works seamlessly across both Christmas Edition and New Year Edition.
4. **Zero-Friction Guest Participation:** Eligible friends/guests can participate via shared creator links (`/p/[shareCode]`) without creating an account or signing in.
5. **Authenticated Page Creation & Management:** Signing in is required to create, customize, moderate, reveal, or delete personal seasonal pages.
6. **Private Responses & Results by Default:** Submitted answers, confessions, votes, and predictions are visible **only to the page owner** by default, with explicit owner-controlled reveal experiences (e.g., Christmas Unboxing, Midnight Premiere).
7. **Zero Paid AI APIs at Runtime:** All prompts, scoring, summaries, wrapped compilations, and safety filters run deterministically via PostgreSQL queries, templates, and TypeScript logic—no LLM/AI API calls.
8. **Low Infrastructure Cost:** Built for free/low-tier Vercel + Supabase usage; database-first design without heavy media pipelines. Supabase Storage is deferred/optional and only enabled with strict size caps if photo uploads are needed.
9. **Accessible, Fast & Secure:** WCAG AA contrast, keyboard navigation, `prefers-reduced-motion` support, strict Zod validation, server-side rate limiting, and Supabase Row Level Security (RLS).
10. **Age-Appropriate Safety & Privacy:** Safe for Indian school & college students—no public leaderboards of private confessions, built-in profanity/harassment guardrails, owner moderation/hide/delete controls, report/block hooks, and minimal PII collection.

---

## 3. Seasonal Editions & Features (10 Core Experiences)

### 3.1 Christmas Edition (5 Features)
> *Visual design tokens & layout will be finalized only after inspecting the restored Christmas UI reference image.*

1. **The Unsaid Chapter**
   - Anonymous or signed appreciation notes / heartfelt end-of-year letters left by friends for the page owner.
   - Private to owner; supports optional category tags (e.g., *Thank You*, *Core Memory*, *Secret Compliment*) and owner moderation (hide/archive/report).
2. **Friendship Tree**
   - Interactive festive tree where friends hang personalized ornaments/wishes containing a short message, chosen ornament style, and friend nickname.
   - Owner controls whether ornament notes stay hidden until unboxing or display safely.
3. **Secret Santa Detective**
   - Lighthearted guessing game where friends leave gift-vibe clues or riddle hints ("If I were your Secret Santa, I'd gift you...") and the owner tries to deduce who sent each clue.
4. **Friendship Awards**
   - Fun superlatives & college/school-friendly award nominations (e.g., *Canteen CEO*, *Always Late*, *Midnight Therapist*, *Notes Saviour*) submitted by friends and summarized cleanly for the owner.
5. **Christmas Unboxing**
   - Scheduled/interactive reveal experience that unwraps the owner's received Christmas Edition memories (Unsaid Chapter notes, Tree ornaments, Detective reveals, and Awards) in a celebratory reveal sequence without relying on a journey line or progress timeline.

### 3.2 New Year Edition (5 Features)
> *Aligned with `References/New year UI.jpeg`.*

1. **Bestie Check** — *"Find out how well your friends really know you."*
   - Owner creates a short personal trivia quiz (custom or curated Indian student-friendly presets); friends take the check via share link and see their own score while the owner tracks all friend scores privately.
2. **My 2026 Wrapped** — *"Your 2026, as seen through your friends."*
   - Friends contribute 2026 highlights, funniest moments, defining songs/vibes, and one-word descriptions; compiled deterministically into shareable Polaroid-style recap cards for the owner.
3. **2027 Prediction Bingo** — *"What do your friends think your 2027 will look like?"*
   - Interactive 4×4 (matching reference grid visual) prediction board where friends stamp or submit 2027 predictions for the owner, and the owner can mark predictions that come true over the year.
4. **2027 Resolution** — *"Set your goals, dreams and promises for 2027."*
   - Private personal resolution checklist & promise vault for the owner, with optional accountability nudge/friend cheer stamps (no public exposure of private goals unless explicitly shared).
5. **Midnight Premiere** — *"The grand reveal of your New Year journey."*
   - Celebratory gift-box/premiere reveal screen synthesizing the owner's 2026 Wrapped highlights, top Bestie Check results, 2027 Prediction Bingo highlights, and Resolution commitment card.

---

## 4. Shared Pages & Navigation Structure

Top Navigation Bar (present across desktop & mobile responsive drawer):
- **Brand:** `DEAR 2027` + sparkle mark (links to `/`)
- **Primary Links:**
  - `Home` (`/`)
  - `Christmas` (`/christmas`)
  - `New Year` (`/new-year`)
  - `How it Works` (`/how-it-works`)
  - `Premium` (`/premium`)
- **Right Actions:**
  - Notifications bell (`/notifications` or popover with unread badge for signed-in users)
  - User avatar / Sign In button (`/auth/login`, `/dashboard`, `/settings`)

---

## 5. Guest vs. Authenticated Flows

| Capability | Guest (Not Signed In) | Authenticated Student |
| :--- | :---: | :---: |
| Browse Home, Christmas, New Year, How it Works, Premium | Yes | Yes |
| Participate in a friend's shared link (`/p/[shareCode]`) | Yes | Yes |
| Create personal seasonal pages / share links | No | Yes |
| View private responses & reveal Unboxing / Premiere | No (owner only) | Yes |
| Hide, delete, or report unwanted submissions | No | Yes (owner only) |
| Manage profile, handle, and notification settings | No | Yes |

### Guest Participation Safety Controls
- Share URLs use unguessable high-entropy short tokens (`share_code`) plus optional owner toggle to pause submissions or require a lightweight friend-group passcode.
- Server-side validation enforces character limits, rate limiting per IP/token hash, and deterministic profanity/safety checks before persistence.
- Guests never see other guests' private submissions.

---

## 6. Phased Delivery Plan

- **Phase 1 (Current):** Product spec, database plan, design system foundation (awaiting Christmas visual reference to finalize), project initialization, shared navigation shell, Supabase client & middleware setup, lint/typecheck/dev server verification.
- **Phase 2:** Supabase schema migrations & RLS policies, Auth flows (email/OTP/Google OAuth), unified user profile & dashboard, share-link generation, and guest submission APIs.
- **Phase 3:** Christmas Edition interactive features (all 5 experiences) + Christmas visual theme polish.
- **Phase 4:** New Year Edition interactive features (all 5 experiences) + Midnight Premiere & Wrapped card exports.
- **Phase 5:** Notifications, Premium showcase/tier scaffolding (non-blocking), accessibility audit, performance tuning, security hardening, and production deployment checklist.
