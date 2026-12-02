---
name: makeup-canvas-shaders
description: >-
  Builds luxury interactive cosmetic backgrounds and tactile makeup effects for
  marian-angeles.com using WebGL/OGL liquid-satin shaders, HTML5 Canvas 2D
  (global cosmetic brush cursor, highlighter shimmer particles, and Before/After
  makeup reveal canvases), and lightweight macro cosmetic video textures. Use
  when creating or optimizing visual shaders, canvas brushwork, particle trails,
  or atmospheric beauty backgrounds.
---

# Makeup Canvas, Shaders & Interactive Backgrounds (`marian-angeles.com`)

## 1. Decision Matrix for Cosmetic Backgrounds
Avoid heavy `.mp4` hero backgrounds (they hurt mobile LCP and cannot react organically to pointer/scroll physics). Choose the lightest technique per effect:

1. **Liquid Satin / Hydrating Cream Waves (`#ma-silk-bg`) — WebGL Shader (OGL) or 2D Organic Ribbons:**
   - **Use for:** Continuous subtle editorial texture behind `#home`, `#about`, `#ritual`, and light sections (`position: fixed; inset: 0; z-index: 0; opacity: 0.35; pointer-events: none;`).
   - **Implementation:**
     - Lightweight Canvas 2D layered sine/gradient satin ribbons (current production baseline in [editorial-remaster.js](../../../js/editorial-remaster.js)) OR upgradeable to a `<5 KB` GLSL fragment shader via `ogl` using Simplex noise in brand tones (`#FAF6F1`, `#F3E7D9`, `#EFE0D6`, `#D4AF37`, `#1A1512`).
     - Drive wave phase and subtle amplitude from damped `lenis.velocity` and optional lerped pointer coordinates (`lerp 0.05`).
     - Automatically adapt ribbon tint to active `data-atmo` and `[data-theme="dark"]`.

2. **Highlighter Shimmer Dust (`#ma-shimmer-canvas`) — HTML5 Canvas 2D:**
   - **Use for:** Global cursor trail on desktop fine pointers and subtle sparkle on interactive hover/painting states.
   - **Implementation:**
     - Pre-allocate a fixed object pool (`60–90` particles max, zero per-frame allocations) with `{ active, x, y, vx, vy, r, life, maxLife, col }`.
     - Palette: pure gold (`212, 175, 55`), champagne (`230, 201, 148`), luminous pearl (`255, 248, 232`).
     - Emit proportional to pointer travel distance; boost spawn density slightly on `.is-hover` and `.is-painting`.

3. **Real Macro Cosmetic Textures (falling powder, gloss sheen, slow silk) — Ultra-Compressed Video:**
   - **Use for:** Optional subtle ambient overlay (`opacity: 0.12–0.18`, `mix-blend-mode: soft-light`) on dark editorial sections (`#brush-reveal` or `#services` featured card).
   - **Strict budget:** `.webm` (VP9) / `.mp4` (H.264) **< 800 KB**, 4–6s seamless loop, 720p max, **no audio track** (FFmpeg `-an -crf 28`), `autoplay muted loop playsinline preload="none"`, mounted only when intersecting via `IntersectionObserver` and skipped under `prefers-reduced-motion` or `navigator.connection?.saveData`.

## 2. Global Cosmetic Brush Cursor (`#ma-brush-cursor`)
- Active **only** on `@media (hover: hover) and (pointer: fine)` and `(prefers-reduced-motion: no-preference)`.
- Explicitly hidden with `display: none !important` on `@media (pointer: coarse)` and `prefers-reduced-motion: reduce`.
- Restore native cursor (`cursor: auto`) inside `input, textarea, select, iframe` so forms, maps, and YouTube embeds remain ergonomic.
- **Physics & States:**
  - Follow pointer via `gsap.quickTo(el, 'x' / 'y', { duration: 0.16, ease: 'power3.out' })` anchored at the bristle tip.
  - Compute dynamic tilt from pointer velocity (`Math.atan2(dy, dx)` clamped to `±26deg`), smoothly returning to `0deg` when idle.
  - Delegated `pointerover` / `pointerout` states (survive Taxi.js SPA swaps):
    - `.is-hover`: over `a, button, .service-card, .service-area-card, .gallery-item, .faq-question, summary` → scale `1.18` + warm gold aura + shimmer burst.
    - `.is-painting`: over `.ma-hero-stage, .er-brush__stage` → application tilt + champagne glow ring + denser gold dust; suppress any secondary stage circle cursor so only one brush is visible.

## 3. Dual "Before / After" Bridal Makeup Reveal Canvases
Implemented in both `#home` (`.ma-hero-stage`) and `#brush-reveal` (`.er-brush__stage`):
- **Pixel-Locked Alignment:** Share `data-focus-x` and `data-focus-y` (`0–1`) between CSS `object-position` and the Canvas `drawCoverImage()` cover math (`Math.max(W / iw, H / ih)`) so before/after photos align to the exact pixel across all viewports and DPRs (capped at `Math.min(devicePixelRatio, 2)`).
- **Organic Brush Mask:** Pre-render an offscreen feathered radial-gradient stamp with subtle bristle dots; interpolate strokes along pointer segments so fast drags stay continuous with soft feathered edges (never hard circles).
  - Hero mode (`.ma-hero-canvas`): draw prepared-skin image onto the top canvas and erase with `globalCompositeOperation = 'destination-out'` to uncover the finished Bridal Glam `<img>` below.
  - Proof HD mode (`.er-brush__canvas`): accumulate brush strokes on an offscreen mask canvas, composite the finished look with `destination-in`, and sample coverage on a tiny `48×60` probe canvas throttled every `220ms` (never every frame), auto-revealing smoothly past `data-reveal-threshold="0.6"`.
- **Accessibility & Touch UX:**
  - Always provide keyboard-accessible toggle/reset buttons using brand-aligned copy (*«Ver look HD»* / *«Maquillar de nuevo»*, *«Revelar look completo»* / *«Maquillar de nuevo»*).
  - Use `touch-action: pan-y` so vertical page scrolling stays natural on mobile, and adapt hint pills to touch copy (`Desliza tu dedo...`) when `!isFinePointer`.

## 4. 60 FPS Performance & Memory Hygiene
- Drive Lenis, `#ma-silk-bg`, and `#ma-shimmer-canvas` from **one unified RAF ticker** (`gsap.ticker`), short-circuiting immediately when `document.hidden` is true.
- Render interactive brush canvases **on-demand** via dirty flags — zero idle redraws when the pointer isn't painting.
- Disconnect all `ResizeObserver` / `IntersectionObserver` instances and abort view listeners on Taxi.js `onLeave`.
- **Verification:** Run `node --check js/editorial-remaster.js` and test in Playwright across desktop (`1366×768`) and mobile touch (`390×844`, `hasTouch: true`) confirming `#ma-brush-cursor` and `#ma-shimmer-canvas` are `display: none` on touch, canvases paint cleanly without console errors, and DPR scaling stays crisp.
