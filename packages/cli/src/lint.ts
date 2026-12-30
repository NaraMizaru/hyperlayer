import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseCubeLut, parseProjectConfig, type ProjectConfig } from "@hyperlayer/core";
import { resolveSafeProjectPath } from "./server";

export interface LintIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  file?: string;
  target?: string;
}

export interface LintReport {
  ok: boolean;
  errors: number;
  warnings: number;
  issues: LintIssue[];
}

export function buildLintReport(issues: LintIssue[]): LintReport {
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  return { ok: errors === 0, errors, warnings, issues };
}

function getAttr(tag: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = re.exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

function isRemoteUrl(src: string): boolean {
  const t = src.trim();
  return /^https?:\/\//i.test(t) || t.startsWith("//");
}

export function lintProject(projectDir: string): LintReport {
  const dir = resolve(projectDir);
  const issues: LintIssue[] = [];

  const cfgPath = join(dir, "hyperlayer.json");
  let config: ProjectConfig | null = null;
  if (!existsSync(cfgPath)) {
    issues.push({
      severity: "error",
      code: "MISSING_CONFIG",
      file: "hyperlayer.json",
      message: "Missing hyperlayer.json in project directory.",
    });
  } else {
    try {
      const raw = JSON.parse(readFileSync(cfgPath, "utf8"));
      config = parseProjectConfig(raw);
    } catch (err) {
      issues.push({
        severity: "error",
        code: "INVALID_CONFIG",
        file: "hyperlayer.json",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Check slice divisibility warning
  if (config?.output.slices && config.output.slices.count > 1) {
    const { count, direction } = config.output.slices;
    const dim = direction === "vertical" ? config.canvas.height : config.canvas.width;
    if (dim % count !== 0) {
      issues.push({
        severity: "warning",
        code: "SLICE_NOT_DIVISIBLE",
        file: "hyperlayer.json",
        message: `Canvas ${direction === "vertical" ? "height" : "width"} (${dim}px) is not evenly divisible by ${count} slices.`,
      });
    }
  }

  // Inspect index.html for <hl-photo> elements
  const htmlPath = join(dir, "index.html");
  const seenIds = new Set<string>();
  const checkedPhotos = new Set<string>();
  const checkedLuts = new Set<string>();

  const validatePhotoSrc = (src: string, target: string, file: string) => {
    if (isRemoteUrl(src)) {
      issues.push({
        severity: "warning",
        code: "REMOTE_PHOTO_URL_WARNING",
        file,
        target,
        message: `Remote photo URL "${src}" is proxied and cached via /__hyperlayer/proxy. Save locally in assets/ for permanent offline builds.`,
      });
      return;
    }
    const key = `${src}|${target}`;
    if (checkedPhotos.has(key)) return;
    checkedPhotos.add(key);
    const safe = resolveSafeProjectPath(dir, src);
    if (!safe) {
      issues.push({
        severity: "error",
        code: "UNSAFE_PHOTO_PATH",
        file,
        target,
        message: `Photo path "${src}" escapes the project directory.`,
      });
      return;
    }
    if (!existsSync(safe)) {
      issues.push({
        severity: "error",
        code: "MISSING_PHOTO_FILE",
        file,
        target,
        message: `Photo file "${src}" does not exist.`,
      });
    }
  };

  const validateLut = (lut: string, target: string, file: string) => {
    if (isRemoteUrl(lut)) {
      issues.push({
        severity: "error",
        code: "REMOTE_LUT_URL",
        file,
        target,
        message: `Remote LUT URL "${lut}" is not allowed. Place .cube files inside assets/.`,
      });
      return;
    }
    if (checkedLuts.has(lut)) return;
    checkedLuts.add(lut);
    const safe = resolveSafeProjectPath(dir, lut);
    if (!safe || !existsSync(safe)) {
      issues.push({
        severity: "error",
        code: "MISSING_LUT_FILE",
        file,
        target,
        message: `LUT file "${lut}" does not exist.`,
      });
      return;
    }
    try {
      parseCubeLut(readFileSync(safe, "utf8"));
    } catch (err) {
      issues.push({
        severity: "error",
        code: "INVALID_LUT",
        file: lut,
        target,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  if (!existsSync(htmlPath)) {
    issues.push({
      severity: "error",
      code: "MISSING_HTML",
      file: "index.html",
      message: "Missing index.html in project directory.",
    });
  } else {
    const html = readFileSync(htmlPath, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    const tagRe = /<hl-photo\b[^>]*>/gi;
    let match: RegExpExecArray | null;
    while ((match = tagRe.exec(html)) !== null) {
      const tag = match[0];
      const id = getAttr(tag, "id")?.trim() || "";
      const htmlSrc = getAttr(tag, "src")?.trim() || "";
      const htmlLut = getAttr(tag, "data-lut")?.trim() || "";

      if (!id) {
        issues.push({
          severity: "warning",
          code: "MISSING_PHOTO_ID",
          file: "index.html",
          message: "Found <hl-photo> without an id attribute (Studio overrides require unique ids).",
        });
      } else if (seenIds.has(id)) {
        issues.push({
          severity: "error",
          code: "DUPLICATE_PHOTO_ID",
          file: "index.html",
          target: id,
          message: `Duplicate <hl-photo id="${id}"> found in index.html.`,
        });
      } else {
        seenIds.add(id);
      }

      const override = id ? config?.photos[id] : undefined;
      const effectiveSrc = override?.src ?? htmlSrc;
      if (!effectiveSrc) {
        issues.push({
          severity: "error",
          code: "MISSING_PHOTO_SRC",
          file: "index.html",
          target: id || undefined,
          message: `<hl-photo${id ? ` id="${id}"` : ""}> is missing a src attribute or hyperlayer.json override.`,
        });
      } else {
        validatePhotoSrc(effectiveSrc, id || "unnamed", "index.html");
      }

      const effectiveLut = override?.grade?.lut ?? (htmlLut || null);
      if (effectiveLut) {
        validateLut(effectiveLut, id || "unnamed", "index.html");
      }
    }
  }

  // Validate photo overrides defined only in hyperlayer.json
  if (config) {
    for (const [id, override] of Object.entries(config.photos)) {
      if (override.src) {
        validatePhotoSrc(override.src, id, "hyperlayer.json");
      }
      if (override.grade?.lut) {
        validateLut(override.grade.lut, id, "hyperlayer.json");
      }
    }
  }

  return buildLintReport(issues);
}
