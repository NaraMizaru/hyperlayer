import { useState } from "react";
import { BookmarkPlus, Eye, RotateCcw, SlidersHorizontal, SplitSquareHorizontal } from "lucide-react";
import type { CropParams, GradeParams, PartialGradeParams } from "@hyperlayer/core";
import { Histogram } from "./Histogram";

interface GradeInspectorProps {
  selectedId: string | null;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  histogramRev: number;
  grade: GradeParams;
  crop: CropParams;
  presetNames: string[];
  luts: string[];
  before: boolean;
  splitWipe: boolean;
  onToggleBefore: () => void;
  onToggleSplitWipe: () => void;
  onGradeChange: (patch: PartialGradeParams) => void;
  onCropChange: (patch: Partial<CropParams>) => void;
  onResetToPreset: () => void;
  onSavePreset: (name: string) => Promise<void>;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

function SliderRow({ label, value, min, max, step = 0.01, onChange }: SliderRowProps) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono text-zinc-300">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
      />
    </label>
  );
}

export function GradeInspector({
  selectedId,
  iframeRef,
  histogramRev,
  grade,
  crop,
  presetNames,
  luts,
  before,
  splitWipe,
  onToggleBefore,
  onToggleSplitWipe,
  onGradeChange,
  onCropChange,
  onResetToPreset,
  onSavePreset,
}: GradeInspectorProps) {
  const [savingOpen, setSavingOpen] = useState(false);
  const [presetDraft, setPresetDraft] = useState("");
  const [presetStatus, setPresetStatus] = useState<string | null>(null);

  const handleSavePresetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = presetDraft.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
    if (!clean) return;
    try {
      await onSavePreset(clean);
      setPresetStatus(`Saved "${clean}"`);
      setPresetDraft("");
      setSavingOpen(false);
      window.setTimeout(() => setPresetStatus(null), 2000);
    } catch (err) {
      setPresetStatus(err instanceof Error ? err.message : "Failed");
    }
  };

  return (
    <aside className="w-76 shrink-0 border-l border-zinc-800 bg-zinc-900/70 flex flex-col">
      <div className="px-3.5 py-2.5 border-b border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Grade</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleSplitWipe}
            disabled={!selectedId}
            className={`p-1 rounded transition-colors disabled:opacity-40 ${
              splitWipe ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
            title="Toggle Split-Wipe Before/After"
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleBefore}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              before ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
            title="Toggle before/after (hold Space)"
          >
            <Eye className="w-3 h-3" />
            <span>{before ? "Before" : "After"}</span>
          </button>
          <button
            onClick={onResetToPreset}
            disabled={!selectedId}
            className="p-1 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-40"
            title="Reset to preset"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!selectedId ? (
        <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-zinc-500">
          Select an &lt;hl-photo&gt; layer on the canvas or in the sidebar to inspect and grade it.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded px-2.5 py-1.5 truncate">
            #{selectedId}
          </div>

          <Histogram iframeRef={iframeRef} selectedId={selectedId} revision={histogramRev} />

          <section className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400">Preset</span>
                <button
                  type="button"
                  onClick={() => setSavingOpen((o) => !o)}
                  className="flex items-center gap-1 text-[10px] text-amber-400 hover:text-amber-300"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Save as Preset</span>
                </button>
              </div>
              <select
                value={grade.preset ?? ""}
                onChange={(e) => onGradeChange({ preset: e.target.value || null })}
                className="w-full rounded bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">None (neutral)</option>
                {presetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              {savingOpen && (
                <form onSubmit={handleSavePresetSubmit} className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    placeholder="my-warm-film"
                    value={presetDraft}
                    onChange={(e) => setPresetDraft(e.target.value)}
                    className="flex-1 min-w-0 rounded bg-zinc-800 border border-zinc-700 px-2 py-1 text-[11px] text-zinc-100 font-mono"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded bg-amber-500 text-zinc-950 text-[11px] font-semibold hover:bg-amber-400"
                  >
                    Save
                  </button>
                </form>
              )}
              {presetStatus && (
                <div className="text-[10px] font-mono text-emerald-400">{presetStatus}</div>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">3D .cube LUT</span>
              <select
                value={grade.lut ?? ""}
                onChange={(e) => onGradeChange({ lut: e.target.value || null })}
                className="w-full rounded bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">No LUT</option>
                {luts.map((lut) => (
                  <option key={lut} value={lut}>
                    {lut}
                  </option>
                ))}
              </select>
            </label>

            {grade.lut && (
              <SliderRow
                label="LUT Intensity"
                value={grade.lutIntensity}
                min={0}
                max={1}
                onChange={(lutIntensity) => onGradeChange({ lutIntensity })}
              />
            )}
          </section>

          <hr className="border-zinc-800" />

          <section className="space-y-2.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Light & Color</h3>
            <SliderRow label="Exposure (EV)" value={grade.exposure} min={-3} max={3} onChange={(exposure) => onGradeChange({ exposure })} />
            <SliderRow label="Contrast" value={grade.contrast} min={-1} max={1} onChange={(contrast) => onGradeChange({ contrast })} />
            <SliderRow label="Temperature" value={grade.temperature} min={-1} max={1} onChange={(temperature) => onGradeChange({ temperature })} />
            <SliderRow label="Tint" value={grade.tint} min={-1} max={1} onChange={(tint) => onGradeChange({ tint })} />
            <SliderRow label="Highlights" value={grade.highlights} min={-1} max={1} onChange={(highlights) => onGradeChange({ highlights })} />
            <SliderRow label="Shadows" value={grade.shadows} min={-1} max={1} onChange={(shadows) => onGradeChange({ shadows })} />
            <SliderRow label="Saturation" value={grade.saturation} min={-1} max={1} onChange={(saturation) => onGradeChange({ saturation })} />
          </section>

          <hr className="border-zinc-800" />

          <section className="space-y-2.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Film Character</h3>
            <SliderRow label="Halation" value={grade.halation} min={0} max={1} onChange={(halation) => onGradeChange({ halation })} />
            <SliderRow label="Film Grain" value={grade.grain} min={0} max={1} onChange={(grain) => onGradeChange({ grain })} />
            <SliderRow label="Vignette" value={grade.vignette} min={0} max={1} onChange={(vignette) => onGradeChange({ vignette })} />
          </section>

          <hr className="border-zinc-800" />

          <section className="space-y-2.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Framing & Crop</h3>
            <SliderRow label="Zoom" value={crop.zoom} min={1} max={4} onChange={(zoom) => onCropChange({ zoom })} />
            <SliderRow label="Pan X" value={crop.x} min={-1} max={1} onChange={(x) => onCropChange({ x })} />
            <SliderRow label="Pan Y" value={crop.y} min={-1} max={1} onChange={(y) => onCropChange({ y })} />
            <SliderRow label="Rotation (°)" value={crop.rotation} min={-180} max={180} step={0.5} onChange={(rotation) => onCropChange({ rotation })} />
          </section>
        </div>
      )}
    </aside>
  );
}
