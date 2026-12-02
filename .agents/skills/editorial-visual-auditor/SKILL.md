---
name: editorial-visual-auditor
description: >-
  Audits visual luxury, editorial rhythm, layout spacing, accessibility, SEO,
  tracking integrity, and 60 FPS motion performance on marian-angeles.com. Use
  when asked to visually audit the site, find flat or crowded areas, check
  contrast and dark mode, verify mobile responsiveness, or identify high-impact
  Awwwards-level cosmetic micro-interactions without breaking conversion flows.
---

# Editorial Visual & Motion Auditor (`marian-angeles.com`)

## 1. Six-Dimension Visual & Technical Audit Protocol
When auditing the site, inspect [index.html](../../../index.html), [css/editorial-remaster.css](../../../css/editorial-remaster.css), [js/editorial-remaster.js](../../../js/editorial-remaster.js), [css/styles.css](../../../css/styles.css), and [js/script.js](../../../js/script.js) — and capture real rendered screenshots in headless Playwright (desktop `1366×768`, dark mode, and mobile `390×844`) whenever visual layout is evaluated.

### Dimension 1 — Editorial Rhythm, Framing & Anti-Crowding
- Check for **element collisions** (compute pairwise bounding-box intersections in `#home`, `#ritual`, `#galleryGrid`, `#servicesGrid`, and `#service-areas`).
- Ensure focal portraits (especially the bride's face in `#home` and `#brush-reveal`) are **never obstructed** by floating badges, cards, or fixed headers.
- Replace generic/cartoonish illustrations with authentic high-resolution editorial photography from Marian Angeles's Cloudinary portfolio (`f_auto,q_auto,c_fill,g_face`).
- Flag "dead zones" (long vertical text blocks or unstyled grids) and propose high-craft improvements (pinned horizontal tracks, calligraphic SVG dividers, spotlight cards, or subtle scroll parallax).

### Dimension 2 — Atmospheric Coherence & Dark Mode Priority
- Verify smooth chromatic progression across sections (`ivory` → `champagne` → `rose` → `espresso` → `pearl`) and navbar legibility when crossing `#brush-reveal` (`data-atmo="espresso"`).
- Toggle `#themeToggleBtn` and verify `[data-theme="dark"]` maintains full priority over light atmospheres with crisp text contrast on cards, inputs, modals, and SPA zone views (`.ma-zone-view`).

### Dimension 3 — Tactile Interactivity & Brand Microcopy
- Verify `#ma-brush-cursor` transitions cleanly between default, `.is-hover`, and `.is-painting` across all interactive elements (`a`, `button`, `.service-card`, `.service-area-card`, `.gallery-item`, `.faq-question`, `.ma-hero-stage`, `.er-brush__stage`).
- Audit UI copy so every label feels like a luxury bridal atelier (*«Ver look HD»*, *«Maquillar de nuevo»*, *«Temporada Novias & Eventos • Agenda Abierta»*) rather than generic technical UI text.
- Confirm both Before/After canvases provide discoverable hints and keyboard-accessible reveal/reset buttons.

### Dimension 4 — Contrast, Accessibility & Responsive Hygiene
- Check WCAG AA contrast (≥ 4.5:1 for body text, ≥ 3:1 for large display headings) on `#FAF6F1`, `#F3E7D9`, `#EFE0D6`, `#1A1512`, and dark mode surfaces.
- Confirm `prefers-reduced-motion: reduce` cleanly disables animations, custom cursor, shimmer particles, and silk canvas without hiding any content.
- Confirm mobile (`390×844`, `pointer: coarse`): `overflowX <= 0`, `pins === 0`, custom cursor and shimmer canvas hidden (`display: none`), and touch pills fit cleanly inside frames without clipping.

### Dimension 5 — Conversion, SEO & Zero-Breakage Integrity
- Verify all original DOM IDs (`#navbar`, `#navMenu`, `#navToggle`, `#themeToggleBtn`, `#galleryGrid`, `#galleryModal`, `#contactForm`, `#name`, `#phone`, `#email`, `#service`, `#fecha`, `#zona`, `#personas`) remain intact.
- Verify all `.track-gtag` elements retain `data-gtag-event`, `data-gtag-method`, `data-gtag-label` and fire GA4, Meta, TikTok, and Pinterest events without console errors.
- Verify Taxi.js SPA transitions (`index.html` ↔ zone pages) keep `window` state alive (no hard reload), fire GA4 `page_view`, reset scroll to `0`, and re-initialize interactive handlers cleanly.
- Verify `<h1>`, meta tags, canonical URLs, and JSON-LD schemas stay intact in initial HTML.

### Dimension 6 — 60 FPS Performance & Core Web Vitals
- Confirm Hero portrait uses `fetchpriority="high"` while below-the-fold images use `loading="lazy"` (with progressive `eager` switch inside horizontal tracks).
- Confirm animations only mutate compositor-friendly properties (`transform`, `opacity`, `clip-path`) — flag any `top/left/width/height` animation causing layout thrashing.
- Confirm a single unified RAF loop runs active canvases and skips work when `document.hidden === true`.

## 2. Audit Report Format
Always present findings grouped by impact with exact file links and ready-to-apply fixes:
- **🔴 Crítico (UX / Solapamiento / Rendimiento / SEO / Tracking):** Issues affecting usability, legibility, conversions, or Core Web Vitals.
- **🟡 Oportunidad Visual Editorial:** Sections that can be elevated with scrollytelling, liquid-satin depth, typography rhythm, or cosmetic micro-interactions.
- **🟢 Implementación Recomendada:** Concrete, minimal HTML/CSS/JS changes ready to apply with a Playwright verification step.
