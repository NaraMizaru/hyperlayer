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
2. **Local assets only**: remote `http://` or `https://` URLs inside `<hl-photo src="...">` are rejected for offline determinism. Place images, fonts, and `.cube` LUTs in `assets/`.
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

## CLI Workflow & Multi-Agent Skills

```bash
hyperlayer init my-design [--skill <name|path>] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]
hyperlayer studio my-design                 # Interactive web preview + grading tools
hyperlayer render my-design -o out/final.png --scale 2
hyperlayer skill list
hyperlayer skill add <name|path> [--global] [--target auto|all|claude|agents|cursor|windsurf|codex|copilot]
```

- **Multi-agent installation (`--target auto` default)**: installs skills into both `.claude/skills/<name>` (Claude Code) and `.agents/skills/<name>` (Codex, Antigravity, Gemini CLI, Amp, OpenCode, etc.), plus any other existing agent directories (`.cursor`, `.windsurf`, `.codex`, `.github`).
- **Template-less design skills**: a design skill does NOT need a static `template/` folder. Skills containing only `SKILL.md` (or `skills.md`) + `references/` (and optional `presets/` or `assets/`) work seamlessly with both `hyperlayer init --skill` and `hyperlayer skill add` — read the installed skill's `SKILL.md` and `references/` to compose `index.html`, `style.css`, and `hyperlayer.json` from scratch for the user's photos.

