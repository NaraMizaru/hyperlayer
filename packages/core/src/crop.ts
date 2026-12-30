import type { CropParams } from "./schema";

export interface CropUvTransform {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  rotationRad: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeCropUvTransform(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  crop: CropParams
): CropUvTransform {
  const srcAspect = srcWidth / Math.max(1, srcHeight);
  const dstAspect = dstWidth / Math.max(1, dstHeight);
  const zoom = Math.max(1, crop.zoom);

  let baseScaleX = 1;
  let baseScaleY = 1;
  if (srcAspect > dstAspect) {
    baseScaleX = dstAspect / srcAspect;
  } else {
    baseScaleY = srcAspect / dstAspect;
  }

  const scaleX = baseScaleX / zoom;
  const scaleY = baseScaleY / zoom;

  const overflowX = 1 - scaleX;
  const overflowY = 1 - scaleY;

  const nx = clamp(crop.x, -1, 1);
  const ny = clamp(crop.y, -1, 1);

  const offsetX = overflowX * (0.5 + 0.5 * nx);
  const offsetY = overflowY * (0.5 + 0.5 * ny);
  const rotationRad = (crop.rotation * Math.PI) / 180;

  return { scaleX, scaleY, offsetX, offsetY, rotationRad };
}
