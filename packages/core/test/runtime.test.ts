import { describe, expect, test } from "bun:test";
import { validatePhotoSource, hashSeed } from "../src/runtime-helpers";

describe("runtime helpers", () => {
  test("rejects remote HTTP(S) and protocol-relative photo URLs", () => {
    expect(() => validatePhotoSource("https://example.com/a.jpg")).toThrow(/remote/i);
    expect(() => validatePhotoSource("http://example.com/a.jpg")).toThrow(/remote/i);
    expect(() => validatePhotoSource("//cdn.example.com/a.jpg")).toThrow(/remote/i);
  });

  test("allows local relative asset paths", () => {
    expect(() => validatePhotoSource("assets/portrait.jpg")).not.toThrow();
    expect(() => validatePhotoSource("./photos/01.png")).not.toThrow();
  });

  test("hashSeed produces deterministic float for identical photo id", () => {
    expect(hashSeed("hero-portrait")).toBe(hashSeed("hero-portrait"));
    expect(hashSeed("hero-portrait")).not.toBe(hashSeed("frame-15"));
  });
});
