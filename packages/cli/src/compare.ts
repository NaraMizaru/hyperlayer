import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { findChromiumExecutable } from "./render";

export interface CompareResult {
  outPath: string;
  width: number;
  height: number;
  diffPixels: number;
  totalPixels: number;
  diffPercent: number;
  similarityPercent: number;
}

function toDataUrl(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const b64 = readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

export async function compareImages(options: {
  imageA: string;
  imageB: string;
  outPath?: string;
  threshold?: number;
  cwd?: string;
}): Promise<CompareResult> {
  const cwd = options.cwd ?? process.cwd();
  const pathA = resolve(cwd, options.imageA);
  const pathB = resolve(cwd, options.imageB);
  if (!existsSync(pathA)) throw new Error(`Image not found: ${pathA}`);
  if (!existsSync(pathB)) throw new Error(`Image not found: ${pathB}`);

  const outPath = resolve(cwd, options.outPath ?? "out/compare.png");
  const threshold = options.threshold ?? 12;

  const executablePath = findChromiumExecutable();
  if (!executablePath) {
    throw new Error(
      "No Chrome/Chromium executable found. Install Chromium with:\n  npx playwright-core install chromium"
    );
  }

  const dataA = toDataUrl(pathA);
  const dataB = toDataUrl(pathB);
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage();

    const result = await page.evaluate(
      async ({ srcA, srcB, thresh }) => {
        const load = (src: string) =>
          new Promise<HTMLImageElement>((res, rej) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => rej(new Error("Failed to decode image in Chromium"));
            img.src = src;
          });
        const [a, b] = await Promise.all([load(srcA), load(srcB)]);
        const width = Math.max(a.naturalWidth, b.naturalWidth);
        const height = Math.max(a.naturalHeight, b.naturalHeight);

        const cA = document.createElement("canvas");
        cA.width = width;
        cA.height = height;
        const ctxA = cA.getContext("2d")!;
        ctxA.drawImage(a, 0, 0, width, height);
        const pxA = ctxA.getImageData(0, 0, width, height).data;

        const cB = document.createElement("canvas");
        cB.width = width;
        cB.height = height;
        const ctxB = cB.getContext("2d")!;
        ctxB.drawImage(b, 0, 0, width, height);
        const pxB = ctxB.getImageData(0, 0, width, height).data;

        // 3-panel output: [A | B | Diff Heatmap]
        const out = document.createElement("canvas");
        out.width = width * 3;
        out.height = height;
        const octx = out.getContext("2d")!;
        octx.drawImage(cA, 0, 0);
        octx.drawImage(cB, width, 0);

        const diffImg = octx.createImageData(width, height);
        let diffPixels = 0;
        const totalPixels = width * height;
        for (let i = 0; i < pxA.length; i += 4) {
          const dr = Math.abs(pxA[i] - pxB[i]);
          const dg = Math.abs(pxA[i + 1] - pxB[i + 1]);
          const db = Math.abs(pxA[i + 2] - pxB[i + 2]);
          const delta = (dr + dg + db) / 3;
          if (delta > thresh) {
            diffPixels++;
            diffImg.data[i] = 255;
            diffImg.data[i + 1] = 48;
            diffImg.data[i + 2] = 64;
            diffImg.data[i + 3] = 255;
          } else {
            const g = Math.round((pxB[i] + pxB[i + 1] + pxB[i + 2]) / 3 * 0.35);
            diffImg.data[i] = g;
            diffImg.data[i + 1] = g;
            diffImg.data[i + 2] = g;
            diffImg.data[i + 3] = 255;
          }
        }
        octx.putImageData(diffImg, width * 2, 0);
        const dataUrl = out.toDataURL("image/png");
        const diffPercent = totalPixels > 0 ? Number(((diffPixels / totalPixels) * 100).toFixed(2)) : 0;
        return {
          width,
          height,
          diffPixels,
          totalPixels,
          diffPercent,
          similarityPercent: Number((100 - diffPercent).toFixed(2)),
          dataUrl,
        };
      },
      { srcA: dataA, srcB: dataB, thresh: threshold }
    );

    const base64 = result.dataUrl.replace(/^data:image\/png;base64,/, "");
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, Buffer.from(base64, "base64"));

    return {
      outPath,
      width: result.width,
      height: result.height,
      diffPixels: result.diffPixels,
      totalPixels: result.totalPixels,
      diffPercent: result.diffPercent,
      similarityPercent: result.similarityPercent,
    };
  } finally {
    await browser?.close();
  }
}
