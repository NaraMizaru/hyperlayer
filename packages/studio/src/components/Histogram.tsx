import { useEffect, useRef } from "react";

interface HistogramProps {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  selectedId: string | null;
  revision: number;
}

export function Histogram({ iframeRef, selectedId, revision }: HistogramProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const out = canvasRef.current;
    if (!out || !selectedId) return;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const timer = window.setTimeout(() => {
      const doc = iframeRef.current?.contentDocument;
      const el = doc?.getElementById(selectedId);
      const srcCanvas = el?.shadowRoot?.querySelector("canvas");
      const w = out.width;
      const h = out.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 0, w, h);

      if (!srcCanvas || srcCanvas.width < 1 || srcCanvas.height < 1) return;

      try {
        const sample = document.createElement("canvas");
        sample.width = 96;
        sample.height = 96;
        const sctx = sample.getContext("2d");
        if (!sctx) return;
        sctx.drawImage(srcCanvas, 0, 0, 96, 96);
        const data = sctx.getImageData(0, 0, 96, 96).data;

        const rBins = new Float32Array(64);
        const gBins = new Float32Array(64);
        const bBins = new Float32Array(64);

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 10) continue;
          rBins[data[i] >> 2]++;
          gBins[data[i + 1] >> 2]++;
          bBins[data[i + 2] >> 2]++;
        }

        let max = 1;
        for (let i = 0; i < 64; i++) {
          if (rBins[i] > max) max = rBins[i];
          if (gBins[i] > max) max = gBins[i];
          if (bBins[i] > max) max = bBins[i];
        }

        const drawChannel = (bins: Float32Array, fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let i = 0; i < 64; i++) {
            const x = (i / 63) * w;
            const y = h - (bins[i] / max) * (h - 6);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        };

        ctx.globalCompositeOperation = "screen";
        drawChannel(rBins, "rgba(239, 68, 68, 0.55)");
        drawChannel(gBins, "rgba(34, 197, 94, 0.55)");
        drawChannel(bBins, "rgba(59, 130, 246, 0.55)");
        ctx.globalCompositeOperation = "source-over";
      } catch {
        // Ignore transient canvas read errors during iframe reloads.
      }
    }, 90);

    return () => window.clearTimeout(timer);
  }, [iframeRef, selectedId, revision]);

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
        <span>Histogram (RGB)</span>
        <span className="font-mono font-normal">live</span>
      </div>
      <canvas
        ref={canvasRef}
        width={256}
        height={64}
        className="w-full h-14 rounded border border-zinc-800 block"
      />
    </div>
  );
}
