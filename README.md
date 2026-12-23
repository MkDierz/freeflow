# Freeflow

A posts CMS built on Next.js App Router, Prisma + PostgreSQL (Supabase), and Better Auth — with a public, SEO-friendly reading side and a protected admin for posts, tags, users, roles, and features.

Public pages are server-rendered per request (the header resolves the session server-side) with full metadata, JSON-LD, and sitemap/robots. The admin is a set of reusable server-side data tables (filtering, sorting, pagination all live in the URL) with dynamic role/feature access control.

## Features

- **Public site** — landing page with a product hero + feature overview, a `/posts` list with search + multi-tag filtering and simple Prev/Next pagination, and `/post/[slug]` articles with cover images, tags (linking back to filtered lists), "Written by …" bylines, view tracking, `BlogPosting` JSON-LD, Open Graph/Twitter metadata, and per-post SEO overrides.
- **Admin posts & tags** — create/edit with a Tiptap rich-text editor (sanitized on save), shared tags, publish/draft, `noIndex`, custom slug/SEO/canonical fields. Honest timestamps: `publishedAt` is set on first publish only, `updatedAt` changes only on real edits.
- **Rich tables** — server-side search (debounced, right-aligned), pill filters (including multi-select tags), owner filter (admins), sorting, and pagination; all table state persists in query params across reloads. The same patterns power Users, Roles, and Features tables.
- **Multi-company tenancy + dynamic access control** — users belong to companies via `CompanyMembership` (one per-company role each; users can belong to multiple companies and switch with the sidebar workspace switcher). Per-company roles (`admin`, `writter` — spelling intentional, `finance`, `pm`, `worker`, `pm-worker`) map to tenant features (`posts`, `tags`, `dashboard`, `finance`, `finance-admin`, `users`, `roles`, `company-settings`, `offerings`, `orders`, `tasks`, `payments`); the sidebar and every route/mutation check are driven by `Feature.key` within the active company, tightly scoping posts, tags, and finance data. A platform super admin (`User.isPlatformAdmin`) manages companies, currencies, and the feature catalog without automatic tenant-data access. Guards prevent self-role-changes, self-membership-disable, and disabling/removing a company's last active admin. Each company also gets its own blog at `/company/[slug]` (public, private-to-members, or disabled, with optional public branding).
- **Commerce (offerings, orders, workflows, tasks)** — companies publish products/services/bundles (drafts → published) with customizable workflow graphs (loops/reverts, client-review steps), sell them from `/company/[slug]/shop`, and fulfill orders with per-step tasks/subtasks managed by PM/worker roles. Clients buy with the same Freeflow account they may staff with (`/account/orders` portal, independent of tenancy); payments are manual — clients submit a reference, staff verify, and the income is recorded atomically in the company's finance ledger. Staff can also log offline/walk-in sales directly into orders + finance.
- **Profiles** — each user has a full name plus an optional public name shown as the byline on their posts (editable at `/profile`; blank falls back to the full name). Post authorship always comes from the author's profile, never from a per-post field.
- **Dashboard** — post/tag/user counts, top posts by views, and daily views/unique-visitor charts (7/30/90 days).

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **UI:** shadcn/ui on Base UI (use `render` + `nativeButton={false}` for link-buttons, not Radix `asChild`), Tailwind CSS v4 (CSS-first, no config file), `next-themes`, Lucide icons
- **Database:** Prisma 6 + PostgreSQL (Supabase)
- **Auth:** Better Auth (email/password)
- **Editor:** Tiptap; HTML sanitized with `sanitize-html`
- **Package manager:** Bun (`bun.lock`)

## Quick start

Prerequisites: [Bun](https://bun.sh).

```bash
bun install
cp .env.example .env   # then set the pooler passwords + BETTER_AUTH_SECRET (see Environment)
bun run db:migrate --name init
SEED_ADMIN_PASSWORD='choose-a-password' bun run db:seed
bun run dev            # http://localhost:3000
```

`db:migrate` applies migrations to your Postgres database (via `DIRECT_URL`) and generates the Prisma client. The seed creates the feature catalog, the default `freeflow` company with cloned template roles, an admin user (`SEED_ADMIN_EMAIL`, required — the seed throws if it is unset) as platform super admin + company admin, sample content in the default company, and finance reference data (currencies with IDR as default, platform system category/tag templates, and the default company's main wallet). `SEED_ADMIN_PASSWORD` is required only when the seed admin doesn't exist yet.

Production:

```bash
bun run build
bun run start
```

> Don't run `bun run build` while `next dev` is running — they share `.next/` and the dev server's HMR can get stuck reloading. Stop dev first, then restart it (delete `.next/` if it misbehaves).

## Environment

| Variable               | Required | Notes                                                                             |
| ---------------------- | -------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`         | yes      | Postgres URL via the transaction-mode pooler (`?pgbouncer=true`); runtime queries |
| `DIRECT_URL`           | yes      | Same database via the session-mode pooler; used for migrations                    |
| `BETTER_AUTH_SECRET`   | yes      | `openssl rand -base64 32`                                                         |
| `BETTER_AUTH_URL`      | yes      | e.g. `http://localhost:3000`                                                      |
| `NEXT_PUBLIC_SITE_URL` | no       | Site URL precedence: this → `BETTER_AUTH_URL` → `http://localhost:3000`           |
| `SEED_ADMIN_PASSWORD`  | seed     | Required only when creating the seed admin                                        |
| `SEED_ADMIN_EMAIL`     | seed     | Seed admin email (required; seed throws if unset)                                 |
| `SEED_ADMIN_NAME`      | no       | Overrides the default seed admin name                                             |
| `STORAGE_DRIVER`       | no       | Cover image storage: `local` (default, `public/uploads` on disk) or `s3`          |
| `UPLOAD_MAX_MB`        | no       | Max cover upload size in MB (default 8)                                           |
| `S3_BUCKET`            | s3       | Bucket name (must allow public reads of covers)                                   |
| `S3_REGION`            | s3       | Region (default `us-east-1`; Supabase shows the project region)                   |
| `S3_ACCESS_KEY_ID`     | s3       | Server-only access key                                                            |
| `S3_SECRET_ACCESS_KEY` | s3       | Server-only secret key                                                            |
| `S3_ENDPOINT`          | s3       | Set for S3-compatible providers (Supabase/R2/MinIO); omit for AWS S3              |
| `S3_PUBLIC_BASE_URL`   | s3       | Public cover URL base; required with `S3_ENDPOINT`, else derived for AWS          |

`.env*` files are gitignored — never commit secrets.

Cover image uploads (posts + offerings) are cropped to 16:9 and converted to WebP server-side (sharp), then stored via `STORAGE_DRIVER`: the default `local` driver writes to `public/uploads/` (gitignored; needs a writable, persistent filesystem — single-server deploys), or `s3` stores in any S3-compatible service — **Supabase Storage works through its S3 protocol** (endpoint, region, and access keys from Dashboard → Storage → Settings → S3; see `.env.example`), as do Cloudflare R2 and MinIO. Deleting/replacing a post or offering deletes its stored cover so no images are orphaned.

## Commands

| Command                            | What it does                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`                      | Dev server at http://localhost:3000                                                                                 |
| `bun run build`                    | Production build (`next build` — not `bun build`)                                                                   |
| `bun run start`                    | Production server                                                                                                   |
| `bun run lint`                     | ESLint                                                                                                              |
| `bun run typecheck`                | `tsc --noEmit`                                                                                                      |
| `bun run format`                   | Prettier over all TS/TSX (**rewrites everything** — prefer `bunx prettier --write <files>` for targeted formatting) |
| `bun run db:generate`              | Regenerate Prisma client (after schema edits, before migrating)                                                     |
| `bun run db:migrate --name <name>` | Create + apply a migration (`prisma migrate dev`)                                                                   |
| `bun run db:seed`                  | Seed features, roles, admin, and sample content                                                                     |

Suggested verification order: `bun run lint && bun run typecheck && bun run build`, plus `git diff --check`. There are no automated tests or CI configured yet.

## Routes

Route groups add no URL segments; `app/(private)/layout.tsx` adds the sidebar, `app/(public)/layout.tsx` the public header.

**Public** (no login required)

- `/` — landing page (product hero + feature overview)
- `/posts` — all published (indexable) posts; `?query=` search and repeated `?tag=` multi-tag filters, `?page=` pagination
- `/post/[slug]` — article (published only; drafts 404), SEO metadata + JSON-LD
- `/login`, `/register`

**Private** (login required; `/admin/*` additionally checks role features)

- `/dashboard`, `/profile` (own public name/byline settings)
- `/admin/posts` (+ `/new`, `/[id]/edit`) — post management table & editor
- `/admin/tags` (+ create/edit), `/admin/members` (company members), `/admin/roles` (+ create/edit), `/admin/company` (company + blog + store settings), `/admin/offerings` (+ create/edit with workflow builder), `/admin/orders` (+ Log Sale, order detail), `/admin/tasks`, `/admin/clients`, `/admin/finance/{categories,tags}` (finance dictionaries)
- `/platform/companies`, `/platform/features` (read-only; features are registered by the seeder only), `/platform/currencies` — platform super-admin only
- `/company/[slug]/shop` (+ `[offeringSlug]`) — public company storefront for published offerings
- `/account/orders` (+ `[id]`) — client portal (session-only, independent of company membership)

"posts" is the canonical term throughout; no legacy "blog" URLs exist.

## Project structure

```
app/
  (public)/        landing, login/register, /posts, /post/[slug], /company/[slug] (+ /shop)
  (private)/       dashboard, profile, finance, admin/* (tenant), platform/* (super-admin)
  (client)/        /account/orders client portal
  api/             Better Auth handler, generated social covers
  sitemap.ts, robots.ts
components/
  ui/              shadcn primitives (Base UI)
  shared/          tables, headers, sidebar/nav, editor, loading primitives
  posts/           post/tag forms + tables, view tracker
  commerce/        offerings, orders, tasks, workflows, booking, manual sales
  finance/         wallets, transactions, category/currency admin
  admin/           members, roles, company settings
  auth/            login, register, profile, onboarding
  public/          public header, post cards/filters
  platform/        platform-admin UI
  dashboard/, seo/
lib/
  auth/            Better Auth server config, session/feature guards, auth client
  posts/           post/tag mutations, public + admin queries, author byline
  access/          roles, member/user management
  companies/       company provisioning, blog visibility
  commerce/        offerings, orders, workflow logic
  finance/         ledger, money, wallets, transactions, admin
  analytics/       view stats, dashboard stats
  actions/         server actions (thin adapters over the lib domains)
  validations/     Zod schemas
  *.ts             shared utils: table-query, content, storage, site, ...
prisma/
  schema.prisma, migrations/, seed.ts
hooks/             shared hooks (e.g. use-mobile)
```

## Development notes

- **Public routes are Server Components** — never add `"use client"` there. Private pages prefer Server Components; client components only for state/events/effects. Keep client boundaries as small leaves.
- Forms use shadcn `FieldGroup` + `Field` (not `Form`); class merging via `cn(...)` from `@/lib/utils`.
- Add UI components with `bunx shadcn@latest add <name>` (component docs: <https://ui.shadcn.com/docs/components>), landing in `components/ui/`. This project uses Base UI variants — use `render={...}` and `nativeButton={false}` when a `Button` renders a `Link`.
- After editing `prisma/schema.prisma`: `bun run db:generate`, then `bun run db:migrate --name <name>` (migrations run through `DIRECT_URL`; apply only against a database you intend to change).
- Feature registration is seeder-only; the admin Features page is read-only. Role keys are immutable once created.

## Using components

```tsx
import { Button } from "@/components/ui/button"
```
