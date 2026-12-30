#!/usr/bin/env bun
import { Command } from "commander";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStudioServer } from "./server";
import { renderComposition } from "./render";
import { initBlankProject, initProjectFromSkill, installSkill, listSkills } from "./skills";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "../../..");
const RUNTIME_JS_PATH = join(REPO_ROOT, "packages/core/dist/hyperlayer-runtime.js");
const STUDIO_DIST_DIR = join(REPO_ROOT, "packages/studio/dist");
const REPO_SKILLS_DIR = join(REPO_ROOT, "skills");

const program = new Command();
program
  .name("hyperlayer")
  .description("Image-as-code engine with WebGL2 color grading, Studio preview, and agent skills")
  .version("0.1.0");

program
  .command("init")
  .argument("[dir]", "Target project directory", ".")
  .option("--skill <name>", "Initialize from a built-in design skill template")
  .action((dir: string, opts: { skill?: string }) => {
    const target = resolve(dir);
    if (opts.skill) {
      initProjectFromSkill({ targetDir: target, skillName: opts.skill, repoSkillsDir: REPO_SKILLS_DIR });
      console.log(`Initialized HyperLayer project from skill "${opts.skill}" at ${target}`);
    } else {
      initBlankProject(target);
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
    const studio = createStudioServer({
      projectDir,
      runtimeJsPath: RUNTIME_JS_PATH,
      studioDistDir: STUDIO_DIST_DIR,
      onRender: (req) => renderComposition({ ...req, projectDir, runtimeJsPath: RUNTIME_JS_PATH }),
    });

    const server = Bun.serve({
      port: opts.port,
      hostname: "127.0.0.1",
      fetch(req, srv) {
        const url = new URL(req.url);
        if (url.pathname === "/ws" && srv.upgrade(req)) {
          return undefined;
        }
        return studio.app.fetch(req);
      },
      websocket: {
        open(ws) {
          const unsub = studio.subscribeWs((msg) => {
            try {
              ws.send(msg);
            } catch {
              unsub();
            }
          });
          (ws.data as { unsub?: () => void }).unsub = unsub;
        },
        close(ws) {
          (ws.data as { unsub?: () => void } | undefined)?.unsub?.();
        },
        message() {
          // Read-only live-reload channel.
        },
      },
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
  .argument("<nameOrPath>", "Built-in skill name or local path to a skill directory")
  .option("--global", "Install into home directory instead of current workspace", false)
  .option("--target <agent>", "Target agent directory: agents | claude", "agents")
  .action((nameOrPath: string, opts: { global: boolean; target: "agents" | "claude" }) => {
    const builtInPath = join(REPO_SKILLS_DIR, nameOrPath);
    const source = existsSync(builtInPath) ? builtInPath : resolve(nameOrPath);
    const base = opts.global ? homedir() : process.cwd();
    const folder = opts.target === "claude" ? ".claude" : ".agents";
    const targetDir = join(base, folder, "skills");
    const installed = installSkill({ source, targetDir });
    console.log(`Installed skill "${installed.name}" to ${installed.destination}`);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
