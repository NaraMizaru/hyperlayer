import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  initProjectFromSkill,
  installSkill,
  installSkillToTargets,
  listSkills,
  resolveAgentSkillDirs,
} from "../src/skills";

describe("skills & init", () => {
  test("initProjectFromSkill copies template verbatim, updates name, and installs project skills for claude & agents", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-skill-"));
    try {
      const skillsDir = join(root, "skills");
      mkdirSync(join(skillsDir, "hyperlayer"), { recursive: true });
      writeFileSync(join(skillsDir, "hyperlayer", "SKILL.md"), "# HyperLayer Core");

      const skillDir = join(skillsDir, "kodak-portra-400");
      const tplDir = join(skillDir, "template");
      mkdirSync(tplDir, { recursive: true });
      writeFileSync(join(skillDir, "SKILL.md"), "# Kodak");
      writeFileSync(join(tplDir, "hyperlayer.json"), JSON.stringify({ name: "template-name", canvas: { width: 1200, height: 1100 } }));
      writeFileSync(join(tplDir, "index.html"), "<html><body>kodak</body></html>");

      const target = join(root, "my-collage");
      const res = initProjectFromSkill({
        targetDir: target,
        skillNameOrPath: "kodak-portra-400",
        repoSkillsDir: skillsDir,
        projectName: "my-collage",
      });

      expect(res.usedTemplate).toBe(true);
      expect(existsSync(join(target, "index.html"))).toBe(true);
      const cfg = JSON.parse(readFileSync(join(target, "hyperlayer.json"), "utf8"));
      expect(cfg.name).toBe("my-collage");
      expect(cfg.skills).toEqual(["kodak-portra-400"]);
      expect(existsSync(join(target, ".claude", "skills", "kodak-portra-400", "SKILL.md"))).toBe(true);
      expect(existsSync(join(target, ".agents", "skills", "kodak-portra-400", "SKILL.md"))).toBe(true);
      expect(existsSync(join(target, ".claude", "skills", "hyperlayer", "SKILL.md"))).toBe(true);
      expect(existsSync(join(target, ".agents", "skills", "hyperlayer", "SKILL.md"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("initProjectFromSkill supports template-less skills (only skills.md + references/) without crashing", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-notpl-"));
    try {
      const skillsDir = join(root, "skills");
      mkdirSync(join(skillsDir, "hyperlayer"), { recursive: true });
      writeFileSync(join(skillsDir, "hyperlayer", "SKILL.md"), "# HyperLayer Core");

      // External skill with lowercase `skills.md` + `references/` + `presets/` and NO `template/`
      const extSkill = join(root, "editorial-zine");
      mkdirSync(join(extSkill, "references"), { recursive: true });
      mkdirSync(join(extSkill, "presets"), { recursive: true });
      writeFileSync(join(extSkill, "skills.md"), "# Editorial Zine Guidelines\nSee references/layout.md");
      writeFileSync(join(extSkill, "references", "layout.md"), "Grid rules and typography");
      writeFileSync(join(extSkill, "presets", "zine-bw.json"), JSON.stringify({ saturation: -1, grain: 0.3 }));

      const target = join(root, "my-zine");
      const res = initProjectFromSkill({
        targetDir: target,
        skillNameOrPath: extSkill,
        repoSkillsDir: skillsDir,
      });

      expect(res.usedTemplate).toBe(false);
      // Base canvas scaffolded
      expect(existsSync(join(target, "index.html"))).toBe(true);
      expect(existsSync(join(target, "style.css"))).toBe(true);
      // Presets copied into project assets/presets/
      expect(existsSync(join(target, "assets", "presets", "zine-bw.json"))).toBe(true);
      // Skill + references installed & normalized to SKILL.md for both Claude and .agents
      expect(existsSync(join(target, ".claude", "skills", "editorial-zine", "SKILL.md"))).toBe(true);
      expect(existsSync(join(target, ".claude", "skills", "editorial-zine", "references", "layout.md"))).toBe(true);
      expect(existsSync(join(target, ".agents", "skills", "editorial-zine", "SKILL.md"))).toBe(true);
      expect(existsSync(join(target, ".agents", "skills", "editorial-zine", "references", "layout.md"))).toBe(true);
      // Recorded in hyperlayer.json
      const cfg = JSON.parse(readFileSync(join(target, "hyperlayer.json"), "utf8"));
      expect(cfg.skills).toEqual(["editorial-zine"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("listSkills recognizes SKILL.md, skill.md, and skills.md", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-list-"));
    try {
      mkdirSync(join(root, "a"), { recursive: true });
      writeFileSync(join(root, "a", "SKILL.md"), "# A");
      mkdirSync(join(root, "b"), { recursive: true });
      writeFileSync(join(root, "b", "skills.md"), "# B");
      mkdirSync(join(root, "empty"), { recursive: true });
      expect(listSkills(root)).toEqual(["a", "b"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("resolveAgentSkillDirs handles auto detection, explicit targets, comma lists, and all", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-targets-"));
    try {
      // By default `auto` includes both .agents/skills and .claude/skills, plus any existing agent dirs (e.g. .cursor)
      mkdirSync(join(root, ".cursor"), { recursive: true });
      const autoDirs = resolveAgentSkillDirs(root, "auto");
      expect(autoDirs).toContain(join(root, ".agents", "skills"));
      expect(autoDirs).toContain(join(root, ".claude", "skills"));
      expect(autoDirs).toContain(join(root, ".cursor", "skills"));

      expect(resolveAgentSkillDirs(root, "claude")).toEqual([join(root, ".claude", "skills")]);
      expect(resolveAgentSkillDirs(root, "agents")).toEqual([join(root, ".agents", "skills")]);
      expect(resolveAgentSkillDirs(root, "claude,windsurf")).toEqual([
        join(root, ".claude", "skills"),
        join(root, ".windsurf", "skills"),
      ]);

      const allDirs = resolveAgentSkillDirs(root, "all");
      expect(allDirs.length).toBeGreaterThanOrEqual(5);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("installSkill and installSkillToTargets normalize skills.md to SKILL.md and preserve references", () => {
    const root = mkdtempSync(join(tmpdir(), "hl-inst-"));
    try {
      const src = join(root, "minimal-poster");
      mkdirSync(join(src, "references"), { recursive: true });
      writeFileSync(join(src, "skills.md"), "# Minimal Poster");
      writeFileSync(join(src, "references", "grid.md"), "Swiss grid");

      const single = installSkill({ source: src, targetDir: join(root, "custom-skills") });
      expect(existsSync(join(single.destination, "SKILL.md"))).toBe(true);
      expect(existsSync(join(single.destination, "references", "grid.md"))).toBe(true);

      const multi = installSkillToTargets({ source: src, baseDir: root, target: "claude,agents" });
      expect(multi.destinations).toEqual([
        join(root, ".claude", "skills", "minimal-poster"),
        join(root, ".agents", "skills", "minimal-poster"),
      ]);
      expect(existsSync(join(root, ".claude", "skills", "minimal-poster", "SKILL.md"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
