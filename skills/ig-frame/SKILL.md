---
name: ig-frame
description: Format Instagram posts, Stories, Reels covers, and seamless panoramic carousels in HyperLayer with exact aspect ratios (3:4, 4:5, 1:1, 1.91:1, 9:16), profile grid safe-zone rules, and automatic per-slide slicing via output.slices.
---

# ig-frame (Instagram Formats & Seamless Carousels)

Use this skill whenever the user wants to design an Instagram post, Story, Reels cover, or a **seamless continuous carousel** in HyperLayer.

## Step 1: Confirm Format, Ratio, and Slide Count First

Before writing layout code, ask the user (unless they already specified it):
1. **Single post or carousel?** If carousel, how many slides (`2`–`20` natively on Instagram; note that some third-party scheduling APIs cap at `10`).
2. **Aspect ratio?** Pick one from the table below — every slide in a carousel **must** share the exact same ratio.

| Format | Ratio | Per-Slide Size | Best For |
| --- | --- | --- | --- |
| Tall Portrait (Grid Match) | `3:4` | `1080 × 1440 px` | Matches Instagram's 3:4 profile grid exactly (zero thumbnail crop) |
| Portrait Feed (Standard) | `4:5` | `1080 × 1350 px` | Safest for feed & scheduling APIs (Buffer, Later, Hootsuite) |
| Square | `1:1` | `1080 × 1080 px` | Classic square feed post |
| Landscape | `1.91:1` | `1080 × 566 px` | Wide landscape post |
| Story / Reels Cover | `9:16` | `1080 × 1920 px` | Full vertical screen |

## Step 2: Calculate Canvas Dimensions & Enable `output.slices`

- **Single post**: `canvas.width = slideWidth`, `canvas.height = slideHeight`. Omit `output.slices`.
- **Seamless horizontal carousel** of `N` slides:
  - `canvas.width = slideWidth × N`
  - `canvas.height = slideHeight`
  - Set `canvas.scale: 1` when exporting native `1080px` slides (or `2` for retina `2160px`).
  - Add `output.slices` to `hyperlayer.json`:

```json
{
  "canvas": { "width": 3240, "height": 1350, "scale": 1, "background": "#ffffff" },
  "output": {
    "format": "png",
    "quality": 95,
    "path": "out/carousel.png",
    "slices": {
      "count": 3,
      "direction": "horizontal"
    }
  }
}
```

When rendered with `hyperlayer render`, HyperLayer automatically exports `out/carousel-01.png`, `out/carousel-02.png`, `out/carousel-03.png` — each exactly `1080 × 1350 px`. In `hyperlayer studio`, dashed slice guide lines appear automatically (non-rendered overlay).

## Step 3: Seamless Composition & Safe-Zone Rules

- **Flow across seams intentionally**: span background bands, oversized display headlines, or wide hero photos right across `x = slideWidth * i` boundaries so swiping feels continuous.
- **Keep faces and key body copy off the cut line**: leave ~`40px` breathing room around each slide boundary for text and faces, except for deliberate cross-seam visual bridges.
- **4:5 profile grid note**: on a `3:4` profile grid, Instagram trims a sliver off the left and right edges of `4:5` posts (~`68px` total). Keep slide 1's focal point centered.
- **Story / Reels safe zone (`9:16`)**: keep critical text clear of the top `250px` and bottom `340px` UI chrome zones.

## Quick Render Commands

```bash
hyperlayer studio my-carousel                  # Preview with dashed slide guides
hyperlayer render my-carousel                  # Auto-slices using hyperlayer.json
hyperlayer render my-carousel --slices 4 -o out/slide.png
```
