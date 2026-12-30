import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseProjectConfig } from "@hyperlayer/core";
import { createStudioServer, type RenderRequest, type RenderResult } from "./server";

const SYSTEM_CHROME_PATHS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

export function findChromiumExecutable(): string | undefined {
  for (const p of SYSTEM_CHROME_PATHS) {
    if (existsSync(p)) return p;
  }
  try {
    const pwPath = chromium.executablePath();
    if (pwPath && existsSync(pwPath)) return pwPath;
  } catch {
    // Ignore and fall through to undefined.
  }
  return undefined;
}

export async function renderComposition(
  options: RenderRequest & { projectDir: string; runtimeJsPath: string }
): Promise<RenderResult> {
  const start = performance.now();
  const projectDir = resolve(options.projectDir);
  const cfgPath = join(projectDir, "hyperlayer.json");
  if (!existsSync(cfgPath)) {
    throw new Error(`Missing hyperlayer.json in ${projectDir}`);
  }
  const config = parseProjectConfig(JSON.parse(readFileSync(cfgPath, "utf8")));

  const format = options.format ?? config.output.format;
  const scale = options.scale ?? config.canvas.scale;
  const quality = options.quality ?? config.output.quality;
  const outPath = resolve(projectDir, options.outPath ?? config.output.path);

  const executablePath = findChromiumExecutable();
  if (!executablePath) {
    throw new Error(
      "No Chrome/Chromium executable found. Install Chromium with:\n  npx playwright-core install chromium"
    );
  }

  const studio = createStudioServer({
    projectDir,
    runtimeJsPath: options.runtimeJsPath,
  });

  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: studio.app.fetch,
  });

  const url = `http://127.0.0.1:${server.port}/composition/index.html`;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    });

    const page = await browser.newPage({
      viewport: { width: config.canvas.width, height: config.canvas.height },
      deviceScaleFactor: scale,
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      if (window.__HYPERLAYER_READY__) {
        await window.__HYPERLAYER_READY__;
      }
    });

    const errors = await page.evaluate(() => window.__HYPERLAYER_ERRORS__ ?? []);
    if (errors.length > 0) {
      throw new Error(`Composition render failed with errors:\n- ${errors.join("\n- ")}`);
    }

    mkdirSync(dirname(outPath), { recursive: true });
    const pwType = format === "png" ? "png" : "jpeg";
    await page.screenshot({
      path: outPath,
      type: pwType,
      quality: pwType === "jpeg" ? quality : undefined,
      fullPage: false,
    });

    const durationMs = Math.round(performance.now() - start);
    return {
      path: outPath,
      width: Math.round(config.canvas.width * scale),
      height: Math.round(config.canvas.height * scale),
      durationMs,
    };
  } finally {
    await browser?.close();
    server.stop(true);
    studio.close();
  }
}
