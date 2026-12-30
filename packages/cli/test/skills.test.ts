import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initProjectFromSkill, installSkill } from "../src/skills";

describe("skills & init", () => {
  test("initProjectFromSkill copies template verbatim and updates hyperlayer.json name", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-skill-"));
    try {
      const skillsDir = join(root, "skills");
      const tplDir = join(skillsDir, "kodak-portra-400", "template");
      mkdirSync(tplDir, { recursive: true });
      writeFileSync(join(tplDir, "hyperlayer.json"), JSON.stringify({ name: "template-name", canvas: { width: 1200, height: 1100 } }));
      writeFileSync(join(tplDir, "index.html"), "<html><body>kodak</body></html>");

      const target = join(root, "my-collage");
      initProjectFromSkill({ targetDir: target, skillName: "kodak-portra-400", repoSkillsDir: skillsDir, projectName: "my-collage" });
      expect(existsSync(join(target, "index.html"))).toBe(true);
      expect(JSON.parse(readFileSync(join(target, "hyperlayer.json"), "utf8")).name).toBe("my-collage");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("installSkill copies skill folder into target directory", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-inst-"));
    try {
      const src = join(root, "kodak-portra-400");
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, "SKILL.md"), "# Kodak Portra 400");
      const dest = installSkill({ source: src, targetDir: join(root, ".agents", "skills") });
      expect(existsSync(join(dest.destination, "SKILL.md"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
