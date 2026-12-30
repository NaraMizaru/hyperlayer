import { useState } from "react";
import { Download, X } from "lucide-react";
import { triggerRender, type RenderResult } from "../api";

interface ExportModalProps {
  defaultFormat: "png" | "jpg" | "webp";
  defaultScale: number;
  defaultQuality: number;
  defaultPath: string;
  onClose: () => void;
}

export function ExportModal({ defaultFormat, defaultScale, defaultQuality, defaultPath, onClose }: ExportModalProps) {
  const [format, setFormat] = useState(defaultFormat);
  const [scale, setScale] = useState(defaultScale);
  const [quality, setQuality] = useState(defaultQuality);
  const [outPath, setOutPath] = useState(defaultPath);
  const [rendering, setRendering] = useState(false);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setRendering(true);
    setError(null);
    setResult(null);
    try {
      const res = await triggerRender({ format, scale, quality, outPath });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Download className="w-4 h-4 text-amber-400" />
            Export Composition
          </h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-zinc-800 text-zinc-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-zinc-400">Output Path</span>
            <input
              type="text"
              value={outPath}
              onChange={(e) => setOutPath(e.target.value)}
              className="w-full rounded bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-zinc-400">Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as "png" | "jpg" | "webp")}
                className="w-full rounded bg-zinc-800 border border-zinc-700 px-2 py-1.5 text-zinc-100"
              >
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="webp">WebP</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-zinc-400">Scale</span>
              <input
                type="number"
                min={0.5}
                max={4}
                step={0.5}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full rounded bg-zinc-800 border border-zinc-700 px-2 py-1.5 text-zinc-100 font-mono"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-zinc-400">Quality</span>
              <input
                type="number"
                min={1}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full rounded bg-zinc-800 border border-zinc-700 px-2 py-1.5 text-zinc-100 font-mono"
              />
            </label>
          </div>

          {error && <div className="rounded bg-red-500/15 border border-red-500/30 p-2.5 text-red-300 font-mono">{error}</div>}
          {result && (
            <div className="rounded bg-emerald-500/15 border border-emerald-500/30 p-2.5 text-emerald-300 font-mono">
              {result.paths && result.paths.length > 1
                ? `Saved ${result.paths.length} slices (${result.width}×${result.height} each) in ${result.durationMs}ms`
                : `Saved ${result.path} (${result.width}×${result.height}) in ${result.durationMs}ms`}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-800 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 rounded text-xs bg-zinc-800 text-zinc-300 hover:bg-zinc-700">
            Close
          </button>
          <button
            onClick={handleExport}
            disabled={rendering}
            className="px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-500 text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {rendering ? "Rendering…" : "Render Image"}
          </button>
        </div>
      </div>
    </div>
  );
}
