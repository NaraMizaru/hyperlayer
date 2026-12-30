import { useCallback, useEffect, useRef, useState } from "react";
import { Crop, Grid, Maximize2, Scissors, ZoomIn, ZoomOut } from "lucide-react";
import type { CropParams, SlicesConfig } from "@hyperlayer/core";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type DragState =
  | { kind: "viewport-pan"; startX: number; startY: number; origX: number; origY: number }
  | { kind: "photo-pan"; startX: number; startY: number; origX: number; origY: number; rectW: number; rectH: number }
  | { kind: "photo-zoom"; centerX: number; centerY: number; startDist: number; origZoom: number }
  | { kind: "photo-rotate"; centerX: number; centerY: number; startAngle: number; origRotation: number }
  | { kind: "split-wipe" };

interface CanvasViewportProps {
  width: number;
  height: number;
  slices?: SlicesConfig;
  reloadKey: number;
  selectedId: string | null;
  selectedSrc?: string;
  cropMode: boolean;
  splitWipe?: boolean;
  onToggleCropMode: () => void;
  onSelectPhoto: (id: string) => void;
  onCropChange: (crop: Partial<CropParams>) => void;
  currentCrop: CropParams;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeDeg(deg: number): number {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

export function CanvasViewport({
  width,
  height,
  slices,
  reloadKey,
  selectedId,
  selectedSrc,
  cropMode,
  splitWipe = false,
  onToggleCropMode,
  onSelectPhoto,
  onCropChange,
  currentCrop,
  iframeRef,
}: CanvasViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [checker, setChecker] = useState(false);
  const [showSlices, setShowSlices] = useState(true);
  const [wipePct, setWipePct] = useState(50);
  const [selectedRect, setSelectedRect] = useState<Rect | null>(null);
  const [activeDragKind, setActiveDragKind] = useState<DragState["kind"] | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const hasSlices = Boolean(slices && slices.count > 1);

  const fitToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const pad = 64;
    const scaleX = (el.clientWidth - pad) / Math.max(1, width);
    const scaleY = (el.clientHeight - pad) / Math.max(1, height);
    setZoom(Math.max(0.1, Math.min(2, Math.min(scaleX, scaleY))));
    setPan({ x: 0, y: 0 });
  }, [width, height]);

  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  const measureSelected = useCallback(
    (focusIfOffscreen = false) => {
      const doc = iframeRef.current?.contentDocument;
      if (!doc || !selectedId) {
        setSelectedRect(null);
        return;
      }
      const el = doc.getElementById(selectedId);
      if (!el) {
        setSelectedRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) {
        setSelectedRect(null);
        return;
      }
      const next: Rect = { x: r.left, y: r.top, width: r.width, height: r.height };
      setSelectedRect(next);

      if (focusIfOffscreen && containerRef.current) {
        const container = containerRef.current;
        const cx = next.x + next.width / 2 - width / 2;
        const cy = next.y + next.height / 2 - height / 2;
        const screenX = cx * zoom + pan.x;
        const screenY = cy * zoom + pan.y;
        const maxX = container.clientWidth * 0.42;
        const maxY = container.clientHeight * 0.42;
        if (Math.abs(screenX) > maxX || Math.abs(screenY) > maxY) {
          setPan({ x: -cx * zoom, y: -cy * zoom });
        }
      }
    },
    [iframeRef, selectedId, width, height, zoom, pan.x, pan.y]
  );

  useEffect(() => {
    measureSelected(true);
    // Re-measure once after layout settles on reload/selection changes.
    const t = window.setTimeout(() => measureSelected(false), 120);
    return () => window.clearTimeout(t);
  }, [selectedId, reloadKey, width, height]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLoad = () => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    doc.addEventListener("click", (e) => {
      const target = e.target as HTMLElement | null;
      const photoEl = target?.closest?.("hl-photo") as HTMLElement | null;
      if (photoEl?.id) {
        onSelectPhoto(photoEl.id);
      }
    });
    measureSelected(false);
    window.setTimeout(() => measureSelected(false), 200);
  };

  const getBoxCenterScreen = (rect: Rect): { x: number; y: number } | null => {
    const canvasEl = canvasBoxRef.current;
    if (!canvasEl) return null;
    const cRect = canvasEl.getBoundingClientRect();
    return {
      x: cRect.left + (rect.x + rect.width / 2) * zoom,
      y: cRect.top + (rect.y + rect.height / 2) * zoom,
    };
  };

  const startViewportPan = (e: React.PointerEvent) => {
    dragRef.current = { kind: "viewport-pan", startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
    setActiveDragKind("viewport-pan");
  };

  const startPhotoPan = (e: React.PointerEvent) => {
    if (!selectedId || !selectedRect) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: "photo-pan",
      startX: e.clientX,
      startY: e.clientY,
      origX: currentCrop.x,
      origY: currentCrop.y,
      rectW: selectedRect.width,
      rectH: selectedRect.height,
    };
    setActiveDragKind("photo-pan");
  };

  const startPhotoZoom = (e: React.PointerEvent) => {
    if (!selectedId || !selectedRect) return;
    e.stopPropagation();
    const center = getBoxCenterScreen(selectedRect);
    if (!center) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const startDist = Math.max(12, Math.hypot(e.clientX - center.x, e.clientY - center.y));
    dragRef.current = {
      kind: "photo-zoom",
      centerX: center.x,
      centerY: center.y,
      startDist,
      origZoom: currentCrop.zoom,
    };
    setActiveDragKind("photo-zoom");
  };

  const startPhotoRotate = (e: React.PointerEvent) => {
    if (!selectedId || !selectedRect) return;
    e.stopPropagation();
    const center = getBoxCenterScreen(selectedRect);
    if (!center) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const startAngle = (Math.atan2(e.clientY - center.y, e.clientX - center.x) * 180) / Math.PI;
    dragRef.current = {
      kind: "photo-rotate",
      centerX: center.x,
      centerY: center.y,
      startAngle,
      origRotation: currentCrop.rotation,
    };
    setActiveDragKind("photo-rotate");
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === "split-wipe") {
      const canvasEl = canvasBoxRef.current;
      if (canvasEl && selectedRect) {
        const cRect = canvasEl.getBoundingClientRect();
        const localX = (e.clientX - cRect.left) / zoom - selectedRect.x;
        setWipePct(clamp((localX / Math.max(1, selectedRect.width)) * 100, 0, 100));
      }
      return;
    }

    if (drag.kind === "viewport-pan") {
      setPan({ x: drag.origX + (e.clientX - drag.startX), y: drag.origY + (e.clientY - drag.startY) });
      return;
    }

    if (drag.kind === "photo-pan") {
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      const sensX = Math.max(80, drag.rectW * 0.45);
      const sensY = Math.max(80, drag.rectH * 0.45);
      const nx = clamp(drag.origX - dx / sensX, -1, 1);
      const ny = clamp(drag.origY - dy / sensY, -1, 1);
      onCropChange({ x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
      return;
    }

    if (drag.kind === "photo-zoom") {
      const dist = Math.hypot(e.clientX - drag.centerX, e.clientY - drag.centerY);
      const ratio = dist / drag.startDist;
      const nextZoom = clamp(drag.origZoom * ratio, 1, 4);
      onCropChange({ zoom: Number(nextZoom.toFixed(3)) });
      return;
    }

    if (drag.kind === "photo-rotate") {
      const angle = (Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX) * 180) / Math.PI;
      let nextRot = normalizeDeg(drag.origRotation + (angle - drag.startAngle));
      // Hold Shift to snap to 15° increments.
      if (e.shiftKey) nextRot = Math.round(nextRot / 15) * 15;
      onCropChange({ rotation: Number(nextRot.toFixed(1)) });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setActiveDragKind(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (cropMode && selectedId) {
      e.preventDefault();
      const nextZoom = clamp(currentCrop.zoom - e.deltaY * 0.002, 1, 4);
      onCropChange({ zoom: Number(nextZoom.toFixed(3)) });
      return;
    }
    setZoom((z) => clamp(z * (e.deltaY > 0 ? 0.92 : 1.08), 0.1, 4));
  };

  const inv = 1 / Math.max(0.1, zoom);
  const handleSize = 10 * inv;
  const borderWidth = 2 * inv;
  const rotateOffset = 26 * inv;

  return (
    <main className="flex-1 flex flex-col min-w-0 relative bg-zinc-950">
      <div
        ref={containerRef}
        onPointerDown={startViewportPan}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        className={`flex-1 overflow-hidden relative flex items-center justify-center select-none ${
          checker ? "checkerboard" : "bg-zinc-950"
        } ${cropMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
      >
        <div
          ref={canvasBoxRef}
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

          {/* Non-rendered carousel slice guides */}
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
                    <span
                      style={{ fontSize: 11 * inv, padding: `${2 * inv}px ${6 * inv}px`, margin: 8 * inv }}
                      className="inline-block rounded bg-amber-500/90 text-zinc-950 font-mono font-bold shadow"
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active layer selection & interactive crop/zoom/rotate transform box */}
          {selectedId && selectedRect && (
            <div
              onPointerDown={startPhotoPan}
              style={{
                left: selectedRect.x,
                top: selectedRect.y,
                width: selectedRect.width,
                height: selectedRect.height,
                borderWidth,
                borderStyle: "solid",
                borderColor: "#f59e0b",
                boxShadow: `0 0 0 ${1 * inv}px rgba(0, 0, 0, 0.45)`,
              }}
              className={`absolute z-20 ${
                cropMode ? "cursor-move bg-amber-500/5" : "cursor-move pointer-events-auto bg-transparent"
              }`}
              title="Drag to pan photo · drag corners to zoom · drag top knob to rotate (Shift = 15° snap)"
            >
              {/* Layer ID + live transform badge */}
              <div
                style={{
                  top: -22 * inv,
                  left: -borderWidth,
                  fontSize: 10 * inv,
                  padding: `${2 * inv}px ${6 * inv}px`,
                  gap: 6 * inv,
                }}
                className="pointer-events-none absolute flex items-center rounded-sm bg-amber-500 text-zinc-950 font-mono font-bold whitespace-nowrap shadow"
              >
                <span>#{selectedId}</span>
                {activeDragKind === "photo-zoom" && <span>{currentCrop.zoom.toFixed(2)}×</span>}
                {activeDragKind === "photo-rotate" && <span>{currentCrop.rotation.toFixed(1)}°</span>}
                {activeDragKind === "photo-pan" && (
                  <span>
                    {currentCrop.x.toFixed(2)}, {currentCrop.y.toFixed(2)}
                  </span>
                )}
              </div>

              {/* Top rotation stem + knob */}
              <div
                style={{
                  left: "50%",
                  top: -rotateOffset,
                  width: borderWidth,
                  height: rotateOffset,
                  transform: "translateX(-50%)",
                }}
                className="pointer-events-none absolute bg-amber-500"
              />
              <button
                type="button"
                onPointerDown={startPhotoRotate}
                style={{
                  left: "50%",
                  top: -rotateOffset - handleSize * 0.55,
                  width: handleSize * 1.15,
                  height: handleSize * 1.15,
                  borderWidth,
                  transform: "translateX(-50%)",
                }}
                className="absolute rounded-full bg-zinc-950 border-amber-400 cursor-grab active:cursor-grabbing shadow"
                title="Drag to rotate (hold Shift to snap 15°)"
              />

              {/* Four corner zoom handles */}
              {(
                [
                  { id: "nw", style: { left: -handleSize / 2, top: -handleSize / 2 }, cursor: "cursor-nwse-resize" },
                  { id: "ne", style: { right: -handleSize / 2, top: -handleSize / 2 }, cursor: "cursor-nesw-resize" },
                  { id: "sw", style: { left: -handleSize / 2, bottom: -handleSize / 2 }, cursor: "cursor-nesw-resize" },
                  { id: "se", style: { right: -handleSize / 2, bottom: -handleSize / 2 }, cursor: "cursor-nwse-resize" },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onPointerDown={startPhotoZoom}
                  style={{
                    ...h.style,
                    width: handleSize,
                    height: handleSize,
                    borderWidth,
                  }}
                  className={`absolute bg-white border-amber-500 shadow ${h.cursor}`}
                  title="Drag corner to zoom"
                />
              ))}
            </div>
          )}

          {splitWipe && selectedId && selectedRect && (
            <div
              style={{
                left: selectedRect.x,
                top: selectedRect.y,
                width: selectedRect.width,
                height: selectedRect.height,
              }}
              className="pointer-events-none absolute z-30 overflow-hidden"
            >
              {selectedSrc && (
                <img
                  src={selectedSrc}
                  alt="Before"
                  draggable={false}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    clipPath: `inset(0 ${100 - wipePct}% 0 0)`,
                  }}
                  className="pointer-events-none absolute inset-0"
                />
              )}
              <div
                style={{ left: `${wipePct}%`, width: borderWidth }}
                className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 bg-white shadow cursor-ew-resize"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                  dragRef.current = { kind: "split-wipe" };
                  setActiveDragKind("split-wipe");
                }}
              >
                <div
                  style={{ width: 20 * inv, height: 20 * inv, borderWidth }}
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500 border-white shadow"
                />
              </div>
              <span
                style={{ left: 6 * inv, top: 6 * inv, fontSize: 10 * inv, padding: `${2 * inv}px ${5 * inv}px` }}
                className="absolute rounded bg-black/75 text-white font-mono font-bold"
              >
                BEFORE {Math.round(wipePct)}%
              </span>
              <span
                style={{ right: 6 * inv, top: 6 * inv, fontSize: 10 * inv, padding: `${2 * inv}px ${5 * inv}px` }}
                className="absolute rounded bg-amber-500/90 text-zinc-950 font-mono font-bold"
              >
                AFTER
              </span>
            </div>
          )}

          {cropMode && selectedId && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: 12 * inv }}>
              <span
                style={{ fontSize: 11 * inv, padding: `${4 * inv}px ${10 * inv}px` }}
                className="rounded bg-amber-500 text-zinc-950 font-semibold shadow"
              >
                Transform mode: #{selectedId} — drag box to pan · corners to zoom · knob to rotate
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="h-9 px-3 border-t border-zinc-800 bg-zinc-900/90 flex items-center justify-between text-xs text-zinc-400">
        <div className="flex items-center gap-1.5">
          <button onClick={() => setZoom((z) => clamp(z * 0.85, 0.1, 4))} className="p-1 rounded hover:bg-zinc-800" title="Zoom out">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => clamp(z * 1.15, 0.1, 4))} className="p-1 rounded hover:bg-zinc-800" title="Zoom in">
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
