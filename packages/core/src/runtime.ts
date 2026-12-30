import type { CropParams, PartialGradeParams, PhotoOverride, ProjectConfig } from "./schema";
import { resolveGrade } from "./presets";
import { parseCubeLut, type CubeLut } from "./cube-lut";
import { SharedGradeRenderer } from "./renderer";
import { resolveEffectivePhotoUrl, validatePhotoSource } from "./runtime-helpers";

declare global {
  interface Window {
    __HYPERLAYER_CONFIG__?: ProjectConfig;
    __HYPERLAYER_PRESETS__?: Record<string, PartialGradeParams>;
    __HYPERLAYER_READY__?: Promise<void>;
    __HYPERLAYER_ERRORS__?: string[];
    __HYPERLAYER_SET_BEFORE__?: (before: boolean) => void;
    __HYPERLAYER_UPDATE_PHOTO__?: (id: string, override: Partial<PhotoOverride>) => void;
    __HYPERLAYER_GET_PHOTO_IDS__?: () => string[];
  }
}

const DEFAULT_CROP: CropParams = { x: 0, y: 0, zoom: 1, rotation: 0 };
const lutCache = new Map<string, Promise<CubeLut>>();
const pendingRenders: Promise<void>[] = [];
let beforeMode = false;
const registry = new Map<string, HyperLayerPhotoElement>();

function parseOptionalNumber(val: string | null): number | undefined {
  if (val === null || val.trim() === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load photo "${src}"`));
    img.src = src;
  });
}

function loadLut(url: string): Promise<CubeLut> {
  const cached = lutCache.get(url);
  if (cached) return cached;
  const p = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load .cube LUT "${url}" (HTTP ${res.status})`);
      return res.text();
    })
    .then((text) => parseCubeLut(text));
  lutCache.set(url, p);
  return p;
}

function recordError(message: string): void {
  if (!window.__HYPERLAYER_ERRORS__) window.__HYPERLAYER_ERRORS__ = [];
  window.__HYPERLAYER_ERRORS__.push(message);
}

class HyperLayerPhotoElement extends HTMLElement {
  private canvas: HTMLCanvasElement;
  private errorBox: HTMLDivElement;
  private image: HTMLImageElement | null = null;
  private loadedSrc: string | null = null;
  private override: Partial<PhotoOverride> | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private renderTask: Promise<void> = Promise.resolve();

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; position: relative; overflow: hidden; }
      canvas { width: 100%; height: 100%; display: block; }
      .hl-error {
        display: none;
        position: absolute;
        inset: 0;
        background: rgba(180, 28, 28, 0.92);
        color: #fff;
        font: 12px/1.4 ui-monospace, SFMono-Regular, monospace;
        padding: 12px;
        box-sizing: border-box;
        align-items: center;
        justify-content: center;
        text-align: center;
        word-break: break-word;
      }
      .hl-error.visible { display: flex; }
    `;

    this.canvas = document.createElement("canvas");
    this.errorBox = document.createElement("div");
    this.errorBox.className = "hl-error";
    shadow.append(style, this.canvas, this.errorBox);
  }

  connectedCallback(): void {
    if (this.id) registry.set(this.id, this);
    const configOverride = this.id ? window.__HYPERLAYER_CONFIG__?.photos?.[this.id] : undefined;
    if (configOverride) {
      this.override = configOverride;
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.scheduleRender();
    });
    this.resizeObserver.observe(this);
    this.scheduleRender();
  }

  disconnectedCallback(): void {
    if (this.id && registry.get(this.id) === this) {
      registry.delete(this.id);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  updateOverride(next: Partial<PhotoOverride>): void {
    const prev = this.override ?? {};
    this.override = {
      src: next.src ?? prev.src,
      crop: { ...(prev.crop ?? {}), ...(next.crop ?? {}) },
      grade: { ...(prev.grade ?? {}), ...(next.grade ?? {}) },
    };
    this.scheduleRender();
  }

  private getEffectiveSrc(): string {
    return this.override?.src ?? this.getAttribute("src") ?? "";
  }

  private getEffectiveCrop(): CropParams {
    return {
      x: this.override?.crop?.x ?? parseOptionalNumber(this.getAttribute("data-crop-x")) ?? DEFAULT_CROP.x,
      y: this.override?.crop?.y ?? parseOptionalNumber(this.getAttribute("data-crop-y")) ?? DEFAULT_CROP.y,
      zoom: this.override?.crop?.zoom ?? parseOptionalNumber(this.getAttribute("data-crop-zoom")) ?? DEFAULT_CROP.zoom,
      rotation: this.override?.crop?.rotation ?? parseOptionalNumber(this.getAttribute("data-crop-rotation")) ?? DEFAULT_CROP.rotation,
    };
  }

  private getEffectiveGradeOverride(): PartialGradeParams {
    const attrGrade: PartialGradeParams = {
      preset: this.getAttribute("data-preset") ?? undefined,
      lut: this.getAttribute("data-lut") ?? undefined,
      lutIntensity: parseOptionalNumber(this.getAttribute("data-lut-intensity")),
      exposure: parseOptionalNumber(this.getAttribute("data-exposure")),
      contrast: parseOptionalNumber(this.getAttribute("data-contrast")),
      temperature: parseOptionalNumber(this.getAttribute("data-temperature")),
      tint: parseOptionalNumber(this.getAttribute("data-tint")),
      highlights: parseOptionalNumber(this.getAttribute("data-highlights")),
      shadows: parseOptionalNumber(this.getAttribute("data-shadows")),
      saturation: parseOptionalNumber(this.getAttribute("data-saturation")),
      halation: parseOptionalNumber(this.getAttribute("data-halation")),
      grain: parseOptionalNumber(this.getAttribute("data-grain")),
      vignette: parseOptionalNumber(this.getAttribute("data-vignette")),
    };
    const merged: PartialGradeParams = { ...attrGrade };
    if (this.override?.grade) {
      for (const [k, v] of Object.entries(this.override.grade)) {
        if (v !== undefined) {
          (merged as Record<string, unknown>)[k] = v;
        }
      }
    }
    return merged;
  }

  private showError(msg: string): void {
    this.errorBox.textContent = msg;
    this.errorBox.classList.add("visible");
    recordError(msg);
  }

  private clearError(): void {
    this.errorBox.textContent = "";
    this.errorBox.classList.remove("visible");
  }

  scheduleRender(): Promise<void> {
    this.renderTask = this.renderTask.then(() => this.performRender());
    pendingRenders.push(this.renderTask);
    return this.renderTask;
  }

  private async performRender(): Promise<void> {
    const src = this.getEffectiveSrc();
    if (!src) {
      this.showError(`<hl-photo id="${this.id || "unnamed"}"> is missing a src attribute`);
      return;
    }

    try {
      validatePhotoSource(src);
      const effectiveUrl = resolveEffectivePhotoUrl(src);
      if (this.loadedSrc !== effectiveUrl || !this.image) {
        this.image = await loadImage(effectiveUrl);
        this.loadedSrc = effectiveUrl;
      }

      const rect = this.getBoundingClientRect();
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (rect.width < 1 || rect.height < 1) return;

      const grade = resolveGrade(this.getEffectiveGradeOverride(), window.__HYPERLAYER_PRESETS__);
      const lut = grade.lut ? await loadLut(grade.lut) : null;

      const renderer = SharedGradeRenderer.getInstance();
      renderer.renderToCanvas(this.canvas, this.image, {
        id: this.id || src,
        crop: this.getEffectiveCrop(),
        grade,
        lut,
        before: beforeMode,
        width,
        height,
      });
      this.clearError();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.showError(message);
    }
  }
}

window.__HYPERLAYER_ERRORS__ = [];

if (!customElements.get("hl-photo")) {
  customElements.define("hl-photo", HyperLayerPhotoElement);
}

window.__HYPERLAYER_SET_BEFORE__ = (before: boolean) => {
  beforeMode = before;
  for (const el of registry.values()) {
    el.scheduleRender();
  }
};

window.__HYPERLAYER_UPDATE_PHOTO__ = (id: string, override: Partial<PhotoOverride>) => {
  const el = registry.get(id);
  if (el) el.updateOverride(override);
};

window.__HYPERLAYER_GET_PHOTO_IDS__ = () => Array.from(registry.keys());

window.__HYPERLAYER_READY__ = (async () => {
  if (document.readyState === "loading") {
    await new Promise<void>((resolve) => document.addEventListener("DOMContentLoaded", () => resolve(), { once: true }));
  }
  await document.fonts.ready;
  const imgs = Array.from(document.querySelectorAll("img"));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          })
    )
  );
  // Ensure all connected <hl-photo> elements finish their latest WebGL2 -> 2D blit.
  await Promise.all(Array.from(registry.values()).map((el) => el.scheduleRender()));
  await Promise.all(pendingRenders);
})();
