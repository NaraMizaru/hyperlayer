export function validatePhotoSource(src: string): void {
  const trimmed = src.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("//")) {
    throw new Error(
      `Remote photo URLs are not allowed in HyperLayer MVP ("${trimmed}"). Download the asset into assets/ for deterministic offline rendering.`
    );
  }
}

/** Deterministic float seed in [0, 1000) derived from an element id via FNV-1a. */
export function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100;
}
