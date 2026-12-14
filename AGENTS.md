<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Freeflow

Freeflow is a Prisma + Better Auth posts CMS on Next.js App Router + shadcn/ui. Single Bun package; PostgreSQL on Supabase. Posts + shared tags, public SEO, views, dashboard, admin + dynamic Role/Feature access. Canonical user-facing term is "posts" (not "blog"); legacy `/blog*` and `/admin/blogs*` URLs 308-redirect in `next.config.ts`.

## Commands

Run from repo root. Package manager: **Bun** (`bun.lock`; no npm/yarn/pnpm lockfiles).

- `bun run dev` — dev server at `http://localhost:3000`
- `bun run build` — `next build`; **not** `bun build`
- `bun run start`
- `bun run lint`
- `bun run typecheck`
- `bun run format` — **rewrites all TS/TSX**; use `bunx prettier --write <files>` for targeted formatting
- `bun run db:generate`
- `bun run db:migrate --name <name>` — `prisma migrate dev`; regenerates Prisma Client
- `bun run db:seed`

Verification order: `bun run lint && bun run typecheck && bun run build`; `git diff --check`. Focused checks: `bunx eslint <files>`, `bunx prettier --check <files>`. **No tests or CI are configured; there is no single-test command.**

## Database + environment

- Prisma PostgreSQL (Supabase). `prisma/schema.prisma`, `prisma/migrations`, `prisma/seed.ts`; generated client in `node_modules/@prisma/client`.
- `DATABASE_URL`; `.env*` are gitignored. Copy `.env.example`; never commit secrets.
- `DATABASE_URL` = transaction-pooler URL (runtime, `?pgbouncer=true`); `DIRECT_URL` = session-pooler URL (migrations). Generated `.next`, `next-env.d.ts`, `*.tsbuildinfo`, `tsbuildinfo` artifacts aren't source.
- Better Auth: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`; `getSiteUrl()` uses `NEXT_PUBLIC_SITE_URL` → `BETTER_AUTH_URL` → localhost.
- Seed: `bun run db:seed`. `SEED_ADMIN_EMAIL` is required (seed throws if unset); `SEED_ADMIN_PASSWORD` is required **only when creating** the seed admin; optional `SEED_ADMIN_NAME`.
- Feature registration is seeder-only. Feature management is read-only. Run `db:generate` after schema changes; run `db:migrate`, then `db:seed`, only against a disposable/intended database.

## Routes + authorization

- `app/(public)/**`, `app/(private)/**`; route groups add no URL segments. `app/(private)/layout.tsx` adds sidebar. Public `/`, `/login`, `/register`, `/posts`, `/post/[slug]`; private `/dashboard`, `/admin/posts`, `/admin/tags`, `/admin/users`, `/admin/roles`, `/admin/features`, `/profile`, plus create/edit routes. Legacy `/blog*` + `/admin/blogs*` 308-redirect to posts equivalents in `next.config.ts`. `app/api/auth/[...all]` is Better Auth.
- Public routes don't require login; private routes call `requireSession`. Public `/post/[slug]` serves only published posts. Server-side checks protect pages + mutations; hidden nav isn't authorization. No reliance on proxy checks.
- `/admin/*` requires enabled `UserRole` + `RoleFeature`, checked with `requireFeature` / `requireWriterFeature`, not just Feature `users`/`roles` etc. Feature keys: `posts`, `tags`, `dashboard`, `users`, `roles`, `features`, `finance-admin`. Dynamic nav + access use `Feature.key`. Personal finance (`/finance/*`) is the exception: `requireSession` only (any non-disabled user), with per-user ownership enforced server-side on every read/mutation; its sidebar entry uses `NavItem.always`.
- `User.disabled`, `Role.disabled`, `UserRole`, `RoleFeature`, disabled-session checks, last-active-admin safeguards. Users can't change own roles; only permitted users can change others; self-disable + disabling last active admin are blocked. Role keys are immutable.
- `admin`: all. `writter` (spelling intentional): shared tags + own posts; admin reads/writes/deletes/publishes all.
- Admin-only seed roles don't replace Feature checks. Keep post/tag validation server-side.

## Finance invariants

- Models are `Finance*`-prefixed (`FinanceCurrency`/`FinanceWallet`/`FinanceCategory`/`FinanceTag`/`FinanceTransaction` + user join tables) — never reuse the post `Tag` or a generic `Transaction` name. Spec: `finance_tracker_spec.md` (repo root, untracked reference).
- Money: `DECIMAL(19, 4)` via `Prisma.Decimal` **server-side only**; strings across every serialization boundary (`lib/finance/money.ts`); never JS `number` math. Reject amounts whose scale exceeds the wallet currency's `decimalPlaces`. `lib/finance/queries.ts` serializes Decimals to strings; form inputs receive `toMoneyInputValue` at currency scale.
- Ledger: all balance-affecting mutations run through `lib/finance/ledger.ts` inside one `$transaction` (create/edit/delete/transfer/adjust). `Wallet.balance = initialBalance + Σ(signed amounts)` is the reconciliation invariant; negative balances allowed. Amounts stored positive; sign from `direction` (derived server-side from `type`, never client-supplied). Transfers are paired legs sharing `transferGroupId` with frozen wallets (editing wallets of a leg is rejected by design — delete + recreate); deleting either leg deletes both. Adjustments keep wallet + system `adjustment` category. `occurredAt` is picked/displayed as SITE_TIMEZONE wall-clock (`lib/finance/time.ts`).
- Provisioning is lazy (`ensureFinanceSetup` on finance page/action entry via `lib/finance/setup.ts`), **not** a Better Auth registration hook — it must also cover pre-existing users. It creates the main wallet in the default currency (seeded default IDR) and links all system categories/tags; pages render a setup alert when no active default currency exists (seed not run).
- Invariants backed by partial unique indexes in the migration SQL (Prisma can't express them): one `isMain` wallet per user, one `isDefault` currency — plus transactional enforcement in the ledger/admin mutations. Exactly-one-main is only guaranteed once a user has any wallet (lazy setup creates it).
- Categories: master table shared across users, names normalized lowercase, uniqueness via synthesized `nameKey` (`parentId|"__root__"` + name) because Postgres NULLs defeat composite uniques; max depth 2 (parent must be a root). Users create + hide/unhide only (rename/reparent/delete is admin-only; renaming a master category renames it for everyone). Reserved `transfer`/`adjustment` roots cannot be renamed/moved/deleted or hidden by users. Finance tags are slugs (`lib/content.ts` `slugify`), find-or-created on transaction save. Admin merge/repoint is **not** implemented in v1.
- Summaries: per-currency only (never sum across currencies); transfers excluded from income/expense; adjustments reported separately and folded into Net only via the feed's `?adjust=1` toggle. Wallet currency and `initialBalance` (once transactions exist) are immutable.

## Posts + SEO invariants

- Post content: Tiptap HTML sanitized on save (`lib/content.ts`: h2/h3/p/br/strong/em/lists/a/blockquote/code/pre; links http/https/mailto only, `noopener noreferrer` forced). Relational shared `Tag`/`PostTag`. Excerpt required, max 300 (`seoDescription` max 160, `seoTitle` max 60). Slug auto-derived from title, normalized, uniquified (`-2`…), editable.
- SEO fields: `seoTitle` renders as `title.absolute` (bypasses root `| Freeflow` suffix); `seoDescription` falls back to excerpt; `coverImage` is **absolute HTTP(S) URL only — no upload, no relative/data/blob URLs**; `coverImageAlt` required whenever `coverImage` is set; `canonicalUrl` absolute HTTP(S) only (omit = `/post/[slug]`); `noIndex` defaults false.
- Authors: no per-post author name field. Byline/OG/JSON-LD derive live from author profile `publicName || name` (`lib/post-author.ts`); orphaned posts fall back to "Freeflow". PostForm author display is read-only.
- Timestamps: `publishedAt` set on first publish only, preserved across unpublish/republish/no-op saves; `updatedAt` advances only on actual field/tag changes (mutations diff before writing); views live in `PostStat` (lifetime) + `PostDailyStat` daily rollups (`@db.Date` in `SITE_TIMEZONE`, default `Asia/Jakarta`; uniques claimed server-side via `PostVisitorDaily` from the anonymous `localStorage` visitor UUID the tracker sends — never trust a client-supplied unique flag) and never touch `updatedAt`. The tracker enforces a 30-minute per-slug client cooldown, so refreshes don't inflate counts.
- Public `/post/[slug]`: Server Component, `revalidate = 60`, `generateStaticParams` for published posts; fetch + `notFound()` before any Suspense/streaming so missing/draft slugs are true 404s (no Suspense on this route; `htmlLimitedBots: /.*/` keeps metadata in the initial `<head>`). Hero uses `next/image` eager + `fetchPriority="high"` + `sizes`. Only `PostViewTracker` is client-side (analytics).
- Not-found boundaries: `app/not-found.tsx` (root fallback for unmatched URLs — recreates the public header itself), `app/(public)/not-found.tsx`, and `app/(private)/not-found.tsx` (renders inside the private layout, adds its own `SiteHeader`), all sharing `components/not-found-content.tsx`. Keep them Server Components with no client hooks — the root boundary is sent with every route. Unmatched URLs resolve to the root boundary, never the group ones.
- Metadata/JSON-LD: `generateMetadata` sets absolute title, description, canonical, `robots: { index, follow: !noIndex }`, OG article (published/modified/tags/images/authors) + Twitter. JSON-LD must escape `& < >` (`\u0026 \u003c \u003e` via `serializeJsonLd` in `components/seo/article-json-ld.tsx`) before `dangerouslySetInnerHTML` — never bypass it.
- Crawlability: `images.remotePatterns` only allows `https://placehold.co/**` — add a pattern before using any other external cover host. Sitemap lists `/`, `/posts`, plus only published + `noIndex=false` posts with `lastModified = updatedAt` (never `new Date()`). Robots allows all + AI crawlers (GPTBot/ClaudeBot/PerplexityBot) on `/posts` + `/post/`, disallows `/admin/` + `/api/`. `noIndex` posts stay reachable by URL with `noindex,nofollow`, excluded from sitemap and the public `/posts` list.
- Revalidation: post mutations revalidate `/post/[slug]`, old/new slug URLs, `/sitemap.xml`, `/`, `/posts`, admin paths; profile public-name changes revalidate `/`, `/posts`, `/post/[slug]`.
- Remaining gaps: cover-image upload not implemented; relative canonical/cover URLs rejected by validation; excerpt max 300 not ~150–160; no automated tests (when adding: JSON-LD escaping, slug generation, timestamp/no-op rules, draft 404, noIndex, sitemap).
- Manual SEO checks for post-route changes: raw-HTML `curl` shows h1/title/meta description/canonical/JSON-LD without JS; `curl -I /post/<missing>` is 404; sitemap contains only published indexable posts with accurate lastmod.

## Frontend conventions

- `@/*` maps repo root. `components/ui` shadcn primitives; app components in `components`. Add with `bunx shadcn@latest add <name>`.
- Reusable `ServerDataTable`, `PostForm`, `TagForm`, `RoleForm`, `SiteHeader`; `lib/table-query`; query params persist filters/sort/pagination + relevant table state; server-side filtering/sorting/pagination.
- shadcn uses **Base UI**, not Radix `asChild`. Use `render={...}`; Button + Link uses `nativeButton={false}`. Forms use `FieldGroup` + `Field`, not `Form`. `Switch`, `Checkbox`, `Select`, `DropdownMenu`, `Card`, `Badge`, `AlertDialog` are available.
- `cn(...)`; `lib/utils` re-exports `cn`. Don't add `clsx` / `tailwind-merge`. Semantic tokens; no `dark:` color overrides. No `space-x-*` / `space-y-*`; use `gap`. `size-*` for equal dimensions. Don't size icons inside Button; use `data-icon`.
- Tailwind CSS v4 in `app/globals.css`, CSS-first; no `tailwind.config`; `@custom-variant dark`; `next-themes` `ThemeProvider`. `cn`, `cva` are configured Prettier Tailwind functions.
- **Public routes are Server Components; never add `"use client"`.** Private routes prefer Server Components. `"use client"` only for state/events/effects/browser APIs/custom hooks/client-only libraries; extract smallest interactive child. Client receives serializable props unless server-rendered `children`. Pass `render`, don't turn whole pages client.
- `FEATURES.md` (repo root) is the implemented-feature inventory — **update it in the same change** whenever adding/removing/renaming a user-facing feature, route, or behavior.
- `CLAUDE.md` → `@AGENTS.md`. Preserve generated Next.js block above; `next dev` re-adds it. Framework/API changes require reading relevant local `node_modules/next/dist/docs/` first.
