# GridSpark

**Live Website:** [https://gridspark.online](https://gridspark.online)
**Repository:** `sri-vathsal/GridSpark`

GridSpark is a creative social workspace for sharing seasonal experiences, friendship memories and interactive celebrations — built as two seasonal editions (Christmas 2026 and New Year 2027) under one shared account and navigation system.

A festive, privacy-first seasonal social web app where friends exchange appreciation notes, predictions, awards, trivia, and memories through shareable links — no sign-in required for guests.

---

## What's Inside

### Christmas 2026 Edition
- **The Unsaid Chapter** — Anonymous or signed appreciation notes left by friends for the page owner, private by default with owner moderation.
- **Our Virtual Christmas Tree** — Interactive layered tree where friends hang personalized ornaments, with themes, lights and snowfall toggles.
- **Friendship Awards** — Fun superlative nominations collected from friends, revealed privately to the owner.
- **Christmas Unboxing** — Scheduled reveal experience that unwraps the owner's received memories in a celebratory sequence.

### New Year 2027 Edition
- **Bestie Check** — "Find out how well your friends really know you." An offline question bank (40 questions across 9 categories) with server-side scoring.
- **My 2026 Wrapped** — Friends contribute 2026 highlights compiled into shareable recap cards for the owner.
- **2027 Prediction Bingo** — Interactive 4×4 prediction board where friends stamp predictions and the owner marks what comes true.
- **2027 Resolution** — Private resolution checklist with optional friend cheer stamps.
- **Midnight Premiere** — Surprise video upload with signed URLs and a scheduled reveal countdown.

### Sharing & Privacy
- **Zero-friction guest participation** — Friends join via `?shareCode` links without creating an account.
- **Private by default** — Submissions are visible only to the page owner unless explicitly revealed.
- **Row Level Security (RLS)** — Supabase policies isolate data per owner/space.
- **Server-side rate limiting** — Guest submissions are rate-limited and sanitized before persistence.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 15 (App Router, TypeScript) |
| Styling | Tailwind CSS + CSS Custom Properties + CSS Animations |
| Icons | Lucide Icons (`lucide-react`) |
| Backend & Auth | Supabase (PostgreSQL + Auth + Row Level Security) |
| Validation | Zod (`zod`) |
| Deployment | Vercel |
| Tests | `tsx` unit tests (`tests/*.test.ts`) |

---

## Repository Health

- `npm run lint` — ESLint with zero warnings
- `npx tsc --noEmit` — TypeScript typecheck clean
- `npm run build` — Production build compiles all routes
- `npx tsx --test "tests/*.test.ts"` — Unit tests passing
- GitHub Actions CI runs lint, typecheck, tests and build on every push/PR to `main`
- Scheduled uptime workflow probes `https://gridspark.online/api/health` every 6 hours

---

## Project Structure

```text
├── .github/              # GitHub Actions workflows & issue templates
├── public/               # Hero images, seasonal videos, favicons
├── src/
│   ├── app/              # Next.js App Router routes
│   ├── components/       # UI components (layout, ui, cinema, share, dashboard)
│   ├── lib/              # Supabase clients, safety, auth, editions, rate-limiting
│   └── types/            # TypeScript domain & database types
├── supabase/
│   └── migrations/       # SQL schema & RLS policy migrations (0001–0008)
├── tests/                # Unit tests (security, validation, onboarding)
├── .env.example          # Required environment variables (placeholders only)
├── .env.production.example # Production environment template (placeholders only)
├── DATABASE_PLAN.md      # Supabase schema & RLS permissions matrix
├── DESIGN_SYSTEM.md      # Visual tokens
├── PROJECT_SPEC.md       # Product & functional requirements
└── PRODUCTION_LAUNCH_GUIDE.md # Production launch & env setup guide
```

---

## Local Development

### Prerequisites
- Node.js 22 LTS
- npm
- A Supabase project (free tier compatible)

### Setup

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
   Edit `.env.local` and fill in your Supabase project credentials. All values in `.env.example` are placeholders — never commit real secrets.

4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Quality checks**
   ```bash
   npm run lint        # ESLint (zero warnings)
   npx tsc --noEmit    # TypeScript typecheck
   npm run build       # Production build
   npx tsx --test "tests/*.test.ts"  # Unit tests
   ```

### Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_APP_URL` | Public application URL | `http://localhost:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | `https://your-project.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anon key | `your-anon-key` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only service role key (bypasses RLS) | `your-service-role-key` |
| `GUEST_RATE_LIMIT_SALT` | 64-char hex salt for rate-limit hashing | 32 random bytes as hex |

See `.env.example` for the local template and `.env.production.example` for production (placeholders only).

---

## Deployment

GridSpark is deployed on **Vercel** and served at [https://gridspark.online](https://gridspark.online). Production environment variables are configured in the Vercel project settings (never in the repository). Supabase is the backend and auth provider.

See `PRODUCTION_LAUNCH_GUIDE.md` for the full production launch checklist, including Supabase migrations (0001–0008) and the private `midnight-premiere-videos` storage bucket.

---

## Security

GridSpark follows a privacy-first design:
- Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GUEST_RATE_LIMIT_SALT`) never enter the client bundle, enforced by `import "server-only"`.
- GitHub Actions CI runs with placeholder values only — no real secrets are stored in workflow files.
- All user input is validated with Zod and sanitized before persistence.

If you discover a security issue, please see [SECURITY.md](./SECURITY.md) for responsible disclosure instructions.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to report bugs, suggest features, and submit pull requests.

---

## License

This project is provided as-is. See the repository for any licensing information.

---

**GridSpark** — sharing seasonal experiences, friendship memories and interactive celebrations.  
[https://gridspark.online](https://gridspark.online)
