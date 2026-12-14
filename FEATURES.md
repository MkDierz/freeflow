# Freeflow — Implemented Features

Inventory of user-facing features currently in the codebase. **Update this file in the same change whenever a feature is added, removed, or renamed** (routes, labels, behaviors). For agent rules and invariants see `AGENTS.md`; for setup see `README.md`.

Canonical term: **posts** (not "blog"). Legacy `/blog*` and `/admin/blogs*` URLs 308-redirect to posts equivalents.

## Public site

- **Header** (public layout): "Freeflow" wordmark → `/`; **Posts** link → `/posts`; right-side button is **Dashboard** → `/dashboard` when logged in, **Login** → `/login` when logged out (client session leaf so pages stay static/ISR).
- **Landing page (`/`)**: static hero with "Browse posts" CTA. No database access on this page.
- **Posts list (`/posts`)**: all published, indexable posts from publicly visible company blogs, newest first (fixed page size 9).
- **Company blogs (`/company/[slug]`, `/company/[slug]/[postSlug]`)**: each company has its own blog at its slug. The blog header shows the company's configured public blog name (or company name) and description. Visibility is company-controlled: **Public** (anyone, indexable, in sitemap), **Private** (signed-in company members only, `noindex`, excluded from sitemap/global list), or **Disabled**. Slugs are unique per company, so companies can reuse post slugs freely.
  - Search (debounced, right-aligned, clear ✕/Esc) across title/slug/excerpt/tags/author name.
  - Multi-select **Tags** filter (AND semantics: post must carry every selected tag), shown as removable pills on their own row with Clear filters.
  - Simple pagination: **Previous / "Page X of Y" / Next** (disabled at bounds), result count, empty state with clear-filters action.
  - Cards show cover image (or placeholder), title, excerpt, "Written by …", date, and tag chips linking to `/posts?tag=…`.
- **Post page (`/post/[slug]`)**: server-rendered article page (ISR 60s, statically generated for published posts) for the **default company** (`freeflow`); other companies' posts live under `/company/[slug]/[postSlug]` with a company publisher in JSON-LD.
  - Cover image (eager, high fetch priority), title, excerpt, "Written by \<profile public name\>", Published/Updated dates, tag badges in the header linking to the filtered `/posts` list (no duplicate tag row at the bottom), "Back to posts".
  - Rich-text body sanitized server-side; views counted by `PostViewTracker` with a 30-minute per-slug cooldown (anonymous visitor id kept in `localStorage`), rolling into lifetime `PostStat` plus per-day `PostDailyStat` (see Analytics).
  - Drafts and missing slugs return true 404s. `noIndex` posts remain reachable by URL but carry `noindex,nofollow` and are excluded from `/posts` and the sitemap.
- **SEO**: per-post metadata (absolute `seoTitle` or title, `seoDescription` or excerpt, canonical override or `/post/[slug]`, robots from `noIndex`, Open Graph article + Twitter), escaped `BlogPosting` JSON-LD (`components/seo/article-json-ld.tsx`), Geist fonts, `metadataBase` from site URL env, `htmlLimitedBots` so metadata lands in the initial `<head>`.
- **Sitemap / robots**: `/sitemap.xml` lists `/`, `/posts`, public company blogs (`/company/[slug]`), and published indexable posts from public blogs with real `updatedAt` lastmod; robots allows all crawlers plus AI crawlers (GPTBot, ClaudeBot, PerplexityBot) on `/posts` + `/post/`, disallows `/admin/` and `/api/`.
- **Images**: `next/image` with `remotePatterns` currently allowing only `https://placehold.co/**` (add a pattern before using another external cover-image host).
- **404 pages**: custom not-found UI per area — root fallback (unmatched URLs, public header), public (`/post/[slug]` misses, "Browse posts" actions), and private (missing records on edit pages, inside the sidebar layout with Dashboard/Finance actions). All are server-rendered with a 404 status.

## Authentication & profiles

- **Register / login** with Better Auth email+password (`/register`, `/login`); sessions via cookie, 7-day expiry.
- **Onboarding (`/onboarding`)**: a signed-in user with no company membership is redirected here to create their first company (becoming its admin). Joining an existing company happens via add-by-email from a company admin (Members page) — the company then appears in the workspace switcher.
- **Multi-company memberships**: one user can belong to many companies, with a different role per company (`CompanyMembership`). The sidebar header shows the active company; the workspace switcher (when the user has 2+ companies) changes it (validated server-side per request; the active company cookie is never trusted on its own).
- **Disabled accounts** are bounced to `/login?disabled=1` on private routes and treated as logged out in the public header.
- **Nav user menu**: real session name/email, avatar with initials fallback, **Account** → `/profile`, working **Log out**.
- **Profile (`/profile`)**: edit full name and optional public name (blank = fall back to full name), email read-only, live "Written by …" preview. Public name is the byline source for all of the user's posts (OG + JSON-LD included) and updates revalidate the public pages.

## Admin shell

- **Sidebar** navigation built dynamically from the signed-in user's role features **within the active company** (Dashboard, Finance, Posts, Tags, Members, Roles, Company Settings, finance dictionaries), plus platform-only entries (Companies, Finance Currencies, Feature Management) for super admins. Collapsible/mobile sheet behavior. Header shows the active company with a workspace switcher.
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
- **Filters**: search, status (all/published/draft), **multi-select Tag** (AND), **Owner** (company admins only). All posts/tags are scoped to the active company; writers manage the company's posts (not only their own).
- **Create/edit form** (`/admin/posts/new`, `/[id]/edit`):
  - Title with auto-generated editable slug preview; excerpt; Tiptap rich-text editor (headings H2/H3, bold, italic, lists, links, blockquote, code).
  - Metadata card: Published switch, No-index switch, comma-separated shared tags, cover image URL + alt (required with image), author shown read-only from profile.
  - SEO overrides accordion: SEO title (60-char counter), SEO description (160-char counter), canonical URL.
  - Validation errors per field, pending/saved states; edit page shows lifetime view-count badge, **View public** button for published posts, and a per-post daily views/uniques chart (7/30/90 days).
- **Rules**: slug uniquified automatically **within the company**; HTML sanitized on save (links http/https/mailto only); `publishedAt` set on first publish only; `updatedAt` changes only on real edits (no-op saves don't touch it, views never do); create/update/delete revalidate public + company blog + sitemap paths. Any member with the `posts` feature manages the company's posts (author byline still derives from the post author); cross-company IDs return not-found (enforced server-side on reads and mutations).

## Admin: Tags (`/admin/tags`)

- **Table**: name/slug, post count, last updated, Edit/Delete actions.
- **Filters**: search, usage (all/used/unused).
- **Create/edit form**: name, slug (auto from name), description.
- **Rules**: tags belong to the company (slug unique per company) and are shared by its members; deleting a tag is blocked while any company post uses it.

## Admin: Members (`/admin/users`, feature-gated; labeled "Members")

- **Table**: the active company's members — name & email, role badge (one role per membership), membership status (Active/Disabled), created/updated.
- **Filters**: search, status, role.
- **Add member by email**: adds an already-registered user to this company with a chosen role (no email sending in v1; the user sees the company in their switcher).
- **Role editor**: set another member's single company role. You cannot change your own roles (UI-disabled and server-rejected); removing the last active admin of the company is blocked.
- **Enable/disable toggle** with confirmation — disables the **membership in this company only** (global account and other companies unaffected). Self-disable and disabling the last active company admin are blocked (UI + server).

## Admin: Roles (`/admin/roles`, feature-gated, per-company)

- **Table**: name & key, description, mapped features, member count, status, created/updated — scoped to the active company. New companies get template roles cloned in: `admin` (company admin), `writter` (spelling intentional), `finance`.
- **Create/edit form**: name, description, feature mapping checkboxes (existing tenant features only). Role **key is immutable** after creation and unique per company.
- **Enable/disable toggle**; **Delete** with confirmation — blocked while any member is assigned.

## Company Settings (`/admin/company`, feature-gated)

- Company name, blog URL slug, blog visibility (Public/Private/Disabled), public blog display name, blog description, logo URL. Public name/description brand the company blog header + metadata; visibility changes revalidate company blog pages + sitemap.

## Admin: Features (`/admin/features`, **platform super-admin only**, read-only)

- Read-only table of registered features (key, name, description, mapped roles) with search. Features are **created only by the seeder** — there is intentionally no create/edit UI.

## Platform: Companies (`/platform/companies`, **platform super-admin only**)

- Every company on the deployment: slug/blog path, visibility, member/post/wallet counts, Active/Disabled status, and an enable/disable toggle (`setCompanyDisabled`). A disabled company blocks all its members immediately. Super admins manage companies + platform data but do **not** automatically read tenant data (membership required).

## Finance (`/finance`, feature-gated per company)

Company finance tracker, **shared by all members with the `finance` feature in the active company** (server checks the actor's membership + feature on every read/mutation; `createdById` is audit-only). Lazy per-company setup on first finance entry by any finance member: a main wallet in the default currency plus membership links to all system categories/tags.

- **Overview (`/finance`)**: wallet cards (balance, main/archived badges, initial balance, transaction count) with per-wallet actions, archived wallets section, and a **this-month summary per currency** (income, expenses, net excluding transfers; adjustments shown separately).
- **Wallets (`/finance/wallets`, `/new`, `/[id]/edit`)**: create (active currency, initial balance at the currency's scale, optional make-main), edit name (currency immutable; initial balance locked once transactions exist), **Set main** (exactly one main wallet; the main wallet cannot be archived), **Archive/Restore**, and **Adjust balance** (enter the real-world balance; the delta is booked as an Adjustment transaction in the system `adjustment` category). Negative balances are allowed (overdraft/credit tracking).
- **Transactions (`/finance/transactions`, `/new?mode=transfer`, `/[id]/edit`)**: server table with search on note, wallet/type/category filters (a parent category includes its subcategories), multi-tag filter (OR default, AND toggle), date-range filter, sorting, offset pagination — all state in URL params. **Summary cards** above the table follow the same filters per currency, exclude transfers from income/expense, and toggle whether adjustments fold into Net. Create/edit income, expenses, and wallet-to-wallet **transfers** (paired legs; same-currency amounts may be implicit, cross-currency amounts entered per leg); edit/delete rules enforced server-side (transfer wallets frozen; deleting either leg deletes both; adjustments keep their wallet/category). Categories can be created inline in the form (root or subcategory). Amounts are entered per currency scale and stored as `DECIMAL(19, 4)`; transaction times are SITE_TIMEZONE wall-clock.
- **Categories (`/finance/categories`)**: the company's visible category tree (roots + subcategories, max depth 2) with transaction counts; create root/subcategory; hide/unhide **per membership** (hidden parents hide their subcategories too). The system Transfer/Adjustment categories cannot be hidden. Category definitions are company dictionaries (system templates are platform-owned, `companyId = null`); members can create and hide/unhide their links.

## Admin: Finance reference data

- **Currencies (`/admin/finance/currencies`, platform super-admin only)**: global table (code, name, symbol, decimal places, wallet count, Default/Active badges) with create/edit forms. Exactly one default currency (used for new companies' main wallets; seeded default IDR); the default must stay active. Deletion is blocked while any wallet uses the currency — deactivate instead.
- **Categories (`/admin/finance/categories`, feature `finance-admin` in the active company)**: the company's dictionary (roots with indented subcategories) with rename/reparent (max depth 2) and delete. System categories cannot be deleted; Transfer/Adjustment cannot be renamed or moved; categories with subcategories or transactions cannot be deleted. No merge in v1.
- **Tags (`/admin/finance/tags`, feature `finance-admin`)**: company slug list with rename and delete-unreferenced.

## Access control model

- Tenancy: `Company` + `CompanyMembership` (one role per membership) + per-company `Role`/`RoleFeature`. `User.isPlatformAdmin` is the platform super admin (companies, currencies, features) — not a tenant role. Effective tenant permissions come from the membership's **enabled** role only (disabled user/membership/role/company grant nothing in that company) via the tenant context in `lib/auth-session.ts` (`getTenantContext` / `requireTenant` / `requireFeature` / `requireFinanceFeature` / `requirePlatformAdmin`). The active company is chosen by a validated cookie + fallback to the first membership; every query is scoped by `companyId` server-side.
- Feature keys: tenant — `posts`, `tags`, `dashboard`, `finance`, `finance-admin`, `users` (Members), `roles`, `company-settings`; platform-only — `features`, `companies` (gated by `isPlatformAdmin`, not by role features). Sidebar entries and every private page + mutation check these server-side; hiding nav is never the enforcement. Finance requires the `finance` feature (company admin role includes it; the `finance` role has dashboard + finance only).
- Seeded per company: `admin` (all tenant features), `writter` (spelling intentional: dashboard + posts + tags), `finance` (dashboard + finance). The seed admin is additionally platform super admin of the default `freeflow` company.
- Cross-company isolation is by construction: post/tag/wallet/transaction/category lookups are scoped to the active company, so another company's IDs behave as not-found (verified by integration script + browser).

## Data & platform

- **PostgreSQL on Supabase** via Prisma: `DATABASE_URL` (transaction pooler, runtime) + `DIRECT_URL` (session pooler, migrations). Single baseline migration in `prisma/migrations`.
- **Better Auth** with Prisma adapter (`publicName` additional field), email/password.
- **Seed** (`bun run db:seed`): feature catalog, default `freeflow` company with cloned template roles (`admin`/`writter`/`finance`), admin user as platform super admin + company admin (password from `SEED_ADMIN_PASSWORD` when creating), sample post + tags in the default company, finance currencies (IDR default, USD, EUR), platform system category/tag templates, and the seed admin company's main wallet.
- **Legacy redirects**: `/blog*` → `/posts*`, `/admin/blogs*` → `/admin/posts*` (308, query strings preserved).
- **Views analytics**: lifetime per-post counts in `PostStat`; daily rollups in `PostDailyStat` (views + unique views per post per calendar day, `@db.Date` in `SITE_TIMEZONE`, default `Asia/Jakarta`). A view is recorded by the public post page tracker (30-minute per-slug client cooldown) with an anonymous `localStorage` visitor UUID validated server-side; uniqueness is claimed server-side via `PostVisitorDaily` (first visit per post per day), so uniques are 1 per browser id per post per day. Invalid/missing visitor ids still count as views but never as uniques. Daily history starts at deploy (lifetime `PostStat` totals include earlier views). Charts shown on the dashboard and each post's edit page.
- **Theming**: light/dark via `next-themes`, Tailwind v4 semantic tokens.

## Not implemented (known gaps)

- Cover-image upload (URL-only today); other external image hosts need `images.remotePatterns` entries.
- Relative/local cover-image and canonical URLs (validation accepts absolute HTTP(S) only).
- Strict 150–160-char excerpt target (current max is 300; `seoDescription` caps at 160).
- Automated tests / CI (none configured; verification is lint + typecheck + build + manual browser checks).
- Finance category/tag **merge** (admin repointing) — deferred; v1 admin supports rename/reparent/delete-unused only.
- Email invitations (SMTP not configured; v1 membership is add-by-email of an already-registered user), subdomain/custom-domain company blogs (path-based `/company/[slug]` in v1), per-company currencies (currencies are platform-global in v1), and billing/plans.
