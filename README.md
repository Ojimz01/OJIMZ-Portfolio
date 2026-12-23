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
├── README.md
├── projects/
│   └── smart-community-platform.html
└── assets/
    ├── css/
    │   ├── base.css
    │   ├── layout.css
    │   ├── components.css
    │   └── pages/
    ├── js/
    │   ├── main.js
    │   └── pages/
    ├── images/
    │   ├── profile/
    │   └── projects/
    ├── icons/
    └── docs/
```

## Local Development

No build tools or dependencies are required.

1. Open the `OJIMZ-Portfolio` folder in VS Code.
2. Open `index.html` directly in a browser, or use the VS Code Live Server extension for local preview.

## Deployment

The site is deployed on Vercel from this GitHub repository.

- Production URL: https://ojimz-portfolio.vercel.app/
- Deploy branch: `main`
- Approved changes pushed to `main` are deployed automatically by the existing Vercel GitHub integration.

## Notes

- The contact form opens the visitor’s email app with a pre-filled message draft (mailto). It does not send messages automatically from the website.
- The resume page includes a CV request button. A downloadable PDF can be added at `assets/docs/OJIMZ-Resume.pdf` when a final CV file is available.
- The portfolio uses real, verified information only.
