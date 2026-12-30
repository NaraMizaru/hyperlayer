import { describe, expect, test } from "bun:test";
import { parseProjectConfig, resolveGrade, NEUTRAL_GRADE, BUILTIN_PRESETS } from "../src";

describe("hyperlayer schema & preset resolution", () => {
  test("parses valid hyperlayer.json with defaults", () => {
    const cfg = parseProjectConfig({
      name: "kodak-collage",
      canvas: { width: 1200, height: 1100 },
    });
    expect(cfg.canvas.scale).toBe(2);
    expect(cfg.canvas.background).toBe("#ffffff");
    expect(cfg.output.format).toBe("png");
    expect(cfg.output.quality).toBe(95);
    expect(cfg.photos).toEqual({});
    expect(cfg.skills).toEqual([]);
  });

  test("preserves active skills array in hyperlayer.json", () => {
    const cfg = parseProjectConfig({
      name: "zine",
      canvas: { width: 1080, height: 1350 },
      skills: ["editorial-zine"],
    });
    expect(cfg.skills).toEqual(["editorial-zine"]);
  });

  test("parses optional output.slices config and validates count >= 1", () => {
    const cfg = parseProjectConfig({
      name: "ig-carousel",
      canvas: { width: 4320, height: 1350, scale: 1 },
      output: {
        format: "png",
        path: "out/carousel.png",
        slices: { count: 4 },
      },
    });
    expect(cfg.output.slices).toEqual({ count: 4, direction: "horizontal" });

    expect(() =>
      parseProjectConfig({
        name: "bad-slices",
        canvas: { width: 1080, height: 1350 },
        output: { slices: { count: 0, direction: "horizontal" } },
      })
    ).toThrow();
  });

  test("rejects crop zoom below 1.0 and x/y outside [-1, 1]", () => {
    expect(() =>
      parseProjectConfig({
        name: "bad",
        canvas: { width: 800, height: 800 },
        photos: { a: { src: "assets/a.jpg", crop: { zoom: 0.5 } } },
      })
    ).toThrow();
    expect(() =>
      parseProjectConfig({
        name: "bad",
        canvas: { width: 800, height: 800 },
        photos: { a: { src: "assets/a.jpg", crop: { x: 1.5 } } },
      })
    ).toThrow();
  });

  test("explicit grade fields are absolute overrides over preset, omitted fields inherit preset", () => {
    const resolved = resolveGrade({ preset: "portra-400", exposure: 0.5 });
    expect(resolved.exposure).toBe(0.5);
    expect(resolved.grain).toBe(BUILTIN_PRESETS["portra-400"].grain);
    expect(resolved.saturation).toBe(NEUTRAL_GRADE.saturation);
  });

  test("supports external skill-provided preset JSONs", () => {
    const resolved = resolveGrade(
      { preset: "my-film", grain: 0.1 },
      { "my-film": { temperature: 0.3, grain: 0.4 } }
    );
    expect(resolved.temperature).toBe(0.3);
    expect(resolved.grain).toBe(0.1);
  });
});
