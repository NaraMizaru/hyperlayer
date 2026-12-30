#!/usr/bin/env bun
import { Command } from "commander";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startStudioHttpServer } from "./server";
import { renderComposition } from "./render";
import { lintProject, type LintReport } from "./lint";
import { checkProject } from "./check";
import { addBlockToProject, listBlocks } from "./blocks";
import { compareImages } from "./compare";
import { addGoogleFont } from "./fonts";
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
const REPO_BLOCKS_DIR = join(REPO_ROOT, "blocks");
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
  console.log(`  ${c.amber}${c.bold}◆ HYPERLAYER${c.reset} ${c.dim}v0.3.0${c.reset}  ${c.dim}·${c.reset}  ${subtitle}`);
  console.log("");
}

function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

function printReport(label: string, report: LintReport, asJson: boolean): void {
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exit(1);
    return;
  }
  printBanner(label);
  if (report.issues.length === 0) {
    console.log(`  ${c.green}✓${c.reset} No issues found.`);
    console.log("");
    return;
  }
  for (const issue of report.issues) {
    const icon = issue.severity === "error" ? `${c.red}✗${c.reset}` : `${c.amber}!${c.reset}`;
    const loc = [issue.file, issue.target ? `#${issue.target}` : ""].filter(Boolean).join(" ");
    console.log(`  ${icon} ${c.bold}${issue.code}${c.reset}${loc ? ` ${c.dim}(${loc})${c.reset}` : ""}`);
    console.log(`    ${issue.message}`);
  }
  console.log("");
  console.log(`  ${report.ok ? c.green : c.red}${report.errors} error(s)${c.reset}, ${c.amber}${report.warnings} warning(s)${c.reset}`);
  console.log("");
  if (!report.ok) process.exit(1);
}

const TARGET_HELP = `Agent skill target(s): auto | all | ${Object.keys(AGENT_SKILL_TARGETS).join(" | ")} (comma-separated allowed)`;

const program = new Command();
program
  .name("hyperlayer")
  .description("Image-as-code engine with WebGL2 color grading, Studio preview, blocks, and agent skills")
  .version("0.3.0");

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
  .command("lint")
  .argument("[dir]", "Project directory", ".")
  .option("--json", "Output structured JSON report", false)
  .action((dir: string, opts: { json: boolean }) => {
    const report = lintProject(resolve(dir));
    printReport("lint", report, opts.json);
  });

program
  .command("check")
  .argument("[dir]", "Project directory", ".")
  .option("--json", "Output structured JSON report", false)
  .action(async (dir: string, opts: { json: boolean }) => {
    const report = await checkProject({
      projectDir: resolve(dir),
      runtimeJsPath: RUNTIME_JS_PATH,
    });
    printReport("check", report, opts.json);
  });

program
  .command("catalog")
  .option("-q, --query <text>", "Filter blocks by name, tag, or description")
  .option("--json", "Output JSON array", false)
  .action((opts: { query?: string; json: boolean }) => {
    const blocks = listBlocks(REPO_BLOCKS_DIR, opts.query);
    if (opts.json) {
      console.log(JSON.stringify(blocks, null, 2));
      return;
    }
    printBanner("catalog");
    if (blocks.length === 0) {
      console.log(`  ${c.dim}No matching blocks found.${c.reset}\n`);
      return;
    }
    for (const b of blocks) {
      console.log(`  ${c.amber}•${c.reset} ${c.bold}${b.name}${c.reset}  ${c.dim}[${b.tags.join(", ")}]${c.reset}`);
      console.log(`    ${c.dim}${b.description}${c.reset}`);
    }
    console.log("");
  });

program
  .command("add")
  .argument("<block>", "Block name from `hyperlayer catalog`")
  .argument("[dir]", "Target project directory", ".")
  .action((block: string, dir: string) => {
    const res = addBlockToProject({
      blockName: block,
      blocksDir: REPO_BLOCKS_DIR,
      projectDir: resolve(dir),
    });
    printBanner("add");
    console.log(`  ${c.green}✓${c.reset} Added block ${c.amber}${c.bold}${res.name}${c.reset}`);
    console.log(`    ${c.dim}css${c.reset}     ${res.cssPath}`);
    console.log(`    ${c.dim}html${c.reset}    ${res.htmlPath}`);
    console.log("");
    console.log(`  ${c.dim}Include in index.html:${c.reset}`);
    console.log(`    ${c.cyan}${res.linkTag}${c.reset}`);
    console.log("");
  });

program
  .command("compare")
  .argument("<imageA>", "First image path (baseline / reference)")
  .argument("<imageB>", "Second image path (candidate / render)")
  .option("-o, --output <path>", "Diff PNG output path", "out/compare.png")
  .option("--threshold <num>", "RGB channel diff threshold (0-255)", (v) => Number(v), 12)
  .option("--json", "Output structured JSON report", false)
  .action(async (imageA: string, imageB: string, opts: { output: string; threshold: number; json: boolean }) => {
    const result = await compareImages({
      imageA,
      imageB,
      outPath: opts.output,
      threshold: opts.threshold,
      cwd: process.cwd(),
    });
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    printBanner("compare");
    console.log(`  ${c.green}✓${c.reset} Similarity ${c.amber}${c.bold}${result.similarityPercent}%${c.reset} ${c.dim}(diff: ${result.diffPercent}%)${c.reset}`);
    console.log(`    ${c.dim}output${c.reset}  ${result.outPath}`);
    console.log(`    ${c.dim}size${c.reset}    ${result.width} × ${result.height} px (3-panel A | B | Diff)`);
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
    console.log(`  ${c.amber}${c.bold}◆ HYPERLAYER STUDIO${c.reset}  ${c.dim}v0.3.0${c.reset}`);
    console.log(`  ${c.dim}────────────────────────────────────────────${c.reset}`);
    console.log(`  ${c.green}➜${c.reset}  ${c.bold}Local${c.reset}    ${c.cyan}${url}${c.reset}`);
    console.log(`  ${c.dim}➜${c.reset}  ${c.bold}Project${c.reset}  ${basename(projectDir)} ${c.dim}(${projectDir})${c.reset}`);
    console.log(`  ${c.dim}➜${c.reset}  ${c.bold}Reload${c.reset}   WebSocket live-reload active`);
    console.log(`  ${c.dim}────────────────────────────────────────────${c.reset}`);
    console.log(`  ${c.dim}Tips: hold ${c.reset}Space${c.dim} for Before/After · ${c.reset}⌘Z${c.dim} Undo · ${c.reset}Ctrl+C${c.dim} to stop${c.reset}`);
    console.log("");
  });

const fontCmd = program.command("font").description("Download Google Fonts locally for deterministic offline renders");

fontCmd
  .command("add")
  .argument("<family>", "Google Font family name (e.g. \"Space Mono\", \"Anton\", \"Instrument Serif\")")
  .argument("[dir]", "Target project directory", ".")
  .option("--weights <weights>", "Comma-separated font weights", "400,700")
  .action(async (family: string, dir: string, opts: { weights: string }) => {
    printBanner("font add");
    console.log(`  ${c.dim}●${c.reset} Downloading ${c.bold}${family}${c.reset} ${c.dim}(weights: ${opts.weights})...${c.reset}`);
    const res = await addGoogleFont({
      family,
      weights: opts.weights,
      projectDir: resolve(dir),
    });
    console.log(`  ${c.green}✓${c.reset} Saved ${res.files.length} .woff2 file(s)`);
    console.log(`    ${c.dim}css${c.reset}     ${res.cssPath}`);
    console.log("");
    console.log(`  ${c.dim}Include in index.html:${c.reset}`);
    console.log(`    ${c.cyan}${res.linkTag}${c.reset}`);
    console.log(`    ${c.dim}font-family: "${res.family}", sans-serif;${c.reset}`);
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
