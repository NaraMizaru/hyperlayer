---
name: type-overlay
description: Add editorial headlines, analog camera date stamps, EXIF metadata strips, die-cut sticker badges, and corner tags to HyperLayer image compositions without obscuring the photo subject.
---

# type-overlay (Typography & Metadata Overlays)

The HyperLayer equivalent of video captions: crisp, intentional text and graphic stamps layered on top of `<hl-photo>` frames using native CSS and inline SVG.

## Common Patterns

1. **Analog Camera Date Stamp**
   - Color: warm amber-orange (`#ff7a1a`) or pale red-orange with subtle crisp glow (`text-shadow: 0 0 2px rgba(255, 90, 0, 0.55)`).
   - Font: monospace tabular (`"Courier New", ui-monospace, monospace`), bold, wide letter-spacing (`0.12em`).
   - Position: bottom-right corner inside the photo frame (`bottom: 18px; right: 22px`), format `'98 12 30` or `2026 12 30`.

2. **EXIF / Contact Metadata Strip**
   - Place cleanly **outside** the photo frame (thin top header or bottom caption bar) to keep the image unobstructed.
   - Example: `IMG // 0582` on the left, `35MM · F/2.8 · 1/125S · ISO 400` on the right (`10px–12px`, uppercase, `letter-spacing: 0.08em`).

3. **Die-Cut Sticker Badge**
   - Stacked inverted rectangles (black-on-white / white-on-black) wrapped in a `6px–8px` white padding border + `2px–3px` black stroke.
   - Slight tilt (`-6deg` to `6deg`), anchored near corners so the center subject stays clean.

4. **Editorial Magazine Headline**
   - Pair heavy condensed display (`Impact, "Arial Black", sans-serif`, tight line-height `0.9–0.98`) with a clean serif or monospace deck line underneath.
   - Over photos: guarantee legibility with a subtle directional dark gradient scrim (`linear-gradient(to top, rgba(0,0,0,0.65), transparent 55%)`) behind white text.

## Curated Font Pairings (Download Offline with `hyperlayer font add`)

Avoid flat system defaults (`Arial`, `Impact`). Download `.woff2` fonts locally so renders stay sharp and deterministic offline:

```bash
hyperlayer font add "Anton" my-design --weights 400
hyperlayer font add "Space Mono" my-design --weights 400,700
```

Then add `<link rel="stylesheet" href="./assets/fonts/fonts.css" />` in `index.html`.

| Vibe | Display / Headline | Body / Metadata |
| --- | --- | --- |
| **Street / Poster** | `Anton` or `Syne` | `Space Mono` |
| **Editorial / Magazine** | `Instrument Serif` or `Playfair Display` | `DM Sans` |
| **Analog / Film Contact Sheet** | `Bebas Neue` | `IBM Plex Mono` or `JetBrains Mono` |
| **Minimal Modern** | `Space Grotesk` | `Inter` |

## Rules
- Never cover faces or primary hand/body gestures with heavy text blocks.
- Stick to 2 font roles maximum per composition (one display, one monospace/body).
- Use `position: relative` on the photo container and `pointer-events: none` on decorative overlays so Studio's click-to-select `<hl-photo>` keeps working.
