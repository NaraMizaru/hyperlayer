# HyperLayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **HyperLayer**, an open-source image-as-code framework (Bun workspaces, TypeScript, HTML/Native CSS/SVG + WebGL2 `<hl-photo>`, Hono local Studio server, Playwright headless renderer, React/Vite/Tailwind Studio UI, and built-in `hyperlayer` & `kodak-portra-400` skills).

**Architecture:** Single browser engine (Chromium + WebGL2) serves as the sole rendering truth for both headless CLI export (`hyperlayer render`) and interactive local Studio preview (`hyperlayer studio`). Every `<hl-photo>` custom element owns a lightweight 2D `<canvas>` blitted from a single shared offscreen WebGL2 renderer to avoid Chromium's per-page WebGL2 context limit (~8–16), while mutable framing and color-grading state is stored in `hyperlayer.json` so Studio never corrupts agent-written HTML/CSS.

**Tech Stack:** Bun workspaces (Node.js ≥ 20 / npm compatible), TypeScript, Zod, WebGL2 (GLSL ES 3.00), Hono + WebSocket, `playwright-core`, React + Vite + Tailwind CSS, `commander`, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-30-hyperlayer-design.md`

## Global Constraints

- **Package manager & dev runtime:** Bun workspaces (`bun install`, `bun test`), Node.js ≥ 20 / npm compatible for published CLI (`npx hyperlayer` / `bunx hyperlayer`).
- **Composition language:** Plain HTML5 + Native CSS + SVG with zero build step.
- **No per-element WebGL2 context:** Use a single shared offscreen WebGL2 renderer blitting to per-element 2D `<canvas>` inside `<hl-photo>` Shadow DOM.
- **LUT color space:** `.cube` 3D LUTs assume **sRGB** input (convert linear → sRGB before sampling, sRGB → linear after).
- **Merge semantics:** Explicit fields in `hyperlayer.json` `grade` are **absolute overrides**; omitted fields inherit from `grade.preset`, then neutral defaults.
- **Crop coordinates:** `zoom >= 1.0` (`cover` math); `x`, `y` normalized overflow offsets in `[-1, 1]` (`0` = center, `±1` = opposite edge); `rotation` in degrees clockwise around center with **no auto-zoom**.
- **Offline determinism:** Remote HTTP(S) URLs in `<hl-photo src>` are rejected in MVP; film grain uses a deterministic seeded hash (never `Math.random()`).
- **Chromium provisioning:** Use `playwright-core`; check system Chrome/Chromium first, then Playwright-managed Chromium; otherwise fail with `npx playwright-core install chromium`.
- **Skill install path:** Default `.agents/skills/<name>` (`~/.agents/skills/<name>` with `--global`); `--target claude` installs to `.claude/skills/<name>` (`~/.claude/skills/<name>`).
- **Local server:** Hono + WebSocket (no NestJS, no Go/Fiber).

## Review Focus

1. **Path traversal on `/composition/*` or `hyperlayer.json` `src`/`lut`:** Requesting `../secret.png` or `src: "../../etc/passwd"` must be rejected with HTTP 400/403 (never serve files outside the project directory). → *Pinned in Task 5.*
2. **Malformed or non-square `.cube` LUT files (comments, `LUT_3D_SIZE` missing, wrong entry count, CRLF endings):** Parser must handle `#` comments, blank lines, optional `TITLE`/`DOMAIN_MIN`/`DOMAIN_MAX`, CRLF, and throw explicit descriptive errors on wrong entry counts or unsupported `LUT_1D_SIZE`. → *Pinned in Task 2.*
3. **Self-write WebSocket reload loop in Studio:** `PATCH /api/project` writing `hyperlayer.json` must suppress the file watcher event it caused so sliders never trigger a full page reload flicker. → *Pinned in Task 5.*
4. **Remote `http://` / `https://` URLs in `<hl-photo src>`:** Must reject loudly in runtime/render (clear error badge in Studio, non-zero exit in `render`) rather than silently producing a CORS-tainted blank frame. → *Pinned in Task 4.*
5. **Large contact sheet (>16 `<hl-photo>` elements):** Rendering 24–36 `<hl-photo>` elements must share a single offscreen WebGL2 context and blit all 2D canvases without dropping any frame. → *Pinned in Task 3 & Task 4.*

---

## File Structure Map

```text
hyperlayer/
├── package.json                          # Bun workspaces root
├── tsconfig.base.json                    # Shared strict TS config
├── packages/
│   ├── core/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── index.ts                  # Node/Bun entry (schema, presets, lut)
│   │   │   ├── schema.ts                 # Zod schemas & TS types for hyperlayer.json
│   │   │   ├── presets.ts                # Neutral defaults, built-in presets (portra-400), resolveGrade
│   │   │   ├── cube-lut.ts               # .cube 3D LUT parser
│   │   │   ├── crop.ts                   # Cover-fit + overflow offset [-1,1] + rotation matrix math
│   │   │   ├── shader.ts                 # GLSL ES 3.00 vertex & fragment shader source
│   │   │   ├── renderer.ts               # SharedGradeRenderer (single offscreen WebGL2 -> 2D blit)
│   │   │   └── runtime.ts                # Browser entry: <hl-photo>, __HYPERLAYER_READY__, __HYPERLAYER_SET_BEFORE__
│   │   └── test/
│   │       ├── schema-presets.test.ts
│   │       ├── cube-lut.test.ts
│   │       ├── crop.test.ts
│   │       └── runtime.test.ts
│   ├── cli/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── bin.ts                    # `hyperlayer` CLI entrypoint (commander)
│   │   │   ├── server.ts                 # Hono local server + WebSocket live-reload + path guard
│   │   │   ├── render.ts                 # Playwright-core Chromium resolver + headless render
│   │   │   └── skills.ts                 # `init --skill`, `skill list`, `skill add`
│   │   └── test/
│   │       ├── server.test.ts
│   │       └── skills.test.ts
│   └── studio/
│       ├── package.json
│       ├── index.html
│       ├── vite.config.ts
│       ├── tsconfig.json
│       └── src/
│           ├── main.tsx
│           ├── index.css                 # Tailwind CSS entry
│           ├── types.ts                  # Studio UI types re-exported from core
│           ├── api.ts                    # fetch/PATCH /api/project, POST /api/render, WS client
│           ├── App.tsx                   # Main studio layout + keyboard shortcuts (Space before/after)
│           └── components/
│               ├── CanvasViewport.tsx    # Iframe composition preview + pan/zoom + crop overlay
│               ├── LayerSidebar.tsx      # <hl-photo> list + selection
│               ├── GradeInspector.tsx    # Preset/LUT/grading sliders + reset + before/after
│               └── ExportModal.tsx       # Format, scale, quality export dialog
└── skills/
    ├── hyperlayer/
    │   └── SKILL.md                      # Core authoring skill for AI coding agents
    └── kodak-portra-400/
        ├── SKILL.md                      # Showcase film contact sheet style skill
        ├── presets/
        │   └── portra-400.json
        └── template/
            ├── hyperlayer.json
            ├── index.html
            ├── style.css
            └── assets/
                └── README.md
```

---

### Task 1: Workspace Scaffold, `hyperlayer.json` Schema & Preset Merging

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `packages/core/package.json`
- Create: `packages/core/src/schema.ts`
- Create: `packages/core/src/presets.ts`
- Create: `packages/core/src/index.ts`
- Test: `packages/core/test/schema-presets.test.ts`

**Interfaces:**
- Produces:
  - `GradeSchema`, `CropSchema`, `PhotoOverrideSchema`, `ProjectConfigSchema` (Zod schemas)
  - Types: `GradeParams`, `PartialGradeParams`, `CropParams`, `PhotoOverride`, `ProjectConfig`
  - `NEUTRAL_GRADE: GradeParams`
  - `BUILTIN_PRESETS: Record<string, PartialGradeParams>` (includes `'portra-400'`)
  - `resolveGrade(override?: PartialGradeParams, externalPresets?: Record<string, PartialGradeParams>): GradeParams`
  - `parseProjectConfig(raw: unknown): ProjectConfig`

- [ ] **Step 1: Scaffold root `package.json`, `tsconfig.base.json`, and `packages/core/package.json`**

Configure Bun workspaces `["packages/*"]`, `zod` as dependency of `@hyperlayer/core`, and scripts `test` (`bun test`), `build` (bundle browser runtime + TypeScript declarations).

- [ ] **Step 2: Write failing tests in `packages/core/test/schema-presets.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { parseProjectConfig, resolveGrade, NEUTRAL_GRADE, BUILTIN_PRESETS } from "../src";

describe("hyperlayer schema & preset resolution", () => {
  test("parses valid hyperlayer.json with defaults", () => {
    const cfg = parseProjectConfig({
      name: "kodak-collage",
      canvas: { width: 1200, height: 1100 },
    });
    expect(cfg.canvas.scale).toBe(2);
    expect(cfg.canvas.background).toBe("#ffffff");
    expect(cfg.output.format).toBe("png");
    expect(cfg.output.quality).toBe(95);
    expect(cfg.photos).toEqual({});
  });

  test("rejects crop zoom below 1.0 and x/y outside [-1, 1]", () => {
    expect(() =>
      parseProjectConfig({
        name: "bad",
        canvas: { width: 800, height: 800 },
        photos: { a: { src: "assets/a.jpg", crop: { zoom: 0.5 } } },
      })
    ).toThrow();
    expect(() =>
      parseProjectConfig({
        name: "bad",
        canvas: { width: 800, height: 800 },
        photos: { a: { src: "assets/a.jpg", crop: { x: 1.5 } } },
      })
    ).toThrow();
  });

  test("explicit grade fields are absolute overrides over preset, omitted fields inherit preset", () => {
    const resolved = resolveGrade({ preset: "portra-400", exposure: 0.5 });
    expect(resolved.exposure).toBe(0.5);
    expect(resolved.grain).toBe(BUILTIN_PRESETS["portra-400"].grain);
    expect(resolved.saturation).toBe(NEUTRAL_GRADE.saturation);
  });

  test("supports external skill-provided preset JSONs", () => {
    const resolved = resolveGrade(
      { preset: "my-film", grain: 0.1 },
      { "my-film": { temperature: 0.3, grain: 0.4 } }
    );
    expect(resolved.temperature).toBe(0.3);
    expect(resolved.grain).toBe(0.1);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `bun test packages/core/test/schema-presets.test.ts`
Expected: FAIL (missing modules `../src`)

- [ ] **Step 4: Implement `schema.ts`, `presets.ts`, and `index.ts`**

Implement Zod schemas enforcing `crop.zoom >= 1`, `crop.x`/`crop.y` in `[-1, 1]`, `output.format` in `["png", "jpg", "webp"]`, `output.quality` in `[1, 100]`, 3-tuple `[number, number, number]` for `lift`/`gamma`/`gain`, and `resolveGrade` merging `NEUTRAL_GRADE` → preset lookup (`externalPresets` first, then `BUILTIN_PRESETS`) → explicit override fields (omitting `undefined`).

- [ ] **Step 5: Run tests to verify they pass**

Run: `bun install && bun test packages/core/test/schema-presets.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.base.json bun.lock* packages/core/
git commit -m "feat(core): scaffold workspace, schema, and grade preset resolution"
```

---

### Task 2: `.cube` 3D LUT Parser

**Files:**
- Create: `packages/core/src/cube-lut.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/cube-lut.test.ts`

**Interfaces:**
- Produces:
  - `CubeLut` type: `{ title?: string; size: number; domainMin: [number, number, number]; domainMax: [number, number, number]; data: Float32Array }` (`data.length === size * size * size * 4`, RGBA packed with alpha `1.0` for direct `texImage3D` RGBA upload or RGB float upload).
  - `parseCubeLut(text: string): CubeLut`

- [ ] **Step 1: Write failing tests in `packages/core/test/cube-lut.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { parseCubeLut } from "../src/cube-lut";

const VALID_2X2X2_CRLF = [
  "# generated test lut",
  'TITLE "Identity 2"',
  "",
  "LUT_3D_SIZE 2",
  "DOMAIN_MIN 0 0 0",
  "DOMAIN_MAX 1 1 1",
  "0 0 0",
  "1 0 0",
  "0 1 0",
  "1 1 0",
  "0 0 1",
  "1 0 1",
  "0 1 1",
  "1 1 1",
].join("\r\n");

describe("parseCubeLut", () => {
  test("parses valid 3D .cube with comments, TITLE, domain, and CRLF", () => {
    const lut = parseCubeLut(VALID_2X2X2_CRLF);
    expect(lut.size).toBe(2);
    expect(lut.title).toBe("Identity 2");
    expect(lut.data.length).toBe(2 * 2 * 2 * 4);
    expect(Array.from(lut.data.slice(4, 8))).toEqual([1, 0, 0, 1]);
  });

  test("rejects 1D LUTs explicitly", () => {
    expect(() => parseCubeLut("LUT_1D_SIZE 2\n0 0 0\n1 1 1")).toThrow(/1D/i);
  });

  test("rejects missing LUT_3D_SIZE", () => {
    expect(() => parseCubeLut("0 0 0\n1 1 1")).toThrow(/LUT_3D_SIZE/i);
  });

  test("rejects wrong entry count", () => {
    expect(() => parseCubeLut("LUT_3D_SIZE 2\n0 0 0\n1 0 0")).toThrow(/expected 8/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test packages/core/test/cube-lut.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `parseCubeLut(text: string): CubeLut` in `packages/core/src/cube-lut.ts`**

Split lines handling `\r\n`, ignore blank lines and `#` comments, parse `TITLE`, `DOMAIN_MIN`, `DOMAIN_MAX`, `LUT_3D_SIZE` (throw on `LUT_1D_SIZE` or missing size), validate exact `size^3` RGB triplets, pack into RGBA `Float32Array`.

- [ ] **Step 4: Re-export from `packages/core/src/index.ts` and run test**

Run: `bun test packages/core/test/cube-lut.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/cube-lut.ts packages/core/src/index.ts packages/core/test/cube-lut.test.ts
git commit -m "feat(core): add 3D .cube LUT parser with strict validation"
```

---

### Task 3: Crop Math, WebGL2 Shaders & Shared Offscreen Renderer

**Files:**
- Create: `packages/core/src/crop.ts`
- Create: `packages/core/src/shader.ts`
- Create: `packages/core/src/renderer.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/crop.test.ts`

**Interfaces:**
- Produces:
  - `computeCropUvTransform(srcWidth: number, srcHeight: number, dstWidth: number, dstHeight: number, crop: CropParams): { scaleX: number; scaleY: number; offsetX: number; offsetY: number; rotationRad: number }`
  - `VERTEX_SHADER_SRC: string`, `FRAGMENT_SHADER_SRC: string` (GLSL ES 3.00)
  - `class SharedGradeRenderer`:
    - `static getInstance(): SharedGradeRenderer`
    - `renderToCanvas(targetCanvas: HTMLCanvasElement, source: ImageBitmap | HTMLImageElement, options: { id: string; crop: CropParams; grade: GradeParams; lut: CubeLut | null; before: boolean; width: number; height: number }): void`
    - `dispose(): void`

- [ ] **Step 1: Write failing tests in `packages/core/test/crop.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { computeCropUvTransform } from "../src/crop";

describe("computeCropUvTransform", () => {
  test("centers wide image inside square frame with cover scaling at zoom 1", () => {
    const t = computeCropUvTransform(2000, 1000, 500, 500, { x: 0, y: 0, zoom: 1, rotation: 0 });
    expect(t.scaleX).toBeCloseTo(0.5, 4);
    expect(t.scaleY).toBeCloseTo(1.0, 4);
    expect(t.offsetX).toBeCloseTo(0.25, 4);
    expect(t.offsetY).toBeCloseTo(0.0, 4);
  });

  test("normalized overflow offset x=-1 aligns left edge, x=+1 aligns right edge", () => {
    const left = computeCropUvTransform(2000, 1000, 500, 500, { x: -1, y: 0, zoom: 1, rotation: 0 });
    const right = computeCropUvTransform(2000, 1000, 500, 500, { x: 1, y: 0, zoom: 1, rotation: 0 });
    expect(left.offsetX).toBeCloseTo(0.0, 4);
    expect(right.offsetX).toBeCloseTo(0.5, 4);
  });

  test("converts clockwise degrees to radians without auto-zoom", () => {
    const t = computeCropUvTransform(1000, 1000, 500, 500, { x: 0, y: 0, zoom: 1, rotation: 90 });
    expect(t.rotationRad).toBeCloseTo(Math.PI / 2, 4);
    expect(t.scaleX).toBeCloseTo(1.0, 4);
    expect(t.scaleY).toBeCloseTo(1.0, 4);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test packages/core/test/crop.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `crop.ts`, `shader.ts`, and `renderer.ts`**

- `crop.ts`: compute cover ratios `(srcAspect / dstAspect)`, divide by `Math.max(1, crop.zoom)`, compute `overflow = 1 - scale`, `offset = overflow * (0.5 + 0.5 * crop.x)` (clamped to `[-1, 1]`), and `rotationRad = (crop.rotation * Math.PI) / 180`.
- `shader.ts`: GLSL ES 3.00 fragment shader implementing exact spec order: sRGB→linear, exposure EV (`pow(2.0, exposure)`), temperature/tint, lift/gamma/gain, highlights/shadows, mid-grey contrast curve, saturation, optional 3D `.cube` LUT (`sampler3D` in sRGB space blended by `u_lutIntensity`), warm halation bloom tap sampling around highlights, radial vignette, deterministic hash-based film grain seeded by `u_seed` (derived from photo `id`), linear→sRGB, plus out-of-bounds UV handling for non-zero rotation (transparent/background).
- `renderer.ts`: lazy-initialized single offscreen `<canvas>` WebGL2 context (`preserveDrawingBuffer: true`), texture & LUT cache keyed by identity, resizes offscreen canvas only as needed, draws quad, and blits via `ctx2d.drawImage(offscreen, 0, 0)` onto the element's 2D canvas.

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun test packages/core/test/crop.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/crop.ts packages/core/src/shader.ts packages/core/src/renderer.ts packages/core/src/index.ts packages/core/test/crop.test.ts
git commit -m "feat(core): add crop UV math, GLSL shader pipeline, and shared WebGL2 renderer"
```

---

### Task 4: `<hl-photo>` Custom Element & Browser Runtime

**Files:**
- Create: `packages/core/src/runtime.ts`
- Modify: `packages/core/package.json` (add `build:runtime` script using `bun build` to output `dist/hyperlayer-runtime.js`)
- Test: `packages/core/test/runtime.test.ts`

**Interfaces:**
- Consumes: `resolveGrade`, `parseCubeLut`, `SharedGradeRenderer`, `ProjectConfig`
- Produces:
  - Browser global `window.__HYPERLAYER_CONFIG__?: ProjectConfig` (injected by CLI/server)
  - Browser global `window.__HYPERLAYER_PRESETS__?: Record<string, PartialGradeParams>` (optional skill presets)
  - Browser global `window.__HYPERLAYER_READY__: Promise<void>` (resolves after fonts, `<img>`, and all `<hl-photo>` draws)
  - Browser global `window.__HYPERLAYER_ERRORS__: string[]` (non-empty on missing photo, invalid `.cube`, or remote URL)
  - Browser global `window.__HYPERLAYER_SET_BEFORE__(before: boolean): void`
  - Browser global `window.__HYPERLAYER_UPDATE_PHOTO__(id: string, override: Partial<PhotoOverride>): void` (live Studio updates without page reload)
  - Helper `validatePhotoSource(src: string): void` (exported for unit test; rejects `http://`, `https://`, `//`)

- [ ] **Step 1: Write failing tests in `packages/core/test/runtime.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { validatePhotoSource, hashSeed } from "../src/runtime-helpers";

describe("runtime helpers", () => {
  test("rejects remote HTTP(S) and protocol-relative photo URLs", () => {
    expect(() => validatePhotoSource("https://example.com/a.jpg")).toThrow(/remote/i);
    expect(() => validatePhotoSource("http://example.com/a.jpg")).toThrow(/remote/i);
    expect(() => validatePhotoSource("//cdn.example.com/a.jpg")).toThrow(/remote/i);
  });

  test("allows local relative asset paths", () => {
    expect(() => validatePhotoSource("assets/portrait.jpg")).not.toThrow();
    expect(() => validatePhotoSource("./photos/01.png")).not.toThrow();
  });

  test("hashSeed produces deterministic float for identical photo id", () => {
    expect(hashSeed("hero-portrait")).toBe(hashSeed("hero-portrait"));
    expect(hashSeed("hero-portrait")).not.toBe(hashSeed("frame-15"));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test packages/core/test/runtime.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `packages/core/src/runtime-helpers.ts` and `packages/core/src/runtime.ts`**

`runtime.ts` registers `<hl-photo>` using Shadow DOM containing a single 2D `<canvas>` (`width: 100%; height: 100%; display: block`). Reads attributes (`id`, `src`, `data-preset`, `data-lut`, `data-exposure`, etc.) and merges overrides from `window.__HYPERLAYER_CONFIG__.photos[id]`. On error (remote URL, failed image load, invalid `.cube`), renders a visible error placeholder badge in the Shadow DOM and records the message in `window.__HYPERLAYER_ERRORS__`. Bundles cleanly via `bun build packages/core/src/runtime.ts --outfile packages/core/dist/hyperlayer-runtime.js --target browser`.

- [ ] **Step 4: Run tests and build runtime bundle**

Run: `bun test packages/core/test/runtime.test.ts && bun run --cwd packages/core build:runtime`
Expected: PASS and `packages/core/dist/hyperlayer-runtime.js` created

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/runtime-helpers.ts packages/core/src/runtime.ts packages/core/package.json packages/core/test/runtime.test.ts
git commit -m "feat(core): add <hl-photo> custom element and browser runtime"
```

---

### Task 5: Hono Local Studio Server & WebSocket Live-Reload

**Files:**
- Create: `packages/cli/package.json`
- Create: `packages/cli/src/server.ts`
- Test: `packages/cli/test/server.test.ts`

**Interfaces:**
- Consumes: `parseProjectConfig`, `ProjectConfig` from `@hyperlayer/core`
- Produces:
  - `resolveSafeProjectPath(projectDir: string, requestPath: string): string | null`
  - `createStudioServer(options: { projectDir: string; runtimeJsPath: string; studioDistDir?: string; onRender?: (opts: RenderRequest) => Promise<{ path: string; width: number; height: number; durationMs: number }> }): { app: Hono; notifyFileChange: (filePath: string) => void; shouldSuppressWatchEvent: (filePath: string) => boolean; close: () => void }`

- [ ] **Step 1: Write failing tests in `packages/cli/test/server.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStudioServer, resolveSafeProjectPath } from "../src/server";

describe("studio server", () => {
  test("blocks path traversal outside project directory", () => {
    expect(resolveSafeProjectPath("/tmp/proj", "../../etc/passwd")).toBeNull();
    expect(resolveSafeProjectPath("/tmp/proj", "assets/../secret.txt")).toBeNull();
    expect(resolveSafeProjectPath("/tmp/proj", "assets/photo.jpg")).toBe("/tmp/proj/assets/photo.jpg");
  });

  test("GET /composition/index.html injects runtime script and config", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-srv-"));
    try {
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "t", canvas: { width: 400, height: 400 } }));
      writeFileSync(join(dir, "index.html"), "<html><head></head><body><hl-photo id='p1' src='assets/a.jpg'></hl-photo></body></html>");
      const { app, close } = createStudioServer({ projectDir: dir, runtimeJsPath: join(dir, "rt.js") });
      const res = await app.request("/composition/index.html");
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("__HYPERLAYER_CONFIG__");
      expect(html).toContain("/__hyperlayer/runtime.js");
      close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("PATCH /api/project validates schema, persists hyperlayer.json, and suppresses self-write reload", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-srv-"));
    try {
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "t", canvas: { width: 400, height: 400 } }));
      writeFileSync(join(dir, "index.html"), "<html><body></body></html>");
      const { app, close, shouldSuppressWatchEvent } = createStudioServer({ projectDir: dir, runtimeJsPath: join(dir, "rt.js") });
      const bad = await app.request("/api/project", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "t", canvas: { width: -10, height: 400 } }),
      });
      expect(bad.status).toBe(400);

      const good = await app.request("/api/project", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "updated", canvas: { width: 800, height: 600 } }),
      });
      expect(good.status).toBe(200);
      expect(JSON.parse(readFileSync(join(dir, "hyperlayer.json"), "utf8")).name).toBe("updated");
      expect(shouldSuppressWatchEvent("hyperlayer.json")).toBe(true);
      close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test packages/cli/test/server.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `packages/cli/src/server.ts`**

Use Hono routes:
- `GET /__hyperlayer/runtime.js` (serves bundled browser runtime)
- `GET /composition/*` (serves project files guarded by `resolveSafeProjectPath`; injects `__HYPERLAYER_CONFIG__`, `__HYPERLAYER_PRESETS__` from `assets/presets/*.json`, and runtime `<script>` into HTML responses)
- `GET /api/project` (returns `{ config, photoIds, luts, presets }`)
- `PATCH /api/project` (validates with `parseProjectConfig`, marks a short suppression timestamp for `hyperlayer.json`, writes atomically)
- `POST /api/render` (calls injected `onRender`)
- `GET /` and static fallback (serves built `packages/studio` dist)
- WebSocket broadcast endpoint `GET /ws` with `fs.watch` on the project dir (ignoring `out/` and suppressed self-writes).

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun install && bun test packages/cli/test/server.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/cli/package.json packages/cli/src/server.ts packages/cli/test/server.test.ts bun.lock*
git commit -m "feat(cli): add Hono local studio server with path guard and live reload"
```

---

### Task 6: Playwright Headless Renderer, Skills Commands & CLI Entry

**Files:**
- Create: `packages/cli/src/render.ts`
- Create: `packages/cli/src/skills.ts`
- Create: `packages/cli/src/bin.ts`
- Modify: `packages/cli/package.json` (`bin: { "hyperlayer": "./src/bin.ts" }`)
- Test: `packages/cli/test/skills.test.ts`

**Interfaces:**
- Consumes: `createStudioServer`, `parseProjectConfig`
- Produces:
  - `findChromiumExecutable(): string | undefined` (system Chrome/Chromium first, then Playwright-managed path)
  - `renderComposition(options: { projectDir: string; outPath?: string; format?: "png" | "jpg" | "webp"; scale?: number; quality?: number }): Promise<{ path: string; width: number; height: number; durationMs: number }>`
  - `listSkills(repoSkillsDir: string): string[]`
  - `installSkill(options: { source: string; targetDir: string }): { name: string; destination: string }`
  - `initProjectFromSkill(options: { targetDir: string; skillName: string; repoSkillsDir: string; projectName?: string }): void`

- [ ] **Step 1: Write failing tests in `packages/cli/test/skills.test.ts`**

```ts
import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initProjectFromSkill, installSkill } from "../src/skills";

describe("skills & init", () => {
  test("initProjectFromSkill copies template verbatim and updates hyperlayer.json name", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-skill-"));
    try {
      const skillsDir = join(root, "skills");
      const tplDir = join(skillsDir, "kodak-portra-400", "template");
      mkdirSync(tplDir, { recursive: true });
      writeFileSync(join(tplDir, "hyperlayer.json"), JSON.stringify({ name: "template-name", canvas: { width: 1200, height: 1100 } }));
      writeFileSync(join(tplDir, "index.html"), "<html><body>kodak</body></html>");

      const target = join(root, "my-collage");
      initProjectFromSkill({ targetDir: target, skillName: "kodak-portra-400", repoSkillsDir: skillsDir, projectName: "my-collage" });
      expect(existsSync(join(target, "index.html"))).toBe(true);
      expect(JSON.parse(readFileSync(join(target, "hyperlayer.json"), "utf8")).name).toBe("my-collage");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("installSkill copies skill folder into target directory", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-inst-"));
    try {
      const src = join(root, "kodak-portra-400");
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, "SKILL.md"), "# Kodak Portra 400");
      const dest = installSkill({ source: src, targetDir: join(root, ".agents", "skills") });
      expect(existsSync(join(dest.destination, "SKILL.md"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test packages/cli/test/skills.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `render.ts`, `skills.ts`, and `bin.ts`**

- `render.ts`: uses `playwright-core`, launches Chromium with `--use-gl=angle`, `--use-angle=swiftshader`, `--enable-unsafe-swiftshader` fallback, checks system Chromium paths first, prints actionable `npx playwright-core install chromium` error if none exist, opens ephemeral local server `/composition/index.html`, awaits `window.__HYPERLAYER_READY__`, throws if `window.__HYPERLAYER_ERRORS__` is non-empty, writes screenshot to `outPath`.
- `skills.ts`: supports `listSkills`, `installSkill`, and `initProjectFromSkill` verbatim template copy with `hyperlayer.json` `name` updated.
- `bin.ts`: `commander` CLI exposing `init [dir] [--skill]`, `render [dir] [-o] [--format] [--scale] [--quality]`, `studio [dir] [--port] [--no-open]`, `skill list`, `skill add <name|path> [--global] [--target agents|claude]`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun test packages/cli/test/skills.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/cli/src/render.ts packages/cli/src/skills.ts packages/cli/src/bin.ts packages/cli/package.json packages/cli/test/skills.test.ts
git commit -m "feat(cli): add Playwright renderer, skill commands, and hyperlayer CLI"
```

---

### Task 7: Studio Web UI (`packages/studio`)

**Files:**
- Create: `packages/studio/package.json`
- Create: `packages/studio/index.html`
- Create: `packages/studio/vite.config.ts`
- Create: `packages/studio/tsconfig.json`
- Create: `packages/studio/src/main.tsx`
- Create: `packages/studio/src/index.css`
- Create: `packages/studio/src/api.ts`
- Create: `packages/studio/src/App.tsx`
- Create: `packages/studio/src/components/CanvasViewport.tsx`
- Create: `packages/studio/src/components/LayerSidebar.tsx`
- Create: `packages/studio/src/components/GradeInspector.tsx`
- Create: `packages/studio/src/components/ExportModal.tsx`

**Interfaces:**
- Consumes: Hono API endpoints (`/api/project`, `/api/render`, `/ws`, `/composition/index.html`) and iframe runtime globals (`__HYPERLAYER_SET_BEFORE__`, `__HYPERLAYER_UPDATE_PHOTO__`).
- Produces: Static production build in `packages/studio/dist/` served by `hyperlayer studio`.

- [ ] **Step 1: Scaffold `packages/studio` with React, Vite, Tailwind CSS, and Lucide icons**

Configure Vite build output to `dist/` and dev proxy for `/api`, `/composition`, `/__hyperlayer`, and `/ws`.

- [ ] **Step 2: Implement `api.ts` and Studio components**

- `CanvasViewport.tsx`: renders `/composition/index.html` inside a scaled viewport iframe with pan/zoom controls, fit-to-screen, checkerboard toggle, click-to-select `<hl-photo>`, and drag/wheel crop overlay calling `__HYPERLAYER_UPDATE_PHOTO__` at 60fps.
- `LayerSidebar.tsx`: lists all discovered `<hl-photo>` IDs from `/api/project`, highlights the active selection.
- `GradeInspector.tsx`: preset dropdown (built-in + project presets), `.cube` LUT picker + intensity slider, real-time sliders for `exposure`, `contrast`, `temperature`, `tint`, `highlights`, `shadows`, `saturation`, `halation`, `grain`, `vignette`, 3-way `lift`/`gamma`/`gain` controls, Reset to Preset button, and Before/After toggle button.
- `ExportModal.tsx`: format (`png`, `jpg`, `webp`), scale, quality, triggers `POST /api/render` and displays output path + render duration.
- `App.tsx`: wires state, debounced `PATCH /api/project` auto-save + explicit Save status badge, WebSocket live-reload listener (skipping reload on own saves), and hold-`Space` Before/After shortcut calling `__HYPERLAYER_SET_BEFORE__`.

- [ ] **Step 3: Build `packages/studio` and verify zero TypeScript/Vite errors**

Run: `bun install && bun run --cwd packages/studio build`
Expected: `packages/studio/dist/index.html` created with exit code 0

- [ ] **Step 4: Commit**

```bash
git add packages/studio/ bun.lock*
git commit -m "feat(studio): build React + Vite + Tailwind interactive preview UI"
```

---

### Task 8: Built-in Skills (`hyperlayer` & `kodak-portra-400`) + End-to-End Verification

**Files:**
- Create: `skills/hyperlayer/SKILL.md`
- Create: `skills/kodak-portra-400/SKILL.md`
- Create: `skills/kodak-portra-400/presets/portra-400.json`
- Create: `skills/kodak-portra-400/template/hyperlayer.json`
- Create: `skills/kodak-portra-400/template/index.html`
- Create: `skills/kodak-portra-400/template/style.css`
- Create: `skills/kodak-portra-400/template/assets/README.md`

**Interfaces:**
- Consumes: CLI `init --skill kodak-portra-400`, `render`, `skill list`, `skill add`.
- Produces: Ready-to-use built-in AI coding agent skills and the showcase Kodak Portra 400 contact sheet template.

- [ ] **Step 1: Write `skills/hyperlayer/SKILL.md`**

Concise, agent-ready reference covering project layout, `hyperlayer.json` schema, `<hl-photo>` attributes & merge precedence, crop coordinate rules, deterministic CSS/SVG rules, and CLI workflow (`init`, `studio`, `render`, `skill`).

- [ ] **Step 2: Write `skills/kodak-portra-400/` skill & showcase template**

Build the reference Kodak Portra 400 contact sheet using pure HTML + native CSS Grid + crisp inline SVG sprocket holes, frame numbers (`15`, `15A`–`18A`), barcodes, amber `KODAK PORTRA 400` edge markings, medium-format 120 cell markings (`1000 F 6.5`, `V545-90/4.5 120`), and tuned `portra-400.json` preset (all offline, zero external CDN dependencies).

- [ ] **Step 3: Run full test suite & verify builds**

Run: `bun test && bun run --cwd packages/core build:runtime && bun run --cwd packages/studio build`
Expected: All tests PASS, both `dist/` builds succeed cleanly

- [ ] **Step 4: Commit**

```bash
git add skills/
git commit -m "feat(skills): add built-in hyperlayer and kodak-portra-400 skills"
```
