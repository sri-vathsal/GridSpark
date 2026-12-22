# GridSpark

**Live Website:** [https://gridspark.online](https://gridspark.online)
**Repository:** `sri-vathsal/GridSpark` (Private)

A festive, privacy-first seasonal social web app featuring **Christmas 2026** and **New Year 2027** editions under one shared account and navigation system.

- **Christmas 2026:** The Unsaid Chapter, Our Virtual Christmas Tree, Friendship Awards, and Christmas Unboxing
- **New Year 2027:** Bestie Check, 2027 Prediction Bingo (4×4), 2027 Resolution, and Midnight Premiere (Our Story)
- **Sharing & Privacy:** Unlimited same-year workspaces, per-recipient independent opened state, private media buckets, Row Level Security, and `noindex` shared links.

---

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS + CSS Custom Properties + CSS Animations
- **Icons:** Lucide Icons (`lucide-react`)
- **Backend & Auth:** Supabase (PostgreSQL + Auth + RLS)
- **Validation:** Zod (`zod`)

---

## Project Structure

```text
├── References/              # Authoritative visual design references
├── src/
│   ├── app/                 # Next.js App Router pages & layouts
│   │   ├── (editions)/      # Shared seasonal routes (/christmas, /new-year)
│   │   ├── auth/            # Shared login & callback routes
│   │   ├── dashboard/       # Authenticated user space & privacy controls
│   │   ├── how-it-works/    # Guide for owners & guests
│   │   ├── p/[shareCode]/   # Guest participation entry point (no sign-in required)
│   │   └── premium/         # Premium overview route
│   ├── components/
│   │   ├── layout/          # Shared TopNav & Footer (no sidebar, no timeline)
│   │   └── ui/              # Reusable glassmorphic & accessible primitives
│   ├── lib/
│   │   ├── safety/          # Input sanitization & age-appropriate content checks
│   │   ├── supabase/        # Browser, server, and middleware Supabase clients
│   │   └── editions.ts      # Canonical 10-feature metadata registry
│   └── types/               # TypeScript domain & database types
├── PROJECT_SPEC.md          # Complete product & functional requirements
├── DESIGN_SYSTEM.md         # Visual tokens (Draft — New Year documented, Christmas pending)
├── DATABASE_PLAN.md         # Supabase schema & RLS permissions matrix
├── PROGRESS.md              # Phase-by-phase build tracker
└── .env.example             # Required environment variables (no secrets)
```

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
   ```bash
   cp .env.example .env.local
   ```
   *(Never commit `.env.local` or secret keys.)*

3. **Run development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Quality checks:**
   ```bash
   npm run lint
   npx tsc --noEmit
   npm run build
   ```
