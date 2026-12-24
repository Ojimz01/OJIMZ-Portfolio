#!/usr/bin/env python3
"""Generate the downloadable CV PDF for Daniel Yahaya (OJIMZ).

Dependency-free PDF writer using standard Type1 Helvetica fonts. Produces
selectable text, clickable URI/mailto link annotations, A4 pages, consistent
margins, and page numbering. Run after changing CV_CONTENT:

    python assets/docs/generate_cv.py
    python assets/docs/generate_cv.py --verify
"""

from __future__ import annotations

import os
import re
import sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Daniel-Yahaya-CV.pdf")

PAGE_W, PAGE_H = 595.28, 841.89  # A4 in points
MARGIN_L, MARGIN_R = 48.0, 48.0
MARGIN_T, MARGIN_B = 48.0, 46.0
CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R
BOTTOM_LIMIT = MARGIN_B + 26.0  # leave room for the page footer rule

# Palette aligned with the portfolio's white / violet / charcoal direction.
INK = (0.110, 0.094, 0.157)       # #1c1828
MUTED = (0.353, 0.333, 0.408)     # #5a5568
VIOLET = (0.435, 0.298, 0.812)    # #6f4ccf
SILVER = (0.820, 0.804, 0.866)    # #d1cddd
WHITE = (1.0, 1.0, 1.0)

# Standard Adobe Helvetica AFM character widths (units / 1000).
HELV = {
    " ": 278, "!": 278, '"': 355, "#": 556, "$": 556, "%": 889, "&": 667,
    "'": 191, "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333,
    ".": 278, "/": 278, ":": 278, ";": 278, "<": 584, "=": 584, ">": 584,
    "?": 556, "@": 1015, "[": 278, "\\": 278, "]": 278, "^": 469, "_": 556,
    "`": 333, "{": 334, "|": 260, "}": 334, "~": 584,
    "A": 667, "B": 667, "C": 722, "D": 722, "E": 667, "F": 611, "G": 778,
    "H": 722, "I": 278, "J": 500, "K": 667, "L": 556, "M": 833, "N": 722,
    "O": 778, "P": 667, "Q": 778, "R": 722, "S": 667, "T": 611, "U": 722,
    "V": 667, "W": 944, "X": 667, "Y": 667, "Z": 611,
    "a": 556, "b": 556, "c": 500, "d": 556, "e": 556, "f": 278, "g": 556,
    "h": 556, "i": 222, "j": 222, "k": 500, "l": 222, "m": 833, "n": 556,
    "o": 556, "p": 556, "q": 556, "r": 333, "s": 500, "t": 278, "u": 556,
    "v": 500, "w": 722, "x": 500, "y": 500, "z": 500,
}
HELV.update({str(d): 556 for d in range(10)})

HELV_B = {
    " ": 278, "!": 333, '"': 474, "#": 556, "$": 556, "%": 889, "&": 722,
    "'": 238, "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333,
    ".": 278, "/": 278, ":": 333, ";": 333, "<": 584, "=": 584, ">": 584,
    "?": 611, "@": 975, "[": 333, "\\": 278, "]": 333, "^": 584, "_": 556,
    "`": 333, "{": 389, "|": 280, "}": 389, "~": 584,
    "A": 722, "B": 722, "C": 722, "D": 722, "E": 667, "F": 611, "G": 778,
    "H": 722, "I": 278, "J": 556, "K": 722, "L": 611, "M": 833, "N": 722,
    "O": 778, "P": 667, "Q": 778, "R": 722, "S": 667, "T": 611, "U": 722,
    "V": 667, "W": 944, "X": 667, "Y": 667, "Z": 611,
    "a": 556, "b": 611, "c": 556, "d": 611, "e": 556, "f": 333, "g": 611,
    "h": 611, "i": 278, "j": 278, "k": 556, "l": 278, "m": 889, "n": 611,
    "o": 611, "p": 611, "q": 611, "r": 389, "s": 556, "t": 333, "u": 611,
    "v": 556, "w": 778, "x": 556, "y": 556, "z": 500,
}
HELV_B.update({str(d): 556 for d in range(10)})

WIDTHS = {"F1": HELV, "F2": HELV_B}


# ---------------------------------------------------------------------------
# Verified CV content. Only information present in the portfolio, live sites,
# and public GitHub repositories is included.
# ---------------------------------------------------------------------------

EMAIL = "ojimadaniel2013@gmail.com"
PORTFOLIO_URL = "https://ojimz-portfolio.vercel.app/"
GITHUB_URL = "https://github.com/Ojimz01"
INSTAGRAM_URL = "https://www.instagram.com/ojimz_01/"

PROJECTS = [
    {
        "title": "Skycast - Weather Dashboard",
        "meta": "Personal web application | Frontend-only",
        "description": (
            "A responsive weather dashboard presenting live current conditions, "
            "detailed weather metrics and a five-day forecast using the Open-Meteo "
            "APIs. Includes a curated location gazetteer covering all 36 Nigerian "
            "states, the FCT and 180 Nigerian cities and towns, plus global location "
            "search with live suggestions, unit switching and theme preferences."
        ),
        "technologies": "HTML5, CSS3, Vanilla JavaScript, Open-Meteo Weather and Geocoding APIs",
        "contribution": (
            "Designed and implemented the complete frontend, Nigerian location data "
            "and search ranking, request caching, and loading, error and retry states."
        ),
        "live": ("skycast-ojimz.vercel.app", "https://skycast-ojimz.vercel.app/"),
        "source": ("github.com/Ojimz01/Skycast", "https://github.com/Ojimz01/Skycast"),
    },
    {
        "title": "PAGEFORGE - Visual Content Management System",
        "meta": "Personal full-stack project | CMS",
        "description": (
            "A visual CMS that lets site administrators update text, images, prices "
            "and page content through a protected dashboard without editing code. "
            "Provides a visual editor, media library, administrator authentication "
            "and public page rendering."
        ),
        "technologies": "React, Vite, Node.js, Express, Neon (PostgreSQL), Drizzle ORM, AWS S3, Neon Auth",
        "contribution": (
            "Built the React admin interface, protected admin routes, visual editor, "
            "media handling and the Express and Drizzle backend backed by Neon."
        ),
        "live": ("pageforge-kappa.vercel.app", "https://pageforge-kappa.vercel.app/"),
        "source": ("github.com/Ojimz01/PAGEFORGE", "https://github.com/Ojimz01/PAGEFORGE"),
    },
    {
        "title": "Smart Community Platform - Local Services Marketplace",
        "meta": "Personal full-stack project | Marketplace",
        "description": (
            "A community services marketplace connecting customers with local "
            "providers across twelve service categories. Supports provider listings, "
            "service requests with status tracking, request-based messaging, saved "
            "providers, reviews, notifications and an interactive demo flow."
        ),
        "technologies": "HTML5, CSS3, Vanilla JavaScript, Express, MongoDB, Mongoose, JWT, bcrypt, Nodemailer",
        "contribution": (
            "Developed the responsive frontend and the Express and MongoDB API, "
            "including customer and provider roles, request workflows, messaging "
            "and dashboard features, deployed with a Vercel serverless API function."
        ),
        "live": ("smarty-community-platform.vercel.app", "https://smarty-community-platform.vercel.app/"),
        "source": ("github.com/Ojimz01/Smarty-community-Platform", "https://github.com/Ojimz01/Smarty-community-Platform"),
    },
    {
        "title": "OJIMZ Portfolio - Personal Developer Website",
        "meta": "Personal website | Static web application",
        "description": (
            "A multi-page personal portfolio presenting profile, skills, projects, "
            "downloadable CV and contact information with a responsive white, violet "
            "and silver design and restrained motion."
        ),
        "technologies": "HTML5, CSS3, Vanilla JavaScript, Vercel",
        "contribution": (
            "Designed, built and maintain all pages, responsive layouts, animations "
            "and content, and publish updates through the existing Vercel deployment."
        ),
        "live": ("ojimz-portfolio.vercel.app", PORTFOLIO_URL),
        "source": ("github.com/Ojimz01/OJIMZ-Portfolio", "https://github.com/Ojimz01/OJIMZ-Portfolio"),
    },
]


def text_width(text: str, font: str, size: float) -> float:
    table = WIDTHS[font]
    return sum(table.get(ch, 556) for ch in text) * size / 1000.0 * 1.01


def wrap(text: str, font: str, size: float, max_width: float) -> list[str]:
    words = text.split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if current and text_width(candidate, font, size) > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def rgb(c: tuple[float, float, float]) -> str:
    return f"{c[0]:.3f} {c[1]:.3f} {c[2]:.3f}"


class CV:
    def __init__(self) -> None:
        self.pages: list[list[str]] = []
        self.links: list[list[tuple[float, float, float, float, str]]] = []
        self.y = PAGE_H - MARGIN_T
        self._new_page()

    def _new_page(self) -> None:
        self.pages.append([])
        self.links.append([])
        self.y = PAGE_H - MARGIN_T

    def new_page(self) -> None:
        if self.y < PAGE_H - MARGIN_T:
            self._new_page()

    def ensure(self, height: float) -> None:
        if self.y - height < BOTTOM_LIMIT:
            self._new_page()

    def draw_text(self, x: float, y: float, s: str, font: str = "F1",
                  size: float = 9.5, color=INK) -> None:
        self.pages[-1].append(
            f"BT /{font} {size:.2f} Tf {rgb(color)} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({esc(s)}) Tj ET"
        )

    def rule(self, y: float, x1: float = MARGIN_L, x2: float = PAGE_W - MARGIN_R,
             color=SILVER, width: float = 0.6) -> None:
        self.pages[-1].append(
            f"q {rgb(color)} RG {width:.2f} w {x1:.2f} {y:.2f} m {x2:.2f} {y:.2f} l S Q"
        )

    def bar(self, x: float, y: float, w: float, h: float, color=VIOLET) -> None:
        self.pages[-1].append(
            f"q {rgb(color)} rg {x:.2f} {y:.2f} {w:.2f} {h:.2f} re f Q"
        )

    def chunks(self, x: float, y: float, parts: list[tuple], size: float = 9.0) -> float:
        """parts: (text, font, color, url_or_None) on one line."""
        cursor = x
        for text, font, color, url in parts:
            w = text_width(text, font, size)
            self.draw_text(cursor, y, text, font, size, color)
            if url:
                self.pages[-1].append(
                    f"q {rgb(VIOLET)} RG 0.45 w {cursor:.2f} {y - 1.2:.2f} m "
                    f"{cursor + w:.2f} {y - 1.2:.2f} l S Q"
                )
                self.links[-1].append(
                    (cursor - 1.0, y - 2.0, cursor + w + 1.0, y + size * 0.95, url)
                )
            cursor += w
        return cursor

    def paragraph(self, text: str, size: float = 9.5, leading: float = 13.2,
                  color=INK, font: str = "F1", indent: float = 0.0) -> None:
        lines = wrap(text, font, size, CONTENT_W - indent)
        for line in lines:
            self.ensure(leading)
            self.draw_text(MARGIN_L + indent, self.y, line, font, size, color)
            self.y -= leading

    def labeled(self, label: str, value: str, size: float = 9.2,
                leading: float = 12.8, indent: float = 0.0) -> None:
        prefix = f"{label}: "
        label_w = text_width(prefix, "F2", size)
        avail = CONTENT_W - indent - label_w
        lines = wrap(value, "F1", size, avail)
        for i, line in enumerate(lines):
            self.ensure(leading)
            x = MARGIN_L + indent
            if i == 0:
                self.draw_text(x, self.y, prefix, "F2", size, INK)
                self.draw_text(x + label_w, self.y, line, "F1", size, MUTED)
            else:
                self.draw_text(x + label_w, self.y, line, "F1", size, MUTED)
            self.y -= leading

    def link_line(self, label: str, display: str, url: str, size: float = 9.2,
                  leading: float = 12.8, indent: float = 0.0) -> None:
        self.ensure(leading)
        self.chunks(MARGIN_L + indent, self.y, [
            (f"{label}: ", "F2", INK, None),
            (display, "F1", VIOLET, url),
        ], size)
        self.y -= leading

    def section(self, title: str) -> None:
        self.ensure(42.0)
        self.y -= 8.0
        self.bar(MARGIN_L, self.y - 1.0, 2.2, 11.0, VIOLET)
        self.draw_text(MARGIN_L + 9.0, self.y, title.upper(), "F2", 10.0, VIOLET)
        self.rule(self.y - 6.5)
        self.y -= 18.0

    def project(self, item: dict) -> None:
        desc_lines = wrap(item["description"], "F1", 9.3, CONTENT_W)
        tech_lines = wrap(item["technologies"], "F1", 9.0, CONTENT_W - 80.0)
        contrib_lines = wrap(item["contribution"], "F1", 9.0, CONTENT_W - 102.0)
        block_h = (
            14.0 + len(desc_lines) * 12.6 + 5.0
            + len(tech_lines) * 12.2
            + len(contrib_lines) * 12.2
            + 2 * 12.2 + 12.0
        )
        self.ensure(block_h)

        self.draw_text(MARGIN_L, self.y, item["title"], "F2", 10.6, INK)
        self.y -= 12.5
        self.draw_text(MARGIN_L, self.y, item["meta"], "F1", 8.4, MUTED)
        self.y -= 14.0
        for line in desc_lines:
            self.draw_text(MARGIN_L, self.y, line, "F1", 9.3, INK)
            self.y -= 12.6
        self.y -= 3.0
        self.labeled("Technologies", item["technologies"], size=9.0, leading=12.2)
        self.labeled("Contribution", item["contribution"], size=9.0, leading=12.2)
        self.link_line("Live", item["live"][0], item["live"][1], size=9.0, leading=12.2)
        self.link_line("Source", item["source"][0], item["source"][1], size=9.0, leading=12.2)
        self.y -= 11.0

    def build(self) -> bytes:
        total = len(self.pages)
        for idx, cmds in enumerate(self.pages, 1):
            y = 40.0
            cmds.append(f"q {rgb(SILVER)} RG 0.5 w {MARGIN_L:.2f} {y + 12:.2f} m "
                        f"{PAGE_W - MARGIN_R:.2f} {y + 12:.2f} l S Q")
            cmds.append(f"BT /F1 8.0 Tf {rgb(MUTED)} rg 1 0 0 1 {MARGIN_L:.2f} {y:.2f} Tm "
                        "(Daniel Yahaya (OJIMZ) | Curriculum Vitae | December 2026) Tj ET")
            footer_right = f"Page {idx} of {total}"
            rw = text_width(footer_right, "F1", 8.0)
            cmds.append(f"BT /F1 8.0 Tf {rgb(MUTED)} rg 1 0 0 1 "
                        f"{PAGE_W - MARGIN_R - rw:.2f} {y:.2f} Tm "
                        f"({esc(footer_right)}) Tj ET")

        # Object numbering: 1 Catalog, 2 Pages, 3/4 Fonts, then page/contents/annots.
        objects: dict[int, bytes] = {}
        objects[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
        page_obj_ids = []
        next_id = 5
        for idx in range(total):
            page_id = next_id
            content_id = next_id + 1
            next_id += 2
            page_obj_ids.append(page_id)
            stream = ("\n".join(self.pages[idx]) + "\n").encode("ascii")
            objects[content_id] = (
                f"<< /Length {len(stream)} >>\nstream\n".encode("ascii")
                + stream + b"endstream"
            )
            annots = self.links[idx]
            if annots:
                annot_ids = []
                for rect in annots:
                    aid = next_id
                    next_id += 1
                    x1, y1, x2, y2, uri = rect
                    objects[aid] = (
                        f"<< /Type /Annot /Subtype /Link /Rect [{x1:.2f} {y1:.2f} "
                        f"{x2:.2f} {y2:.2f}] /Border [0 0 0] /A << /Type /Action "
                        f"/S /URI /URI ({esc(uri)}) >> >>"
                    ).encode("ascii")
                    annot_ids.append(aid)
                annots_ref = "[ " + " ".join(f"{aid} 0 R" for aid in annot_ids) + " ]"
            else:
                annots_ref = "[]"
            objects[page_id] = (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W:.2f} {PAGE_H:.2f}] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                f"/Contents {content_id} 0 R /Annots {annots_ref} >>"
            ).encode("ascii")

        kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
        objects[2] = f"<< /Type /Pages /Kids [{kids}] /Count {total} >>".encode("ascii")
        objects[3] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
        objects[4] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = {}
        for oid in sorted(objects):
            offsets[oid] = len(out)
            out += f"{oid} 0 obj\n".encode("ascii") + objects[oid] + b"\nendobj\n"
        xref_at = len(out)
        max_id = max(objects)
        out += f"xref\n0 {max_id + 1}\n0000000000 65535 f \n".encode("ascii")
        for oid in range(1, max_id + 1):
            out += f"{offsets[oid]:010d} 00000 n \n".encode("ascii")
        out += (
            f"trailer\n<< /Size {max_id + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_at}\n%%EOF\n"
        ).encode("ascii")
        return bytes(out)


def compose() -> CV:
    cv = CV()

    # ---- Header ----
    cv.draw_text(MARGIN_L, cv.y, "DANIEL YAHAYA", "F2", 22.0, INK)
    cv.y -= 20.0
    cv.draw_text(MARGIN_L, cv.y, "Frontend Web Developer  |  Known professionally as OJIMZ",
                 "F1", 10.2, VIOLET)
    cv.y -= 13.0
    cv.rule(cv.y + 2.0, color=VIOLET, width=1.4)
    cv.y -= 14.0
    cv.chunks(MARGIN_L, cv.y, [
        ("Jos, Plateau State, Nigeria  |  ", "F1", MUTED, None),
        (EMAIL, "F1", VIOLET, f"mailto:{EMAIL}"),
    ], 9.2)
    cv.y -= 13.0
    cv.chunks(MARGIN_L, cv.y, [
        ("Portfolio: ", "F1", MUTED, None),
        ("ojimz-portfolio.vercel.app", "F1", VIOLET, PORTFOLIO_URL),
        ("   |   GitHub: ", "F1", MUTED, None),
        ("github.com/Ojimz01", "F1", VIOLET, GITHUB_URL),
        ("   |   Instagram: ", "F1", MUTED, None),
        ("@ojimz_01", "F1", VIOLET, INSTAGRAM_URL),
    ], 9.2)
    cv.y -= 12.0

    # ---- Profile ----
    cv.section("Professional Profile")
    cv.paragraph(
        "Independent frontend web developer based in Jos, Plateau State, Nigeria, "
        "building clear, responsive and practical web applications through "
        "self-directed learning and hands-on projects. Work spans static sites and "
        "full-stack personal projects using HTML, CSS, JavaScript, React, Node.js, "
        "Express, PostgreSQL and MongoDB. Focused on accessible interfaces, clean "
        "structure and steady improvement through real work. Open to entry-level "
        "opportunities, collaborations and project enquiries."
    )

    # ---- Skills ----
    cv.section("Technical Skills")
    cv.labeled("Core frontend", "HTML5, CSS3, JavaScript, Responsive Web Design, Accessible Markup")
    cv.labeled("Frameworks & backend", "React, Vite, Node.js, Express, REST APIs, JWT authentication")
    cv.labeled("Data & storage", "PostgreSQL (Neon), Drizzle ORM, MongoDB, Mongoose")
    cv.labeled("Tools & workflow", "Visual Studio Code, Git, GitHub, Vercel, GitHub Copilot, OpenCode")
    cv.labeled("Currently learning", "React Native, Expo, Further API Integration")

    # ---- Projects ----
    cv.section("Selected Projects")
    for index, item in enumerate(PROJECTS):
        if index == 2:
            # Balance the two pages: two projects per page.
            cv.new_page()
            cv.section("Selected Projects (continued)")
        elif index > 0:
            cv.ensure(90.0)
        cv.project(item)

    # ---- Experience ----
    cv.section("Practical Development Experience")
    cv.draw_text(MARGIN_L, cv.y, "Independent Web Developer - Personal Projects", "F2", 10.0, INK)
    cv.y -= 12.5
    cv.draw_text(MARGIN_L, cv.y, "Self-directed, project-based work  |  Ongoing", "F1", 8.6, MUTED)
    cv.y -= 15.0
    for bullet in [
        "Designed, built and published multiple live web projects, from a static "
        "weather dashboard to full-stack applications backed by PostgreSQL and MongoDB.",
        "Worked across responsive frontend layout, API integration, authentication "
        "and data modelling in self-directed projects.",
        "Used Git, GitHub and Vercel for version control and publishing, and "
        "improved projects through testing and iteration on real deployments.",
    ]:
        lines = wrap(bullet, "F1", 9.3, CONTENT_W - 14.0)
        for i, line in enumerate(lines):
            cv.ensure(12.6)
            x = MARGIN_L + (12.0 if i == 0 else 14.0)
            if i == 0:
                cv.draw_text(MARGIN_L + 2.0, cv.y, "-", "F1", 9.3, VIOLET)
            cv.draw_text(x, cv.y, line, "F1", 9.3, INK)
            cv.y -= 12.6
        cv.y -= 2.5

    # ---- Education ----
    cv.section("Education & Learning")
    cv.draw_text(MARGIN_L, cv.y, "Self-Directed Web Development Study", "F2", 10.0, INK)
    cv.y -= 12.5
    cv.draw_text(MARGIN_L, cv.y, "Independent study and practical project work  |  Ongoing",
                 "F1", 8.6, MUTED)
    cv.y -= 14.5
    cv.paragraph(
        "Continuous, project-based study of frontend fundamentals, responsive "
        "design, JavaScript, API integration and backend development through "
        "documentation, building and iteration."
    )

    # ---- Additional information ----
    cv.section("Additional Information")
    cv.labeled("Location", "Jos, Plateau State, Nigeria")
    cv.labeled("Availability", "Open to entry-level roles, collaborations and project enquiries")
    cv.labeled("Interests", "Automotive technology and continuous learning")
    cv.link_line("Portfolio", "ojimz-portfolio.vercel.app", PORTFOLIO_URL)

    return cv


def verify(pdf: bytes) -> None:
    assert pdf.startswith(b"%PDF-1.4\n"), "Missing PDF header"
    assert pdf.rstrip().endswith(b"%%EOF"), "Missing PDF trailer"
    assert b"/Type /Catalog" in pdf and b"/Type /Pages" in pdf, "Missing catalog/pages"
    assert b"/BaseFont /Helvetica" in pdf and b"/BaseFont /Helvetica-Bold" in pdf, "Missing fonts"
    assert b"/Subtype /Link" in pdf, "Missing clickable link annotations"
    assert b"/URI (https://" in pdf, "Missing HTTPS URI links"
    assert f"Page 1 of {len(re.findall(rb'/Type /Page\b', pdf))}".encode() in pdf, "Missing page numbering"
    assert b"DANIEL YAHAYA" in pdf, "Missing name"
    for phrase in [
        "Skycast", "PAGEFORGE", "Smart Community Platform", "OJIMZ Portfolio",
        "Technologies", "Contribution", "Self-Directed Web Development Study",
    ]:
        assert phrase.encode("ascii") in pdf, f"Missing CV content: {phrase}"
    for secret in ["ANALYTICS_", "JWT_SECRET", "MONGODB_URI", "password"]:
        assert secret.encode() not in pdf, f"Unexpected sensitive token: {secret}"
    xref = int(re.search(rb"startxref\n(\d+)\n%%EOF", pdf).group(1))
    assert pdf[xref:xref + 4] == b"xref", "Invalid xref offset"

    # Verify each declared link URI resolves to an allowed host or mailto.
    uris = re.findall(rb"/URI \(([^)]+)\)", pdf)
    for raw in uris:
        uri = raw.decode("ascii")
        assert uri.startswith("https://") or uri.startswith("mailto:"), f"Unexpected URI: {uri}"
    assert len(uris) >= 12, f"Too few clickable links: {len(uris)}"
    print(f"Verified PDF: {len(pdf)} bytes, {len(re.findall(rb'/Type /Page\b', pdf))} pages, "
          f"{len(uris)} clickable links, selectable Helvetica text.")


def main() -> int:
    cv = compose()
    pdf = cv.build()
    with open(OUT, "wb") as f:
        f.write(pdf)
    verify(pdf)
    if "--verify" in sys.argv:
        print(f"Output: {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
