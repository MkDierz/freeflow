# Freeflow — Implemented Features

Inventory of user-facing features currently in the codebase. **Update this file in the same change whenever a feature is added, removed, or renamed** (routes, labels, behaviors). For agent rules and invariants see `AGENTS.md`; for setup see `README.md`.

Canonical term: **posts** (not "blog"). Legacy `/blog*` and `/admin/blogs*` URLs 308-redirect to posts equivalents.

## Public site

- **Header** (public layout): "Freeflow" wordmark → `/`; **Posts** link → `/posts`; right-side button is **Dashboard** → `/dashboard` when logged in, **Login** → `/login` when logged out (client session leaf so pages stay static/ISR).
- **Landing page (`/`)**: static hero with "Browse posts" CTA. No database access on this page.
- **Posts list (`/posts`)**: all published, indexable posts, newest first (fixed page size 9).
  - Search (debounced, right-aligned, clear ✕/Esc) across title/slug/excerpt/tags/author name.
  - Multi-select **Tags** filter (AND semantics: post must carry every selected tag), shown as removable pills on their own row with Clear filters.
  - Simple pagination: **Previous / "Page X of Y" / Next** (disabled at bounds), result count, empty state with clear-filters action.
  - Cards show cover image (or placeholder), title, excerpt, "Written by …", date, and tag chips linking to `/posts?tag=…`.
- **Post page (`/post/[slug]`)**: server-rendered article page (ISR 60s, statically generated for published posts).
  - Cover image (eager, high fetch priority), title, excerpt, "Written by \<profile public name\>", Published/Updated dates, tag badges in the header linking to the filtered `/posts` list (no duplicate tag row at the bottom), "Back to posts".
  - Rich-text body sanitized server-side; views counted by `PostViewTracker` with a 30-minute per-slug cooldown (anonymous visitor id kept in `localStorage`), rolling into lifetime `PostStat` plus per-day `PostDailyStat` (see Analytics).
  - Drafts and missing slugs return true 404s. `noIndex` posts remain reachable by URL but carry `noindex,nofollow` and are excluded from `/posts` and the sitemap.
- **SEO**: per-post metadata (absolute `seoTitle` or title, `seoDescription` or excerpt, canonical override or `/post/[slug]`, robots from `noIndex`, Open Graph article + Twitter), escaped `BlogPosting` JSON-LD (`components/seo/article-json-ld.tsx`), Geist fonts, `metadataBase` from site URL env, `htmlLimitedBots` so metadata lands in the initial `<head>`.
- **Sitemap / robots**: `/sitemap.xml` lists `/`, `/posts`, and published indexable posts with real `updatedAt` lastmod; robots allows all crawlers plus AI crawlers (GPTBot, ClaudeBot, PerplexityBot) on `/posts` + `/post/`, disallows `/admin/` and `/api/`.
- **Images**: `next/image` with `remotePatterns` currently allowing only `https://placehold.co/**` (add a pattern before using another external cover-image host).
- **404 pages**: custom not-found UI per area — root fallback (unmatched URLs, public header), public (`/post/[slug]` misses, "Browse posts" actions), and private (missing records on edit pages, inside the sidebar layout with Dashboard/Finance actions). All are server-rendered with a 404 status.

## Authentication & profiles

- **Register / login** with Better Auth email+password (`/register`, `/login`); sessions via cookie, 7-day expiry.
- **Disabled accounts** are bounced to `/login?disabled=1` on private routes and treated as logged out in the public header.
- **Nav user menu**: real session name/email, avatar with initials fallback, **Account** → `/profile`, working **Log out**.
- **Profile (`/profile`)**: edit full name and optional public name (blank = fall back to full name), email read-only, live "Written by …" preview. Public name is the byline source for all of the user's posts (OG + JSON-LD included) and updates revalidate the public pages.

## Admin shell

- **Sidebar** navigation built dynamically from the signed-in user's enabled role features (Dashboard, Posts, Tags, User Management, Role Management, Feature Management), collapsible/mobile sheet behavior.
- **Page headers** (`SiteHeader`) with title and optional right-side actions.
- **Reusable server data tables** (`ServerDataTable`) used by Posts, Tags, Users, Roles, Features: server-side filtering/sorting/pagination, all state in URL query params (survives reload), page-size selector.

### Shared table filter UX

- Always-visible debounced **search**, pinned to the right of the toolbar row.
- **Apply Filter** dropdown reveals picker filters (status, tag multi-select, owner, role, usage…) as removable pills on a second row, with a **Clear filter** button and an active-count badge on the button.
- Skeleton fallbacks while filters hydrate (no layout pop-in).

## Admin: Dashboard (`/dashboard`)

- Stat cards: published/draft post counts, tag counts (incl. unused), total views.
- **Views chart**: site-wide views + unique visitors per day for the last 7/30/90 days (`?range=`), CSS bars with zero-filled days.
- Recently updated posts (5) and top posts by views (5) lists.
- Quick actions: New Post, New Tag, View Posts.

## Admin: Posts (`/admin/posts`)

- **Table**: Title & Slug, Status (Published/Draft badge), Author (profile-derived), Tags (chips linking to single-tag filtered view), Last Updated, row actions (View Live when published, Edit, Delete with confirmation dialog).
- **Filters**: search, status (all/published/draft), **multi-select Tag** (AND), **Owner** (admins only; writers are server-scoped to their own posts and never see it).
- **Create/edit form** (`/admin/posts/new`, `/[id]/edit`):
  - Title with auto-generated editable slug preview; excerpt; Tiptap rich-text editor (headings H2/H3, bold, italic, lists, links, blockquote, code).
  - Metadata card: Published switch, No-index switch, comma-separated shared tags, cover image URL + alt (required with image), author shown read-only from profile.
  - SEO overrides accordion: SEO title (60-char counter), SEO description (160-char counter), canonical URL.
  - Validation errors per field, pending/saved states; edit page shows lifetime view-count badge, **View public** button for published posts, and a per-post daily views/uniques chart (7/30/90 days).
- **Rules**: slug uniquified automatically; HTML sanitized on save (links http/https/mailto only); `publishedAt` set on first publish only; `updatedAt` changes only on real edits (no-op saves don't touch it, views never do); create/update/delete revalidate public + sitemap paths. Admins manage all posts; writers only their own (enforced server-side on reads and mutations).

## Admin: Tags (`/admin/tags`)

- **Table**: name/slug, post count, last updated, Edit/Delete actions.
- **Filters**: search, usage (all/used/unused).
- **Create/edit form**: name, slug (auto from name), description.
- **Rules**: tags are shared with no owner; deleting a tag removes it from your own posts, but is blocked when any post you don't own uses it.

## Admin: Users (`/admin/users`, feature-gated)

- **Table**: name & email, role badges (disabled roles marked), status (Active/Disabled), created/updated.
- **Filters**: search, status, role.
- **Role assignment editor**: change other users' roles (multi-select). You cannot change your own roles (UI-disabled and server-rejected); removing the last active admin's admin role is blocked.
- **Enable/disable toggle** with confirmation. Self-disable and disabling the last active admin are blocked (UI + server).

## Admin: Roles (`/admin/roles`, feature-gated)

- **Table**: name & key, description, mapped features, user count, status, created/updated.
- **Create/edit form**: name, description, feature mapping checkboxes (existing features only). Role **key is immutable** after creation.
- **Enable/disable toggle**; **Delete** with confirmation — blocked while any user is assigned (delete available again once unused).

## Admin: Features (`/admin/features`, feature-gated, read-only)

- Read-only table of registered features (key, name, description, mapped roles) with search. Features are **created only by the seeder** — there is intentionally no create/edit UI.

## Finance (`/finance`, any signed-in user)

Personal finance tracker, isolated per user (server checks the session user on every read/mutation; no role/feature needed). Lazy setup on first visit: a main wallet in the default currency plus links to all system categories/tags — this also covers users registered before finance existed.

- **Overview (`/finance`)**: wallet cards (balance, main/archived badges, initial balance, transaction count) with per-wallet actions, archived wallets section, and a **this-month summary per currency** (income, expenses, net excluding transfers; adjustments shown separately).
- **Wallets (`/finance/wallets`, `/new`, `/[id]/edit`)**: create (active currency, initial balance at the currency's scale, optional make-main), edit name (currency immutable; initial balance locked once transactions exist), **Set main** (exactly one main wallet; the main wallet cannot be archived), **Archive/Restore**, and **Adjust balance** (enter the real-world balance; the delta is booked as an Adjustment transaction in the system `adjustment` category). Negative balances are allowed (overdraft/credit tracking).
- **Transactions (`/finance/transactions`, `/new?mode=transfer`, `/[id]/edit`)**: server table with search on note, wallet/type/category filters (a parent category includes its subcategories), multi-tag filter (OR default, AND toggle), date-range filter, sorting, offset pagination — all state in URL params. **Summary cards** above the table follow the same filters per currency, exclude transfers from income/expense, and toggle whether adjustments fold into Net. Create/edit income, expenses, and wallet-to-wallet **transfers** (paired legs; same-currency amounts may be implicit, cross-currency amounts entered per leg); edit/delete rules enforced server-side (transfer wallets frozen; deleting either leg deletes both; adjustments keep their wallet/category). Categories can be created inline in the form (root or subcategory). Amounts are entered per currency scale and stored as `DECIMAL(19, 4)`; transaction times are SITE_TIMEZONE wall-clock.
- **Categories (`/finance/categories`)**: your visible category tree (roots + subcategories, max depth 2) with transaction counts; create root/subcategory; hide/unhide (hidden parents hide their subcategories too). The system Transfer/Adjustment categories cannot be hidden. Master category definitions are shared across users (admin-managed below); users can only create and hide/unhide their links.

## Admin: Finance reference data (`/admin/finance/*`, feature `finance-admin`)

- **Currencies**: table (code, name, symbol, decimal places, wallet count, Default/Active badges) with create/edit forms. Exactly one default currency (used for new users' main wallets; seeded default IDR); the default must stay active. Deletion is blocked while any wallet uses the currency — deactivate instead.
- **Categories**: master list (roots with indented subcategories) with rename/reparent (max depth 2) and delete. System categories cannot be deleted; Transfer/Adjustment cannot be renamed or moved; categories with subcategories or transactions cannot be deleted. No merge in v1.
- **Tags**: master slug list with rename and delete-unreferenced.

## Access control model

- Many-to-many `UserRole` and `RoleFeature`. Effective permissions come from **enabled** roles only (disabled roles/users keep their links but grant nothing) via `getPermissions`.
- Feature keys: `posts`, `tags`, `dashboard`, `users`, `roles`, `features`, `finance-admin`. Sidebar entries and every `/admin/*` page + mutation check these server-side (`requireFeature` / `requireWriterFeature`); hiding nav is never the enforcement. Personal finance (`/finance/*`) is the exception: any signed-in, non-disabled user reaches it via `requireSession` + per-user ownership checks, and its sidebar entry is always shown.
- Seeded roles: `admin` (all features, all posts) and `writter` (spelling intentional: dashboard + own posts + shared tags).
- Tag deletion ownership guard and post ownership scoping as described above.

## Data & platform

- **PostgreSQL on Supabase** via Prisma: `DATABASE_URL` (transaction pooler, runtime) + `DIRECT_URL` (session pooler, migrations). Single baseline migration in `prisma/migrations`.
- **Better Auth** with Prisma adapter (`publicName` additional field), email/password.
- **Seed** (`bun run db:seed`): features, `admin`/`writter` roles + feature mappings, admin user (password from `SEED_ADMIN_PASSWORD` when creating), sample post + tags, finance currencies (IDR default, USD, EUR), system categories/tags, and the seed admin's main wallet.
- **Legacy redirects**: `/blog*` → `/posts*`, `/admin/blogs*` → `/admin/posts*` (308, query strings preserved).
- **Views analytics**: lifetime per-post counts in `PostStat`; daily rollups in `PostDailyStat` (views + unique views per post per calendar day, `@db.Date` in `SITE_TIMEZONE`, default `Asia/Jakarta`). A view is recorded by the public post page tracker (30-minute per-slug client cooldown) with an anonymous `localStorage` visitor UUID validated server-side; uniqueness is claimed server-side via `PostVisitorDaily` (first visit per post per day), so uniques are 1 per browser id per post per day. Invalid/missing visitor ids still count as views but never as uniques. Daily history starts at deploy (lifetime `PostStat` totals include earlier views). Charts shown on the dashboard and each post's edit page.
- **Theming**: light/dark via `next-themes`, Tailwind v4 semantic tokens.

## Not implemented (known gaps)

- Cover-image upload (URL-only today); other external image hosts need `images.remotePatterns` entries.
- Relative/local cover-image and canonical URLs (validation accepts absolute HTTP(S) only).
- Strict 150–160-char excerpt target (current max is 300; `seoDescription` caps at 160).
- Automated tests / CI (none configured; verification is lint + typecheck + build + manual browser checks).
- Finance category/tag **merge** (admin repointing) — deferred; v1 admin supports rename/reparent/delete-unused only.
