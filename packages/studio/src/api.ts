import type { PartialGradeParams, ProjectConfig } from "@hyperlayer/core";

export interface ProjectPayload {
  config: ProjectConfig;
  photoIds: string[];
  luts: string[];
  presets: Record<string, PartialGradeParams>;
}

export interface RenderPayload {
  outPath?: string;
  format?: "png" | "jpg" | "webp";
  scale?: number;
  quality?: number;
}

export interface RenderResult {
  path: string;
  paths?: string[];
  width: number;
  height: number;
  durationMs: number;
}

export async function fetchProject(): Promise<ProjectPayload> {
  const res = await fetch("/api/project", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load project: HTTP ${res.status}`);
  return res.json();
}

export async function saveProject(config: ProjectConfig): Promise<ProjectConfig> {
  const res = await fetch("/api/project", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Save failed: HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.config;
}

export async function triggerRender(payload: RenderPayload): Promise<RenderResult> {
  const res = await fetch("/api/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Render failed: HTTP ${res.status}`);
  }
  return res.json();
}

export async function savePreset(
  name: string,
  grade: PartialGradeParams
): Promise<{ name: string; presets: Record<string, PartialGradeParams> }> {
  const res = await fetch("/api/presets", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, grade }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Save preset failed: HTTP ${res.status}`);
  }
  return res.json();
}

export function connectLiveReload(onReload: () => void): () => void {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "reload") onReload();
    } catch {
      // Ignore malformed messages.
    }
  };
  return () => ws.close();
}
