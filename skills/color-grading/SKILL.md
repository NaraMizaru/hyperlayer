---
name: color-grading
description: Tune realistic film-stock, flash-street, moody night, and editorial photo grades for HyperLayer's WebGL2 <hl-photo> shader pipeline and .cube 3D LUTs.
---

# color-grading (WebGL2 Shader Recipes)

Use this skill to dial intentional, photographic color grading inside `hyperlayer.json` instead of guessing arbitrary slider values.

## Pipeline Order (Fixed in `<hl-photo>` Shader)

1. Exposure (`EV`, `-5..5`)
2. White balance (`temperature`, `tint`, `-1..1`)
3. 3-way balance (`lift`, `gamma`, `gain` RGB tuples)
4. Highlights & Shadows recovery (`-1..1`)
5. Contrast around mid-grey pivot (`-1..1`)
6. Saturation (`-1..1`, `-1` = true monochrome)
7. Halation (warm bloom around bright highlights, `0..1`)
8. Optional 3D `.cube` LUT (**sRGB input**, blended by `lutIntensity` `0..1`)
9. Vignette (`0..1`)
10. Deterministic organic film grain (`0..1`)

## Starting Recipes

| Look | Key Parameter Starting Values |
| --- | --- |
| **Kodak Portra 400** *(built-in `portra-400`)* | `temperature: 0.12`, `highlights: -0.15`, `shadows: 0.18`, `lift: [0.02, 0.012, 0]`, `gain: [1.03, 1.0, 0.95]`, `halation: 0.18`, `grain: 0.28` |
| **CineStill 800T** *(built-in `cinestill-800t`)* | `temperature: -0.16`, `contrast: 0.12`, `lift: [0, 0.01, 0.03]`, `halation: 0.45`, `grain: 0.34`, `vignette: 0.22` |
| **Ilford HP5 B&W** *(built-in `ilford-hp5`)* | `saturation: -1.0`, `contrast: 0.22`, `highlights: -0.12`, `shadows: 0.15`, `lift: [0.025, 0.025, 0.025]`, `grain: 0.38` |
| **Raw Flash Street Mono** | Start from `ilford-hp5` → `exposure: 0.14`, `contrast: 0.34`, `grain: 0.42`, `vignette: 0.24`, `halation: 0.08` |
| **Clean Editorial** | `exposure: 0.05`, `contrast: 0.04`, `highlights: -0.08`, `shadows: 0.08`, `saturation: -0.08`, `grain: 0.08`, `vignette: 0.06` |
| **Moody Night Warm** | `exposure: -0.15`, `contrast: 0.16`, `temperature: 0.08`, `shadows: -0.05`, `lift: [0.01, 0.015, 0.025]`, `halation: 0.32`, `grain: 0.3`, `vignette: 0.28` |

## Practical Rules
- **Match the shot to the frame**: warm vintage frames pair with lifted warm shadows (`lift[0] > lift[2]`); stark monochrome UI frames need `saturation: -1.0` and stronger `contrast`.
- **Keep skin tones honest**: prefer small `temperature` tweaks (`0.05`–`0.16`) and subtle `highlights: -0.15` over heavy `saturation`.
- **Using `.cube` LUTs**: drop `.cube` files into `assets/`, reference as `"lut": "assets/film.cube"`, and blend subtly with `lutIntensity` (`0.5`–`0.85`). Only 3D sRGB `.cube` LUTs are supported.
- **Saving custom presets**: store reusable grade JSON objects in `assets/presets/<name>.json` and reference them via `"preset": "<name>"` in `hyperlayer.json`.
