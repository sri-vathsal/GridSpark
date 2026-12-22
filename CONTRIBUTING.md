# Contributing to GridSpark

Thank you for your interest in contributing to GridSpark! GridSpark is a creative social workspace for sharing seasonal experiences, friendship memories and interactive celebrations (Christmas 2026 & New Year 2027 editions), built with Next.js, TypeScript, Tailwind CSS and Supabase.

## How to Contribute

### 1. Fork & Clone

Fork the `sri-vathsal/GridSpark` repository on GitHub, then clone your fork:

```bash
git clone https://github.com/<your-username>/GridSpark.git
cd GridSpark
```

### 2. Set Up Locally

```bash
npm install
cp .env.example .env.local
# Fill in .env.local with your Supabase credentials (placeholders only — never commit real secrets)
npm run dev
```

### 3. Verify Before You Submit

All of the following must pass with zero errors:

```bash
npx eslint . --max-warnings=0        # ESLint — zero warnings
npx tsc --noEmit                     # TypeScript typecheck
npx tsx --test "tests/*.test.ts"     # Automated unit & security tests
npm run build                        # Production build
```

### 4. Create a Branch

```bash
git checkout -b your-feature-name
```

Make your changes, then commit:

```bash
git add .
git commit -m "feat: describe your change"
```

Push to your fork and open a pull request against `sri-vathsal/GridSpark:main`.

## Pull Request Guidelines

- Keep PRs focused on a single change or feature.
- Include a clear description of what changed and why.
- Reference any related issue in the PR body.
- Ensure all quality checks (lint, typecheck, build, tests) pass.
- Do not commit real secrets, `.env.local`, or production credentials.

## Code Style

- TypeScript strict mode is enabled.
- Use Tailwind CSS classes for styling; follow the existing design tokens.
- Components are server-first; mark modules that must never enter the client bundle with `import "server-only"`.
- Validate all user input with Zod schemas.

## Reporting Issues

Found a bug or have a feature idea? Open an issue using one of the issue templates in `.github/ISSUE_TEMPLATE/`. For security vulnerabilities, please see [SECURITY.md](./SECURITY.md) instead of opening a public issue.

## License

GridSpark is provided as-is. Contributions are accepted under the repository's licensing terms.
