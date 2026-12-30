import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addBlockToProject, listBlocks } from "../src/blocks";

describe("blocks registry", () => {
  test("lists blocks and filters by query matching name, tag, or description", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-blk-"));
    try {
      const a = join(root, "polaroid-frame");
      const b = join(root, "date-stamp-90s");
      mkdirSync(a, { recursive: true });
      mkdirSync(b, { recursive: true });
      writeFileSync(
        join(a, "block.json"),
        JSON.stringify({ name: "polaroid-frame", description: "Instant film white frame", tags: ["film", "frame"] })
      );
      writeFileSync(
        join(b, "block.json"),
        JSON.stringify({ name: "date-stamp-90s", description: "Orange analog date stamp", tags: ["stamp", "retro"] })
      );
      expect(listBlocks(root).map((x) => x.name)).toEqual(["date-stamp-90s", "polaroid-frame"]);
      expect(listBlocks(root, "polaroid").map((x) => x.name)).toEqual(["polaroid-frame"]);
      expect(listBlocks(root, "retro").map((x) => x.name)).toEqual(["date-stamp-90s"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("addBlockToProject copies html/css into project blocks/ without modifying index.html", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-blk-add-"));
    try {
      const blocksDir = join(root, "blocks");
      const blk = join(blocksDir, "exif-bar");
      mkdirSync(blk, { recursive: true });
      writeFileSync(join(blk, "block.json"), JSON.stringify({ name: "exif-bar", description: "EXIF bar", tags: ["meta"] }));
      writeFileSync(join(blk, "block.html"), '<div class="hl-exif">35MM</div>\n');
      writeFileSync(join(blk, "block.css"), ".hl-exif { font-family: monospace; }\n");

      const proj = join(root, "my-proj");
      mkdirSync(proj, { recursive: true });
      writeFileSync(join(proj, "index.html"), "<html><body>keep-me</body></html>");

      const res = addBlockToProject({ blockName: "exif-bar", blocksDir, projectDir: proj });
      expect(existsSync(res.cssPath)).toBe(true);
      expect(existsSync(res.htmlPath)).toBe(true);
      expect(readFileSync(join(proj, "index.html"), "utf8")).toBe("<html><body>keep-me</body></html>");
      expect(res.linkTag).toContain("./blocks/exif-bar/block.css");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("throws clear error for unknown block", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-blk-miss-"));
    try {
      expect(() => addBlockToProject({ blockName: "nope", blocksDir: root, projectDir: root })).toThrow(/not found/i);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
