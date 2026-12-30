import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStudioServer, resolveSafeProjectPath, startStudioHttpServer } from "../src/server";

describe("studio server", () => {
  test("blocks path traversal outside project directory", () => {
    expect(resolveSafeProjectPath("/tmp/proj", "../../etc/passwd")).toBeNull();
    expect(resolveSafeProjectPath("/tmp/proj", "assets/../secret.txt")).toBeNull();
    expect(resolveSafeProjectPath("/tmp/proj", "assets/photo.jpg")).toBe("/tmp/proj/assets/photo.jpg");
  });

  test("GET /composition/index.html injects runtime script and config", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-srv-"));
    try {
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "t", canvas: { width: 400, height: 400 } }));
      writeFileSync(join(dir, "index.html"), "<html><head></head><body><hl-photo id='p1' src='assets/a.jpg'></hl-photo></body></html>");
      const { app, close } = createStudioServer({ projectDir: dir, runtimeJsPath: join(dir, "rt.js") });
      const res = await app.request("/composition/index.html");
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("__HYPERLAYER_CONFIG__");
      expect(html).toContain("/__hyperlayer/runtime.js");
      close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("PATCH /api/project validates schema, persists hyperlayer.json, and suppresses self-write reload", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-srv-"));
    try {
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "t", canvas: { width: 400, height: 400 } }));
      writeFileSync(join(dir, "index.html"), "<html><body></body></html>");
      const { app, close, shouldSuppressWatchEvent } = createStudioServer({ projectDir: dir, runtimeJsPath: join(dir, "rt.js") });
      const bad = await app.request("/api/project", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "t", canvas: { width: -10, height: 400 } }),
      });
      expect(bad.status).toBe(400);

      const good = await app.request("/api/project", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "updated", canvas: { width: 800, height: 600 } }),
      });
      expect(good.status).toBe(200);
      expect(JSON.parse(readFileSync(join(dir, "hyperlayer.json"), "utf8")).name).toBe("updated");
      expect(shouldSuppressWatchEvent("hyperlayer.json")).toBe(true);
      expect(shouldSuppressWatchEvent("hyperlayer.json.tmp")).toBe(true);
      close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("WebSocket /ws upgrades cleanly without ws.data crash and delivers live-reload events", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hl-ws-"));
    try {
      writeFileSync(join(dir, "hyperlayer.json"), JSON.stringify({ name: "t", canvas: { width: 400, height: 400 } }));
      writeFileSync(join(dir, "index.html"), "<html><body></body></html>");
      const { server, studio } = startStudioHttpServer({
        port: 0,
        projectDir: dir,
        runtimeJsPath: join(dir, "rt.js"),
      });

      try {
        const received = await new Promise<string>((resolveMsg, rejectMsg) => {
          const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
          const timer = setTimeout(() => rejectMsg(new Error("WS timeout")), 3000);
          ws.onopen = () => {
            studio.notifyFileChange("style.css");
          };
          ws.onmessage = (ev) => {
            clearTimeout(timer);
            ws.close();
            resolveMsg(String(ev.data));
          };
          ws.onerror = (err) => {
            clearTimeout(timer);
            rejectMsg(err);
          };
        });

        expect(JSON.parse(received)).toEqual({ type: "reload", file: "style.css" });
      } finally {
        server.stop(true);
        studio.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
