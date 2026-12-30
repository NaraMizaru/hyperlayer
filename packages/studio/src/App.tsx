import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Film, Redo2, Undo2 } from "lucide-react";
import { resolveEffectivePhotoUrl, resolveGrade, type CropParams, type PartialGradeParams, type ProjectConfig } from "@hyperlayer/core";
import { connectLiveReload, fetchProject, savePreset, saveProject } from "./api";
import { createHistory, pushHistory, redoHistory, undoHistory, type HistoryState } from "./history";
import { CanvasViewport } from "./components/CanvasViewport";
import { ExportModal } from "./components/ExportModal";
import { GradeInspector } from "./components/GradeInspector";
import { LayerSidebar } from "./components/LayerSidebar";

const DEFAULT_CROP: CropParams = { x: 0, y: 0, zoom: 1, rotation: 0 };

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [history, setHistory] = useState<HistoryState<ProjectConfig | null>>(() => createHistory(null));
  const config = history.present;
  const [histogramRev, setHistogramRev] = useState(0);
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [luts, setLuts] = useState<string[]>([]);
  const [presets, setPresets] = useState<Record<string, PartialGradeParams>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cropMode, setCropMode] = useState(false);
  const [before, setBefore] = useState(false);
  const [splitWipe, setSplitWipe] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [exportOpen, setExportOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    try {
      const payload = await fetchProject();
      setHistory(createHistory(payload.config));
      setPhotoIds(payload.photoIds);
      setLuts(payload.luts);
      setPresets(payload.presets);
      setSelectedId((prev) => (prev && payload.photoIds.includes(prev) ? prev : payload.photoIds[0] ?? null));
      setHistogramRev((r) => r + 1);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    load();
    const unsub = connectLiveReload(() => {
      load();
      setReloadKey((k) => k + 1);
    });
    return unsub;
  }, []);

  const syncIframeAllPhotos = (nextConfig: ProjectConfig) => {
    const fn = iframeRef.current?.contentWindow?.__HYPERLAYER_UPDATE_PHOTO__;
    if (!fn) return;
    for (const [id, override] of Object.entries(nextConfig.photos)) {
      fn(id, override);
    }
  };

  const handleUndo = () => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const next = undoHistory(h);
      if (next.present) {
        syncIframeAllPhotos(next.present);
        scheduleSave(next.present);
        setHistogramRev((r) => r + 1);
      }
      return next;
    });
  };

  const handleRedo = () => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = redoHistory(h);
      if (next.present) {
        syncIframeAllPhotos(next.present);
        scheduleSave(next.present);
        setHistogramRev((r) => r + 1);
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setBefore(true);
        iframeRef.current?.contentWindow?.__HYPERLAYER_SET_BEFORE__?.(true);
        setHistogramRev((r) => r + 1);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) {
        setBefore(false);
        iframeRef.current?.contentWindow?.__HYPERLAYER_SET_BEFORE__?.(false);
        setHistogramRev((r) => r + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    const rawSelectedSrc =
    selectedOverride?.src ??
    (selectedId ? iframeRef.current?.contentDocument?.getElementById(selectedId)?.getAttribute("src") ?? undefined : undefined);
  const resolvedSelectedSrc = rawSelectedSrc
    ? /^https?:\/\//i.test(rawSelectedSrc) || rawSelectedSrc.startsWith("//")
      ? resolveEffectivePhotoUrl(rawSelectedSrc)
      : `/composition/${rawSelectedSrc.replace(/^\.?\//, "")}`
    : undefined;

  return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const scheduleSave = (nextConfig: ProjectConfig) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setSaveState("saving");
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        await saveProject(nextConfig);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 250);
  };

  const selectedOverride = selectedId && config ? config.photos[selectedId] : undefined;
  const activeGrade = useMemo(
    () => resolveGrade(selectedOverride?.grade, presets),
    [selectedOverride?.grade, presets]
  );
  const activeCrop: CropParams = {
    x: selectedOverride?.crop?.x ?? DEFAULT_CROP.x,
    y: selectedOverride?.crop?.y ?? DEFAULT_CROP.y,
    zoom: selectedOverride?.crop?.zoom ?? DEFAULT_CROP.zoom,
    rotation: selectedOverride?.crop?.rotation ?? DEFAULT_CROP.rotation,
  };

  const updatePhoto = (patch: { crop?: Partial<CropParams>; grade?: PartialGradeParams }) => {
    if (!config || !selectedId) return;
    const prev = config.photos[selectedId] ?? {};
    const mergedPhoto = {
      ...prev,
      crop: patch.crop ? { ...(prev.crop ?? {}), ...patch.crop } : prev.crop,
      grade: patch.grade ? { ...(prev.grade ?? {}), ...patch.grade } : prev.grade,
    };
    const nextConfig: ProjectConfig = {
      ...config,
      photos: { ...config.photos, [selectedId]: mergedPhoto },
    };
    setHistory((h) => pushHistory(h, nextConfig, 50));
    iframeRef.current?.contentWindow?.__HYPERLAYER_UPDATE_PHOTO__?.(selectedId, mergedPhoto);
    setHistogramRev((r) => r + 1);
    scheduleSave(nextConfig);
  };

  const resetToPreset = () => {
    if (!config || !selectedId) return;
    const preset = config.photos[selectedId]?.grade?.preset ?? null;
    const prev = config.photos[selectedId] ?? {};
    const nextPhoto = { ...prev, grade: preset ? { preset } : {} };
    const nextConfig: ProjectConfig = {
      ...config,
      photos: { ...config.photos, [selectedId]: nextPhoto },
    };
    setHistory((h) => pushHistory(h, nextConfig, 50));
    iframeRef.current?.contentWindow?.__HYPERLAYER_UPDATE_PHOTO__?.(selectedId, nextPhoto);
    setHistogramRev((r) => r + 1);
    scheduleSave(nextConfig);
  };

  const toggleBefore = () => {
    setBefore((prev) => {
      const next = !prev;
      iframeRef.current?.contentWindow?.__HYPERLAYER_SET_BEFORE__?.(next);
      return next;
    });
  };

  const handleSavePreset = async (name: string) => {
    if (!config || !selectedId) return;
    const res = await savePreset(name, activeGrade);
    setPresets(res.presets);
    updatePhoto({ grade: { preset: res.name } });
  };

  if (loadError) {
    return (
      <div className="h-screen flex items-center justify-center bg-zinc-950 text-red-400 text-sm font-mono p-6">
        Failed to connect to HyperLayer Studio server: {loadError}
      </div>
    );
  }

  if (!config) {
    return (
      <div className="h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Loading HyperLayer Studio…
      </div>
    );
  }

  const rawSelectedSrc =
    selectedOverride?.src ??
    (selectedId ? iframeRef.current?.contentDocument?.getElementById(selectedId)?.getAttribute("src") ?? undefined : undefined);
  const resolvedSelectedSrc = rawSelectedSrc
    ? /^https?:\/\//i.test(rawSelectedSrc) || rawSelectedSrc.startsWith("//")
      ? resolveEffectivePhotoUrl(rawSelectedSrc)
      : `/composition/${rawSelectedSrc.replace(/^\.?\//, "")}`
    : undefined;

  return (
    <div className="h-screen flex flex-col bg-zinc-950 text-zinc-100">
      <header className="h-11 shrink-0 px-3.5 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded bg-amber-500 flex items-center justify-center text-zinc-950">
            <Film className="w-3.5 h-3.5" />
          </div>
          <span className="text-sm font-semibold tracking-tight">HyperLayer</span>
          <span className="text-zinc-600">/</span>
          <span className="text-xs font-mono text-zinc-300">{config.name}</span>
          {saveState !== "idle" && (
            <span
              className={`ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded ${
                saveState === "saving"
                  ? "bg-amber-500/15 text-amber-300"
                  : saveState === "saved"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-red-500/15 text-red-300"
              }`}
            >
              {saveState === "saving" ? "saving…" : saveState === "saved" ? "saved" : "save error"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleUndo}
            disabled={history.past.length === 0}
            className="p-1.5 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-35"
            title="Undo (Cmd/Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRedo}
            disabled={history.future.length === 0}
            className="p-1.5 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-35"
            title="Redo (Cmd/Ctrl+Shift+Z)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setExportOpen(true)}
            className="ml-1 flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <LayerSidebar photoIds={photoIds} selectedId={selectedId} onSelect={setSelectedId} />
        <CanvasViewport
          width={config.canvas.width}
          height={config.canvas.height}
          slices={config.output.slices}
          reloadKey={reloadKey}
          selectedId={selectedId}
          selectedSrc={resolvedSelectedSrc}
          cropMode={cropMode}
          splitWipe={splitWipe}
          onToggleCropMode={() => setCropMode((c) => !c)}
          onSelectPhoto={setSelectedId}
          onCropChange={(crop) => updatePhoto({ crop })}
          currentCrop={activeCrop}
          iframeRef={iframeRef}
        />
        <GradeInspector
          selectedId={selectedId}
          iframeRef={iframeRef}
          histogramRev={histogramRev}
          grade={activeGrade}
          crop={activeCrop}
          presetNames={Object.keys(presets)}
          luts={luts}
          before={before}
          splitWipe={splitWipe}
          onToggleBefore={toggleBefore}
          onToggleSplitWipe={() => setSplitWipe((s) => !s)}
          onGradeChange={(grade) => updatePhoto({ grade })}
          onCropChange={(crop) => updatePhoto({ crop })}
          onResetToPreset={resetToPreset}
          onSavePreset={handleSavePreset}
        />
      </div>

      {exportOpen && (
        <ExportModal
          defaultFormat={config.output.format}
          defaultScale={config.canvas.scale}
          defaultQuality={config.output.quality}
          defaultPath={config.output.path}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
