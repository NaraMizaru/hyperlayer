---
name: kodak-portra-400
description: Build a warm analog Kodak Portra 400 35mm film strip and 120 medium-format contact sheet collage in HyperLayer with sprocket holes, frame numbers, barcodes, edge markings, and tuned film color grading.
---

# Kodak Portra 400 Contact Sheet Skill

Use this skill to turn a folder of local photos into a warm analog contact sheet collage combining:
- A crisp white outer gallery border.
- A left vertical **35mm film strip** with SVG sprocket holes, frame numbers (`15`, `15A`–`18A`), DX barcodes, and amber `KODAK PORTRA 400` edge markings.
- A center grid of mixed wide and vertical medium-format frames with subtle film rebate headers (`KODAK PORTRA 400`, `1000 F 6.5`, `V545-90/4.5 120`).
- A right column featuring a tall vertical frame and a close-up portrait frame flanked by dark film edge strips.
- Real WebGL2 **Portra 400** color grading (`presets/portra-400.json`): warm lifted shadows, soft highlight roll-off, subtle amber halation, vignette, and deterministic organic grain.

## How to Use

1. Initialize a new project from this template:
   ```bash
   hyperlayer init my-kodak-sheet --skill kodak-portra-400
   ```
2. Place your photos inside `my-kodak-sheet/assets/` and update each `<hl-photo id="..." src="assets/...">` in `index.html` (or override `src` in `hyperlayer.json`).
3. Preview and fine-tune framing/grading interactively:
   ```bash
   hyperlayer studio my-kodak-sheet
   ```
4. Export the final high-resolution collage:
   ```bash
   hyperlayer render my-kodak-sheet -o out/kodak-sheet.png --scale 2
   ```

## Design Notes
- All assets are self-contained (native CSS + inline SVG + monospace system stack) for deterministic offline rendering.
- Keep strong white outer padding (`18px`) and thin `2px–6px` dark/white gutters between frames so the contact sheet reads like an editorial print.
- Each photo slot uses its own unique `id` (`strip-15`..`strip-18`, `mid-top-l`, `mid-top-r`, `mid-hero`, `mid-bot-1`, `mid-bot-2`, `right-top`, `right-hero`) so crop and exposure can be adjusted per shot inside Studio.
