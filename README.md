# OJIMZ Portfolio

Personal developer portfolio for **Daniel Yahaya (OJIMZ)** — a frontend web developer and aspiring software developer based in Jos, Nigeria.

- **Live website:** https://ojimz-portfolio.vercel.app/
- **GitHub repository:** https://github.com/Ojimz01/OJIMZ-Portfolio
- **Production branch:** `main`

## Overview

This is a multi-page static portfolio built with **HTML5, CSS3, and vanilla JavaScript**. It presents OJIMZ’s profile, skills, featured projects, resume, and contact information with a warm editorial visual style.

## Pages

- `index.html` — Home
- `about.html` — About
- `skills.html` — Skills
- `projects.html` — Projects
- `projects/smart-community-platform.html` — Smart Community Platform project details
- `resume.html` — CV / Resume
- `contact.html` — Contact

## Featured Projects

**Smart Community Platform** — a community services marketplace web project connecting people with community service providers.

- Live site: https://smarty-community-platform.vercel.app/
- Source code: https://github.com/Ojimz01/Smarty-community-Platform

**PAGEFORGE** — a full-stack visual content management system.

- Live site: https://pageforge-kappa.vercel.app/
- Source code: https://github.com/Ojimz01/PAGEFORGE

**Skycast** — a weather application for current conditions and five-day forecasts across Nigerian states and locations worldwide.

- Live site: https://skycast-ojimz.vercel.app/
- Source code: https://github.com/Ojimz01/Skycast
- Technologies: HTML, CSS, JavaScript, Open-Meteo Weather API, Open-Meteo Geocoding API
- Dashboard screenshot: `assets/images/projects/skycast-dashboard.png`

**Recall** — a local-first flashcard and study application for creating decks, practising with interactive study sessions and tracking learning progress.

- Live site: https://recall-ojimz.vercel.app
- Source code: https://github.com/Ojimz01/RECALL
- Technologies: HTML, CSS, JavaScript, Node.js, Vercel
- Dashboard screenshot: `assets/images/projects/recall-dashboard.png`

**Linkloom** — a personal link-in-bio platform that brings social profiles, important links and personal information together in one shareable page.

- Live site: https://ojimz-linktree.vercel.app/
- Homepage screenshot: `assets/images/projects/linkloom-preview.png`

## Project Structure

```text
OJIMZ-Portfolio/
├── index.html
├── about.html
├── skills.html
├── projects.html
├── resume.html
├── contact.html
├── favicon.svg
├── middleware.js
├── vercel.json
├── .env.example
├── README.md
├── DEVELOPMENT_LOG.md
├── projects/
│   └── smart-community-platform.html
├── admin/
│   ├── login.html
│   ├── analytics.html
│   ├── analytics.js
│   └── admin.css
├── api/
│   ├── _lib/           # db, admin-token, auth, admin-session, aggregate, classify, http
│   ├── admin/          # setup, setup-status, login, session, logout, password
│   └── analytics/      # collect, overview
├── tests/
│   └── analytics.test.js
└── assets/
    ├── css/
    │   ├── base.css          # Design tokens (white / violet / silver)
    │   ├── layout.css
    │   ├── components.css
    │   ├── animations.css    # Restrained motion layer
    │   └── pages/
    ├── js/
    │   ├── main.js           # Shared nav, theme, footer
    │   ├── animations.js     # Reusable dependency-free animation utilities
    │   ├── analytics.js      # Privacy-conscious client tracker
    │   └── pages/
    ├── images/
    │   ├── profile/
    │   └── projects/
    ├── icons/
    └── docs/
        ├── generate_cv.py
        └── Daniel-Yahaya-CV.pdf
```

## Local Development

No build tools or npm dependencies are required for the static site.

1. Open the `OJIMZ-Portfolio` folder in VS Code.
2. Open `index.html` directly in a browser, or use the VS Code Live Server extension for local preview.
3. To test the serverless analytics functions locally, copy `.env.example` to `.env.local` and supply your own Neon database URL, session secret and one-time setup token. `.env.local` is git-ignored.
4. Run the analytics and admin authentication tests with `node --test tests/analytics.test.js`.

## Admin authentication & first-time setup

The dashboard at `/admin/analytics` is protected by Edge middleware and DB-backed session validation. There is no public registration and no hardcoded password.

1. Set `ANALYTICS_DATABASE_URL`, `ANALYTICS_SESSION_SECRET` (32+ random chars) and `ANALYTICS_SETUP_TOKEN` (32+ random chars) in the existing Vercel project's server-side environment variables.
2. Open `/admin/login.html?setup=YOUR_SETUP_TOKEN`, choose your own email, username and strong password, then submit.
3. The single administrator account is stored in Postgres with an scrypt hash (`N=16384, r=8, p=1`). Setup is permanently disabled as soon as the account exists; remove `ANALYTICS_SETUP_TOKEN` afterwards.
4. Sign in at `/admin/login.html` with your email or username. Sessions are HttpOnly, SameSite=Strict, Secure in production, expire after 12 hours, carry a session-bound CSRF token, and are revocable server-side (logout and password change).

## Animations

All motion lives in `assets/js/animations.js` and `assets/css/animations.css`, layered on top of the existing editorial styles with no external libraries. Effects include staggered scroll reveals, scroll progress, a scroll-aware header, refined nav indicators, smooth mobile menu, 3D project card tilt, magnetic primary buttons, and restrained hero entrances. Everything is disabled or simplified for `prefers-reduced-motion: reduce` and touch devices.

## Deployment

The site is deployed on Vercel from this GitHub repository.

- Production URL: https://ojimz-portfolio.vercel.app/
- Deploy branch: `main`
- Approved changes pushed to `main` are deployed automatically by the existing Vercel GitHub integration.

## Notes

- The contact form opens the visitor’s email app with a pre-filled message draft (mailto). It does not send messages automatically from the website.
- The resume page’s **Download CV (PDF)** button serves `assets/docs/Daniel-Yahaya-CV.pdf`, a two-page A4 CV with selectable text, clickable links and page numbering. Old links to `assets/docs/OJIMZ-Resume.pdf` redirect to the current CV.
- `assets/docs/generate_cv.py` is the dependency-free source generator for the PDF. After editing CV content in that script, regenerate and verify the PDF with `python assets/docs/generate_cv.py` and commit both the script and the updated PDF so the download always stays current.
- The portfolio uses real, verified information only.
- Visitor analytics are privacy-conscious and server-validated: anonymous random visitor IDs, coarse path/event classification, no raw IP addresses, no PII, no fingerprinting, and Do Not Track / Global Privacy Control respected. The protected dashboard is at `/admin/analytics`. See `DEVELOPMENT_LOG.md` and `.env.example` for the required server-side environment variables.
