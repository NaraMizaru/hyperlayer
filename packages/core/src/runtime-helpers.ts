export function isRemotePhotoUrl(src: string): boolean {
  const trimmed = src.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith("//");
}

export function validatePhotoSource(src: string): void {
  const trimmed = src.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    throw new Error(
      `Unsupported photo URL scheme ("${trimmed}"). Use a local asset path or http(s) URL.`
    );
  }
}

/** Route remote HTTP(S) photo URLs through same-origin Hono proxy to avoid WebGL2 CORS taint. */
export function resolveEffectivePhotoUrl(src: string): string {
  const trimmed = src.trim();
  if (!isRemotePhotoUrl(trimmed)) return trimmed;
  const absolute = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  return `/__hyperlayer/proxy?url=${encodeURIComponent(absolute)}`;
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
