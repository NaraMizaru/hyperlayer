import { useEffect, useRef, useState } from "react";
import { Crop, Grid, Maximize2, Scissors, ZoomIn, ZoomOut } from "lucide-react";
import type { CropParams, SlicesConfig } from "@hyperlayer/core";

interface CanvasViewportProps {
  width: number;
  height: number;
  slices?: SlicesConfig;
  reloadKey: number;
  selectedId: string | null;
  cropMode: boolean;
  onToggleCropMode: () => void;
  onSelectPhoto: (id: string) => void;
  onCropChange: (crop: Partial<CropParams>) => void;
  currentCrop: CropParams;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
}

export function CanvasViewport({
  width,
  height,
  slices,
  reloadKey,
  selectedId,
  cropMode,
  onToggleCropMode,
  onSelectPhoto,
  onCropChange,
  currentCrop,
  iframeRef,
}: CanvasViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [checker, setChecker] = useState(false);
  const [showSlices, setShowSlices] = useState(true);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const hasSlices = Boolean(slices && slices.count > 1);

  const fitToScreen = () => {
    const el = containerRef.current;
    if (!el) return;
    const pad = 64;
    const scaleX = (el.clientWidth - pad) / Math.max(1, width);
    const scaleY = (el.clientHeight - pad) / Math.max(1, height);
    setZoom(Math.max(0.1, Math.min(2, Math.min(scaleX, scaleY))));
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    fitToScreen();
  }, [width, height]);

  const handleLoad = () => {
    const win = iframeRef.current?.contentWindow;
    const doc = iframeRef.current?.contentDocument;
    if (!win || !doc) return;
    doc.addEventListener("click", (e) => {
      const target = e.target as HTMLElement | null;
      const photoEl = target?.closest?.("hl-photo") as HTMLElement | null;
      if (photoEl?.id) {
        onSelectPhoto(photoEl.id);
      }
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!cropMode || !selectedId) {
      dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
      return;
    }
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: currentCrop.x, origY: currentCrop.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (cropMode && selectedId) {
      const nx = Math.max(-1, Math.min(1, dragRef.current.origX - dx / 220));
      const ny = Math.max(-1, Math.min(1, dragRef.current.origY - dy / 220));
      onCropChange({ x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
    } else {
      setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (cropMode && selectedId) {
      e.preventDefault();
      const nextZoom = Math.max(1, Math.min(4, currentCrop.zoom - e.deltaY * 0.002));
      onCropChange({ zoom: Number(nextZoom.toFixed(3)) });
      return;
    }
    setZoom((z) => Math.max(0.1, Math.min(4, z * (e.deltaY > 0 ? 0.92 : 1.08))));
  };

  return (
    <main className="flex-1 flex flex-col min-w-0 relative bg-zinc-950">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        className={`flex-1 overflow-hidden relative flex items-center justify-center select-none ${
          checker ? "checkerboard" : "bg-zinc-950"
        } ${cropMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      >
        <div
          style={{
            width,
            height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
          className="shrink-0 shadow-2xl ring-1 ring-zinc-700/80 bg-white relative"
        >
          <iframe
            key={reloadKey}
            ref={iframeRef}
            src="/composition/index.html"
            onLoad={handleLoad}
            title="HyperLayer Composition"
            style={{ width, height, pointerEvents: cropMode ? "none" : "auto" }}
            className="border-0 block"
          />
          {hasSlices && showSlices && slices && (
            <div className="pointer-events-none absolute inset-0">
              {Array.from({ length: slices.count }).map((_, i) => {
                const isVert = slices.direction === "vertical";
                const pct = 100 / slices.count;
                const style: React.CSSProperties = isVert
                  ? { top: `${i * pct}%`, height: `${pct}%`, left: 0, right: 0 }
                  : { left: `${i * pct}%`, width: `${pct}%`, top: 0, bottom: 0 };
                return (
                  <div
                    key={i}
                    style={style}
                    className={`absolute ${
                      i > 0
                        ? isVert
                          ? "border-t-2 border-dashed border-amber-400/80"
                          : "border-l-2 border-dashed border-amber-400/80"
                        : ""
                    }`}
                  >
                    <span className="inline-block m-2 px-1.5 py-0.5 rounded bg-amber-500/90 text-zinc-950 font-mono text-[11px] font-bold shadow">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {cropMode && selectedId && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
              <span className="px-2.5 py-1 rounded bg-amber-500 text-zinc-950 text-[11px] font-semibold shadow">
                Crop mode: {selectedId} — drag to pan, scroll to zoom
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="h-9 px-3 border-t border-zinc-800 bg-zinc-900/90 flex items-center justify-between text-xs text-zinc-400">
        <div className="flex items-center gap-1.5">
          <button onClick={() => setZoom((z) => Math.max(0.1, z * 0.85))} className="p-1 rounded hover:bg-zinc-800" title="Zoom out">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(4, z * 1.15))} className="p-1 rounded hover:bg-zinc-800" title="Zoom in">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button onClick={fitToScreen} className="p-1 rounded hover:bg-zinc-800" title="Fit to screen">
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setChecker((c) => !c)}
            className={`p-1 rounded ${checker ? "bg-zinc-700 text-zinc-100" : "hover:bg-zinc-800"}`}
            title="Toggle checkerboard"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {hasSlices && slices && (
            <button
              onClick={() => setShowSlices((s) => !s)}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                showSlices
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
              title="Toggle carousel slice guides"
            >
              <Scissors className="w-3 h-3" />
              <span>{slices.count} slices</span>
            </button>
          )}
          <button
            onClick={onToggleCropMode}
            disabled={!selectedId}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
              cropMode
                ? "bg-amber-500 text-zinc-950"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-40"
            }`}
          >
            <Crop className="w-3 h-3" />
            <span>{cropMode ? "Exit Crop" : "Crop"}</span>
          </button>
          <span className="font-mono text-[11px] text-zinc-500">
            {width} × {height}
          </span>
        </div>
      </div>
    </main>
  );
}
