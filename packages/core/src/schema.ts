import { z } from "zod";

export const Vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const CropSchema = z.object({
  x: z.number().min(-1).max(1).default(0),
  y: z.number().min(-1).max(1).default(0),
  zoom: z.number().min(1).default(1),
  rotation: z.number().finite().default(0),
});

export const GradeSchema = z.object({
  preset: z.string().nullable().optional(),
  lut: z.string().nullable().optional(),
  lutIntensity: z.number().min(0).max(1).optional(),
  exposure: z.number().min(-5).max(5).optional(),
  contrast: z.number().min(-1).max(1).optional(),
  temperature: z.number().min(-1).max(1).optional(),
  tint: z.number().min(-1).max(1).optional(),
  highlights: z.number().min(-1).max(1).optional(),
  shadows: z.number().min(-1).max(1).optional(),
  saturation: z.number().min(-1).max(1).optional(),
  lift: Vec3Schema.optional(),
  gamma: Vec3Schema.optional(),
  gain: Vec3Schema.optional(),
  halation: z.number().min(0).max(1).optional(),
  grain: z.number().min(0).max(1).optional(),
  vignette: z.number().min(0).max(1).optional(),
});

export const PhotoOverrideSchema = z.object({
  src: z.string().min(1).optional(),
  crop: CropSchema.partial().optional(),
  grade: GradeSchema.optional(),
});

export const CanvasSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  scale: z.number().positive().default(2),
  background: z.string().default("#ffffff"),
});

export const SlicesSchema = z.object({
  count: z.number().int().min(1).max(40),
  direction: z.enum(["horizontal", "vertical"]).default("horizontal"),
});

export const OutputSchema = z.object({
  format: z.enum(["png", "jpg", "webp"]).default("png"),
  quality: z.number().int().min(1).max(100).default(95),
  path: z.string().default("out/render.png"),
  slices: SlicesSchema.optional(),
});

export const ProjectConfigSchema = z.object({
  $schema: z.string().optional(),
  name: z.string().min(1),
  canvas: CanvasSchema,
  output: OutputSchema.default({}),
  skills: z.array(z.string()).default([]),
  photos: z.record(z.string(), PhotoOverrideSchema).default({}),
});

export type Vec3 = z.infer<typeof Vec3Schema>;
export type CropParams = z.infer<typeof CropSchema>;
export type SlicesConfig = z.infer<typeof SlicesSchema>;
export type PartialGradeParams = z.infer<typeof GradeSchema>;
export type PhotoOverride = z.infer<typeof PhotoOverrideSchema>;
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

export interface GradeParams {
  preset: string | null;
  lut: string | null;
  lutIntensity: number;
  exposure: number;
  contrast: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
  saturation: number;
  lift: Vec3;
  gamma: Vec3;
  gain: Vec3;
  halation: number;
  grain: number;
  vignette: number;
}

export function parseProjectConfig(raw: unknown): ProjectConfig {
  return ProjectConfigSchema.parse(raw);
}
