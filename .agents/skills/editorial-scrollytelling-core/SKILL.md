---
name: editorial-scrollytelling-core
description: >-
  Orchestrates Awwwards-grade editorial scrollytelling for marian-angeles.com
  using Lenis, GSAP ScrollTrigger, kinetic SplitText, Rive state machines, and
  Taxi.js SPA transitions. Use when adding or refining smooth scroll, pinned
  editorial sections, horizontal portfolio tracks, scroll-driven color
  atmospheres, kinetic typography, or SPA route transitions between index.html
  and zone landing pages.
---

# Editorial Scrollytelling Core (`marian-angeles.com`)

## 1. Verified Library Stack & Loading Rules
- **GSAP + ScrollTrigger (`3.12.5`):** Loaded via CDN with `defer`. All scroll choreography lives in [editorial-remaster.js](../../../js/editorial-remaster.js) and [editorial-remaster.css](../../../css/editorial-remaster.css).
- **Lenis (`1.1.13`):** Synchronized exclusively through the single unified ticker (`gsap.ticker.add(...)`, `gsap.ticker.lagSmoothing(0)`).
  - Always expose `window.erScrollTo(target)` so `js/script.js` / `js/script.min.js` delegate `.nav-link` and `.scroll-to-top` scrolling cleanly to Lenis.
  - Account for GSAP `.pin-spacer` wrappers when measuring target `y` positions so scrolling up to a pinned section lands at its **start**, not its end.
  - Pause Lenis (`lenis.stop()`) when `#galleryModal` has `.active` and resume (`lenis.start()`) on close.
  - Use `overflow-x: clip` (never `overflow-x: hidden`) on `html`/`body` so `ScrollTrigger` pinning never breaks.
- **Taxi.js (`@unseenco/taxi@2`):** Taxi v2 is **ESM-only** (no UMD build). Always import via jsDelivr ESM:
  ```html
  <script type="module">
    import { Core, Transition } from 'https://cdn.jsdelivr.net/npm/@unseenco/taxi@2/+esm';
    window.__maTaxiLib = { Core, Transition };
    window.dispatchEvent(new CustomEvent('ma:taxi-ready'));
  </script>
  ```
  - Subclass `Transition` with native ES6 syntax (`class BrushTransition extends lib.Transition`).
- **Rive (`@rive-app/canvas`, optional):** Use only for complex interactive vector animations (e.g., calligraphic brand signatures or animated cosmetic icons bound to hover/scroll state machines) loaded lazily via `IntersectionObserver`.

## 2. Mandatory Implementation Patterns

### A. Scroll-Driven Cosmetic Atmospheres (`data-bg-theme`)
Declare `data-bg-theme` on every `<section>`:
- `ivory` (`#FAF6F1`) → `#home`, `#video-spotlight`, `#faq`
- `champagne` (`#F3E7D9`) → `#about`, `#services`, `#service-areas`
- `rose` (`#EFE0D6`) → `#ritual`, `#contact`
- `espresso` (`#1A1512`, cream text `#FAF6F1`, gold `#D4AF37`, dark translucent navbar) → `#brush-reveal`
- `pearl` (`#FFFFFF`) → `#gallery`, `.map-section`

**Rules:**
1. Compute the active atmosphere by checking which `section[data-bg-theme]` spans the viewport vertical midpoint (`window.innerHeight * 0.48`) inside `ScrollTrigger.create({ start: 0, end: 'max', onUpdate })` so pinned sections (`#ritual`, `#gallery`) never desynchronize color transitions.
2. **Dark Mode Priority:** Always guard with `document.documentElement.getAttribute('data-theme') !== 'dark'`. Manual `#themeToggleBtn` dark mode overrides all light atmospheric backgrounds.

### B. Pinned Editorial Sections (`#ritual` & `#gallery`)
- Gate all pinning inside `gsap.matchMedia()` for `(min-width: 992px) and (min-height: 620px)` only. On mobile/tablet, disable pinning completely (`pins === 0`, `overflowX === 0`).
- **El Ritual (`#ritual`):** Pair pinned steps with real portfolio photography (Cloudinary `c_fill,g_face` / `g_auto`) — never generic cartoon SVGs — using smooth cross-fade + subtle scale transitions.
- **Horizontal Portfolio Track (`#gallery` / `#galleryGrid`):**
  - Reset base grid rules with `grid-template-columns: none !important; grid-auto-columns: max-content !important;` and explicit widths on `.gallery-item` and `.ma-gallery-quote` (`grid-row: 1 / -1`) so quote cards never overflow into adjacent photos.
  - Keep an **even** number of `.gallery-item` nodes before each full-height `.ma-gallery-quote` to prevent empty grid holes.
  - Shift staggered columns together (never opposite directions on the same column) so `row-gap` stays uniform.
  - Switch `img[loading="lazy"]` inside `#galleryGrid` to `eager` via `IntersectionObserver` (`rootMargin: '600px 0px'`) because `translateX` horizontal tracks may not trigger native lazy-loading.
  - Animate `.ma-calligraphy-path` SVG strokes (`strokeDashoffset -> 0`) using `containerAnimation: horizTween` on desktop and vertical ScrollTrigger on mobile.

### C. Kinetic Typography & Non-Invasive Hero Composition
- Split display titles cleanly while preserving full readable text inside `.er-sr` for SEO and screen readers.
- Animate lines/characters with `clip-path: polygon(...)` + vertical glide (`expo.out`), releasing any `.er-preload` guard automatically with a fallback timer so LCP is never blocked.
- Never place floating badges or cards on top of the bride's face in `#home`; position `.ma-agenda-card` cleanly below `.hero-buttons`.
- Use luxury beauty-atelier microcopy (*«Ver look HD»*, *«Maquillar de nuevo»*), never generic developer labels.

### D. Taxi.js SPA Lifecycle (Zero Memory Leaks)
- Wrap changeable page content in `<main data-taxi><div data-taxi-view="home">` (`index.html`) and `<main data-taxi><div data-taxi-view="zone" class="ma-zone-view">` on all 7 zone subpages (`valle-de-bravo`, `cuernavaca`, `santa-fe`, `metepec`, `morelos`, `tepoztlan`, `maquillaje-por-zonas`).
- Keep persistent chrome outside `<main data-taxi>`: `#ma-silk-bg`, `#ma-shimmer-canvas`, `#ma-brush-cursor`, `.ma-page-transition`, `#navbar`, `.social-links-top`, `.whatsapp-float`, `#galleryModal`.
- **`onLeave`:** Stop Lenis, sweep `.ma-page-transition` (Champagne Gold `#E6C994` + Espresso `#1A1512` + `MA` SVG monogram), abort `AbortController` view listeners, disconnect `ResizeObserver` / `IntersectionObserver` instances, revert `gsap.matchMedia()`, and kill all ScrollTriggers.
- **`onEnter`:** Reset scroll to `0`, mount view animations, re-bind `#galleryModal`, `#faq`, `#contactForm` (when returning to `home`) or `data-zone-contact` (on `zone`), send GA4 `page_view`, restart Lenis, run `ScrollTrigger.refresh()`, and sweep the curtain out.
- Preserve the Taxi guard in `js/script.js` / `js/script.min.js` (`!(window.__maTaxiActive && el.origin === location.origin)`) so `.track-gtag` links track immediately without forcing a 120ms hard reload.

## 3. Zero-Breakage Rules & Verification
- **Never alter or remove:** `#navbar`, `#navMenu`, `#navToggle`, `#themeToggleBtn`, `#galleryGrid`, `#galleryModal`, `#contactForm` (or its field IDs), `.track-gtag`, `data-gtag-*`, JSON-LD schemas, or GA4 / Meta / TikTok / Pinterest pixels.
- **Verification steps after edits:**
  1. Run `node --check js/editorial-remaster.js; node --check js/script.js; node --check js/script.min.js`.
  2. Verify in Playwright (desktop `1366×768`, dark mode, mobile `390×844`): zero console/page errors, `0` gallery element overlaps, SPA navigation `index.html` → `valle-de-bravo/index.html` → `index.html` without reload, and `overflowX === 0` on mobile.
