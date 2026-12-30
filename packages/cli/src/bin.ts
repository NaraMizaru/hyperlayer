#!/usr/bin/env bun
import { Command } from "commander";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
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
const DEFAULT_STUDIO_PORT = 5768;

const USE_COLOR = !process.env.NO_COLOR && Boolean(process.stdout.isTTY);
const c = {
  reset: USE_COLOR ? "\x1b[0m" : "",
  bold: USE_COLOR ? "\x1b[1m" : "",
  dim: USE_COLOR ? "\x1b[2m" : "",
  amber: USE_COLOR ? "\x1b[38;5;214m" : "",
  green: USE_COLOR ? "\x1b[38;5;78m" : "",
  cyan: USE_COLOR ? "\x1b[38;5;117m" : "",
  red: USE_COLOR ? "\x1b[38;5;203m" : "",
};

function printBanner(subtitle: string): void {
  console.log("");
  console.log(`  ${c.amber}${c.bold}◆ HYPERLAYER${c.reset} ${c.dim}v0.1.0${c.reset}  ${c.dim}·${c.reset}  ${subtitle}`);
  console.log("");
}

function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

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
    printBanner("init");
    if (opts.skill) {
      const res = initProjectFromSkill({
        targetDir: target,
        skillNameOrPath: opts.skill,
        repoSkillsDir: REPO_SKILLS_DIR,
        agentTarget: opts.target,
        installAgentSkills: opts.agentSkills,
      });
      const modeLabel = res.usedTemplate ? "template" : "reference/guideline";
      console.log(`  ${c.green}✓${c.reset} Created ${c.bold}${basename(target)}${c.reset} from skill ${c.amber}${res.skillName}${c.reset} ${c.dim}(${modeLabel})${c.reset}`);
      console.log(`    ${c.dim}path${c.reset}    ${target}`);
      if (res.installedSkillDirs.length > 0) {
        console.log(`    ${c.dim}skills${c.reset}  ${res.installedSkillDirs.map((d) => d.replace(target + "/", "")).join(c.dim + ", " + c.reset)}`);
      }
    } else {
      initBlankProject(target, {
        repoSkillsDir: REPO_SKILLS_DIR,
        agentTarget: opts.target,
        installAgentSkills: opts.agentSkills,
      });
      console.log(`  ${c.green}✓${c.reset} Created blank project ${c.bold}${basename(target)}${c.reset}`);
      console.log(`    ${c.dim}path${c.reset}    ${target}`);
    }
    console.log("");
    console.log(`  ${c.dim}Next:${c.reset}`);
    console.log(`    ${c.cyan}hyperlayer studio ${dir}${c.reset}   ${c.dim}open interactive preview${c.reset}`);
    console.log(`    ${c.cyan}hyperlayer render ${dir}${c.reset}   ${c.dim}export final image${c.reset}`);
    console.log("");
  });

program
  .command("render")
  .argument("[dir]", "Project directory", ".")
  .option("-o, --output <path>", "Output file path (resolved relative to cwd)")
  .option("--format <fmt>", "Output format: png | jpg | webp")
  .option("--scale <num>", "Device pixel scale", (v) => Number(v))
  .option("--quality <num>", "JPEG/WebP quality (1-100)", (v) => Number(v))
  .option("--slices <count>", "Auto-slice carousel into N equal frames", (v) => Number(v))
  .action(
    async (
      dir: string,
      opts: { output?: string; format?: "png" | "jpg" | "webp"; scale?: number; quality?: number; slices?: number }
    ) => {
      const projectDir = resolve(dir);
      printBanner("render");
      console.log(`  ${c.dim}●${c.reset} Rendering ${c.bold}${basename(projectDir)}${c.reset} ${c.dim}via WebGL2 + Chromium...${c.reset}`);
      const result = await renderComposition({
        projectDir,
        runtimeJsPath: RUNTIME_JS_PATH,
        outPath: opts.output,
        format: opts.format,
        scale: opts.scale,
        quality: opts.quality,
        slices: opts.slices,
        cwd: process.cwd(),
      });
      console.log(`  ${c.green}✓${c.reset} Exported in ${c.amber}${formatMs(result.durationMs)}${c.reset}`);
      if (result.paths && result.paths.length > 1) {
        console.log(`    ${c.dim}slices${c.reset}  ${result.paths.length} frames (${result.width} × ${result.height} px each)`);
        for (const p of result.paths) {
          console.log(`      ${c.dim}→${c.reset} ${p}`);
        }
      } else {
        console.log(`    ${c.dim}output${c.reset}  ${result.path}`);
        console.log(`    ${c.dim}size${c.reset}    ${result.width} × ${result.height} px`);
      }
      console.log("");
    }
  );

program
  .command("studio")
  .argument("[dir]", "Project directory", ".")
  .option("-p, --port <port>", "Local port", (v) => Number(v), DEFAULT_STUDIO_PORT)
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
    console.log("");
    console.log(`  ${c.amber}${c.bold}◆ HYPERLAYER STUDIO${c.reset}  ${c.dim}v0.1.0${c.reset}`);
    console.log(`  ${c.dim}────────────────────────────────────────────${c.reset}`);
    console.log(`  ${c.green}➜${c.reset}  ${c.bold}Local${c.reset}    ${c.cyan}${url}${c.reset}`);
    console.log(`  ${c.dim}➜${c.reset}  ${c.bold}Project${c.reset}  ${basename(projectDir)} ${c.dim}(${projectDir})${c.reset}`);
    console.log(`  ${c.dim}➜${c.reset}  ${c.bold}Reload${c.reset}   WebSocket live-reload active`);
    console.log(`  ${c.dim}────────────────────────────────────────────${c.reset}`);
    console.log(`  ${c.dim}Tips: hold ${c.reset}Space${c.dim} for Before/After · ${c.reset}Ctrl+C${c.dim} to stop${c.reset}`);
    console.log("");
  });

const skillCmd = program.command("skill").description("Manage built-in and custom HyperLayer design skills");

skillCmd.command("list").action(() => {
  printBanner("skills");
  const skills = listSkills(REPO_SKILLS_DIR);
  if (skills.length === 0) {
    console.log(`  ${c.dim}No built-in skills found.${c.reset}\n`);
    return;
  }
  for (const name of skills) {
    console.log(`  ${c.amber}•${c.reset} ${c.bold}${name}${c.reset}`);
  }
  console.log("");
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
    printBanner("skill add");
    console.log(`  ${c.green}✓${c.reset} Installed ${c.amber}${c.bold}${installed.name}${c.reset}`);
    for (const dest of installed.destinations) {
      console.log(`    ${c.dim}→${c.reset} ${dest}`);
    }
    console.log("");
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(`\n  ${c.red}✗${c.reset} ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
