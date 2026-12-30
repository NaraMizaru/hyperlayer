# HyperLayer — Design Document

**Date:** 2026-12-30  
**Status:** Draft (awaiting builder check & user approval)

---

## 1. Intent and Why

**HyperLayer** is an open-source, AI-agent-friendly **image-as-code** framework inspired by HeyGen's **HyperFrames** (which renders video from HTML/CSS/JS). Instead of opening Photoshop or Lightroom for repeatable, styled photo compositions — such as a **Kodak Portra 400 film strip / contact sheet collage** — a user (or their AI coding agent) defines the composition with plain HTML, native CSS, SVG, and declarative color-grading parameters, then either:

1. Renders it straight to a high-resolution PNG/JPG/WebP via CLI (*"terima jadi"*, no web UI required), or
2. Opens it in a local **Studio** web app to inspect, tweak color grading and framing interactively, save changes back to the project, and export.

HyperLayer is also built around a **modular design-skills ecosystem**: the core engine provides deterministic rendering, real pixel-level color grading, and project conventions, while **skills** (starting with built-in `hyperlayer` and `kodak-portra-400`) teach AI coding agents how to compose in specific visual aesthetics.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **One source of truth between Studio preview and CLI render**: identical pixels via the same browser engine (Chromium + WebGL2).
- **Real color grading, not just overlays**: WebGL2 fragment shader pipeline supporting 3D `.cube` LUTs, exposure, contrast, temperature, tint, highlights/shadows, lift/gamma/gain, saturation, halation, vignette, and deterministic organic film grain.
- **Two operating modes**:
  - Headless CLI (`hyperlayer render`) for zero-UI deterministic output.
  - Local web Studio (`hyperlayer studio`) with live-reload and interactive tools.
- **Zero-build-step compositions**: plain HTML5 + native CSS + SVG + `hyperlayer.json`, easy for both humans and AI coding agents to write and share.
- **Built-in skills ecosystem**: ship `skills/hyperlayer/` (core authoring skill) and `skills/kodak-portra-400/` (showcase film contact sheet design skill) directly in the repo, structured so third-party style skills plug in seamlessly.

### Non-Goals (MVP)
- Multi-frame video/timeline rendering or audio (that is HyperFrames' job).
- Generative AI image manipulation, subject cutout/background removal, healing brush, or freehand raster painting.
- Cloud rendering service or user accounts/authentication.
- Full drag-and-drop Figma/Photoshop layout builder (Studio focuses on preview, photo framing/crop, grading adjustments, before/after, layer inspection, and export).
- Tailwind build pipeline inside user compositions (compositions default to native CSS; users can still bring their own CSS/CDN if they really want).

### Anti-Goals
- **"Timpa-timpa" aesthetic**: slapping static PNG frames or crude CSS `sepia()`/`contrast()` filters over raw photos without real color grading.
- **Preview vs. export mismatch**: color or grain changing between what Studio displays and what `hyperlayer render` outputs.
- **Destructive save-back**: Studio sliders rewriting or corrupting AI-agent-authored HTML/CSS markup.
- **Tooling bloat**: requiring a heavy backend framework (e.g., NestJS) or forcing users to install Bun just to run the published CLI.

---

## 3. Constraints

- **Package manager & dev runtime**: Bun workspaces (100% compatible with npm/Node.js ≥ 20 so published CLI works with both `npx hyperlayer` and `bunx hyperlayer`).
- **Composition authoring language**: HTML5 + Native CSS + SVG (no mandatory bundler for compositions).
- **Studio UI stack**: React + Vite + Tailwind CSS served by a lightweight **Hono** local server with WebSocket live-reload.
- **Headless renderer**: Playwright (Chromium) for deterministic, high-DPI rendering.
- **Determinism**: same inputs (`index.html`, `style.css`, `hyperlayer.json`, photo files, `.cube` LUTs) must always produce the same output pixels — including film grain (seeded PRNG hash, never `Math.random()`).

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| --- | --- | --- | --- |
| **1. Single Browser Engine (HTML/CSS/SVG + WebGL2 `<hl-photo>` + Playwright)** | Compositions use native HTML/CSS/SVG. Photos are rendered by a `<hl-photo>` custom element running a WebGL2 fragment shader. Studio and CLI both load the exact same composition in Chromium. | **+** Pixel-identical preview & export, real-time grading sliders in Studio, full CSS/SVG expressiveness, best fit for AI coding agents.<br>**−** First-time CLI setup needs Playwright Chromium (~150–200 MB). | **Picked** |
| **2. Hybrid Backend (`sharp`/Native) + Browser Layout** | Grade photos ahead of time in Node/native code, write temp images, then lay out in HTML/CSS and screenshot with Playwright. | **+** Fast headless batching, no WebGL dependency on GPU-less Linux servers.<br>**−** Slow interactive sliders in Studio (server round-trip per tweak) or duplicated shader logic risking color drift between preview and export. | Rejected |
| **3. Browserless (Satori/Resvg + `sharp`)** | Drop Chromium entirely; render a CSS subset via Satori/Resvg and composite with `sharp`. | **+** Tiny install, fast serverless execution.<br>**−** Very limited CSS/SVG support (no full blend modes, complex transforms, arbitrary web fonts), causes frequent AI agent authoring errors. | Rejected |

**Why Approach 1:** It gives HyperLayer a single rendering truth, real-time interactive grading in Studio, full native CSS/SVG power for complex designs like film contact sheets, and the closest developer/agent experience to HyperFrames.

---

## 5. System Architecture

### Monorepo Layout (`hyperlayer/`)

```text
hyperlayer/
├── package.json              # Bun workspaces root
├── packages/
│   ├── core/                 # Shared runtime, schema, <hl-photo> WebGL2 engine, .cube LUT parser
│   ├── cli/                  # `hyperlayer` CLI: init, studio, render, skill + Hono local server
│   └── studio/               # React + Vite + Tailwind web preview & interactive tool UI
└── skills/
    ├── hyperlayer/           # Core agent skill (SKILL.md) teaching HyperLayer conventions
    └── kodak-portra-400/     # Showcase design skill (SKILL.md + reference SVG/CSS/LUT preset)
```

- **`packages/core`** compiles to:
  - A browser-ready ES module (`hyperlayer-runtime.js`) injected/loaded by both `hyperlayer studio` and `hyperlayer render` to register `<hl-photo>` and manage deterministic readiness.
  - A Node/Bun-compatible module exporting `hyperlayer.json` Zod/TypeScript schemas, `.cube` parser utilities, and preset definitions.
- **`packages/cli`** provides the `hyperlayer` binary (`init`, `studio`, `render`, `skill`) and embeds the Hono local server (which serves the built `packages/studio` static bundle, the user's project files, WebSocket live-reload, REST endpoints for `hyperlayer.json`, and Playwright export).
- **`packages/studio`** is built with Vite + React + Tailwind CSS into static assets shipped with the CLI package.

---

## 6. Composition Format & Project Structure

A user's HyperLayer project is a plain folder with zero build step:

```text
my-collage/
├── hyperlayer.json           # Canvas size, scale, export defaults, per-photo grade & crop overrides
├── index.html                # Markup (HTML + SVG + <hl-photo> elements)
├── style.css                 # Native CSS layout, typography, film borders, blend modes
├── assets/                   # Photos, custom fonts, textures, .cube LUT files
└── out/                      # Default rendered output folder
```

### `hyperlayer.json` Schema (Source of Truth for Mutable State)

To guarantee Studio **never corrupts AI-agent-written HTML/CSS**, mutable editing parameters (canvas dimensions, export defaults, and per-photo crop/grading overrides) live in `hyperlayer.json`, keyed by the `id` attribute of each `<hl-photo>` element.

**Merge & coordinate semantics *(my call)*:**
- **Grade overrides:** explicit fields inside `grade` are **absolute overrides**; omitted fields inherit from `grade.preset`, then fall back to neutral defaults. Presets can come from built-in presets in `packages/core` (e.g., `portra-400`) or JSON preset files inside the project's `assets/presets/` (copied in by `init --skill`).
- **Crop coordinates:** `zoom` defaults to `1.0` (`>= 1.0` fills the frame via `cover` math); `x` and `y` are normalized **overflow offsets** in `[-1, 1]` where `0` is centered and `±1` aligns to the opposite image edges. `rotation` is degrees clockwise around the center without auto-zoom (empty corners show canvas background unless zoomed/clipped by CSS).

```json
{
  "$schema": "https://hyperlayer.dev/schema/v1.json",
  "name": "kodak-collage",
  "canvas": {
    "width": 1200,
    "height": 1100,
    "scale": 2,
    "background": "#ffffff"
  },
  "output": {
    "format": "png",
    "quality": 95,
    "path": "out/render.png"
  },
  "photos": {
    "hero-portrait": {
      "src": "assets/portrait.jpg",
      "crop": { "x": 0, "y": -0.05, "zoom": 1.15, "rotation": 0 },
      "grade": {
        "preset": "portra-400",
        "lut": null,
        "lutIntensity": 1.0,
        "exposure": 0.15,
        "contrast": 0.05,
        "temperature": 0.12,
        "tint": -0.02,
        "highlights": -0.15,
        "shadows": 0.2,
        "saturation": 0.0,
        "lift": [0.02, 0.01, 0.0],
        "gamma": [1.0, 1.0, 0.98],
        "gain": [1.02, 1.0, 0.96],
        "halation": 0.18,
        "grain": 0.28,
        "vignette": 0.15
      }
    }
  }
}
```

*Precedence rule:* `<hl-photo id="hero-portrait" src="..." data-preset="portra-400">` provides HTML defaults. Any matching entry in `hyperlayer.json` under `photos["hero-portrait"]` overrides those attributes. Studio always writes changes to `hyperlayer.json`.

---

## 7. `<hl-photo>` WebGL2 Color Grading Pipeline

Each `<hl-photo>` custom element mounts a lightweight **2D `<canvas>`** inside its Shadow DOM and draws its graded frame from a **single shared offscreen WebGL2 renderer** managed by `packages/core` *(my call — avoids Chromium's ~8–16 WebGL2 context limit per page so full 24/36-exposure contact sheets never drop frames)*:

1. **Image Decoding & Framing**: loads local `src` relative to the project directory (remote HTTP(S) URLs are rejected in MVP to guarantee offline determinism and avoid CORS-tainted WebGL textures *(my call)*). Applies `crop` (`zoom`, normalized overflow `x`/`y`, `rotation`) with `cover`-style aspect preservation so photos never stretch.
2. **Color Grading Passes (Fragment Shader)** in linear-aware order:
   - Exposure (EV stops: `color * pow(2.0, exposure)`)
   - White balance (Temperature & Tint)
   - Lift / Gamma / Gain (3-way color balance)
   - Highlights & Shadows recovery
   - Contrast (S-curve / pivot around mid-grey)
   - Saturation
   - Optional **3D `.cube` LUT** (trilinear interpolation via WebGL2 `sampler3D`, blended by `lutIntensity`). Assumes **sRGB input** *(my call)*: shader converts linear → sRGB before sampling and sRGB → linear after, matching standard photography/film LUTs.
   - **Halation** (soft warm bloom around bright highlights, configurable intensity)
   - **Vignette** (smooth radial edge falloff)
   - **Deterministic Film Grain** (procedural hash noise seeded by pixel coordinate + photo `id` + canvas size, so grain never shifts between runs)
3. **Readiness Contract**: every `<hl-photo>` tracks its decode/compile/draw state. The runtime exposes `window.__HYPERLAYER_READY__` (a Promise resolving once all fonts via `document.fonts.ready`, all standard `<img>` tags, and all `<hl-photo>` WebGL2-to-2D blits are complete) and `window.__HYPERLAYER_SET_BEFORE__(boolean)` so Studio can toggle raw vs. graded comparison instantaneously.
4. **Canvas Capture Safety**: after each render pass, the shared WebGL2 renderer blits via `drawImage` to the element's 2D canvas, so Playwright screenshots capture every frame reliably regardless of how many `<hl-photo>` elements are on the page.

---

## 8. Two Operating Modes

### Mode 1: Headless CLI ("Terima Jadi")

```bash
hyperlayer init [dir] [--skill kodak-portra-400]   # Scaffold new composition project
hyperlayer render [dir] [-o out.png] [--format png|jpg|webp] [--scale 2] [--quality 95]
hyperlayer studio [dir] [--port 4173] [--no-open]   # Start local Studio web app
hyperlayer skill list                                # List built-in & installed skills
hyperlayer skill add <name|path> [--global] [--target agents|claude]
```

**Chromium provisioning *(my call)*:** `packages/cli` uses `playwright-core` (no silent 200 MB download on install). On `render`, it checks for a system-installed Chrome/Chromium first, then Playwright's managed Chromium, and if neither is found it exits with a clear instruction (`npx playwright-core install chromium`).

**Template contract for `init --skill` *(my call)*:** copies `skills/<name>/template/` verbatim into `[dir]` (updating only `hyperlayer.json`'s `name` field to match the target directory name).

**Headless render flow (`hyperlayer render`):**
1. Starts an ephemeral local Hono static server serving the project + injected `hyperlayer-runtime.js` + `hyperlayer.json`.
2. Launches headless Chromium via Playwright with WebGL enabled (with SwiftShader software fallback when no GPU is present).
3. Sets viewport to `canvas.width × canvas.height` with `deviceScaleFactor: canvas.scale`.
4. Awaits `window.__HYPERLAYER_READY__`.
5. Captures PNG/JPG/WebP screenshot to the target path, closes browser & server, prints output path + dimensions + render time.

### Mode 2: Studio (Local Web Preview & Interactive Editor)

**Server (Hono + WebSocket):**
- `GET /` — serves `packages/studio` UI.
- `GET /composition/*` — serves the active project's HTML (with injected `hyperlayer-runtime.js` + live bridge script), CSS, assets, and LUTs.
- `GET /api/project` — returns parsed `hyperlayer.json`, discovered `<hl-photo>` IDs, and available `.cube` files in `assets/`.
- `PATCH /api/project` — validates and persists updated `hyperlayer.json` (debounced from UI sliders/crop).
- `POST /api/render` — invokes the same Playwright render pipeline as CLI and returns the exported file path / downloadable blob.
- `GET /ws` — file-watcher WebSocket pushing live-reload events when `index.html`, `style.css`, `assets/*`, or external edits to `hyperlayer.json` change.

**Studio UI Tools (MVP):**
- **Canvas Viewport**: pan & zoom around the composition, fit-to-screen, background checkerboard toggle.
- **Photo Selection**: click any `<hl-photo>` on the canvas or pick from the **Layer List** sidebar.
- **Interactive Crop/Framing**: drag/wheel inside the selected photo (when crop mode is active) to pan/zoom inside its frame without breaking CSS layout.
- **Color Grading Inspector**: real-time WebGL2 sliders (preset picker, `.cube` LUT selector + intensity, exposure, contrast, temperature, tint, highlights, shadows, saturation, lift/gamma/gain, halation, grain, vignette, reset to preset).
- **Before / After Toggle**: instant raw-vs-graded comparison (button + hold-spacebar shortcut).
- **Save & Export**: auto-save or explicit save to `hyperlayer.json`, plus one-click Export dialog (format, scale, quality).

---

## 9. Built-in Skills Ecosystem

Following HyperFrames' model, HyperLayer ships AI agent skills inside `skills/` so coding agents can generate idiomatic compositions out of the box and community members can author new visual style skills.

1. **`skills/hyperlayer/`** — Core authoring skill (`SKILL.md`):
   - Teaches AI agents the HyperLayer project layout, `hyperlayer.json` schema, `<hl-photo>` element & grading parameters, deterministic CSS/SVG rules, and CLI workflow (`init`, `studio`, `render`).
2. **`skills/kodak-portra-400/`** — First official design style skill (`SKILL.md` + assets/templates):
   - Inspired by the reference contact sheet: white outer frame, vertical 35mm film strip column with SVG sprocket holes, frame numbers (`15`, `15A`...), barcodes, amber `KODAK PORTRA 400` markings, mixed medium-format 120 grid cells with edge text (`1000 F 6.5`, `V545-90/4.5 120`), and tuned warm Portra 400 preset grading (lifted warm shadows, soft highlight roll-off, subtle halation, organic grain).
   - Serves as the reference template for third-party style skills (e.g., Polaroid, editorial magazine, Instagram carousel, concert poster).

Each skill is self-contained (a directory containing `SKILL.md` plus optional `template/`, `presets/`, and `assets/` including bundled local fonts/SVGs so offline rendering stays deterministic).

**Skill install path *(my call)*:** `hyperlayer skill add` defaults to `.agents/skills/<name>` (`~/.agents/skills/<name>` with `--global`), with `--target claude` installing to `.claude/skills/<name>` (`~/.claude/skills/<name>`). Compatible with both `hyperlayer skill add` and `npx skills add`.

---

## 10. Error Handling & Edge Cases

- Missing photo file or invalid `.cube` LUT: `<hl-photo>` renders a visible placeholder badge in Studio and fails loudly with a clear error message in `hyperlayer render` (never silently exports a blank frame).
- Invalid `hyperlayer.json`: validated via schema on both CLI startup and `PATCH /api/project`, returning actionable field-level errors.
- WebGL2 context loss / software rendering: Playwright passes software WebGL flags (`--use-gl=angle`, `--use-angle=swiftshader`, `--enable-unsafe-swiftshader`) as fallback when hardware GPU is unavailable.
- Unsaved external edits vs Studio edits: file watcher suppresses self-triggered reload loops right after Studio writes `hyperlayer.json`.

---

## 11. Left to the Builder

- Exact shader math tuning for halation blur radius/downsample pass and default `portra-400` preset curve/balance values.
- Specific visual styling & component library choices inside `packages/studio` (within React + Tailwind CSS).
- Exact CLI flag aliases, log formatting, and progress spinner library.
- Test framework setup (`bun test` or `vitest`) and screenshot regression test fixtures for deterministic output verification.
- Packaging/publish configuration for shipping `packages/cli` to npm with bundled `packages/core` runtime and `packages/studio` static assets.
