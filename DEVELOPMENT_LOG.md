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

- CV, premium animations, and privacy-conscious visitor analytics are implemented and live.
- The last polish pass in this session adds: scroll-aware header state, magnetic primary
  buttons, smooth animated mobile menu with staggered items, single window blur handler
  for tilt reset, and complete `data-analytics-project` attribution on all three
  project cards in `projects.html`.
- `README.md` project structure and notes are refreshed; this `DEVELOPMENT_LOG.md` is
  added as the handover record.
- **Outstanding manual step:** analytics environment variables must be set in the existing
  Vercel project before live analytics and `/admin/analytics` can work (see below).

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
  - `api/admin/login.js`, `logout.js`, `session.js` — scrypt/plain password verification,
    HMAC-SHA256 `HttpOnly; SameSite=Strict; Secure` admin cookie (12h TTL)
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

- `node --test tests/analytics.test.js` — 7/7 passing (classification, delta clamping,
  signed cookies, scrypt verification, date ranges, collect validation, session lifecycle).
- `node --check` syntax validation on all JavaScript files (15 files).
- Local internal link check across 9 tracked HTML pages: 0 broken local references.
- Headless Chrome viewport check across 8 pages × 390/768/1024/1440px (32 checks):
  0 horizontal overflow, 0 broken images, 0 JS errors.
- Reduced-motion CSS and mobile menu open/close smoke checks.
- Real Neon integration test against branch `ojimz-analytics`, database `analytics`:
  schema creation, collect and overview verified, test rows deleted afterwards.
- Local admin UI smoke test with stubbed APIs: KPIs, charts and tables rendered with no errors.
- Live checks: CV PDF 200 and byte-identical; old CV 308; `/admin/analytics` →
  307 `/admin/login.html?next=%2Fadmin%2Fanalytics`; collect GET 405; valid POST 503
  `{"ok":false,"error":"Analytics unavailable"}` when env vars are unset; all 7 public
  pages include `assets/js/analytics.js`.

## Commit & Deployment History (recent)

| Commit | Summary | Vercel |
| --- | --- | --- |
| `41262c4` | Add professional downloadable CV PDF and connect Download CV button | success |
| `6e273f5` | Add privacy-conscious visitor analytics with protected admin dashboard | success |
| `5ae8e53` | Fix collect function export for Vercel serverless handler | success |
| *(this session)* | Restrained animation polish, complete project attribution, handover docs | *(recorded after push)* |

## Outstanding Tasks / Required Manual Configuration

**Analytics is deployed but inactive until the following environment variables are set in
the existing Vercel project (`Settings → Environment Variables`, Production):**

1. `ANALYTICS_DATABASE_URL` — pooled Neon Lakebase Postgres connection string for the
   `analytics` database, e.g. `postgresql://USER:PASSWORD@HOST/analytics?sslmode=require`.
   Current isolated branch: `ojimz-analytics` (`br-quiet-wind-bg1vk01f`) in project
   `shiny-pond-72256614`, region `aws-eu-central-1`.
2. `ANALYTICS_SESSION_SECRET` — at least 32 random characters (used for HMAC cookies,
   anonymous IDs, session IDs and daily-salted rate-limit keys).
3. `ANALYTICS_ADMIN_PASSWORD_HASH` — scrypt hash of your chosen admin password:

```bash
node -e "const c=require('crypto');const p=process.argv[1];const s=c.randomBytes(16);const h=c.scryptSync(p,s,32,{N:16384,r:8,p:1});console.log('scrypt$16384$8$1$'+s.toString('hex')+'$'+h.toString('hex'))" 'YOUR_PASSWORD'
```

After setting these, redeploy the existing Vercel project (or trigger a redeploy), then
verify `/admin/login.html` login, `/admin/analytics` and `/api/analytics/overview`.
`.env.local` is git-ignored and contains local-only test values; never commit it.
There is no Vercel CLI/token in this environment, so these must be set in the Vercel dashboard.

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
