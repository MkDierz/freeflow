# Freeflow — Implemented Features

Inventory of user-facing features currently in the codebase. **Update this file in the same change whenever a feature is added, removed, or renamed** (routes, labels, behaviors). For agent rules and invariants see `AGENTS.md`; for setup see `README.md`.

Canonical term: **posts** (not "blog").

## Public site

- **Header** (public layout): "Freeflow" wordmark → `/`; **Posts** link → `/posts`; **Companies** link → `/companies`; right-side button is **Dashboard** → `/dashboard` when logged in, **Login** → `/login` when logged out — decided server-side per request (`getPublicSession`), so the correct button ships in SSR HTML and public routes render dynamically (no ISR/client session hook).
- **Landing page (`/`)**: static product hero ("Publish, sell, and keep the books in one workspace") with "Browse posts" + "Create account" CTAs and a four-card feature overview (posts & company blogs, company shops, orders & workflows, finance ledger). No database access from the page itself (the header's session check does query the DB).
- **Posts list (`/posts`)**: all published, indexable posts from publicly visible company blogs, newest first (fixed page size 9).
- **Companies directory (`/companies`)**: lists every public, non-disabled company blog (display name, description, published post count) with a **Visit blog** button and a **Visit shop** button when the store is public; linked from the public header and the sitemap. Makes company blogs reachable by clicking even before they have a published post.
- **Company blogs (`/company/[slug]`, `/company/[slug]/[postSlug]`)**: each company has its own blog at its slug. The blog header shows the company's configured public blog name (or company name) and description. Visibility is company-controlled: **Public** (anyone, indexable, in sitemap), **Private** (signed-in company members only, `noindex`, excluded from sitemap/global list), or **Disabled**. Slugs are unique per company, so companies can reuse post slugs freely.
- **Company shop (`/company/[slug]/shop`, `/company/[slug]/shop/[offeringSlug]`)**: each company's storefront for published products, services, and bundles (separate visibility from the blog: Public anyone, Private members + existing clients, Disabled → 404; shop-branded with configured display name/description). Offering pages show price/currency, processing-time estimate, bundle contents, and client-visible workflow steps, with `Product`/`Service` + `Offer` JSON-LD. Sitemap includes public shops and their published offerings. A "Visit our shop" button appears on the company blog when a public store exists. Booking requires login; logged-in clients book from the offering page (quantity, needed-by date, phone, requirements note).
  - Search (debounced, right-aligned, clear ✕/Esc) across title/slug/excerpt/tags/author name.
  - Multi-select **Tags** filter (AND semantics: post must carry every selected tag), shown as removable pills on their own row with Clear filters.
  - Simple pagination: **Previous / "Page X of Y" / Next** (disabled at bounds), result count, empty state with clear-filters action.
  - Cards show cover image (or placeholder), title, excerpt, "Written by … · **Company**" (the company links to its blog), date, and tag chips linking to `/posts?tag=…`.
- **Post page (`/post/[slug]`)**: server-rendered article page (rendered per request — no ISR) for the **default company** (`freeflow`); other companies' posts live under `/company/[slug]/[postSlug]` with a company publisher in JSON-LD.
  - Cover image (eager, high fetch priority), title, excerpt, "Written by \<profile public name\>", Published/Updated dates, tag badges in the header linking to the filtered `/posts` list (no duplicate tag row at the bottom), "Back to posts".
  - Rich-text body sanitized server-side; views counted by `PostViewTracker` with a 30-minute per-slug cooldown (anonymous visitor id kept in `localStorage`), rolling into lifetime `PostStat` plus per-day `PostDailyStat` (see Analytics).
  - Drafts and missing slugs return true 404s. `noIndex` posts remain reachable by URL but carry `noindex,nofollow` and are excluded from `/posts` and the sitemap.
- **SEO**: per-post metadata (absolute `seoTitle` or title, `seoDescription` or excerpt, canonical override or `/post/[slug]`, robots from `noIndex`, Open Graph article + Twitter), escaped `BlogPosting` JSON-LD (`components/seo/article-json-ld.tsx`), Geist fonts, `metadataBase` from site URL env, `htmlLimitedBots` so metadata lands in the initial `<head>`.
- **Generated title covers**: when a post/offering has **no** cover image, the on-page hero shows a deterministic gradient band with the title (posts) or a decorative gradient band (offerings), and `og:image`/JSON-LD fall back to a generated dev.to-style title cover (`/api/social-covers/post/[id]` and `/api/social-covers/offering/[id]`, `ImageResponse`; palette hashed from title+id so hero and social image match; immutable cache, versioned by `updatedAt`). Routes serve only PUBLIC blogs/stores with published content — everything else 404s so titles never leak.
- **Sitemap / robots**: `/sitemap.xml` lists `/`, `/posts`, `/companies`, public company blogs (`/company/[slug]`), and published indexable posts from public blogs with real `updatedAt` lastmod; robots allows all crawlers plus AI crawlers (GPTBot, ClaudeBot, PerplexityBot) on `/posts` + `/post/`, disallows `/admin/`, `/platform/` and `/api/`.
- **Images**: `next/image` with `remotePatterns` allowing `https://placehold.co/**` plus the S3 cover host derived from `S3_PUBLIC_BASE_URL`/`S3_BUCKET` (add a pattern before using any other external cover-image host).
- **Cover image storage**: posts + offerings accept a cover URL **or an upload** (`UploadCoverButton` beside the URL field). Uploads run through a server action (feature-gated `posts`/`offerings`, MIME jpeg/png/webp, `UPLOAD_MAX_MB` default 8) that crops to 16:9 (the rendered cover aspect everywhere) at ≤1600×900 and converts to WebP q78 with sharp, then stores via `STORAGE_DRIVER`: `local` (default) writes to gitignored `public/uploads/` served same-origin at `/uploads/...` (needs a writable persistent filesystem); `s3` stores in any S3-compatible service — **Supabase Storage via its S3 protocol** (endpoint/region/keys from Dashboard → Storage → Settings → S3), plus AWS S3, Cloudflare R2, MinIO (custom endpoints require `S3_PUBLIC_BASE_URL`). Cover validation accepts absolute http(s) URLs or app-relative `/uploads/...` paths; OG/JSON-LD image URLs are absolutized. Deleting or replacing a post/offering cover deletes the stored object after the DB commit (retried, logged; external URLs never touched) so no images are orphaned.
- **404 pages**: custom not-found UI per area — root fallback (unmatched URLs, public header), public (`/post/[slug]` misses, "Browse posts" actions), and private (missing records on edit pages, inside the sidebar layout with Dashboard/Finance actions). All are server-rendered with a 404 status.

## Authentication & profiles

- **Register / login** with Better Auth email+password (`/register`, `/login`); sessions via cookie, 7-day expiry.
- **Onboarding (`/onboarding`)**: a signed-in user with no company membership is redirected here to create their first company (becoming its admin). Joining an existing company happens via add-by-email from a company admin (Members page) — the company then appears in the workspace switcher.
- **Multi-company memberships**: one user can belong to many companies, with a different role per company (`CompanyMembership`). The sidebar header shows the active company; the workspace switcher (when the user has 2+ companies) changes it (validated server-side per request; the active company cookie is never trusted on its own).
- **Client accounts (`/account/orders`)**: the same user account can also be a **client** of any company (separate from staff membership — `CompanyClient`). The client portal is independent of the active-company switcher and onboarding: order list + detail with payment instructions, "I've paid" claim submission, live workflow progress (client-visible steps), client-action steps (approve/decline with notes), and activity history. A membership-less user can buy without creating a company; a staff member can also buy from their own company.
- **Disabled accounts** are bounced to `/login?disabled=1` on private routes and treated as logged out in the public header.
- **Nav user menu**: real name/email/avatar passed down from the private layout (session resolved server-side; no client session fetch), avatar with initials fallback, **Account** → `/profile`, working **Log out**. Sidebar nav links use `next/link` (client-side transitions, no full reloads).
- **Profile (`/profile`)**: edit full name and optional public name (blank = fall back to full name), email read-only, live "Written by …" preview. Public name is the byline source for all of the user's posts (OG + JSON-LD included) and updates revalidate the public pages.

## Admin shell

- **Sidebar** navigation built dynamically from the signed-in user's role features **within the active company**, grouped into labeled sections — Workspace (Dashboard), Content (Posts, Tags), Commerce (Offerings, Workflows, Orders, My Tasks, Clients), Finance (Overview, Categories, Tags), Access (Members, Roles, Company Settings) — plus a platform-only Platform section (Companies, Features, Currencies) for super admins. Collapsible/mobile sheet behavior. Sidebar header shows the Freeflow brand mark above the active company workspace switcher.
- **Page headers** (`SiteHeader`) with title, an optional back arrow to the parent table on create/edit/detail pages, and optional right-side actions.
- **Reusable server data tables** (`ServerDataTable`) used by Posts, Tags, Users, Roles, Features: server-side filtering/sorting/pagination, all state in URL query params (survives reload), page-size selector.
- **Searchable combobox pickers** (`FieldCombobox`, shadcn/Base UI Combobox) for all value dropdowns — currencies, categories, roles, visibilities, workflow templates, order actions, table filters, company switcher, post filters. Options filter as you type with a checkmark and empty state; action/delete menus remain `DropdownMenu`.
- **Formatted money inputs** (`MoneyInput`): offering price, transaction amount/source amount, and wallet initial balance show a currency prefix and thousands separators (e.g. `Rp 100,000`) while submitting the canonical raw decimal string via a hidden field — server-side `Prisma.Decimal` math and validation are unchanged.
- **Sectioned long forms** (`FormSections` + `useScrollSpy`): sticky section rail (horizontal chips on mobile) with scrollspy highlight and smooth jump, used on PostForm (Content / Publishing & tags / Cover image / SEO overrides), Company Settings (Company / Blog / Branding), and OfferingForm (Details / Cover image / Price & processing / Bundle components when applicable / Workflow). All sections stay in one form so server validation errors appear in place.

### Shared table filter UX

- Always-visible debounced **search**, pinned to the right of the toolbar row.
- **Apply Filter** dropdown reveals picker filters (status, tag multi-select, owner, role, usage…) as removable pills on a second row, with a **Clear filter** button and an active-count badge on the button.
- Skeleton fallbacks while filters hydrate (no layout pop-in).

## Loading & feedback

- **Route fallbacks**: `app/(private)/loading.tsx` (generic page skeleton), `app/(private)/dashboard/loading.tsx` (chart/cards/lists placeholders), and `app/(client)/loading.tsx` (centered spinner) — instant, prefetched Suspense fallbacks; the sidebar layout stays interactive. Public routes intentionally have no fallbacks (fast SSR).
- **Streaming**: the dashboard (chart, stat cards, commerce counters) and the finance overview (wallets + summary) render their shell immediately and stream data sections in behind `<Suspense>` with matching skeletons.
- **Shared primitives**: `components/loading.tsx` — `Spinner`, `HeaderBarSkeleton`, `PageSkeleton`, `CardGridSkeleton`, `WalletGridSkeleton`, `ChartSkeleton` — built on the `Skeleton` primitive (animate-pulse) + `Loader2Icon` (animate-spin); table filter controls keep their debounce/pending spinners.
- **Gaps**: admin list tables still await queries inline (no per-table Suspense yet); no pending dim on the table body during filter transitions.

## Admin: Dashboard (`/dashboard`)

- Shell renders immediately; chart, stat cards, and commerce counters stream in behind `<Suspense>` with skeleton fallbacks (see Loading & feedback).
- Stat cards: published/draft post counts, tag counts (incl. unused), total views.
- **Views chart**: site-wide views + unique visitors per day for the last 7/30/90 days (`?range=`), CSS bars with zero-filled days.
- Recently updated posts (5) and top posts by views (5) lists.
- Quick actions: New Post, New Tag, View Posts.
- **Commerce counters** (permissions-aware, for `orders`/`tasks`/`payments` holders): active orders, payments awaiting verification, my overdue tasks, and blocked tasks — each linking to the filtered operations view.

## Admin: Posts (`/admin/posts`)

- **Table**: Title & Slug, Status (Published/Draft badge), Author (profile-derived), Tags (chips linking to single-tag filtered view), Last Updated, row actions (View Live when published, Edit, Delete with confirmation dialog).
- **Filters**: search, status (all/published/draft), **multi-select Tag** (AND), **Owner** (company admins only). All posts/tags are scoped to the active company; writers manage the company's posts (not only their own).
- **Create/edit form** (`/admin/posts/new`, `/[id]/edit`):
  - Title with auto-generated editable slug preview; excerpt; Tiptap rich-text editor (headings H2/H3, bold, italic, lists, links, blockquote, code).
  - Metadata card: Published switch, No-index switch, comma-separated shared tags, cover image (URL **or upload** — uploads are server-cropped to 16:9 and converted to WebP) + alt (required with image), author shown read-only from profile.
  - SEO overrides accordion: SEO title (60-char counter), SEO description (160-char counter), canonical URL.
  - Validation errors per field, pending/saved states; edit page shows lifetime view-count badge, **View public** button for published posts, and a per-post daily views/uniques chart (7/30/90 days).
- **Rules**: slug uniquified automatically **within the company**; HTML sanitized on save (links http/https/mailto only); `publishedAt` set on first publish only; `updatedAt` changes only on real edits (no-op saves don't touch it, views never do); create/update/delete revalidate public + company blog + sitemap paths. Any member with the `posts` feature manages the company's posts (author byline still derives from the post author); cross-company IDs return not-found (enforced server-side on reads and mutations).

## Admin: Tags (`/admin/tags`)

- **Table**: name/slug, post count, last updated, Edit/Delete actions.
- **Filters**: search, usage (all/used/unused).
- **Create/edit form**: name, slug (auto from name), description.
- **Rules**: tags belong to the company (slug unique per company) and are shared by its members; deleting a tag is blocked while any company post uses it.

## Admin: Members (`/admin/members`, feature-gated)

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

## Commerce settings (in Company Settings, feature `company-settings`)

- Store visibility (Public/Private/Disabled, independent of blog), store display name/description, manual payment instructions shown to clients after booking, and default sales wallet/category used when verifying payments.

## Admin: Offerings (`/admin/offerings`, feature `offerings`)

- **Store visibility alert**: when the storefront is disabled (or store settings were never created) and the company has published offerings, an alert at the top of the page explains that customers can't see them and links to Company Settings to enable the shop.
- **Table**: title/slug, type (Product/Service/Bundle), status, price, processing time, order count, updated; quick Publish/Unpublish/Archive actions; search + status/type filters (all state in URL).
- **Create/edit form**: title, slug (auto from title, unique per company), type, summary, sanitized rich-text description, cover image (URL **or upload** — same 16:9 WebP pipeline as posts) + alt (required with image), price + currency (active `FinanceCurrency`, money-as-string at currency scale), processing time (days + optional label), payment timing (**before fulfillment** vs **before completion/handover**), featured flag, sort order, and intent buttons (Save draft / Publish / Save & archive).
- **Edit page header**: back-to-offerings arrow plus a **View public** button (opens `/company/[slug]/shop/[offeringSlug]` in a new tab) when the offering is published and the storefront is enabled — matching the post edit page.
- **Delete**: offerings with **no orders and no bundle membership** can be deleted permanently (row action with confirmation; the DB also Restricts these FKs) — the stored cover is deleted with it. Offerings with orders or bundle membership can only be archived (Delete is disabled with an explanation).
- **Bundles**: components are picked from the company's non-bundle offerings (same company, published before the bundle can publish, no nested bundles); the bundle carries its own price.
- **Workflow builder**: ordered steps (name, instructions, actor type Staff/Assignee/Project Manager/Client, client-visible, starting step, requires-payment, estimated minutes) with move/remove, a **Generate sequential flow** helper, and a transitions editor (from/to step, label, kind, note-required). Loops and backward edges are first-class (e.g. Client review → Decline → Design; Bug fixing → Testing). Publishing validates the full graph (exactly one start, reachable steps, outgoing transitions); drafts may be partial. Editing an offering never affects existing orders — they snapshot price/workflow at purchase.
- **Workflow templates** (live link): the offering's Workflow card toggles between **Custom workflow** (the builder above) and **Use a template** (picker of the company's reusable templates). Template-linked offerings run the template's graph — template edits propagate to them (orders still snapshot at creation); saving a linked offering clears any custom definitions and skips graph validation (templates are validated on their own save). **Copy template to custom** detaches by copying the current template graph into the builder.

## Admin: Workflows (`/admin/workflows`, feature `offerings`)

- Company-scoped **reusable workflow templates**: list (name, description, step count, attached-offering count), create/edit editor (name + description + the shared workflow builder), and delete (blocked while any offering references the template — the delete button disables with an explanation, and a Restrict FK backs it up; steps/transitions cascade). Templates are attached to offerings from the offering form's workflow picker.

## Admin: Orders (`/admin/orders`, features `orders`/`tasks`/`payments`)

- **Table**: offering + client, total, fulfillment status, payment status, current workflow step, PM, created; filters for search/status/payment/type/current step (all server-side, URL state).
- **Log Sale (`/admin/orders/new`)**: staff creates an order for an existing client or a walk-in client (name/email/phone snapshot, no account needed), quantity + optional total override, requirements note/requested date. With the `payments` feature the sale can be **recorded as paid now**, which creates the finance income transaction atomically in the same DB transaction (wallet in the offering currency + sales category); otherwise it stays unpaid until verified. The creator becomes PM by default.
- **Order detail**: client/sale snapshot, bundle lines, PM assignment, step assignees, payment panel (client claim reference, verification form with wallet/category/occurred-at, linked finance transaction), workflow timeline with per-step visits, authorized transition actions (step-actor rules: client steps are buyer-only; PM/assignee/staff rules server-side), required-task completion gate with PM/admin override, tasks grouped by step, full history/audit trail, and cancellation (paid orders book a refund expense and need the `payments` feature).
- **Payments are manual**: clients submit a payment reference ("I've paid"); staff with `payments` verify → exactly one linked `FinanceTransaction` (unique on the order) is created through the existing Decimal ledger, the order becomes `PAID`, and fulfillment activates (upfront) or unblocks (before-completion). Sale-linked finance transactions are locked from ordinary finance edit/delete.
- **Workflow engine**: orders clone the effective workflow graph into snapshots at creation — the linked template's graph when the offering is template-linked, otherwise the offering's own definitions; transitions complete/re-activate steps (loops increment visit count and keep prior tasks/history), terminal transitions complete the order, payment-gated steps cannot finish before verification, and decline/revert transitions can require notes.

## Admin: Tasks (`/admin/tasks`, feature `tasks`) + Clients (`/admin/clients`, feature `orders`)

- **My Tasks**: cross-order work queue (mine/all/blocked/overdue/unassigned scopes, status filter, search) with priority, assignee, due dates (overdue flagged), and inline status changes. Workers (`tasks` only) see only tasks assigned to them; PMs/orders users see company-wide.
- **Tasks on orders**: create top-level tasks and one-level subtasks per workflow step (or general order tasks) with assignee, priority, due date, required flag; step completion is gated on required tasks of the current visit; "Clone tasks from previous visit" restarts work after a loop-back.
- **Clients**: company client list (account holders vs walk-in, contact, order counts) with search.

## Platform: Features (`/platform/features`, **platform super-admin only**, read-only)

- Read-only table of registered features (key, name, description, mapped roles) with search. Features are **created only by the seeder** — there is intentionally no create/edit UI.

## Platform: Companies (`/platform/companies`, **platform super-admin only**)

- Every company on the deployment: slug/blog path, visibility, member/post/wallet counts, Active/Disabled status, and an enable/disable toggle (`setCompanyDisabled`). A disabled company blocks all its members immediately. Super admins manage companies + platform data but do **not** automatically read tenant data (membership required).

## Finance (`/finance`, feature-gated per company)

Company finance tracker, **shared by all members with the `finance` feature in the active company** (server checks the actor's membership + feature on every read/mutation; `createdById` is audit-only). Lazy per-company setup on first finance entry by any finance member: a main wallet in the default currency plus membership links to all system categories/tags.

- **Overview (`/finance`)**: wallet cards (balance, main/archived badges, initial balance, transaction count) with per-wallet actions, archived wallets section, and a **this-month summary per currency** (income, expenses, net excluding transfers; adjustments shown separately).
- **Wallets (`/finance/wallets`, `/new`, `/[id]/edit`)**: create (active currency, initial balance at the currency's scale, optional make-main), edit name (currency immutable; initial balance locked once transactions exist), **Set main** (exactly one main wallet; the main wallet cannot be archived), **Archive/Restore**, and **Adjust balance** (enter the real-world balance; the delta is booked as an Adjustment transaction in the system `adjustment` category). Negative balances are allowed (overdraft/credit tracking).
- **Transactions (`/finance/transactions`, `/new?mode=transfer`, `/[id]/edit`)**: server table with search on note, wallet/type/category filters (a parent category includes its subcategories), multi-tag filter (OR default, AND toggle), date-range filter, sorting, offset pagination — all state in URL params. **Summary cards** above the table follow the same filters per currency, exclude transfers from income/expense, and toggle whether adjustments fold into Net. Create/edit income, expenses, and wallet-to-wallet **transfers** (paired legs; same-currency amounts may be implicit, cross-currency amounts entered per leg); edit/delete rules enforced server-side (transfer wallets frozen; deleting either leg deletes both; adjustments keep their wallet/category). Categories can be created inline in the form (root or subcategory). Amounts are entered per currency scale and stored as `DECIMAL(19, 4)`; transaction times are SITE_TIMEZONE wall-clock.
- **Categories (`/finance/categories`)**: the company's visible category tree (roots + subcategories, max depth 2) with transaction counts; create root/subcategory; hide/unhide **per membership** (hidden parents hide their subcategories too). The system Transfer/Adjustment categories cannot be hidden. Category definitions are company dictionaries (system templates are platform-owned, `companyId = null`); members can create and hide/unhide their links.
- **Commerce sales**: verified client payments and staff-logged paid sales book `INCOME` transactions (default category `sales`, tag `sale`) atomically with the order via `lib/finance/ledger.ts`; the transaction is linked 1:1 to the order (`Order.financeTransactionId` unique) and locked against ordinary edit/delete in Finance. Paid-order cancellation books a `refunds` expense instead of deleting the sale.

## Admin: Finance reference data

- **Currencies (`/platform/currencies`, platform super-admin only)**: global table (code, name, symbol, decimal places, wallet count, Default/Active badges) with create/edit forms. Exactly one default currency (used for new companies' main wallets; seeded default IDR); the default must stay active. Deletion is blocked while any wallet uses the currency — deactivate instead.
- **Categories (`/admin/finance/categories`, feature `finance-admin` in the active company)**: the company's dictionary (roots with indented subcategories) with rename/reparent (max depth 2) and delete. System categories cannot be deleted; Transfer/Adjustment cannot be renamed or moved; categories with subcategories or transactions cannot be deleted. No merge in v1.
- **Tags (`/admin/finance/tags`, feature `finance-admin`)**: company slug list with rename and delete-unreferenced.

## Access control model

- Tenancy: `Company` + `CompanyMembership` (one role per membership) + per-company `Role`/`RoleFeature`. `User.isPlatformAdmin` is the platform super admin (companies, currencies, features) — not a tenant role. Effective tenant permissions come from the membership's **enabled** role only (disabled user/membership/role/company grant nothing in that company) via the tenant context in `lib/auth/session.ts` (`getTenantContext` / `requireTenant` / `requireFeature` / `requireFinanceFeature` / `requirePlatformAdmin`). The active company is chosen by a validated cookie + fallback to the first membership; every query is scoped by `companyId` server-side.
- Feature keys: tenant — `posts`, `tags`, `dashboard`, `finance`, `finance-admin`, `users` (Members), `roles`, `company-settings`, `offerings`, `orders`, `tasks`, `payments`; platform-only — `features`, `companies` (gated by `isPlatformAdmin`, not by role features). Sidebar entries and every private page + mutation check these server-side; hiding nav is never the enforcement. Finance requires the `finance` feature (company admin role includes it; the `finance` role has dashboard + finance + `payments`). Commerce: `offerings` manages catalog/workflows, `orders` manages sales/clients/assignments, `tasks` works assigned tasks (workers are scoping-limited to their assignments server-side), `payments` verifies manual payments into finance. The client portal (`/account/orders`) is **not** tenant-gated — it scopes strictly by `buyerUserId`, so one account can be staff (one role per company) and a client of any company at once.
- Seeded per company: `admin` (all tenant features), `writter` (spelling intentional: dashboard + posts + tags), `finance` (dashboard + finance + payments), `pm` (Project Manager: dashboard + offerings/orders/tasks), `worker` (dashboard + tasks), `pm-worker` (combined PM/worker template, since a membership holds exactly one role). The seed admin is additionally platform super admin of the default `freeflow` company. Existing companies receive the commerce features/roles via migration backfill + seeder provisioning.
- Cross-company isolation is by construction: post/tag/wallet/transaction/category lookups are scoped to the active company, so another company's IDs behave as not-found (verified by integration script + browser).

## Data & platform

- **PostgreSQL on Supabase** via Prisma: `DATABASE_URL` (transaction pooler, runtime) + `DIRECT_URL` (session pooler, migrations). Single baseline migration in `prisma/migrations`.
- **Better Auth** with Prisma adapter (`publicName` additional field), email/password.
- **Seed** (`bun run db:seed`): feature catalog (incl. `offerings`/`orders`/`tasks`/`payments`), default `freeflow` company with cloned template roles (`admin`/`writter`/`finance`/`pm`/`worker`/`pm-worker`), admin user as platform super admin + company admin (password from `SEED_ADMIN_PASSWORD` when creating), sample post + tags in the default company, finance currencies (IDR default, USD, EUR), platform system category/tag templates, and the seed admin company's main wallet. Commerce starts disabled per company (store visibility `DISABLED`) until enabled in Company Settings.
- **Views analytics**: lifetime per-post counts in `PostStat`; daily rollups in `PostDailyStat` (views + unique views per post per calendar day, `@db.Date` in `SITE_TIMEZONE`, default `Asia/Jakarta`). A view is recorded by the public post page tracker (30-minute per-slug client cooldown) with an anonymous `localStorage` visitor UUID validated server-side; uniqueness is claimed server-side via `PostVisitorDaily` (first visit per post per day), so uniques are 1 per browser id per post per day. Invalid/missing visitor ids still count as views but never as uniques. Daily history starts at deploy (lifetime `PostStat` totals include earlier views). Charts shown on the dashboard and each post's edit page.
- **Theming**: light/dark via `next-themes`, Tailwind v4 semantic tokens with a deep pine green brand palette (primary buttons, focus rings, active sidebar item, green chart ramp).

## Not implemented (known gaps)

- Cover-image upload (URL-only today); other external image hosts need `images.remotePatterns` entries.
- Relative/local cover-image and canonical URLs (validation accepts absolute HTTP(S) only).
- Strict 150–160-char excerpt target (current max is 300; `seoDescription` caps at 160).
- Automated tests / CI (none configured; verification is lint + typecheck + build + manual browser checks).
- Finance category/tag **merge** (admin repointing) — deferred; v1 admin supports rename/reparent/delete-unused only.
- Email invitations (SMTP not configured; v1 membership is add-by-email of an already-registered user), subdomain/custom-domain company blogs (path-based `/company/[slug]` in v1), per-company currencies (currencies are platform-global in v1), and billing/plans.
- Commerce v1 limits: single-offering checkout (no cart), login required to buy (no guest checkout), full manual payment only (no gateway, deposits/partials, payment-proof uploads, taxes/discounts/shipping), no product variants or inventory decrementing, no nested bundles, in-app status only (no email/SMS notifications), and per-company storefronts only (no global marketplace).
