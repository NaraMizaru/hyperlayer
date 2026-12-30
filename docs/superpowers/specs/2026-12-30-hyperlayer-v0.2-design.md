# HyperLayer v0.2 — Design Spec

**Date:** 2026-12-30  
**Status:** Saved for next implementation session

---

## 1. Goals

Expand HyperLayer after MVP (`v0.1.0`) with three focused upgrades:

1. **Seamless Instagram carousel auto-slicing** (single continuous canvas → sliced per-slide exports with zero extra image dependencies, plus non-rendered slide guide lines in Studio).
2. **Image-as-reference authoring workflow** (users can drop a PNG/JPG/WebP reference instead of writing a markdown skill first).
3. **Curated built-in craft skills** inspired by HyperFrames' modular skill ecosystem (`ig-frame`, `reverse-reference`, `type-overlay`, `color-grading`), plus fixing the `render -o` path resolution bug noticed during MVP testing.

---

## 2. Engine & CLI Changes

### 2.1 Carousel Auto-Slicing (`output.slices`)
Add optional `slices` config inside `OutputSchema` (`packages/core/src/schema.ts`):

```json
{
  "canvas": { "width": 4320, "height": 1350, "scale": 1 },
  "output": {
    "format": "png",
    "quality": 95,
    "path": "out/carousel.png",
    "slices": {
      "count": 4,
      "direction": "horizontal"
    }
  }
}
```

- **CLI flag**: `hyperlayer render [dir] --slices <n>` (overrides `output.slices.count`, defaults `direction` to `"horizontal"`).
- **Render logic (`packages/cli/src/render.ts`)**: use Playwright's native `page.screenshot({ clip })` to avoid adding `sharp` or native image dependencies.
  - Validate that canvas width (horizontal) or height (vertical) divides cleanly by `count` (or warn and floor cleanly).
  - Write numbered files derived from `outPath`, e.g., `out/carousel-01.png`, `out/carousel-02.png`, …, `out/carousel-04.png`.
  - Support both `horizontal` (Instagram carousels) and `vertical` (long-scroll / comic strips).

### 2.2 Studio Slice Guide Overlay
In `packages/studio/src/components/CanvasViewport.tsx`:
- When `config.output.slices` has `count > 1`, render subtle dashed guide lines and slide index badges (`01`, `02`, …) in an overlay layer **outside the iframe** (so they never appear in rendered output).
- Include a quick toggle button in the bottom viewport bar to show/hide slice guides.

### 2.3 Fix `-o / --output` Path Resolution
During `my-street` testing, running `hyperlayer render my-street -o my-street/out/my-street.png` wrote to `my-street/my-street/out/my-street.png` because `outPath` always resolved relative to `projectDir`.
- **Fix**:
  - When `-o` is explicitly passed on the CLI, resolve it relative to `process.cwd()` (standard CLI behavior).
  - When falling back to `config.output.path` from `hyperlayer.json`, resolve it relative to `projectDir`.

### 2.4 Image References in Skills
- Allow skills to include `references/*.png`, `*.jpg`, `*.jpeg`, or `*.webp` alongside (or instead of) markdown reference guides.
- Update `skills/hyperlayer/SKILL.md` to explain how agents read image references and combine multiple skills in one composition.

---

## 3. New Built-In Skills (`skills/`)

### 3.1 `skills/ig-frame/` — Instagram Formats & Seamless Carousels
Guides AI agents to **ask the user for format, aspect ratio, and slide count first**, then scaffold the exact canvas size and `output.slices`:

| Format | Aspect Ratio | Dimensions | Notes |
| --- | --- | --- | --- |
| Tall Portrait (Grid Match) | `3:4` | `1080 × 1440 px` | Exact match for Instagram's 3:4 profile grid (zero thumbnail crop) |
| Portrait Feed (Standard) | `4:5` | `1080 × 1350 px` | Safe standard for feed & scheduling APIs (Buffer, Later, Hootsuite) |
| Square | `1:1` | `1080 × 1080 px` | Classic square post |
| Landscape | `1.91:1` | `1080 × 566 px` | Wide feed post |
| Story / Reels Cover | `9:16` | `1080 × 1920 px` | Full vertical screen |

Rules encoded in `SKILL.md`:
- Every slide in a carousel shares the exact same aspect ratio (up to **20 slides** natively; note 10-slide cap on some third-party schedulers).
- Keep key subjects/text inside safe margins (especially on `4:5` posts viewed on a `3:4` profile grid).
- For seamless panoramic carousels, build one continuous canvas of `(slideWidth × count) × slideHeight`, span photos/type cleanly across seams, and configure `output.slices`.

### 3.2 `skills/reverse-reference/` — Image-to-HyperLayer Workflow
Teaches multimodal AI coding agents how to recreate a visual style directly from a reference image (PNG/JPG/WebP) without requiring a pre-written markdown skill:
1. Extract canvas aspect ratio, outer padding, grid structure, and visual hierarchy.
2. Sample exact color palette (hex codes), border styles, and typography pairings.
3. Translate photo look (black point lift, warmth, contrast, saturation, halation, vignette, grain) into concrete WebGL2 `<hl-photo>` / `hyperlayer.json` parameters.
4. Rebuild decorative elements (film borders, stickers, badges, tags) using native CSS and inline SVG.
5. Run `hyperlayer render`, inspect the rendered PNG side-by-side against the reference image, and refine once if layout or mood drifts.
6. Optional: export the analyzed style as a reusable skill folder (`SKILL.md`, `references/`, `presets/*.json`).

### 3.3 `skills/type-overlay/` — Typography & Metadata Overlays
Image equivalent of HyperFrames' `captions-overlay`:
- Editorial magazine headlines, pull quotes, kinetic/condensed display stacks.
- Analog camera date stamps (`'98 12 30`), EXIF strips (`35mm · f/2.8 · 1/125s · ISO 400`), sequence numbers.
- High-contrast die-cut sticker badges and corner labels positioned without covering subjects.

### 3.4 `skills/color-grading/` — WebGL2 Film & Photo Grading Guide
Image equivalent of HyperFrames' `motion-doctrine`:
- Tuned starting recipes and parameter ranges for common looks (`portra-400`, `cinestill-800t`, `ilford-hp5`, flash-street monochrome, moody night, clean editorial, soft pastel).
- Guidance on when to tweak `lift`/`gamma`/`gain` vs `temperature`/`tint` vs `highlights`/`shadows`, plus `.cube` sRGB LUT integration.

---

## 4. Verification Plan (for v0.2 implementation)

- Unit tests for `output.slices` Zod schema validation (`count >= 1`, `direction` enum) and slice filename generation (`carousel-01.png`, etc.).
- Unit test for `render` `-o` path resolution (CLI flag relative to `cwd` vs `hyperlayer.json` default relative to `projectDir`).
- Build verification for `packages/studio` slice guide overlay and `packages/core` schema changes.
- Real smoke render of a 3-slide `4:5` seamless carousel via `ig-frame` producing 3 exact `1080 × 1350 px` PNG slices.
