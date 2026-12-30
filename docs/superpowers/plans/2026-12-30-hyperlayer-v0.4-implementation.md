# HyperLayer v0.4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local font downloading (`hyperlayer font add`), safe online photo proxying/caching (`/__hyperlayer/proxy`), Studio Save-as-Preset (`POST /api/presets`), Studio Split-Wipe Before/After, curated font-pairing guidance, and updated README docs.

**Architecture:** All features reuse existing Bun + Hono + React + WebGL2 primitives with zero new npm dependencies. Remote image URLs stay WebGL2-safe via same-origin proxying and SHA-256 disk caching inside `.hyperlayer/cache/`.

**Tech Stack:** Bun workspaces, TypeScript, Zod, Hono, React + Vite + Tailwind CSS, `commander`, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-30-hyperlayer-v0.4-design.md`

## Global Constraints

- Zero new native or heavy npm dependencies.
- Remote photo proxy must block private/loopback IP ranges and non-HTTP(S) schemes (SSRF protection).
- Never stage or commit personal/untracked directories (`himaif-mubes/`, `skills/himaif-social-media-design/`, `my-kodak/`, `my-street/`).
- Keep all existing tests (`38/38`) green after every task.

---

### Task 1: Online Photo Support (`runtime-helpers.ts`, `runtime.ts`, `server.ts`, `lint.ts`)

**Files:**
- Modify: `packages/core/src/runtime-helpers.ts`
- Modify: `packages/core/src/runtime.ts`
- Modify: `packages/core/test/runtime.test.ts`
- Modify: `packages/cli/src/server.ts`
- Modify: `packages/cli/src/lint.ts`
- Modify: `packages/cli/test/lint.test.ts`
- Modify: `packages/cli/test/server.test.ts`

- [ ] **Step 1: Update failing tests** for `resolveEffectivePhotoUrl` (routes `http://`/`https://` to `/__hyperlayer/proxy?url=...`, keeps local paths untouched), `isAllowedRemoteUrl` (allows public HTTPS, blocks `localhost`, `127.0.0.1`, `192.168.1.1`, `10.0.0.1`, `file://`), and `lint` treating remote photo URLs as `warning` (`REMOTE_PHOTO_URL_WARNING`, `ok: true`).
- [ ] **Step 2: Run tests to verify RED.**
- [ ] **Step 3: Implement `resolveEffectivePhotoUrl`, `isAllowedRemoteUrl`, `GET /__hyperlayer/proxy` with `.hyperlayer/cache/` disk caching, and update `lint.ts`.**
- [ ] **Step 4: Run tests to verify GREEN, build runtime, and commit.**

---

### Task 2: `hyperlayer font add` (`packages/cli/src/fonts.ts` + `bin.ts`)

**Files:**
- Create: `packages/cli/src/fonts.ts`
- Create: `packages/cli/test/fonts.test.ts`
- Modify: `packages/cli/src/bin.ts`

- [ ] **Step 1: Write failing tests** for `parseGoogleFontsCss` / `addGoogleFont` using an injected mock `fetch` (downloads `.woff2`, writes local `assets/fonts/*.woff2` + `assets/fonts/fonts.css` with rewritten local URLs).
- [ ] **Step 2: Run test to verify RED.**
- [ ] **Step 3: Implement `fonts.ts` and wire `hyperlayer font add <family> [dir] [--weights]` in `bin.ts`.**
- [ ] **Step 4: Run tests to verify GREEN and commit.**

---

### Task 3: Studio "Save as Preset" (`POST /api/presets` + `GradeInspector.tsx`)

**Files:**
- Modify: `packages/cli/src/server.ts`
- Modify: `packages/cli/test/server.test.ts`
- Modify: `packages/studio/src/api.ts`
- Modify: `packages/studio/src/components/GradeInspector.tsx`
- Modify: `packages/studio/src/App.tsx`

- [ ] **Step 1: Write failing server test** for `POST /api/presets` (validates slug name, writes `assets/presets/<name>.json`, rejects path traversal names like `../evil`).
- [ ] **Step 2: Run test to verify RED.**
- [ ] **Step 3: Implement `POST /api/presets`, `savePreset()` API helper, and Save Preset inline form in `GradeInspector`.**
- [ ] **Step 4: Run tests + build Studio, commit.**

---

### Task 4: Studio Split-Wipe Before/After & Font-Pairing / README Docs

**Files:**
- Modify: `packages/studio/src/components/CanvasViewport.tsx`
- Modify: `packages/studio/src/components/GradeInspector.tsx`
- Modify: `packages/studio/src/App.tsx`
- Modify: `skills/type-overlay/SKILL.md`
- Modify: `skills/hyperlayer/SKILL.md`
- Modify: `README.md` (humanized tone, remove stale `"no background removal"`, confirm 3D `.cube` LUT)
- Modify: `docs/superpowers/specs/2026-12-30-hyperlayer-v0.4-design.md`

- [ ] **Step 1: Add draggable Split-Wipe Before/After guide indicator in `CanvasViewport` + toggle button in `GradeInspector`.**
- [ ] **Step 2: Update `skills/type-overlay/SKILL.md` (font pairings + `hyperlayer font add`), `skills/hyperlayer/SKILL.md`, and `README.md`.**
- [ ] **Step 3: Mark v0.4 spec as `Implemented (v0.4.0)`.**
- [ ] **Step 4: Run `bun test && bun run build`, commit, merge to `main`, and push to `origin/main`.**
