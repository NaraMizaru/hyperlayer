# HyperLayer v0.3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add HyperFrames-grade tooling to HyperLayer: `lint`, `check`, component `blocks` (`catalog`/`add`), `compare` visual diff, Studio Pro UX (Undo/Redo, split-wipe Before/After, live RGB histogram), and plugin marketplace metadata.

**Architecture:** All new CLI quality tools stay pure TypeScript with zero new native/C++ dependencies — `lint` runs purely on disk, while `check` and `compare` reuse the existing `playwright-core` + `findChromiumExecutable()` helper. Component blocks live in `blocks/` as editable native HTML/CSS snippets, and Studio Pro UX keeps all state updates non-destructive via `hyperlayer.json`.

**Tech Stack:** Bun workspaces, TypeScript, Zod, Hono, `playwright-core`, React + Vite + Tailwind CSS, `commander`, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-30-hyperlayer-v0.3-design.md`

## Global Constraints

- Zero new native/image dependencies (`sharp`, `canvas`, etc. are excluded).
- `lint` must run fast with zero Chromium launch.
- `check` and `compare` must reuse `findChromiumExecutable()` from `packages/cli/src/render.ts`.
- `hyperlayer add` must never silently overwrite user-authored `index.html`.
- Keep all existing tests (`29/29`) green after every task.

## Review Focus

1. **`lint` on missing `hyperlayer.json` or invalid JSON:** Must report a structured `error` issue (and exit 1 / valid JSON with `--json`) rather than crashing with an unhandled stack trace. → *Pinned in Task 1.*
2. **`hyperlayer add` targeting an existing block name in a project:** Must copy cleanly into `blocks/<name>/` and print exact `<link>` + snippet without touching `index.html`. → *Pinned in Task 3.*
3. **`compare` with mismatched image dimensions:** Must scale both images cleanly onto a shared canvas size without throwing or corrupting the diff percentage. → *Pinned in Task 4.*
4. **Undo/Redo branching:** Editing a slider after pressing Undo must clear the Redo stack, and history must cap at 50 entries. → *Pinned in Task 5.*
5. **Personal/untracked files (`my-kodak/`, `my-street/`, `skills/himaif-social-media-design/`):** Never stage or commit them.

---

## File Structure Map

```text
hyperlayer/
├── .claude-plugin/
│   └── plugin.json                        # Claude Code plugin metadata
├── .agents/
│   └── plugins/
│       └── marketplace.json               # Agent marketplace manifest
├── blocks/
│   ├── film-strip-35mm/ (block.json, block.html, block.css)
│   ├── polaroid-frame/  (block.json, block.html, block.css)
│   ├── date-stamp-90s/  (block.json, block.html, block.css)
│   ├── exif-bar/        (block.json, block.html, block.css)
│   ├── diecut-sticker/  (block.json, block.html, block.css)
│   └── win95-window/    (block.json, block.html, block.css)
├── packages/
│   ├── cli/
│   │   ├── src/
│   │   │   ├── lint.ts                    # Static lint analyzer (no Chromium)
│   │   │   ├── check.ts                   # Chromium runtime/font/upscale/overflow audit
│   │   │   ├── blocks.ts                  # `catalog` & `add` block registry helpers
│   │   │   ├── compare.ts                 # Chromium Canvas 2D visual diff & similarity
│   │   │   └── bin.ts                     # Wire lint, check, catalog, add, compare
│   │   └── test/
│   │       ├── lint.test.ts
│   │       └── blocks.test.ts
│   └── studio/
│       └── src/
│           ├── history.ts                 # Pure Undo/Redo stack (cap 50)
│           ├── components/
│           │   ├── Histogram.tsx          # Live RGB Canvas 2D histogram
│           │   ├── GradeInspector.tsx     # Embed Histogram + Undo/Redo hint
│           │   └── CanvasViewport.tsx     # Add split-wipe Before/After divider
│           ├── App.tsx                    # Wire Undo/Redo (Cmd/Ctrl+Z) + split wipe
│           └── test/history.test.ts
└── docs/ & README.md & skills/hyperlayer/SKILL.md
```

---

### Task 1: Static `lint` Analyzer (`packages/cli/src/lint.ts`)

**Files:**
- Create: `packages/cli/src/lint.ts`
- Test: `packages/cli/test/lint.test.ts`

**Interfaces:**
- Produces:
  - `LintIssue`: `{ severity: "error" | "warning"; code: string; message: string; file?: string; target?: string }`
  - `LintReport`: `{ ok: boolean; errors: number; warnings: number; issues: LintIssue[] }`
  - `lintProject(projectDir: string): LintReport`

- [ ] **Step 1: Write failing tests in `packages/cli/test/lint.test.ts`**
  - Clean project with valid `hyperlayer.json`, `index.html`, local existing photo → `ok: true, errors: 0`.
  - Missing `hyperlayer.json` → `ok: false`, error code `MISSING_CONFIG`.
  - Duplicate `<hl-photo>` IDs & missing `id` → `DUPLICATE_PHOTO_ID` & `MISSING_PHOTO_ID`.
  - Remote `https://` photo URL → `REMOTE_PHOTO_URL`.
  - Missing local photo file & invalid `.cube` LUT → `MISSING_PHOTO_FILE` & `INVALID_LUT`.
  - Non-divisible `output.slices.count` → `SLICE_NOT_DIVISIBLE` warning (`ok` remains `true`).
- [ ] **Step 2: Run `bun test packages/cli/test/lint.test.ts` to verify RED.**
- [ ] **Step 3: Implement `lintProject(projectDir)` in `packages/cli/src/lint.ts`.**
- [ ] **Step 4: Run tests to verify GREEN and commit.**

---

### Task 2: Browser Runtime `check` Audit (`packages/cli/src/check.ts`)

**Files:**
- Create: `packages/cli/src/check.ts`
- Consumes: `lintProject`, `createStudioServer`, `findChromiumExecutable`

**Interfaces:**
- Produces:
  - `checkProject(options: { projectDir: string; runtimeJsPath: string }): Promise<LintReport>`

- [ ] **Step 1: Implement `checkProject` in `packages/cli/src/check.ts`.**
  - Run `lintProject(projectDir)` first; return immediately if `errors > 0`.
  - Boot ephemeral Hono server + headless Chromium, await `window.__HYPERLAYER_READY__`.
  - Report `pageerror`, `console.error`, `window.__HYPERLAYER_ERRORS__`, failed fonts, zero-size `<hl-photo>`, upscale blur warning (`renderedWidth > naturalWidth * 1.5`), and canvas overflow warning.
- [ ] **Step 2: Commit.**

---

### Task 3: Component Blocks Registry (`blocks/`, `packages/cli/src/blocks.ts`)

**Files:**
- Create: `blocks/{film-strip-35mm,polaroid-frame,date-stamp-90s,exif-bar,diecut-sticker,win95-window}/{block.json,block.html,block.css}`
- Create: `packages/cli/src/blocks.ts`
- Test: `packages/cli/test/blocks.test.ts`

**Interfaces:**
- Produces:
  - `listBlocks(blocksDir: string, query?: string): BlockMeta[]`
  - `addBlockToProject(options: { blockName: string; blocksDir: string; projectDir: string }): { name: string; htmlPath: string; cssPath: string; linkTag: string; snippet: string }`

- [ ] **Step 1: Write failing tests in `packages/cli/test/blocks.test.ts`**
  - Lists all blocks and filters by query matching name, tag, or description.
  - Copies `block.html` and `block.css` into `<projectDir>/blocks/<name>/` without modifying `index.html`.
  - Throws a clear error when block name does not exist.
- [ ] **Step 2: Run test to verify RED.**
- [ ] **Step 3: Create the 6 starter blocks and implement `packages/cli/src/blocks.ts`.**
- [ ] **Step 4: Run tests to verify GREEN and commit.**

---

### Task 4: Visual Diff `compare` (`packages/cli/src/compare.ts`) & CLI Wiring (`bin.ts`)

**Files:**
- Create: `packages/cli/src/compare.ts`
- Modify: `packages/cli/src/bin.ts`

**Interfaces:**
- Produces:
  - `compareImages(options: { imageA: string; imageB: string; outPath?: string; threshold?: number; cwd?: string }): Promise<CompareResult>`
  - `CompareResult`: `{ outPath: string; width: number; height: number; diffPixels: number; totalPixels: number; diffPercent: number; similarityPercent: number }`

- [ ] **Step 1: Implement `compareImages` using headless Chromium Canvas 2D** (loads both local images via data URL, scales onto matching dimensions, computes per-pixel RGB distance against `threshold` (default `12`), draws side-by-side + red-highlighted diff panel, exports PNG).
- [ ] **Step 2: Wire `lint`, `check`, `catalog`, `add`, and `compare` commands into `packages/cli/src/bin.ts`** (all supporting `--json` where applicable, matching the polished CLI banner style).
- [ ] **Step 3: Commit.**

---

### Task 5: Studio Pro UX — Undo/Redo, Split-Wipe Before/After & Live RGB Histogram

**Files:**
- Create: `packages/studio/src/history.ts`
- Create: `packages/studio/src/test/history.test.ts`
- Create: `packages/studio/src/components/Histogram.tsx`
- Modify: `packages/studio/src/components/GradeInspector.tsx`
- Modify: `packages/studio/src/components/CanvasViewport.tsx`
- Modify: `packages/studio/src/App.tsx`

**Interfaces:**
- Produces:
  - `HistoryState<T>`: `{ past: T[]; present: T; future: T[] }`
  - `createHistory<T>(initial: T): HistoryState<T>`
  - `pushHistory<T>(state: HistoryState<T>, next: T, maxSize?: number): HistoryState<T>`
  - `undoHistory<T>(state: HistoryState<T>): HistoryState<T>`
  - `redoHistory<T>(state: HistoryState<T>): HistoryState<T>`

- [ ] **Step 1: Write failing tests in `packages/studio/src/test/history.test.ts`** (push, undo, redo, branch truncation on push after undo, max cap at 50).
- [ ] **Step 2: Run test to verify RED.**
- [ ] **Step 3: Implement `history.ts`, run tests to verify GREEN.**
- [ ] **Step 4: Build `Histogram.tsx` (throttled Canvas 2D RGB histogram reading active `<hl-photo>` shadow canvas), add Undo/Redo buttons + `Cmd/Ctrl+Z` & `Cmd/Ctrl+Shift+Z` shortcuts in `App.tsx`, and add interactive split-wipe Before/After divider option.**
- [ ] **Step 5: Run `bun run build` and verify zero errors, then commit.**

---

### Task 6: Plugin Marketplace Metadata & Docs Update

**Files:**
- Create: `.claude-plugin/plugin.json`
- Create: `.agents/plugins/marketplace.json`
- Modify: `skills/hyperlayer/SKILL.md`
- Modify: `README.md` (using `humanizer` style)

- [ ] **Step 1: Create `.claude-plugin/plugin.json` and `.agents/plugins/marketplace.json`.**
- [ ] **Step 2: Update `skills/hyperlayer/SKILL.md` and `README.md` with `lint`, `check`, `catalog`, `add`, `compare`, and Studio Pro UX.**
- [ ] **Step 3: Update `docs/superpowers/specs/2026-12-30-hyperlayer-v0.3-design.md` status to `Implemented (v0.3.0)`.**
- [ ] **Step 4: Run `bun test && bun run build` and verify smoke commands (`lint`, `catalog`), then merge & push to `origin/main`.**
