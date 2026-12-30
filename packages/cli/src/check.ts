import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseProjectConfig } from "@hyperlayer/core";
import { buildLintReport, lintProject, type LintIssue, type LintReport } from "./lint";
import { findChromiumExecutable } from "./render";
import { createStudioServer } from "./server";

export async function checkProject(options: {
  projectDir: string;
  runtimeJsPath: string;
}): Promise<LintReport> {
  const projectDir = resolve(options.projectDir);
  const staticReport = lintProject(projectDir);
  if (staticReport.errors > 0) {
    return staticReport;
  }

  const executablePath = findChromiumExecutable();
  if (!executablePath) {
    return buildLintReport([
      ...staticReport.issues,
      {
        severity: "error",
        code: "MISSING_CHROMIUM",
        message: "No Chrome/Chromium executable found. Run: npx playwright-core install chromium",
      },
    ]);
  }

  const config = parseProjectConfig(JSON.parse(readFileSync(join(projectDir, "hyperlayer.json"), "utf8")));
  const issues: LintIssue[] = [...staticReport.issues];
  const studio = createStudioServer({ projectDir, runtimeJsPath: options.runtimeJsPath });
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: studio.app.fetch });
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
      deviceScaleFactor: config.canvas.scale,
    });

    page.on("pageerror", (err) => {
      issues.push({ severity: "error", code: "PAGE_ERROR", message: err.message });
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        issues.push({ severity: "error", code: "CONSOLE_ERROR", message: msg.text() });
      }
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      if (window.__HYPERLAYER_READY__) await window.__HYPERLAYER_READY__;
    });

    const runtimeErrors = await page.evaluate(() => window.__HYPERLAYER_ERRORS__ ?? []);
    for (const msg of runtimeErrors) {
      issues.push({ severity: "error", code: "RUNTIME_ERROR", message: msg });
    }

    const domAudit = await page.evaluate(() => {
      const failedFonts: string[] = [];
      for (const f of Array.from(document.fonts)) {
        if (f.status === "error") failedFonts.push(f.family);
      }

      const photoStats: { id: string; width: number; height: number; src: string }[] = [];
      for (const el of Array.from(document.querySelectorAll("hl-photo"))) {
        const r = el.getBoundingClientRect();
        photoStats.push({
          id: el.id || "unnamed",
          width: r.width,
          height: r.height,
          src: el.getAttribute("src") || "",
        });
      }

      const docOverflowX = document.documentElement.scrollWidth > window.innerWidth + 2;
      const docOverflowY = document.documentElement.scrollHeight > window.innerHeight + 2;
      return { failedFonts, photoStats, docOverflowX, docOverflowY };
    });

    for (const family of domAudit.failedFonts) {
      issues.push({ severity: "error", code: "FONT_LOAD_ERROR", message: `Font "${family}" failed to load.` });
    }

    for (const p of domAudit.photoStats) {
      if (p.width < 1 || p.height < 1) {
        issues.push({
          severity: "warning",
          code: "ZERO_SIZE_PHOTO",
          target: p.id,
          message: `<hl-photo id="${p.id}"> has zero rendered dimensions (${p.width}×${p.height}).`,
        });
      }
    }

    if (domAudit.docOverflowX || domAudit.docOverflowY) {
      issues.push({
        severity: "warning",
        code: "CANVAS_OVERFLOW",
        message: "Document content extends beyond the declared canvas dimensions.",
      });
    }

    return buildLintReport(issues);
  } finally {
    await browser?.close();
    server.stop(true);
    studio.close();
  }
}
