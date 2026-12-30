import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { parseProjectConfig, type SlicesConfig } from "@hyperlayer/core";
import { createStudioServer, type RenderRequest, type RenderResult } from "./server";

export interface SliceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SYSTEM_CHROME_PATHS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

export function resolveOutputPath(options: {
  projectDir: string;
  configOutPath: string;
  cliOutPath?: string;
  cwd?: string;
}): string {
  if (options.cliOutPath) {
    return resolve(options.cwd ?? process.cwd(), options.cliOutPath);
  }
  return resolve(options.projectDir, options.configOutPath);
}

export function computeSliceRects(
  canvasWidth: number,
  canvasHeight: number,
  slices: SlicesConfig
): SliceRect[] {
  const count = Math.max(1, slices.count);
  const rects: SliceRect[] = [];
  if (slices.direction === "vertical") {
    const sliceH = Math.floor(canvasHeight / count);
    for (let i = 0; i < count; i++) {
      rects.push({ x: 0, y: i * sliceH, width: canvasWidth, height: sliceH });
    }
  } else {
    const sliceW = Math.floor(canvasWidth / count);
    for (let i = 0; i < count; i++) {
      rects.push({ x: i * sliceW, y: 0, width: sliceW, height: canvasHeight });
    }
  }
  return rects;
}

export function formatSlicePath(baseOutPath: string, index: number, total: number): string {
  const ext = extname(baseOutPath);
  const stem = ext ? baseOutPath.slice(0, -ext.length) : baseOutPath;
  const pad = Math.max(2, String(total).length);
  const num = String(index + 1).padStart(pad, "0");
  return `${stem}-${num}${ext}`;
}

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
  const outPath = resolveOutputPath({
    projectDir,
    configOutPath: config.output.path,
    cliOutPath: options.outPath,
    cwd: options.cwd,
  });

  const effectiveSlices: SlicesConfig | undefined =
    options.slices && options.slices > 1
      ? { count: options.slices, direction: config.output.slices?.direction ?? "horizontal" }
      : config.output.slices && config.output.slices.count > 1
      ? config.output.slices
      : undefined;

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

    if (effectiveSlices) {
      const rects = computeSliceRects(config.canvas.width, config.canvas.height, effectiveSlices);
      const written: string[] = [];
      for (let i = 0; i < rects.length; i++) {
        const slicePath = formatSlicePath(outPath, i, rects.length);
        await page.screenshot({
          path: slicePath,
          type: pwType,
          quality: pwType === "jpeg" ? quality : undefined,
          clip: rects[i],
        });
        written.push(slicePath);
      }
      const durationMs = Math.round(performance.now() - start);
      return {
        path: written[0],
        paths: written,
        width: Math.round(rects[0].width * scale),
        height: Math.round(rects[0].height * scale),
        durationMs,
      };
    }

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
