---
name: hyperlayer
description: Create deterministic image compositions, photo collages, film contact sheets, and posters as code using HyperLayer (HTML, native CSS, SVG, and WebGL2 <hl-photo> color grading).
---

# HyperLayer Authoring Skill

HyperLayer renders static high-resolution images (PNG, JPG, WebP) from plain **HTML5 + native CSS + SVG** with real **WebGL2 color grading** (3D `.cube` LUTs, exposure, contrast, temperature/tint, lift/gamma/gain, highlights/shadows, saturation, halation, vignette, and deterministic film grain).

## Project Layout

```text
my-design/
├── hyperlayer.json    # Canvas dimensions, scale, export defaults, per-photo crop & grade overrides
├── index.html         # Composition markup (HTML + SVG + <hl-photo>)
├── style.css          # Native CSS layout, typography, film borders, blend modes
├── assets/            # Local photos, local fonts, SVG overlays, .cube LUT files, assets/presets/*.json
└── out/               # Rendered output images
```

## Key Rules

1. **Zero build step**: write plain HTML, native CSS, and inline SVG. Do not require Tailwind or bundlers inside a composition.
2. **Local or cached online assets**: prefer placing photos, fonts, and `.cube` LUTs inside `assets/` for permanent offline determinism. Remote `http://` / `https://` URLs in `<hl-photo src="...">` are supported and automatically proxied/cached via `/__hyperlayer/proxy` to avoid WebGL2 CORS taint.
3. **Custom offline fonts**: use `hyperlayer font add "<Family>" <dir> --weights 400,700` to download `.woff2` files into `assets/fonts/` with a local `@font-face` stylesheet instead of relying on flat system fallback fonts.
3. **Every `<hl-photo>` needs a unique `id`**: Studio stores interactive crop and grading edits inside `hyperlayer.json` keyed by `id`, leaving your HTML/CSS untouched.
4. **Preset merge precedence**: explicit fields in `hyperlayer.json` `grade` are **absolute overrides** over `grade.preset`. Omitted fields inherit from `grade.preset` (from `assets/presets/*.json` or built-in presets: `portra-400`, `cinestill-800t`, `ilford-hp5`), then neutral defaults.
5. **Crop coordinates**: `zoom >= 1.0` (`cover` math); `x` and `y` are normalized overflow offsets in `[-1, 1]` (`0` = centered, `±1` = aligned to edges); `rotation` is degrees clockwise around center with no auto-zoom.
6. **3D `.cube` LUTs**: assume **sRGB** input (runtime converts linear → sRGB before sampling and sRGB → linear after).

## `<hl-photo>` Example

```html
<hl-photo
  id="hero-portrait"
  src="assets/portrait.jpg"
  data-preset="portra-400"
  data-exposure="0.1"
  data-grain="0.28"
></hl-photo>
```

## Built-In Composable Skills

Combine multiple skills in one composition:
- `hyperlayer` — core project format, `<hl-photo>`, `hyperlayer.json`, and CLI rules.
- `ig-frame` — Instagram ratios (`3:4`, `4:5`, `1:1`, `1.91:1`, `9:16`) and seamless carousel auto-slicing via `output.slices`.
- `reverse-reference` — analyze a reference image (PNG/JPG/WebP) and recreate its layout, palette, type, and WebGL2 grading.
- `type-overlay` — headlines, analog date stamps, EXIF strips, and die-cut stickers.
- `color-grading` — tuned WebGL2 film-stock & photo grading recipes.
- `bg-remove` — local/offline subject cutouts with alpha transparency, text-behind-subject depth, and die-cut sticker outlines.
- `kodak-portra-400` — ready-to-use 35mm/120 film contact sheet template + preset.

Skills may include **image references** (`references/*.png|jpg|webp`) alongside or instead of markdown guides, and do not require a `template/` folder.

## CLI Workflow & Multi-Agent Skills

```bash
hyperlayer init my-design [--skill <name|path>] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]
hyperlayer lint my-design [--json]          # Fast static check (no Chromium)
hyperlayer check my-design [--json]         # Runtime Chromium/WebGL2/font/overflow audit
hyperlayer catalog [--query <text>]         # Browse reusable HTML/CSS blocks
hyperlayer add <block> [my-design]          # Copy block into project blocks/<name>/
hyperlayer compare a.png b.png [-o diff.png] [--json]
hyperlayer studio my-design                 # Interactive web preview + grading tools (port 5768)
hyperlayer render my-design -o out/final.png --scale 2 [--slices <n>]
hyperlayer skill list
hyperlayer skill add <name|path> [--global] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]
```

- **Auto-slicing (`output.slices`)**: set `"slices": { "count": N, "direction": "horizontal" }` inside `output` in `hyperlayer.json` (or pass `--slices N` to `render`). HyperLayer exports `out/<name>-01.png`, `-02.png`, etc., and shows dashed slice guides inside Studio.
- **`-o` path resolution**: an explicit `-o` flag resolves relative to your current working directory; omitting `-o` uses `output.path` relative to the project directory.
- **Multi-agent installation (`--target auto` default)**: installs skills into both `.claude/skills/<name>` (Claude Code) and `.agents/skills/<name>` (Codex, Antigravity, Gemini CLI, Amp, OpenCode, etc.), plus any other existing agent directories (`.cursor`, `.windsurf`, `.codex`, `.github`).

