# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| Current `main` | ✅ Yes |

## Reporting a Vulnerability

GridSpark is a privacy-first seasonal social web app. If you discover a security vulnerability, please report it responsibly.

### Do
- Report the issue privately before any public disclosure.
- Include steps to reproduce, affected endpoints or pages, and potential impact.
- Keep credentials, tokens, and secrets out of your report — describe the risk, never paste actual secret values.

### Do Not
- Do not open a public GitHub issue for security vulnerabilities.
- Do not attempt to access data belonging to other users or spaces.
- Do not run automated scanners against the live production site (`https://gridspark.online`) without prior arrangement.

### Contact

Open a private advisory through GitHub, or contact the repository owner via the GitHub profile for `sri-vathsal`.

## Security Practices in This Repository

- **Server-only secrets** — `SUPABASE_SERVICE_ROLE_KEY` and `GUEST_RATE_LIMIT_SALT` are read only in server code, guarded by `import "server-only"`, and never enter the client bundle.
- **Environment files** — `.env*` is gitignored. Only `.env.example` and `.env.production.example` (placeholders only) are tracked.
- **GitHub Actions CI** — Workflows run with placeholder values only; no real secrets are referenced in workflow files.
- **Input validation** — All user input is validated with Zod and sanitized before persistence.
- **Row Level Security** — Supabase RLS policies isolate data per owner and space; `anon`/`PUBLIC` grants are restricted.
- **Private Media &amp; Shared Link Privacy** — Uploaded Midnight Premiere photos and videos are stored in private buckets with short-lived signed URLs, and `/p/[shareCode]` routes are marked `noindex`.

## Disclosure

We will acknowledge receipt of your report and work with you on remediation. Please allow reasonable time for a response before public disclosure.
