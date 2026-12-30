import { describe, expect, test } from "bun:test";
import { resolveEffectivePhotoUrl, validatePhotoSource, hashSeed } from "../src/runtime-helpers";

describe("runtime helpers", () => {
  test("allows local relative and public HTTP(S) photo URLs while rejecting non-http schemes", () => {
    expect(() => validatePhotoSource("assets/portrait.jpg")).not.toThrow();
    expect(() => validatePhotoSource("./photos/01.png")).not.toThrow();
    expect(() => validatePhotoSource("https://images.unsplash.com/photo-1.jpg")).not.toThrow();
    expect(() => validatePhotoSource("http://example.com/a.jpg")).not.toThrow();
    expect(() => validatePhotoSource("file:///etc/passwd")).toThrow(/unsupported/i);
  });

  test("routes remote URLs through same-origin proxy to prevent WebGL2 CORS taint", () => {
    expect(resolveEffectivePhotoUrl("assets/portrait.jpg")).toBe("assets/portrait.jpg");
    expect(resolveEffectivePhotoUrl("https://images.unsplash.com/photo-1.jpg")).toBe(
      "/__hyperlayer/proxy?url=https%3A%2F%2Fimages.unsplash.com%2Fphoto-1.jpg"
    );
    expect(resolveEffectivePhotoUrl("//cdn.example.com/a.jpg")).toBe(
      "/__hyperlayer/proxy?url=https%3A%2F%2Fcdn.example.com%2Fa.jpg"
    );
  });

  test("hashSeed produces deterministic float for identical photo id", () => {
    expect(hashSeed("hero-portrait")).toBe(hashSeed("hero-portrait"));
    expect(hashSeed("hero-portrait")).not.toBe(hashSeed("frame-15"));
  });
});
