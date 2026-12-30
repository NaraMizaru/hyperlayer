---
name: bg-remove
description: Remove image backgrounds locally/offline into transparent PNG cutouts for HyperLayer compositions, then layer them with WebGL2 <hl-photo> color grading, text-behind-subject depth effects, or die-cut sticker outlines.
---

# bg-remove (Local Cutouts & Layer Depth)

Use this skill when the user wants to isolate a subject (person, product, object) from its background and compose it cleanly inside HyperLayer.

## Step 1: Generate a Transparent PNG Cutout Locally

HyperLayer stays dependency-light, so pick the first available offline tool on the machine:

1. **`rembg`** (Python, fast and high quality):
   ```bash
   command -v rembg && rembg i assets/input.jpg assets/input-cutout.png
   ```
2. **`@imgly/background-removal-node`** (Node/Bun, no Python required):
   ```bash
   node -e 'import("@imgly/background-removal-node").then(async ({ removeBackground }) => { const fs = await import("node:fs"); const blob = await removeBackground("assets/input.jpg"); fs.writeFileSync("assets/input-cutout.png", Buffer.from(await blob.arrayBuffer())); })'
   ```
3. If neither is installed, tell the user the exact one-line install option (`pip install rembg` or `npm i -D @imgly/background-removal-node`) instead of silently installing large models.

Always save the cutout inside `assets/` as a `.png` file with alpha transparency (never overwrite the original photo).

## Step 2: Compose the Cutout with `<hl-photo>`

The `<hl-photo>` WebGL2 shader preserves the PNG alpha channel (`fragColor = vec4(srgb, raw.a)`), so you can color grade the cutout independently from the background.

### Pattern A: Text Behind Subject (Magazine Cover Depth)

```html
<div class="poster">
  <hl-photo id="bg" class="layer-bg" src="assets/input.jpg"></hl-photo>
  <h1 class="layer-text">ISSUE 01</h1>
  <hl-photo id="subject" class="layer-subject" src="assets/input-cutout.png"></hl-photo>
</div>
```

```css
.poster { position: relative; width: 1080px; height: 1350px; overflow: hidden; }
.layer-bg, .layer-subject { position: absolute; inset: 0; width: 100%; height: 100%; }
.layer-bg { z-index: 1; }
.layer-text {
  position: absolute;
  z-index: 2;
  inset-inline: 0;
  top: 120px;
  text-align: center;
  font: 900 220px/0.9 Impact, "Arial Black", sans-serif;
  color: #ffffff;
  pointer-events: none;
}
.layer-subject { z-index: 3; }
```

### Pattern B: Die-Cut Sticker Outline

Apply crisp stacked `drop-shadow` filters on the cutout container (not soft blur):

```css
.sticker-cutout {
  filter:
    drop-shadow(4px 0 0 #ffffff)
    drop-shadow(-4px 0 0 #ffffff)
    drop-shadow(0 4px 0 #ffffff)
    drop-shadow(0 -4px 0 #ffffff)
    drop-shadow(3px 3px 0 #000000);
}
```

## Rules
- Keep both the original `assets/<name>.jpg` and `assets/<name>-cutout.png` in the project so framing and background layers match pixel-for-pixel.
- Give the background and cutout matching `crop` values in `hyperlayer.json` when using the **text-behind-subject** effect so they stay perfectly aligned.
- Run `hyperlayer render` and visually inspect hair/edge halos before final export.
