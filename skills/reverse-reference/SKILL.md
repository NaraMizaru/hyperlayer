---
name: reverse-reference
description: Recreate a visual design style, layout, and photo color-grading mood directly from a reference image (PNG/JPG/WebP) in HyperLayer, inspect the rendered output side-by-side, and optionally save the style as a reusable skill.
---

# reverse-reference (Image-to-HyperLayer Workflow)

Use this skill whenever the user supplies a **reference image** (attached in chat or placed in `references/*.png|jpg|webp`) instead of a pre-written markdown design skill.

## Workflow

1. **Inspect the reference image & user photos carefully**
   - Note the aspect ratio, outer padding, grid proportions, gutter widths, and z-index layering (what breaks out of frames or overlaps photos).
   - Extract exact **hex colors** (backdrop, canvas, borders, text, accents).
   - Identify **typography pairing** (display condensed sans, serif editorial, monospace metadata, pixel/system UI).
   - Analyze **photo color grading mood**: exposure, contrast curve, lifted blacks, warmth/coolness, highlight roll-off, saturation, halation, vignette, and film grain.

2. **Map everything to HyperLayer primitives**
   - Set `canvas.width`, `canvas.height`, `canvas.background`, and optional `output.slices` in `hyperlayer.json`.
   - Build the layout, frames, borders, badges, and decorative vectors with **plain HTML + native CSS + inline SVG** (zero external build step).
   - Place every user photo inside `<hl-photo id="..." src="assets/...">` and translate the analyzed mood into concrete WebGL2 parameters inside `hyperlayer.json` (never fake film mood with crude CSS `sepia()` or PNG overlays).

3. **Render & visually verify**
   - Run:
     ```bash
     hyperlayer render <project-dir> -o out/preview.png --scale 1
     ```
   - Open `out/preview.png` and compare side-by-side with the reference image.
   - Check specifically for:
     - Readability / overlapping text clipping important labels.
     - Color or contrast drift in `<hl-photo>` grading.
     - Proportions, spacing, and alignment matching the reference vibe.
   - Refine once if anything looks off, then render final output at `--scale 2`.

4. **Optional: Save as a reusable skill**
   - If the user wants to reuse the extracted style later, save it as a skill folder:
     ```text
     <skill-name>/
     ├── SKILL.md
     ├── references/
     │   ├── visual-tokens.md
     │   └── ref.jpg          # original reference image (optional)
     └── presets/
         └── <preset>.json    # tuned WebGL2 grade JSON
     ```
   - Install it with `hyperlayer skill add <skill-name>`.
