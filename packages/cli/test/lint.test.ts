import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lintProject } from "../src/lint";

describe("lintProject", () => {
  test("passes on a clean project with valid config, local photo, and divisible slices", () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-lint-ok-"));
    try {
      mkdirSync(join(dir, "assets"), { recursive: true });
      writeFileSync(join(dir, "assets", "a.jpg"), "fake-jpg");
      writeFileSync(
        join(dir, "hyperlayer.json"),
        JSON.stringify({
          name: "clean",
          canvas: { width: 2160, height: 1350, scale: 1 },
          output: { format: "png", path: "out/c.png", slices: { count: 2, direction: "horizontal" } },
          photos: { p1: { src: "assets/a.jpg" } },
        })
      );
      writeFileSync(join(dir, "index.html"), '<html><body><hl-photo id="p1" src="assets/a.jpg"></hl-photo></body></html>');
      const report = lintProject(dir);
      expect(report.ok).toBe(true);
      expect(report.errors).toBe(0);
      expect(report.warnings).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("ignores <hl-photo> examples inside HTML comments", () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-lint-comment-"));
    try {
      mkdirSync(join(dir, "assets"), { recursive: true });
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "blank", canvas: { width: 1080, height: 1080 } }));
      writeFileSync(
        join(dir, "index.html"),
        '<html><body><!-- Add <hl-photo id="hero" src="assets/photo.jpg"></hl-photo> --></body></html>'
      );
      const report = lintProject(dir);
      expect(report.ok).toBe(true);
      expect(report.errors).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("reports structured MISSING_CONFIG error when hyperlayer.json is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-lint-nocfg-"));
    try {
      const report = lintProject(dir);
      expect(report.ok).toBe(false);
      expect(report.issues.some((i) => i.code === "MISSING_CONFIG")).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("flags duplicate id, missing id, remote URL, missing file, invalid .cube, and non-divisible slices", () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-lint-bad-"));
    try {
      mkdirSync(join(dir, "assets"), { recursive: true });
      writeFileSync(join(dir, "assets", "bad.cube"), "LUT_1D_SIZE 2\n0 0 0\n1 1 1");
      writeFileSync(
        join(dir, "hyperlayer.json"),
        JSON.stringify({
          name: "bad",
          canvas: { width: 1000, height: 1000 },
          output: { slices: { count: 3, direction: "horizontal" } },
          photos: {
            dup: { src: "assets/missing.jpg", grade: { lut: "assets/bad.cube" } },
          },
        })
      );
      writeFileSync(
        join(dir, "index.html"),
        [
          '<hl-photo src="https://example.com/x.jpg"></hl-photo>',
          '<hl-photo id="dup" src="assets/missing.jpg"></hl-photo>',
          '<hl-photo id="dup" src="assets/missing.jpg"></hl-photo>',
        ].join("\n")
      );
      const report = lintProject(dir);
      expect(report.ok).toBe(false);
      const codes = new Set(report.issues.map((i) => i.code));
      expect(codes.has("MISSING_PHOTO_ID")).toBe(true);
      expect(codes.has("REMOTE_PHOTO_URL_WARNING")).toBe(true);
      expect(codes.has("DUPLICATE_PHOTO_ID")).toBe(true);
      expect(codes.has("MISSING_PHOTO_FILE")).toBe(true);
      expect(codes.has("INVALID_LUT")).toBe(true);
      expect(codes.has("SLICE_NOT_DIVISIBLE")).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
