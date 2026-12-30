import { Hono } from "hono";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  statSync,
  watch,
  type FSWatcher,
} from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, relative, resolve, sep } from "node:path";
import {
  parseProjectConfig,
  BUILTIN_PRESETS,
  GradeSchema,
  type PartialGradeParams,
  type ProjectConfig,
} from "@hyperlayer/core";

export interface RenderRequest {
  outPath?: string;
  format?: "png" | "jpg" | "webp";
  scale?: number;
  quality?: number;
  slices?: number;
  cwd?: string;
}

export interface RenderResult {
  path: string;
  paths?: string[];
  width: number;
  height: number;
  durationMs: number;
}

export interface StudioServerOptions {
  projectDir: string;
  runtimeJsPath: string;
  studioDistDir?: string;
  onRender?: (opts: RenderRequest) => Promise<RenderResult>;
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".cube": "text/plain; charset=utf-8",
};

function getMimeType(filePath: string): string {
  return MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

export function isAllowedRemoteUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.")
  ) {
    return false;
  }
  const m172 = /^172\.(\d+)\./.exec(host);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }
  return true;
}

export function resolveSafeProjectPath(projectDir: string, requestPath: string): string | null {
  let decoded = requestPath;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  const normalized = decoded.replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (segments.includes("..")) return null;

  const root = resolve(projectDir);
  const candidate = resolve(root, normalized.replace(/^\/+/, ""));
  if (candidate !== root && !candidate.startsWith(root + sep)) {
    return null;
  }
  return candidate;
}

function readConfig(projectDir: string): ProjectConfig {
  const cfgPath = join(projectDir, "hyperlayer.json");
  if (!existsSync(cfgPath)) {
    throw new Error(`Missing hyperlayer.json in ${projectDir}`);
  }
  const raw = JSON.parse(readFileSync(cfgPath, "utf8"));
  return parseProjectConfig(raw);
}

function discoverPhotoIds(projectDir: string): string[] {
  const htmlPath = join(projectDir, "index.html");
  if (!existsSync(htmlPath)) return [];
  const html = readFileSync(htmlPath, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const ids: string[] = [];
  const regex = /<hl-photo\b[^>]*\bid\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (!ids.includes(match[1])) ids.push(match[1]);
  }
  return ids;
}

function discoverLuts(projectDir: string): string[] {
  const assetsDir = join(projectDir, "assets");
  if (!existsSync(assetsDir)) return [];
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.toLowerCase().endsWith(".cube")) {
        found.push(relative(projectDir, full).replace(/\\/g, "/"));
      }
    }
  };
  walk(assetsDir);
  return found.sort();
}

function discoverExternalPresets(projectDir: string): Record<string, PartialGradeParams> {
  const presetsDir = join(projectDir, "assets", "presets");
  if (!existsSync(presetsDir)) return {};
  const result: Record<string, PartialGradeParams> = {};
  for (const entry of readdirSync(presetsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const name = entry.name.slice(0, -5);
    try {
      result[name] = JSON.parse(readFileSync(join(presetsDir, entry.name), "utf8"));
    } catch {
      // Ignore malformed optional preset files during discovery.
    }
  }
  return result;
}

function injectRuntime(html: string, config: ProjectConfig, externalPresets: Record<string, PartialGradeParams>): string {
  const payload = `<script>window.__HYPERLAYER_CONFIG__=${JSON.stringify(config)};window.__HYPERLAYER_PRESETS__=${JSON.stringify(externalPresets)};</script><script type="module" src="/__hyperlayer/runtime.js"></script>`;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${payload}</head>`);
  }
  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/<body[^>]*>/i, (m) => `${m}${payload}`);
  }
  return `${payload}${html}`;
}

export function createStudioServer(options: StudioServerOptions) {
  const { projectDir, runtimeJsPath, studioDistDir, onRender } = options;
  const app = new Hono();
  const suppressedUntil = new Map<string, number>();
  const wsListeners = new Set<(msg: string) => void>();

  const shouldSuppressWatchEvent = (relPath: string): boolean => {
    const key = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
    if (key.endsWith(".tmp")) return true;
    const until = suppressedUntil.get(key);
    if (!until) return false;
    if (Date.now() <= until) return true;
    suppressedUntil.delete(key);
    return false;
  };

  const notifyFileChange = (filePath: string) => {
    const rel = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
    if (rel.startsWith("out/") || rel.endsWith(".tmp") || shouldSuppressWatchEvent(rel)) return;
    const msg = JSON.stringify({ type: "reload", file: rel });
    for (const send of wsListeners) send(msg);
  };

  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(projectDir, { recursive: true }, (_event, filename) => {
      if (filename) notifyFileChange(String(filename));
    });
  } catch {
    watcher = null;
  }

  app.get("/__hyperlayer/runtime.js", (c) => {
    if (!existsSync(runtimeJsPath)) {
      return c.text("HyperLayer runtime bundle not found", 404);
    }
    return c.body(readFileSync(runtimeJsPath), 200, {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
    });
  });

  app.get("/__hyperlayer/proxy", async (c) => {
    const rawUrl = c.req.query("url");
    if (!rawUrl || !isAllowedRemoteUrl(rawUrl)) {
      return c.json({ error: "Invalid or disallowed remote URL" }, 400);
    }
    const cacheDir = join(projectDir, ".hyperlayer", "cache");
    const hash = createHash("sha256").update(rawUrl).digest("hex").slice(0, 24);
    const metaPath = join(cacheDir, `${hash}.meta.json`);
    const binPath = join(cacheDir, `${hash}.bin`);

    if (existsSync(binPath) && existsSync(metaPath)) {
      try {
        const meta = JSON.parse(readFileSync(metaPath, "utf8")) as { contentType?: string };
        return c.body(readFileSync(binPath), 200, {
          "content-type": meta.contentType ?? "application/octet-stream",
          "cache-control": "public, max-age=86400",
        });
      } catch {
        // Fall through to re-fetch if cache entry is corrupt.
      }
    }

    try {
      const upstream = await fetch(rawUrl);
      if (!upstream.ok) {
        return c.json({ error: `Upstream returned HTTP ${upstream.status}` }, 502);
      }
      const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
      const bytes = new Uint8Array(await upstream.arrayBuffer());
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(binPath, bytes);
      writeFileSync(metaPath, JSON.stringify({ url: rawUrl, contentType }), "utf8");
      return c.body(bytes, 200, {
        "content-type": contentType,
        "cache-control": "public, max-age=86400",
      });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  });

  app.post("/api/presets", async (c) => {
    try {
      const body = (await c.req.json()) as { name?: string; grade?: unknown };
      const name = (body.name ?? "").trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9-_]{0,48}$/.test(name)) {
        return c.json({ error: "Preset name must match [a-z0-9-_]+" }, 400);
      }
      const parsedGrade = GradeSchema.parse(body.grade ?? {});
      const { preset: _ignoredPreset, ...gradeValues } = parsedGrade;
      const presetsDir = join(projectDir, "assets", "presets");
      mkdirSync(presetsDir, { recursive: true });
      writeFileSync(
        join(presetsDir, `${name}.json`),
        JSON.stringify(gradeValues, null, 2) + "\n",
        "utf8"
      );
      const externalPresets = discoverExternalPresets(projectDir);
      return c.json({ name, presets: { ...BUILTIN_PRESETS, ...externalPresets } });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.get("/composition/*", (c) => {
    const subPath = c.req.path.replace(/^\/composition\/?/, "") || "index.html";
    const resolved = resolveSafeProjectPath(projectDir, subPath);
    if (!resolved) {
      return c.json({ error: "Forbidden path" }, 403);
    }
    if (!existsSync(resolved) || !statSync(resolved).isFile()) {
      return c.text("Not found", 404);
    }

    if (extname(resolved).toLowerCase() === ".html") {
      const config = readConfig(projectDir);
      const externalPresets = discoverExternalPresets(projectDir);
      const rawHtml = readFileSync(resolved, "utf8");
      const injected = injectRuntime(rawHtml, config, externalPresets);
      return c.html(injected, 200, { "cache-control": "no-store" });
    }

    return c.body(readFileSync(resolved), 200, {
      "content-type": getMimeType(resolved),
      "cache-control": "no-store",
    });
  });

  app.get("/api/project", (c) => {
    try {
      const config = readConfig(projectDir);
      const externalPresets = discoverExternalPresets(projectDir);
      const presets = { ...BUILTIN_PRESETS, ...externalPresets };
      return c.json({
        config,
        photoIds: discoverPhotoIds(projectDir),
        luts: discoverLuts(projectDir),
        presets,
      });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  app.patch("/api/project", async (c) => {
    try {
      const body = await c.req.json();
      const validated = parseProjectConfig(body);
      const target = join(projectDir, "hyperlayer.json");
      const tmp = `${target}.tmp`;
      const suppressUntil = Date.now() + 2500;
      suppressedUntil.set("hyperlayer.json", suppressUntil);
      suppressedUntil.set("hyperlayer.json.tmp", suppressUntil);
      writeFileSync(tmp, JSON.stringify(validated, null, 2) + "\n", "utf8");
      renameSync(tmp, target);
      return c.json({ config: validated });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/api/render", async (c) => {
    if (!onRender) {
      return c.json({ error: "Render handler not configured" }, 501);
    }
    try {
      const body = (await c.req.json().catch(() => ({}))) as RenderRequest;
      const result = await onRender(body);
      return c.json(result);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  });

  if (studioDistDir) {
    app.get("/*", (c) => {
      const reqPath = c.req.path === "/" ? "index.html" : c.req.path.replace(/^\/+/, "");
      const safe = resolveSafeProjectPath(studioDistDir, reqPath);
      if (safe && existsSync(safe) && statSync(safe).isFile()) {
        return c.body(readFileSync(safe), 200, { "content-type": getMimeType(safe) });
      }
      const fallback = join(studioDistDir, "index.html");
      if (existsSync(fallback)) {
        return c.html(readFileSync(fallback, "utf8"));
      }
      return c.text("Studio UI build not found. Run `bun run build:studio`.", 404);
    });
  }

  return {
    app,
    notifyFileChange,
    shouldSuppressWatchEvent,
    subscribeWs: (send: (msg: string) => void) => {
      wsListeners.add(send);
      return () => wsListeners.delete(send);
    },
    close: () => {
      watcher?.close();
      watcher = null;
      wsListeners.clear();
    },
  };
}

export function startStudioHttpServer(
  options: StudioServerOptions & { port?: number; hostname?: string }
) {
  const studio = createStudioServer(options);
  const wsUnsubs = new WeakMap<object, () => void>();

  const server = Bun.serve({
    port: options.port ?? 5768,
    hostname: options.hostname ?? "127.0.0.1",
    fetch(req, srv) {
      const url = new URL(req.url);
      if (url.pathname === "/ws" && srv.upgrade(req, { data: {} })) {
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
        wsUnsubs.set(ws, unsub);
      },
      close(ws) {
        wsUnsubs.get(ws)?.();
        wsUnsubs.delete(ws);
      },
      message() {
        // Read-only live-reload channel.
      },
    },
  });

  return { server, studio };
}
