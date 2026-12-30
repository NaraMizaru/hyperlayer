import type { GradeParams, PartialGradeParams } from "./schema";

export const NEUTRAL_GRADE: GradeParams = {
  preset: null,
  lut: null,
  lutIntensity: 1.0,
  exposure: 0,
  contrast: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  halation: 0,
  grain: 0,
  vignette: 0,
};

export const BUILTIN_PRESETS: Record<string, PartialGradeParams> = {
  "portra-400": {
    exposure: 0.1,
    contrast: 0.06,
    temperature: 0.12,
    tint: -0.02,
    highlights: -0.15,
    shadows: 0.18,
    saturation: 0.0,
    lift: [0.02, 0.012, 0.0],
    gamma: [1.01, 1.0, 0.97],
    gain: [1.03, 1.0, 0.95],
    halation: 0.18,
    grain: 0.28,
    vignette: 0.14,
  },
  "cinestill-800t": {
    exposure: 0.05,
    contrast: 0.12,
    temperature: -0.16,
    tint: 0.04,
    highlights: -0.1,
    shadows: 0.12,
    saturation: 0.08,
    lift: [0.0, 0.01, 0.03],
    gamma: [0.98, 1.0, 1.03],
    gain: [1.0, 1.0, 1.04],
    halation: 0.45,
    grain: 0.34,
    vignette: 0.22,
  },
  "ilford-hp5": {
    exposure: 0.05,
    contrast: 0.22,
    temperature: 0,
    tint: 0,
    highlights: -0.12,
    shadows: 0.15,
    saturation: -1.0,
    lift: [0.025, 0.025, 0.025],
    gamma: [1.0, 1.0, 1.0],
    gain: [1.0, 1.0, 1.0],
    halation: 0.06,
    grain: 0.38,
    vignette: 0.18,
  },
};

function mergeDefined(base: GradeParams, partial?: PartialGradeParams): GradeParams {
  if (!partial) return { ...base };
  const next: GradeParams = { ...base, lift: [...base.lift], gamma: [...base.gamma], gain: [...base.gain] };
  for (const [key, value] of Object.entries(partial)) {
    if (value !== undefined) {
      if (Array.isArray(value)) {
        (next as unknown as Record<string, unknown>)[key] = [...value];
      } else {
        (next as unknown as Record<string, unknown>)[key] = value;
      }
    }
  }
  return next;
}

export function resolveGrade(
  override?: PartialGradeParams,
  externalPresets?: Record<string, PartialGradeParams>
): GradeParams {
  const presetName = override?.preset ?? null;
  const preset = presetName
    ? externalPresets?.[presetName] ?? BUILTIN_PRESETS[presetName]
    : undefined;

  const withPreset = mergeDefined(NEUTRAL_GRADE, preset);
  const resolved = mergeDefined(withPreset, override);
  resolved.preset = presetName;
  return resolved;
}
