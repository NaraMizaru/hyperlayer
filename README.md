# HyperLayer

I built HyperLayer after wanting to put together a Kodak Portra 400 contact sheet collage and realizing I didn't want to open Photoshop to do it. Tools like [HyperFrames](https://github.com/heygen-com/hyperframes) already let you build videos with HTML, CSS, and AI coding agents, so this does the same thing for still images.

You write a composition with plain HTML, native CSS, and SVG, drop your photos into `assets/`, and color grade them with a WebGL2 shader pipeline instead of slapping static filters on top. You can either export straight from the CLI or open the local Studio UI to tweak sliders, crop frames, and compare before and after.

## What's inside

- **Plain web compositions:** Each project is a folder with `index.html`, `style.css`, `hyperlayer.json`, and `assets/`. No bundler or Tailwind build step is required for the composition itself.
- **WebGL2 color grading (`<hl-photo>`):** Supports exposure, contrast, temperature, tint, highlights, shadows, saturation, 3-way lift/gamma/gain, 3D `.cube` LUTs (assumed sRGB input), halation, vignette, and deterministic film grain. A single shared offscreen WebGL2 context blits to each element's 2D canvas so contact sheets with 24–36 frames won't hit Chromium's per-page WebGL context limit.
- **Two modes:**
  - `hyperlayer render` runs headless Chromium via `playwright-core` and exports PNG, JPG, or WebP. For seamless carousels or long strips, it can auto-slice a single canvas into numbered files with `output.slices` or `--slices <n>`.
  - `hyperlayer studio` starts a local Hono server on port `5768` with WebSocket live-reload and a React UI for framing, grading, before/after comparison (hold `Space`), non-rendered carousel slice guides, and export.
- **Non-destructive edits:** Studio writes crop and color-grading overrides to `hyperlayer.json` keyed by each `<hl-photo>` element's `id`, so it leaves your HTML and CSS alone.
- **Agent skills:** Ships with built-in skills in `skills/` (`hyperlayer`, `ig-frame`, `reverse-reference`, `type-overlay`, `color-grading`, `bg-remove`, and `kodak-portra-400`). Supports full templates, guideline-only skills (`SKILL.md` or `skills.md` plus `references/`), and image references (`references/*.png|jpg|webp`).

## Requirements

- [Bun](https://bun.sh) (used for workspaces, tests, and running the CLI locally) or Node.js 20+
- Chrome or Chromium installed on your machine (or Playwright's copy via `npx playwright-core install chromium`)

## Setup

```bash
git clone https://github.com/NaraMizaru/hyperlayer.git
cd hyperlayer
bun install
bun run build
```

Run the test suite:

```bash
bun test
```

## Quick start

Initialize a project from the built-in Kodak Portra 400 skill:

```bash
bun packages/cli/src/bin.ts init my-kodak --skill kodak-portra-400
```

Put your photos inside `my-kodak/assets/` and point each `<hl-photo id="..." src="assets/...">` in `my-kodak/index.html` to your files. Remote `http://` and `https://` photo URLs also work (they are proxied and cached locally via `/__hyperlayer/proxy` so WebGL2 never hits CORS taint).

Open Studio on `http://127.0.0.1:5768`:

```bash
bun packages/cli/src/bin.ts studio my-kodak
```

Or render directly from the terminal without opening the web UI:

```bash
bun packages/cli/src/bin.ts render my-kodak -o my-kodak/out/kodak-sheet.png --scale 2
```

## CLI reference

```bash
# Create a blank project or start from a built-in/external skill
hyperlayer init [dir] [--skill <nameOrPath>] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]

# Open the local Studio UI (default port: 5768)
hyperlayer studio [dir] [--port 5768] [--no-open]

# Export an image (or auto-slice a carousel into numbered frames) headlessly via Chromium
# An explicit -o resolves relative to your cwd; omitting it uses output.path relative to [dir]
hyperlayer render [dir] [-o out.png] [--format png|jpg|webp] [--scale 2] [--quality 95] [--slices <n>]

# Static checks (no browser): config, missing assets, remote URLs, duplicate IDs, .cube LUTs, slices
hyperlayer lint [dir] [--json]

# Full runtime audit in headless Chromium (WebGL2 errors, fonts, zero-size photos, overflow)
hyperlayer check [dir] [--json]

# Browse and copy reusable HTML/CSS blocks into your project
hyperlayer catalog [--query <text>] [--json]
hyperlayer add <block> [dir]

# Side-by-side + pixel-diff PNG and similarity score between two images
hyperlayer compare <imageA> <imageB> [-o out/compare.png] [--threshold 12] [--json]

# Download a Google Font locally as .woff2 + generated @font-face CSS (offline deterministic)
hyperlayer font add "Instrument Serif" [dir] [--weights 400,700]

# List built-in skills in this repo
hyperlayer skill list

# Install a built-in or local external skill into agent directories
hyperlayer skill add <nameOrPath> [--global] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]
```

## How skills are organized

This repo keeps its built-in skills inside `skills/` as the source of truth:

- `skills/hyperlayer/` teaches AI coding agents the composition format, `<hl-photo>` attributes, grading rules, `output.slices`, and CLI workflow.
- `skills/ig-frame/` covers Instagram ratios (`3:4`, `4:5`, `1:1`, `1.91:1`, `9:16`), profile grid safe zones, and seamless panoramic carousels with `output.slices`.
- `skills/reverse-reference/` walks multimodal agents through analyzing a reference image (PNG, JPG, or WebP), recreating its layout and WebGL2 mood in code, comparing the render side-by-side, and optionally saving the result as a reusable skill.
- `skills/type-overlay/` adds headlines, analog camera date stamps, EXIF strips, and die-cut sticker badges without covering the subject.
- `skills/color-grading/` gives concrete WebGL2 shader starting recipes (Portra 400, CineStill 800T, Ilford HP5, flash street mono, moody night, clean editorial) and `.cube` LUT guidance.
- `skills/bg-remove/` covers local/offline transparent PNG cutouts (`rembg` or `@imgly/background-removal-node`), text-behind-subject depth layering, and die-cut sticker outlines.
- `skills/kodak-portra-400/` includes a 35mm/120 contact sheet template, SVG sprocket holes, edge markings, and a `portra-400.json` grading preset.

When you run `hyperlayer init` or `hyperlayer skill add` inside a user project, HyperLayer installs skills into the folders each agent reads. With the default `--target auto`, it installs to both `.claude/skills/` and `.agents/skills/` (plus `.cursor`, `.windsurf`, `.codex`, or `.github` if those folders already exist in the directory).

Skills do not need a `template/` directory. If a skill only contains `SKILL.md` (or `skills.md`) and a `references/` folder (markdown, images, or both), `hyperlayer init --skill <path>` sets up a blank canvas, copies any `presets/` or `assets/`, records the skill name in `hyperlayer.json`, and installs the docs so your agent can build the layout from scratch.

## Project structure

```text
hyperlayer/
├── packages/
│   ├── core/      # Zod schema, grade presets, .cube LUT parser, WebGL2 renderer, <hl-photo> runtime
│   ├── cli/       # Hono server, WebSocket live-reload, playwright-core renderer, lint/check/compare/blocks CLI
│   └── studio/    # React + Vite + Tailwind web UI with Undo/Redo, transform box, RGB histogram & slice guides
├── blocks/        # Reusable HTML/CSS component blocks (film-strip-35mm, polaroid-frame, date-stamp-90s, exif-bar, diecut-sticker, win95-window)
├── skills/        # Built-in source skills (hyperlayer, ig-frame, reverse-reference, type-overlay, color-grading, bg-remove, kodak-portra-400)
├── .claude-plugin/ & .agents/plugins/  # Plugin marketplace metadata
├── .github/workflows/ci.yml            # GitHub Actions test, build, and lint check
└── docs/          # Design specs and implementation plans
```

## Current limits

- `.cube` 3D LUTs are supported (assumed sRGB input); 1D `.cube` files are rejected.
- No video timelines or cloud rendering.
- Studio supports Undo/Redo, live RGB histogram, Save as Preset (`assets/presets/<name>.json`), and Split-Wipe Before/After comparison.
- Tip: run `cd packages/cli && bun link` once to use `hyperlayer ...` directly instead of `bun packages/cli/src/bin.ts ...`.

## License

No license file is set yet. Treat as private/all rights reserved until a license is added.
