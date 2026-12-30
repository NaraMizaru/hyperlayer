# HyperLayer v0.3 — Design Spec

**Date:** 2026-12-30  
**Status:** Draft (awaiting approval before implementation)

---

## 1. Intent and Goals

Bring HyperLayer's developer and AI-agent tooling up to parity with `heygen-com/hyperframes`' strongest quality-of-life features, adapted specifically for still images and photo compositions:

1. **Quality gate (`lint` & `check`)** so humans and AI agents catch broken configs, missing assets, remote URLs, WebGL2 errors, failed fonts, overflow, and low-resolution photos *before* final export.
2. **Component Blocks Registry (`catalog` & `add`)** providing reusable, editable HTML/CSS/SVG building blocks (`film-strip-35mm`, `polaroid-frame`, `date-stamp-90s`, `exif-bar`, `diecut-sticker`, `win95-window`).
3. **Visual Diff (`compare`)** producing a side-by-side + pixel-diff PNG and similarity score using Chromium Canvas 2D (zero extra image dependencies).
4. **Studio Pro UX**: Undo/Redo history (`Cmd+Z` / `Cmd+Shift+Z`), Split-Wipe Before/After slider, and a live RGB histogram for the selected `<hl-photo>`.
5. **Plugin marketplace metadata**: `.claude-plugin/plugin.json` and `.agents/plugins/marketplace.json` so HyperLayer can be discovered and installed cleanly by Claude Code and agent ecosystems.

## 2. Non-Goals (v0.3)

- Cloud render farm, hosted SaaS registry, or npm publish automation.
- New native/C++ dependencies (`sharp`, `canvas`, etc.) — keep everything pure TypeScript + Chromium/WebGL2.
- Full freeform vector/text drag-and-drop editor in Studio (crop/zoom/rotate transform box stays focused on `<hl-photo>`).
- Tone curves / HSL selective color shaders (saved for v0.4 so v0.3 stays focused and shippable).

## 3. Feature Specifications

### 3.1 `hyperlayer lint [dir] [--json]` (Static Check, No Browser)
Pure Node/Bun static analyzer inspecting `hyperlayer.json`, `index.html`, `style.css`, and `assets/`:
- `hyperlayer.json` schema validation via `parseProjectConfig`.
- `<hl-photo>` audit: missing `id`, duplicate `id`, missing `src` (in both HTML attribute and `hyperlayer.json` override).
- Remote URL check: rejects `http://`, `https://`, `//` in `<hl-photo src>`.
- Local file existence check for every photo `src` and `.cube` LUT path.
- `.cube` validation using `parseCubeLut` (catches 1D LUTs or wrong entry counts before render).
- `output.slices` divisibility warning when canvas width/height does not divide evenly by `slices.count`.
- Exit code `0` when no `error`-severity issues exist (`warnings` allowed), `1` when any `error` exists. Supports `--json` for AI agent pipelines.

### 3.2 `hyperlayer check [dir] [--json]` (Browser Runtime Audit)
Runs `lint` first, then opens the composition in headless Chromium (reusing `findChromiumExecutable` + ephemeral Hono server):
- Captures `console.error`, `pageerror`, and `window.__HYPERLAYER_ERRORS__`.
- Verifies all declared fonts loaded (`document.fonts` status).
- Checks every `<hl-photo>` for:
  - Visible bounding box (`width >= 1 && height >= 1`).
  - Upscale blur warning when rendered pixel size exceeds source natural resolution by `> 1.5×`.
- Checks for unintended content overflow beyond `canvas.width × canvas.height` (reported as warning, since street-art overlays can intentionally bleed when styled).
- Exit code `0` on clean/warnings-only, `1` on errors. Supports `--json`.

### 3.3 Blocks Registry (`blocks/`, `hyperlayer catalog`, `hyperlayer add`)
Local registry shipped inside `blocks/`:
```text
blocks/<block-name>/
├── block.json       # { name, description, tags, files, css, snippet }
├── block.html       # Editable HTML/SVG snippet
└── block.css        # Scoped native CSS rules
```
Starter blocks:
- `film-strip-35mm` — vertical 35mm film strip rail with sprocket holes, frame numbers, and barcode markings.
- `polaroid-frame` — instant-film white frame with authentic thick bottom chin and handwritten caption slot.
- `date-stamp-90s` — amber-orange monospace film camera date stamp (`'98 12 30`).
- `exif-bar` — clean horizontal metadata strip (`IMG // 001` · `35MM · F/2.8 · 1/125S · ISO 400`).
- `diecut-sticker` — tilted high-contrast monochrome die-cut sticker badge.
- `win95-window` — classic Windows 95 beveled frame shell with title bar and `_ □ ×` controls.

CLI commands:
- `hyperlayer catalog [--query <text>] [--json]` — lists/searches blocks by name, tag, or description.
- `hyperlayer add <name> [dir]` — copies `block.css` into `<dir>/blocks/<name>.css`, `block.html` into `<dir>/blocks/<name>.html`, and prints the exact `<link>` + snippet to paste (never silently overwrites `index.html`).

### 3.4 `hyperlayer compare <a> <b> [-o diff.png] [--json]`
Compares two local PNG/JPG/WebP images (or project renders vs. a `reverse-reference` image) inside headless Chromium Canvas 2D:
- Draws side-by-side comparison + pixel-difference heatmap (red highlights on changed pixels).
- Computes `{ width, height, diffPixels, totalPixels, diffPercent, similarityPercent }`.
- Writes output PNG (default `out/compare.png` relative to `cwd`) and prints concise summary (or JSON with `--json`).

### 3.5 Studio Pro UX
1. **Undo / Redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`)**: history stack in `App.tsx` (capped at 50 entries) covering `hyperlayer.json` edits (crop/zoom/rotate, grade sliders, preset changes, reset), synced live to iframe via `__HYPERLAYER_UPDATE_PHOTO__` and saved via debounced `PATCH /api/project`.
2. **Split-Wipe Before/After**: optional split handle (0–100%) on the active `<hl-photo>` or full-canvas before/after mode (`Space` hold still works as instant full-before toggle).
3. **Live RGB Histogram**: compact Canvas 2D histogram in `GradeInspector` reading the active `<hl-photo>`'s rendered canvas pixels (throttled cleanly so dragging sliders stays 60fps).

### 3.6 Plugin Marketplace Metadata
- `.claude-plugin/plugin.json` — registers HyperLayer plugin metadata & `skills/` path for Claude Code.
- `.agents/plugins/marketplace.json` — marketplace manifest compatible with agent plugin tooling.

## 4. Verification Plan
- Unit tests for `lint` (missing photo, duplicate ID, remote URL, invalid `.cube`, slice divisibility warning, clean project).
- Unit tests for `catalog` / `add` block discovery, search filtering, and safe copy.
- Unit tests for Undo/Redo history helper (push, undo, redo, branch truncation, max cap).
- `bun test`, `bun run build`, and live CLI smoke checks (`lint`, `catalog`, `add`, `compare`).
