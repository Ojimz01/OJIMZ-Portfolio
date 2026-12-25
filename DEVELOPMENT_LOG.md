# OJIMZ Portfolio — Development Handover Log

This document is the handover record for the next development session. Read it before
changing code so work continues from the current state instead of starting over.

- **Live site:** https://ojimz-portfolio.vercel.app/
- **Repository:** https://github.com/Ojimz01/OJIMZ-Portfolio
- **Production branch:** `main` (existing Vercel GitHub integration deploys this branch)
- **Stack:** static HTML5 / CSS3 / vanilla JS for the website; dependency-free Node.js
  Vercel serverless functions for analytics. No `package.json` and no frontend build step.
- **Identity:** white / violet / silver editorial design for Daniel Yahaya (OJIMZ).
  Preserve branding, content, links, sections, domain and Vercel project.

## Current Status (end of this session)

- CV and restrained animations are live. The analytics implementation is deployed, but
  production analytics and admin authentication are not configured yet (verified during
  the continuation review below).
- The last polish pass in this session adds: scroll-aware header state, magnetic primary
  buttons, smooth animated mobile menu with staggered items, single window blur handler
  for tilt reset, and complete `data-analytics-project` attribution on all three
  project cards in `projects.html`.
- `README.md` project structure and notes are refreshed; this `DEVELOPMENT_LOG.md` is
  added as the handover record.
- **Outstanding manual step:** configure the analytics/admin environment variables in
  the existing Vercel project and create the administrator account (see below).

## Completed Features

### CV / Resume
- `assets/docs/Daniel-Yahaya-CV.pdf`: verified two-page A4 CV for Daniel Yahaya (OJIMZ),
  selectable Type1 Helvetica text, 13 clickable `/Link` annotations, `Page X of 2`,
  18,399 bytes, SHA256 `04f06ed938b21cd6678f7aaad674940804187acce620cdc96aba5b79290b1154`.
- `assets/docs/generate_cv.py`: dependency-free reproducible PDF generator. Edit CV content
  here, then run `python assets/docs/generate_cv.py` and commit both script and PDF.
- `resume.html`: **Download CV (PDF)** uses `download="Daniel-Yahaya-CV.pdf"` and points to
  `assets/docs/Daniel-Yahaya-CV.pdf`; **Preview CV** opens the same file in a new tab.
- `vercel.json`: `inline; filename="Daniel-Yahaya-CV.pdf"`, `max-age=0, must-revalidate`
  headers so the latest PDF is always served, plus a permanent 308 redirect from the old
  `assets/docs/OJIMZ-Resume.pdf`.
- Only verified personal information and real projects are included; no fabricated
  qualifications or experience.

### Animation System (dependency-free)
- `assets/js/animations.js` + `assets/css/animations.css` layer restrained motion onto the
  existing design without altering layout or adding libraries:
  - scroll progress line; scroll-aware `.site-header.is-scrolled` state
  - one-time scroll reveals, staggered groups, About timeline reveal, footer stagger
  - smooth page entrance without intercepting navigation or adding a preloader
  - hero entrance timing, typing role, one-time technology orbit around the wordmark
  - refined nav active indicator and smooth animated mobile menu with staggered items
  - desktop-only cursor glow and subtle pointer-following 3D card tilt (`--tilt-x/y`)
  - magnetic `.btn-primary` / `[data-magnetic]` buttons (`--mag-x/y`, ±5px, mouse only)
  - single `window` blur handler for tilt reset; rAF throttling; `passive` listeners;
    guards against double binding; no layout-shifting transforms
  - disabled/simplified for `prefers-reduced-motion: reduce` and touch/coarse pointers
- Design tokens remain centralised in `assets/css/base.css`.

### Privacy-Conscious Analytics
- Client `assets/js/analytics.js` is included on all 7 public pages:
  anonymous random ID in `localStorage`, session continuity in `sessionStorage`,
  active engagement excluding hidden tabs / >30s idle, wall-clock vs active duration,
  fire-and-forget `sendBeacon` / keepalive `fetch`, DNT/GPC respected.
- Instrumentation attributes across pages: `data-analytics-section` for section dwell
  time, `data-analytics-project` for project impressions/clicks (home featured card and
  all three cards in `projects.html`), `data-analytics` / `data-analytics-label` for
  explicit interactions.
- Serverless backend under `api/` (Node.js, Neon Lakebase Postgres HTTP SQL via
  `neon-connection-string` header, no npm dependencies):
  - `api/analytics/collect.js` — validates origin, method, identifiers and deltas;
    HMAC-SHA256 daily-salted IP rate limits; server-side time classification
  - `api/analytics/overview.js` — protected aggregate dashboard data
  - `api/admin/setup.js`, `setup-status.js`, `login.js`, `logout.js`, `session.js`,
    `password.js` — one-time account setup, scrypt password hashes, rate limits,
    session-bound CSRF checks, logout revocation and password changes
  - Admin sessions are stored/revoked in Postgres and represented by an HMAC-SHA256
    `HttpOnly; SameSite=Strict; Secure` cookie (12h TTL); no password/hash is embedded
    in the frontend or required as a Vercel environment variable
  - `api/_lib/` — shared `db.js`, `auth.js`, `admin-token.js`, `classify.js`,
    `aggregate.js`, `http.js`; `ensureSchema()` splits multi-statement DDL because
    prepared statements reject multi-statement queries
  - `middleware.js` — framework-agnostic admin auth gate for `/admin/analytics`
- Admin UI: `admin/login.html`, `admin/analytics.html`, `admin/analytics.js`, `admin/admin.css`
  (KPIs, charts, tables, date range, CSV export).
- Security: no raw IPs, PII or fingerprinting stored; coarse classification only;
  no secrets in frontend code; admin paths receive `no-store`, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` headers in `vercel.json`.

## Files Changed / Added Since Previous Session

- `assets/js/animations.js` — scroll-aware header, magnetic buttons, consolidated tilt blur reset
- `assets/css/animations.css` — magnetic button rules, staggered mobile menu items, reduced-motion overrides
- `assets/css/layout.css` — header scrolled state, smooth mobile `.site-nav` open/close transition, desktop reset
- `projects.html` — `data-analytics-project` on Smart Community Platform, PAGEFORGE and Skycast cards
- `README.md` — refreshed structure, local analytics setup, animation overview
- `DEVELOPMENT_LOG.md` — new handover document

## Bugs Fixed

- `api/analytics/collect.js` exported only an object, causing `FUNCTION_INVOCATION_FAILED`
  on Vercel; fixed to `module.exports = handleCollect` with helpers attached as properties
  (commit `5ae8e53`).
- Old CV link `assets/docs/OJIMZ-Resume.pdf` now permanently redirects to the latest CV.
- Previous analytics instrumentation missed two of three project cards on `projects.html`.

## Tests Performed

- `node --test tests/analytics.test.js` — 12/12 passing after the continuation fixes
  (classification, delta limits, auth/setup/password/logout, date ranges, session
  lifecycle and database-failure responses).
- `node --check` syntax validation on all 24 JavaScript files.
- `git diff --check` — passed; Git reported existing LF/CRLF normalization warnings only.
- Local browser check across 7 public pages × 390/768/1024/1440px (28 checks):
  all pages returned 200, with no horizontal overflow, loaded-image failures or page
  JavaScript errors. Local analytics collection was stubbed for this UI-only check.
- Internal page/CV links all returned 200; mobile navigation, contact form required-field
  feedback and reduced-motion rendering were checked. First-time setup query tokens are
  removed from browser history after prefill.
- CV PDF exists (18,399 bytes; `%PDF-` signature); live CV route returned 200.
- Real Neon integration test against branch `ojimz-analytics`, database `analytics`:
  schema creation, collect and overview verified, test rows deleted afterwards.
- Local admin UI smoke test with stubbed APIs: KPIs, charts and tables rendered with no errors.
- Live checks: portfolio and CV returned 200; `/admin/analytics` redirects to the login
  page while unauthenticated; collect GET returned 405; `/api/admin/session` reports
  `configured:false`; overview returned 503. All three featured project sites returned
  200. Production analytics/auth therefore remain unavailable until configuration.

## Commit & Deployment History (recent)

| Commit | Summary | Vercel |
| --- | --- | --- |
| `41262c4` | Add professional downloadable CV PDF and connect Download CV button | success |
| `6e273f5` | Add privacy-conscious visitor analytics with protected admin dashboard | success |
| `5ae8e53` | Fix collect function export for Vercel serverless handler | success |
| `41b1d07` | Restrained animation polish, complete project attribution, handover docs | success |

## Outstanding Tasks / Required Manual Configuration

**Production `/api/admin/session` currently reports `configured:false`. Set the following
server-only variables in the existing Vercel project (`Settings → Environment Variables`,
Production) before first-time admin setup and analytics can work:**

1. `ANALYTICS_DATABASE_URL` — pooled Neon Lakebase Postgres connection string for the
   `analytics` database, e.g. `postgresql://USER:PASSWORD@HOST/analytics?sslmode=require`.
   Current isolated branch: `ojimz-analytics` (`br-quiet-wind-bg1vk01f`) in project
   `shiny-pond-72256614`, region `aws-eu-central-1`.
2. `ANALYTICS_SESSION_SECRET` — at least 32 random characters (used for HMAC cookies,
   anonymous IDs, session IDs and daily-salted rate-limit keys).
3. `ANALYTICS_SETUP_TOKEN` — at least 32 random characters; used once to authorize
   administrator setup. Choose your own email, username and strong password on the setup
   form at `/admin/login.html?setup=YOUR_SETUP_TOKEN`.

After setting these, redeploy the existing Vercel project, complete one-time setup, then
remove `ANALYTICS_SETUP_TOKEN` and redeploy again. Verify login, logout, password changes,
`/admin/analytics` and `/api/analytics/overview`. Passwords are hashed with scrypt in the
server function; do not generate or store a password hash in frontend code or Vercel env.
`.env.local` is git-ignored and contains local-only test values; never commit it.
There is no Vercel CLI/token in this environment, so these must be set in the Vercel dashboard.

## Continuation Review — 2026-12-25

- Confirmed the repository is `Ojimz01/OJIMZ-Portfolio`, branch `main`, tracking
  `origin/main`. The incoming worktree contained pre-existing edits to admin/auth/analytics
  files and untracked setup routes; those were read and preserved. `.env.local` is ignored,
  was not opened, and is not included in changes.
- Completed the in-progress database-backed admin auth flow with reliability fixes:
  DB failures now return explicit unavailable responses instead of being reported as an
  unauthenticated session or a false setup-ready state; failed logout/rate-limit checks
  are surfaced. Dashboard active counts exclude ended sessions, invalid calendar dates
  fall back to the supported default range, and setup tokens are removed from the URL
  after prefill. Removed the contact form's duplicate status element ID.
- Local unit tests, syntax checks and responsive UI checks pass as listed above. The
  static preview does not execute Vercel functions; analytics collection was stubbed only
  for browser layout checks, while auth/analytics behavior is covered by the unit tests.
- Production URL remains https://ojimz-portfolio.vercel.app/. Public site, CV and featured
  project links respond successfully, but analytics/admin cannot operate until the owner
  configures the three Vercel variables and performs the one-time setup. No production
  secrets or credentials were accessed or changed.

## Recommended Next Improvements

- Add a category/tag filter to `projects.html` using the existing foundation in
  `assets/js/pages/projects.js` once real categories are assigned to all cards.
- Add more project detail pages under `projects/` following
  `projects/smart-community-platform.html` as the template.
- Consider a lightweight visual regression check for reduced motion and mobile menu.
- Keep CV content in `assets/docs/generate_cv.py` as the single source of truth and
  regenerate the PDF whenever verified experience or projects change.

## Permanent Workflow Reminder

Inspect → implement → test → production build/check → diff and secret scan → commit only
verified files → push to `main` → allow the existing Vercel project to deploy → open the
live site and verify. Never force-push, reset, create a second Vercel project, change the
domain, commit secrets, or commit unrelated untracked user files.

## Production Admin Rate-Limit Incident — 2026-12-25

- Traced the frontend sign-in POST to `api/admin/login.js`. The message
  “Unable to check sign-in rate limits.” is returned when either the client-bucket or
  account-bucket `checkRateLimit()` call fails, before account lookup or password
  verification.
- Both checks use `api/_lib/db.js`: it first runs `ensureSchema()`, then upserts into
  `analytics_rate_limits(rate_key, window_start, hits)` using `ON CONFLICT (rate_key)`.
  The table is part of `SCHEMA_SQL` and is created idempotently; this repository has no
  separate database migration framework or migration file for this table. The upsert
  needs INSERT, UPDATE, and SELECT privileges and a unique constraint on `rate_key`.
- The prior production “not configured” response was observed before the reported
  message changed. It does not establish current production configuration, schema, or
  grants. No production SQLSTATE, Vercel function log, or production schema was available
  in this workspace; the precise underlying database error therefore remains unverified.
  The Neon CLI is installed but unauthenticated, and no Vercel project/log access is
  configured here. No `.env` file or credential value was read.
- Added server-only diagnostics for failures: log the client/account stage, allow-listed
  SQLSTATE/network code, and booleans for the table, expected columns, effective
  SELECT/INSERT/UPDATE grants, and schema CREATE privilege. Diagnostic SQL is read-only;
  raw database messages, request identifiers, passwords, and connection strings are not
  logged or returned to the browser. The generic public error and rate limiting remain.
- Added a regression test that induces a permission-style SQLSTATE and verifies the
  response stays generic while structured logs omit the simulated secret/error message.
  `node --test tests/analytics.test.js`: 13/13 passed, including existing login,
  rate-limit, session, and logout coverage. This is mock-backed coverage, not a live
  production login/database verification.
- Commit `96614a3` was pushed to the existing `main` branch; GitHub reported the Vercel
  deployment completed successfully. One production POST using a synthetic,
  nonexistent username returned the same HTTP 503 rate-limit error. This confirms the
  fault persists after deployment; it did not reach password verification or create a
  session. The request runs the existing lazy, idempotent schema setup but performs no
  destructive schema operation.
- **Next step to confirm/fix production root cause:** inspect the Vercel Function log
  event `admin_login_rate_limit_failure` from that request. The event reports the
  failing stage, SQLSTATE, and read-only schema/privilege booleans. Apply a privilege
  fix or schema migration only after those values identify the failure. Production
  successful login/session/logout and working rate-limit behavior remain unverified.
