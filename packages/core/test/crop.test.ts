import { describe, expect, test } from "bun:test";
import { computeCropUvTransform } from "../src/crop";

describe("computeCropUvTransform", () => {
  test("centers wide image inside square frame with cover scaling at zoom 1", () => {
    const t = computeCropUvTransform(2000, 1000, 500, 500, { x: 0, y: 0, zoom: 1, rotation: 0 });
    expect(t.scaleX).toBeCloseTo(0.5, 4);
    expect(t.scaleY).toBeCloseTo(1.0, 4);
    expect(t.offsetX).toBeCloseTo(0.25, 4);
    expect(t.offsetY).toBeCloseTo(0.0, 4);
  });

  test("normalized overflow offset x=-1 aligns left edge, x=+1 aligns right edge", () => {
    const left = computeCropUvTransform(2000, 1000, 500, 500, { x: -1, y: 0, zoom: 1, rotation: 0 });
    const right = computeCropUvTransform(2000, 1000, 500, 500, { x: 1, y: 0, zoom: 1, rotation: 0 });
    expect(left.offsetX).toBeCloseTo(0.0, 4);
    expect(right.offsetX).toBeCloseTo(0.5, 4);
  });

  test("converts clockwise degrees to radians without auto-zoom", () => {
    const t = computeCropUvTransform(1000, 1000, 500, 500, { x: 0, y: 0, zoom: 1, rotation: 90 });
    expect(t.rotationRad).toBeCloseTo(Math.PI / 2, 4);
    expect(t.scaleX).toBeCloseTo(1.0, 4);
    expect(t.scaleY).toBeCloseTo(1.0, 4);
  });
});
