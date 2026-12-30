import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";

export const AGENT_SKILL_TARGETS = {
  agents: [".agents", "skills"],
  claude: [".claude", "skills"],
  cursor: [".cursor", "skills"],
  windsurf: [".windsurf", "skills"],
  codex: [".codex", "skills"],
  copilot: [".github", "skills"],
} as const;

export type AgentTargetName = keyof typeof AGENT_SKILL_TARGETS;

const SKILL_DOC_CANDIDATES = ["SKILL.md", "skill.md", "skills.md", "SKILLS.md"];

export function findSkillDocFile(skillDir: string): string | null {
  if (!existsSync(skillDir) || !statSync(skillDir).isDirectory()) return null;
  const entries = readdirSync(skillDir);
  for (const candidate of SKILL_DOC_CANDIDATES) {
    const exact = entries.find((e) => e === candidate);
    if (exact) return join(skillDir, exact);
  }
  const ci = entries.find((e) => /^skills?\.md$/i.test(e));
  return ci ? join(skillDir, ci) : null;
}

export function listSkills(repoSkillsDir: string): string[] {
  if (!existsSync(repoSkillsDir)) return [];
  return readdirSync(repoSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && findSkillDocFile(join(repoSkillsDir, entry.name)) !== null)
    .map((entry) => entry.name)
    .sort();
}

export function resolveAgentSkillDirs(baseDir: string, target: string = "auto"): string[] {
  const root = resolve(baseDir);
  const cleaned = target.trim().toLowerCase();

  if (cleaned === "all") {
    return Object.values(AGENT_SKILL_TARGETS).map(([dir, sub]) => join(root, dir, sub));
  }

  if (cleaned === "auto" || cleaned === "") {
    const selected = new Set<string>([
      join(root, ...AGENT_SKILL_TARGETS.agents),
      join(root, ...AGENT_SKILL_TARGETS.claude),
    ]);
    for (const [agentRoot, sub] of Object.values(AGENT_SKILL_TARGETS)) {
      if (existsSync(join(root, agentRoot))) {
        selected.add(join(root, agentRoot, sub));
      }
    }
    return Array.from(selected);
  }

  const parts = cleaned
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const dirs: string[] = [];
  for (const part of parts) {
    const mapping = AGENT_SKILL_TARGETS[part as AgentTargetName];
    if (!mapping) {
      throw new Error(
        `Unknown agent target "${part}". Supported targets: auto, all, ${Object.keys(AGENT_SKILL_TARGETS).join(", ")}`
      );
    }
    const full = join(root, ...mapping);
    if (!dirs.includes(full)) dirs.push(full);
  }
  return dirs;
}

export function installSkill(options: { source: string; targetDir: string }): { name: string; destination: string } {
  const srcPath = resolve(options.source);
  const docFile = findSkillDocFile(srcPath);
  if (!docFile) {
    throw new Error(`Invalid skill directory (missing SKILL.md or skills.md): ${srcPath}`);
  }
  const name = basename(srcPath);
  const destination = join(resolve(options.targetDir), name);
  mkdirSync(resolve(options.targetDir), { recursive: true });
  cpSync(srcPath, destination, { recursive: true, force: true });

  // Normalize lowercase/plural `skills.md` -> `SKILL.md` so Claude Code & `.agents` skills loaders always discover it.
  const canonicalDoc = join(destination, "SKILL.md");
  if (!existsSync(canonicalDoc)) {
    writeFileSync(canonicalDoc, readFileSync(docFile, "utf8"), "utf8");
  }

  return { name, destination };
}

export function installSkillToTargets(options: {
  source: string;
  baseDir: string;
  target?: string;
}): { name: string; destinations: string[] } {
  const targetDirs = resolveAgentSkillDirs(options.baseDir, options.target ?? "auto");
  let skillName = basename(resolve(options.source));
  const destinations: string[] = [];
  for (const targetDir of targetDirs) {
    const res = installSkill({ source: options.source, targetDir });
    skillName = res.name;
    destinations.push(res.destination);
  }
  return { name: skillName, destinations };
}

function resolveSkillSource(skillNameOrPath: string, repoSkillsDir: string): string {
  const builtIn = join(repoSkillsDir, skillNameOrPath);
  if (findSkillDocFile(builtIn)) return builtIn;
  const external = resolve(skillNameOrPath);
  if (findSkillDocFile(external)) return external;
  throw new Error(
    `Skill "${skillNameOrPath}" not found as a built-in skill or valid skill folder (expected SKILL.md or skills.md).`
  );
}

export function initBlankProject(
  targetDir: string,
  options?: { projectName?: string; repoSkillsDir?: string; agentTarget?: string; installAgentSkills?: boolean }
): void {
  const target = resolve(targetDir);
  mkdirSync(join(target, "assets"), { recursive: true });
  const name = options?.projectName ?? basename(target);

  writeFileSync(
    join(target, "hyperlayer.json"),
    JSON.stringify(
      {
        name,
        canvas: { width: 1080, height: 1080, scale: 2, background: "#ffffff" },
        output: { format: "png", quality: 95, path: "out/render.png" },
        skills: [],
        photos: {},
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  writeFileSync(
    join(target, "index.html"),
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${name}</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <main class="canvas">
      <!-- Add <hl-photo id="hero" src="assets/photo.jpg" data-preset="portra-400"></hl-photo> -->
      <div class="placeholder">Drop photos into assets/ and prompt your AI agent to compose with HyperLayer.</div>
    </main>
  </body>
</html>
`,
    "utf8"
  );

  writeFileSync(
    join(target, "style.css"),
    `* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1080px; height: 1080px; overflow: hidden; background: #ffffff; }
.canvas { width: 100%; height: 100%; display: grid; place-items: center; padding: 48px; }
.placeholder { font: 600 20px/1.4 ui-sans-serif, system-ui, sans-serif; color: #52525b; text-align: center; }
`,
    "utf8"
  );

  if (options?.installAgentSkills !== false && options?.repoSkillsDir) {
    const coreSkillDir = join(options.repoSkillsDir, "hyperlayer");
    if (findSkillDocFile(coreSkillDir)) {
      installSkillToTargets({ source: coreSkillDir, baseDir: target, target: options.agentTarget ?? "auto" });
    }
  }
}

export function initProjectFromSkill(options: {
  targetDir: string;
  /** Accepts either skillNameOrPath or legacy skillName. */
  skillNameOrPath?: string;
  skillName?: string;
  repoSkillsDir: string;
  projectName?: string;
  agentTarget?: string;
  installAgentSkills?: boolean;
}): { skillName: string; usedTemplate: boolean; installedSkillDirs: string[] } {
  const query = options.skillNameOrPath ?? options.skillName;
  if (!query) throw new Error("Missing skill name or path");

  const target = resolve(options.targetDir);
  const skillDir = resolveSkillSource(query, options.repoSkillsDir);
  const skillName = basename(skillDir);
  const templateDir = join(skillDir, "template");
  const hasTemplate = existsSync(templateDir) && statSync(templateDir).isDirectory();

  if (hasTemplate) {
    mkdirSync(target, { recursive: true });
    cpSync(templateDir, target, { recursive: true, force: true });
  } else {
    // Template-less skill (only SKILL.md / skills.md + optional references/, presets/, assets/).
    initBlankProject(target, {
      projectName: options.projectName,
      installAgentSkills: false,
    });
    const skillAssetsDir = join(skillDir, "assets");
    if (existsSync(skillAssetsDir) && statSync(skillAssetsDir).isDirectory()) {
      cpSync(skillAssetsDir, join(target, "assets"), { recursive: true, force: true });
    }
  }

  const presetsDir = join(skillDir, "presets");
  if (existsSync(presetsDir) && statSync(presetsDir).isDirectory()) {
    const destPresets = join(target, "assets", "presets");
    mkdirSync(destPresets, { recursive: true });
    cpSync(presetsDir, destPresets, { recursive: true, force: true });
  }

  const cfgPath = join(target, "hyperlayer.json");
  if (existsSync(cfgPath)) {
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    cfg.name = options.projectName ?? basename(target);
    const prevSkills: string[] = Array.isArray(cfg.skills) ? cfg.skills : [];
    cfg.skills = prevSkills.includes(skillName) ? prevSkills : [...prevSkills, skillName];
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");
  }

  let installedSkillDirs: string[] = [];
  if (options.installAgentSkills !== false) {
    const coreSkillDir = join(options.repoSkillsDir, "hyperlayer");
    if (findSkillDocFile(coreSkillDir) && resolve(coreSkillDir) !== resolve(skillDir)) {
      installSkillToTargets({ source: coreSkillDir, baseDir: target, target: options.agentTarget ?? "auto" });
    }
    const installed = installSkillToTargets({
      source: skillDir,
      baseDir: target,
      target: options.agentTarget ?? "auto",
    });
    installedSkillDirs = installed.destinations;
  }

  return { skillName, usedTemplate: hasTemplate, installedSkillDirs };
}
