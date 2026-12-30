import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";

export function listSkills(repoSkillsDir: string): string[] {
  if (!existsSync(repoSkillsDir)) return [];
  return readdirSync(repoSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(repoSkillsDir, entry.name, "SKILL.md")))
    .map((entry) => entry.name)
    .sort();
}

export function installSkill(options: { source: string; targetDir: string }): { name: string; destination: string } {
  const srcPath = resolve(options.source);
  if (!existsSync(join(srcPath, "SKILL.md"))) {
    throw new Error(`Invalid skill directory (missing SKILL.md): ${srcPath}`);
  }
  const name = basename(srcPath);
  const destination = join(resolve(options.targetDir), name);
  mkdirSync(resolve(options.targetDir), { recursive: true });
  cpSync(srcPath, destination, { recursive: true, force: true });
  return { name, destination };
}

export function initProjectFromSkill(options: {
  targetDir: string;
  skillName: string;
  repoSkillsDir: string;
  projectName?: string;
}): void {
  const target = resolve(options.targetDir);
  const templateDir = join(options.repoSkillsDir, options.skillName, "template");
  if (!existsSync(templateDir)) {
    throw new Error(`Skill "${options.skillName}" does not provide a template directory at ${templateDir}`);
  }
  mkdirSync(target, { recursive: true });
  cpSync(templateDir, target, { recursive: true, force: true });

  // Copy skill presets into assets/presets/ if present.
  const presetsDir = join(options.repoSkillsDir, options.skillName, "presets");
  if (existsSync(presetsDir)) {
    const destPresets = join(target, "assets", "presets");
    mkdirSync(destPresets, { recursive: true });
    cpSync(presetsDir, destPresets, { recursive: true, force: true });
  }

  const cfgPath = join(target, "hyperlayer.json");
  if (existsSync(cfgPath)) {
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    cfg.name = options.projectName ?? basename(target);
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");
  }
}

export function initBlankProject(targetDir: string, projectName?: string): void {
  const target = resolve(targetDir);
  mkdirSync(join(target, "assets"), { recursive: true });
  const name = projectName ?? basename(target);

  writeFileSync(
    join(target, "hyperlayer.json"),
    JSON.stringify(
      {
        name,
        canvas: { width: 1080, height: 1080, scale: 2, background: "#ffffff" },
        output: { format: "png", quality: 95, path: "out/render.png" },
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
      <div class="placeholder">Drop photos into assets/ and add &lt;hl-photo&gt; elements.</div>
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
}
