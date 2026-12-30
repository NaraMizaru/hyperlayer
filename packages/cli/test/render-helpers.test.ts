import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { computeSliceRects, formatSlicePath, resolveOutputPath } from "../src/render";

describe("render output path & slice helpers", () => {
  test("explicit -o resolves relative to cwd, default output.path resolves relative to projectDir", () => {
    const cwd = "/work";
    const projectDir = "/work/my-street";
    expect(resolveOutputPath({ projectDir, configOutPath: "out/render.png", cwd })).toBe(
      resolve(projectDir, "out/render.png")
    );
    expect(resolveOutputPath({ projectDir, configOutPath: "out/render.png", cliOutPath: "my-street/out/final.png", cwd })).toBe(
      resolve(cwd, "my-street/out/final.png")
    );
    expect(resolveOutputPath({ projectDir, configOutPath: "out/render.png", cliOutPath: "/tmp/abs.png", cwd })).toBe(
      "/tmp/abs.png"
    );
  });

  test("computeSliceRects splits horizontal carousel canvas evenly", () => {
    const rects = computeSliceRects(3240, 1350, { count: 3, direction: "horizontal" });
    expect(rects).toEqual([
      { x: 0, y: 0, width: 1080, height: 1350 },
      { x: 1080, y: 0, width: 1080, height: 1350 },
      { x: 2160, y: 0, width: 1080, height: 1350 },
    ]);
  });

  test("computeSliceRects splits vertical strip evenly", () => {
    const rects = computeSliceRects(1080, 2700, { count: 2, direction: "vertical" });
    expect(rects).toEqual([
      { x: 0, y: 0, width: 1080, height: 1350 },
      { x: 0, y: 1350, width: 1080, height: 1350 },
    ]);
  });

  test("formatSlicePath produces zero-padded numbered filenames", () => {
    expect(formatSlicePath("/proj/out/carousel.png", 0, 3)).toBe("/proj/out/carousel-01.png");
    expect(formatSlicePath("/proj/out/carousel.png", 2, 3)).toBe("/proj/out/carousel-03.png");
    expect(formatSlicePath("/proj/out/carousel.jpg", 9, 12)).toBe("/proj/out/carousel-10.jpg");
  });
});
