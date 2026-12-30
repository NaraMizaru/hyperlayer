# HyperLayer v0.4 — Design Spec

**Date:** 2026-12-30  
**Status:** Draft (awaiting approval before implementation)

---

## 1. Goals

Upgrade HyperLayer's typography, asset flexibility, and Studio color-grading workflow without adding native dependencies or publishing to npm yet:

1. **Offline custom fonts (`hyperlayer font add`)**: download real `.woff2` fonts into `assets/fonts/` with a generated `fonts.css` (`@font-face`) so compositions stop looking flat while remaining 100% deterministic offline.
2. **Online photo support (`/__hyperlayer/proxy`)**: allow `http://` / `https://` URLs inside `<hl-photo src="...">` via a safe same-origin Hono proxy with disk caching (zero WebGL2 CORS taint, SSRF-guarded).
3. **Save as Preset (Studio + API)**: save any tuned `<hl-photo>` grade directly to `assets/presets/<name>.json` from the Studio inspector.
4. **Split-Wipe Before/After (Studio)**: add an interactive vertical wipe comparison mode alongside the existing `Space` hold toggle.
5. **Accurate docs**: update `README.md` (remove outdated `"no background removal"` note, clarify 3D `.cube` LUT support, document new v0.4 features) and `skills/type-overlay/SKILL.md` (curated font-pairing recipes).

## 2. Non-Goals (v0.4)

- npm bundling/publishing (`npx hyperlayer` deferred to a later release).
- Replacing `rembg` / external tools for `bg-remove`.
- 1D `.cube` LUTs (3D sRGB `.cube` remains the standard).

## 3. Feature Specifications

### 3.1 `hyperlayer font add <family> [dir] [--weights 400,700]`
- Fetches CSS2 stylesheet from Google Fonts (`https://fonts.googleapis.com/css2?family=...`) using a modern `User-Agent` header so Google Fonts returns `.woff2` URLs.
- Parses `@font-face` blocks, downloads each `.woff2` into `<dir>/assets/fonts/`, rewrites `url(...)` to local `./<filename>.woff2`, and appends/updates `<dir>/assets/fonts/fonts.css`.
- Prints the exact `<link rel="stylesheet" href="./assets/fonts/fonts.css" />` and CSS `font-family` snippet to use.
- **No external runtime dependency**: pure `fetch()` + regex CSS parsing, testable with mocked fetch responses.

### 3.2 Online Photo Support (`GET /__hyperlayer/proxy?url=...`)
- **Security (SSRF guard)**: `isAllowedRemoteUrl(rawUrl: string): boolean` allows only `http:` / `https:` and rejects `localhost`, `127.*`, `0.0.0.0`, `10.*`, `172.16-31.*`, `192.168.*`, `169.254.*`, `::1`, `*.local`.
- **Disk cache**: hashes URL with SHA-256 into `<projectDir>/.hyperlayer/cache/<hash>.<ext>` + content-type metadata so repeated previews and renders load instantaneously offline.
- **Runtime (`packages/core/src/runtime.ts` + `runtime-helpers.ts`)**: `resolveEffectivePhotoUrl(src: string): string` routes `http://`/`https://` URLs through `/__hyperlayer/proxy?url=${encodeURIComponent(src)}` (same-origin → zero WebGL2 CORS taint!).
- **`lint` (`packages/cli/src/lint.ts`)**: downgrades remote `http://`/`https://` URLs from `error` (`REMOTE_PHOTO_URL`) to `warning` (`REMOTE_PHOTO_URL_WARNING`: recommends downloading to `assets/` for long-term offline permanence, while keeping `ok: true`).

### 3.3 Studio "Save as Preset" (`POST /api/presets`)
- Server endpoint validates preset name (safe slug `[a-z0-9-_]+`), strips `preset`/`lut` or preserves grade fields cleanly, writes `<projectDir>/assets/presets/<name>.json`, and returns updated `presets` map.
- `GradeInspector` gets a compact **Save Preset** action that prompts/takes a preset name, saves it via `POST /api/presets`, and immediately selects it in the Preset dropdown.

### 3.4 Studio Split-Wipe Before/After
- Keep `Space` hold as instant full-before toggle.
- Add a **Split Wipe** mode in `GradeInspector` / `CanvasViewport`: renders a crisp draggable vertical line (`0–100%`) over the active `<hl-photo>` with a `BEFORE | AFTER` indicator.

### 3.5 Docs & Skills Polish
- Update `skills/type-overlay/SKILL.md` with curated font-pairing recipes (`Anton` + `Space Mono`, `Instrument Serif` + `DM Sans`, `Bebas Neue` + `IBM Plex Mono`, `Syne` + `JetBrains Mono`) and `hyperlayer font add` workflow.
- Update `README.md` (humanized tone): remove `"background removal"` from MVP limits, confirm 3D `.cube` LUT support, add `font add`, online photo support, Save as Preset, and `hyperlayer` CLI usage via `bun link`.
