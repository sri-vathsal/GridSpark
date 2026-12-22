<div align="center">
  <img src="public/images/gridspark-logo.png" alt="GridSpark Logo" width="88" height="88" />
  <h1>GridSpark</h1>
  <p><strong>A creative social workspace for sharing seasonal experiences, friendship memories, and interactive celebrations.</strong></p>

  <p>
    <a href="https://gridspark.online">
      <img src="https://img.shields.io/badge/Live%20Website-gridspark.online-f59e0b?style=for-the-badge" alt="Live Website" />
    </a>
    <a href="https://github.com/sri-vathsal/GridSpark/actions/workflows/ci.yml">
      <img src="https://github.com/sri-vathsal/GridSpark/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
    </a>
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  </p>

  <p>
    <a href="#overview">Overview</a> •
    <a href="#product-previews">Previews</a> •
    <a href="#how-gridspark-works">How It Works</a> •
    <a href="#features">Features</a> •
    <a href="#technology-stack">Tech Stack</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#security-and-privacy">Security</a> •
    <a href="#contributing">Contributing</a>
  </p>

  <br />
  <img src="public/images/gridspark-banner.png" alt="GridSpark — Christmas 2026 and New Year 2027 Banner" width="100%" />
</div>

---

## Overview

**GridSpark** is a privacy-first seasonal social workspace built around two celebratory editions — **Christmas 2026** and **New Year 2027** — unified under one account and navigation experience at **[gridspark.online](https://gridspark.online)**.

Creators can set up personal or friendship workspaces, customize interactive activities, and share a single link with friends. Guests can explore shared experiences immediately without signing in, interact with supported activities, or tap **Try Yours** to launch their own independent workspace.

---

## Product Previews

All previews below are captured directly from the live GridSpark application at **[gridspark.online](https://gridspark.online)**.

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Christmas 2026 — Homepage</strong><br /><br />
      <img src="public/images/screenshots/christmas-home.png" alt="GridSpark Christmas 2026 Homepage" width="100%" />
    </td>
    <td width="50%" align="center">
      <strong>New Year 2027 — Edition Showcase</strong><br /><br />
      <img src="public/images/screenshots/new-year-showcase.png" alt="GridSpark New Year 2027 Showcase" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Shared Christmas Workspace &amp; Try Yours CTA</strong><br /><br />
      <img src="public/images/screenshots/christmas-shared.png" alt="GridSpark Shared Christmas Workspace" width="100%" />
    </td>
    <td width="50%" align="center">
      <strong>Shared New Year 2027 — 4×4 Prediction Bingo</strong><br /><br />
      <img src="public/images/screenshots/new-year-shared-bingo.png" alt="GridSpark 2027 Prediction Bingo" width="100%" />
    </td>
  </tr>
</table>

---

## How GridSpark Works

1. **Sign in** — Authenticate once with Google OAuth or email magic link.
2. **Choose an edition** — Switch seamlessly between **Christmas 2026** and **New Year 2027**.
3. **Create a workspace** — Spin up unlimited personal workspaces within the same year, or dedicated 1:1 friendship spaces via **My Friends**.
4. **Personalize the experience** — Decorate your Virtual Christmas Tree, write Unsaid Chapter notes, wrap scheduled Unboxing gifts, build a Bestie Check quiz, fill a 4×4 Prediction Bingo board, or upload Midnight Premiere media.
5. **Invite friends** — Share your unique `/p/[shareCode]` workspace link (with optional passcode protection).
6. **Share memories &amp; Try Yours** — Every recipient gets an independent first-time opened state, and any visitor can tap **Try Yours** to create their own separate workspace in the same edition.

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Christmas 2026 Edition</h3>
      <ul>
        <li><strong>The Unsaid Chapter</strong> — Private friendship notes with sealed-note reveals and per-recipient open tracking.</li>
        <li><strong>Our Virtual Christmas Tree</strong> — Collaborative festive tree with 5 themes, lights, snowfall, ornaments, and optimistic concurrency.</li>
        <li><strong>Friendship Awards</strong> — Curated and custom superlative certificates with download support.</li>
        <li><strong>Christmas Unboxing</strong> — Gift messages with scheduled countdown unlock times, reveal animations, and private replies.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>New Year 2027 Edition</h3>
      <ul>
        <li><strong>Bestie Check</strong> — Customizable friendship trivia powered by a 40-question bank and server-side scoring.</li>
        <li><strong>2027 Prediction Bingo</strong> — Responsive 4×4 square Bingo card across desktop and mobile with line detection and automatic saving.</li>
        <li><strong>2027 Resolution</strong> — Personal resolution tracker with category filters and completion progress.</li>
        <li><strong>Midnight Premiere (Our Story)</strong> — Private photo/video reveal studio with timezone-aware midnight countdowns and signed media URLs.</li>
      </ul>
    </td>
  </tr>
</table>

### Shared Platform Capabilities
- **Unlimited Same-Year Workspaces** — Create multiple independent Christmas 2026 or New Year 2027 workspaces without overwriting older history.
- **Per-Recipient Tracking** — Opening a shared note or gift tracks state per authenticated recipient rather than globally across visitors.
- **Try Yours Visitor Flow** — Highlighted edition-themed CTA on shared workspaces routes visitors through authentication directly into creating their own independent workspace.
- **7-Step Interactive Onboarding** — First-visit guided walkthrough with spotlighting, skip/replay controls, and keyboard accessibility.

---

## Technology Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 15 (App Router, React 19) |
| Language | TypeScript 5.8 (strict mode) |
| Styling | Tailwind CSS 4 + CSS custom properties &amp; GPU-friendly animations |
| Icons | Lucide Icons (`lucide-react`) |
| Backend &amp; Auth | Supabase (PostgreSQL, Auth, Row Level Security, Private Storage) |
| Validation | Zod (`zod`) |
| Testing | Node test runner via `tsx` (`tests/*.test.ts`) |
| Hosting &amp; CI | Vercel (`gridspark.online`) + GitHub Actions |

---

## Getting Started

### Prerequisites
- **Node.js 22 LTS** and **npm**
- A **Supabase** project (free tier supported)

### Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/sri-vathsal/GridSpark.git
   cd GridSpark
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `.env.local` with your own Supabase project credentials. All values in `.env.example` and `.env.production.example` are placeholders — never commit real secrets.

   | Variable | Purpose |
   |----------|---------|
   | `NEXT_PUBLIC_APP_URL` | Public application URL (e.g. `http://localhost:3000`) |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anonymous key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server-only service role key (never exposed to clients) |
   | `GUEST_RATE_LIMIT_SALT` | 64-character hex salt for hashed guest rate limiting |

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Run verification checks**
   ```bash
   npx eslint . --max-warnings=0
   npx tsc --noEmit
   npx tsx --test "tests/*.test.ts"
   npm run build
   ```

---

## Project Structure

```text
├── .github/                  # CI & uptime workflows, issue & PR templates
├── public/
│   └── images/               # GridSpark brand assets, hero art, and live screenshots
├── src/
│   ├── app/                  # Next.js App Router pages, API routes, manifest, SEO
│   ├── components/           # UI components (cinema, dashboard, onboarding, share, layout)
│   ├── lib/                  # Auth helpers, Supabase clients, Zod safety, rate limits
│   └── types/                # Domain and database TypeScript definitions
├── supabase/
│   └── migrations/           # Ordered SQL migrations (0001–0014) & RLS policies
├── tests/                    # Automated security, validation, onboarding & flow tests
├── CONTRIBUTING.md           # Contribution guide
├── SECURITY.md               # Security practices & vulnerability reporting
├── DATABASE_PLAN.md          # Schema & RLS reference
├── DESIGN_SYSTEM.md          # Visual design tokens
└── PRODUCTION_LAUNCH_GUIDE.md
```

---

## Security and Privacy

GridSpark is built with defense-in-depth data isolation:
- **Row Level Security (RLS)** on Supabase tables with restricted `anon` / `PUBLIC` privileges.
- **Server-only secrets** (`SUPABASE_SERVICE_ROLE_KEY`, `GUEST_RATE_LIMIT_SALT`) isolated behind `import "server-only"`.
- **Private media buckets** (`midnight-premiere-videos`, `midnight-premiere-photos`) accessed strictly via short-lived signed URLs.
- **Input validation &amp; rate limiting** using strict Zod schemas, magic-byte image checks, and hashed server-side rate limits.
- **Search-engine privacy** via `noindex` headers/metadata on `/p/[shareCode]` shared links.

For vulnerability disclosure instructions, see [SECURITY.md](./SECURITY.md).

---

## Contributing

Contributions, bug reports, and feature ideas are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request, or use the templates in [`.github/ISSUE_TEMPLATE/`](./.github/ISSUE_TEMPLATE/).

---

<div align="center">
  <p><strong>GridSpark</strong> — Christmas 2026 &amp; New Year 2027</p>
  <p>
    <a href="https://gridspark.online">Live Website</a> •
    <a href="./CONTRIBUTING.md">Contributing</a> •
    <a href="./SECURITY.md">Security Policy</a>
  </p>
</div>
