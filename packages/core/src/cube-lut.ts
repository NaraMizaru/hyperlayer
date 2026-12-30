export interface CubeLut {
  title?: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  /** RGBA-packed Float32Array of length size^3 * 4 (alpha always 1.0). */
  data: Float32Array;
}

function parseTriplet(parts: string[], label: string): [number, number, number] {
  if (parts.length !== 3) {
    throw new Error(`Invalid ${label}: expected 3 numeric values, got ${parts.length}`);
  }
  const vals = parts.map((p) => Number(p));
  if (vals.some((v) => !Number.isFinite(v))) {
    throw new Error(`Invalid ${label}: non-numeric value in "${parts.join(" ")}"`);
  }
  return [vals[0], vals[1], vals[2]];
}

export function parseCubeLut(text: string): CubeLut {
  const lines = text.split(/\r?\n/);
  let title: string | undefined;
  let size: number | null = null;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const rgbRows: [number, number, number][] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (line.startsWith("TITLE")) {
      const rest = line.slice(5).trim();
      title = rest.replace(/^"(.*)"$/, "$1");
      continue;
    }

    const parts = line.split(/\s+/);
    const keyword = parts[0];

    if (keyword === "LUT_1D_SIZE") {
      throw new Error("Unsupported 1D LUT: only 3D .cube LUTs (LUT_3D_SIZE) are supported");
    }
    if (keyword === "LUT_3D_SIZE") {
      const parsed = Number(parts[1]);
      if (!Number.isInteger(parsed) || parsed < 2 || parsed > 256) {
        throw new Error(`Invalid LUT_3D_SIZE: "${parts[1]}"`);
      }
      size = parsed;
      continue;
    }
    if (keyword === "DOMAIN_MIN") {
      domainMin = parseTriplet(parts.slice(1), "DOMAIN_MIN");
      continue;
    }
    if (keyword === "DOMAIN_MAX") {
      domainMax = parseTriplet(parts.slice(1), "DOMAIN_MAX");
      continue;
    }

    rgbRows.push(parseTriplet(parts, "LUT entry"));
  }

  if (size === null) {
    throw new Error("Missing LUT_3D_SIZE header in .cube file");
  }

  const expected = size * size * size;
  if (rgbRows.length !== expected) {
    throw new Error(`Invalid .cube LUT: expected ${expected} RGB entries for size ${size}, got ${rgbRows.length}`);
  }

  const data = new Float32Array(expected * 4);
  for (let i = 0; i < expected; i++) {
    const [r, g, b] = rgbRows[i];
    const base = i * 4;
    data[base] = r;
    data[base + 1] = g;
    data[base + 2] = b;
    data[base + 3] = 1.0;
  }

  return { title, size, domainMin, domainMax, data };
}
