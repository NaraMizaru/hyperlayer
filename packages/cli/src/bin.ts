#!/usr/bin/env bun
import { Command } from "commander";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startStudioHttpServer } from "./server";
import { renderComposition } from "./render";
import {
  AGENT_SKILL_TARGETS,
  findSkillDocFile,
  initBlankProject,
  initProjectFromSkill,
  installSkillToTargets,
  listSkills,
} from "./skills";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "../../..");
const RUNTIME_JS_PATH = join(REPO_ROOT, "packages/core/dist/hyperlayer-runtime.js");
const STUDIO_DIST_DIR = join(REPO_ROOT, "packages/studio/dist");
const REPO_SKILLS_DIR = join(REPO_ROOT, "skills");

const TARGET_HELP = `Agent skill target(s): auto | all | ${Object.keys(AGENT_SKILL_TARGETS).join(" | ")} (comma-separated allowed)`;

const program = new Command();
program
  .name("hyperlayer")
  .description("Image-as-code engine with WebGL2 color grading, Studio preview, and agent skills")
  .version("0.1.0");

program
  .command("init")
  .argument("[dir]", "Target project directory", ".")
  .option("--skill <nameOrPath>", "Initialize with a built-in or external design skill (supports template or guideline/reference-only skills)")
  .option("--target <agents>", TARGET_HELP, "auto")
  .option("--no-agent-skills", "Skip installing skills into .claude/skills and .agents/skills")
  .action((dir: string, opts: { skill?: string; target: string; agentSkills: boolean }) => {
    const target = resolve(dir);
    if (opts.skill) {
      const res = initProjectFromSkill({
        targetDir: target,
        skillNameOrPath: opts.skill,
        repoSkillsDir: REPO_SKILLS_DIR,
        agentTarget: opts.target,
        installAgentSkills: opts.agentSkills,
      });
      if (res.usedTemplate) {
        console.log(`Initialized HyperLayer project from skill template "${res.skillName}" at ${target}`);
      } else {
        console.log(
          `Initialized HyperLayer project with reference/guideline skill "${res.skillName}" (no static template) at ${target}`
        );
      }
      if (res.installedSkillDirs.length > 0) {
        console.log(`Installed agent skills to:\n  - ${res.installedSkillDirs.join("\n  - ")}`);
      }
    } else {
      initBlankProject(target, {
        repoSkillsDir: REPO_SKILLS_DIR,
        agentTarget: opts.target,
        installAgentSkills: opts.agentSkills,
      });
      console.log(`Initialized blank HyperLayer project at ${target}`);
    }
  });

program
  .command("render")
  .argument("[dir]", "Project directory", ".")
  .option("-o, --output <path>", "Output file path")
  .option("--format <fmt>", "Output format: png | jpg | webp")
  .option("--scale <num>", "Device pixel scale", (v) => Number(v))
  .option("--quality <num>", "JPEG/WebP quality (1-100)", (v) => Number(v))
  .action(async (dir: string, opts: { output?: string; format?: "png" | "jpg" | "webp"; scale?: number; quality?: number }) => {
    const result = await renderComposition({
      projectDir: resolve(dir),
      runtimeJsPath: RUNTIME_JS_PATH,
      outPath: opts.output,
      format: opts.format,
      scale: opts.scale,
      quality: opts.quality,
    });
    console.log(`Rendered ${result.path} (${result.width}x${result.height}) in ${result.durationMs}ms`);
  });

program
  .command("studio")
  .argument("[dir]", "Project directory", ".")
  .option("-p, --port <port>", "Local port", (v) => Number(v), 4173)
  .option("--no-open", "Do not auto-open browser")
  .action((dir: string, opts: { port: number; open: boolean }) => {
    const projectDir = resolve(dir);
    const { server } = startStudioHttpServer({
      port: opts.port,
      projectDir,
      runtimeJsPath: RUNTIME_JS_PATH,
      studioDistDir: STUDIO_DIST_DIR,
      onRender: (req) => renderComposition({ ...req, projectDir, runtimeJsPath: RUNTIME_JS_PATH }),
    });

    const url = `http://127.0.0.1:${server.port}`;
    console.log(`HyperLayer Studio running at ${url} (project: ${projectDir})`);
  });

const skillCmd = program.command("skill").description("Manage built-in and custom HyperLayer design skills");

skillCmd.command("list").action(() => {
  const skills = listSkills(REPO_SKILLS_DIR);
  if (skills.length === 0) {
    console.log("No built-in skills found.");
    return;
  }
  for (const name of skills) console.log(name);
});

skillCmd
  .command("add")
  .argument("<nameOrPath>", "Built-in skill name or local path to a skill directory (with SKILL.md or skills.md)")
  .option("--global", "Install into home directory instead of current workspace", false)
  .option("--target <agents>", TARGET_HELP, "auto")
  .action((nameOrPath: string, opts: { global: boolean; target: string }) => {
    const builtInPath = join(REPO_SKILLS_DIR, nameOrPath);
    const source = findSkillDocFile(builtInPath) ? builtInPath : resolve(nameOrPath);
    const baseDir = opts.global ? homedir() : process.cwd();
    const installed = installSkillToTargets({ source, baseDir, target: opts.target });
    console.log(
      `Installed skill "${installed.name}" to:\n  - ${installed.destinations.join("\n  - ")}`
    );
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
