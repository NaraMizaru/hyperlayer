export const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;

void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
precision highp sampler3D;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_image;
uniform sampler3D u_lut;
uniform bool u_hasLut;
uniform float u_lutIntensity;
uniform float u_lutSize;
uniform bool u_before;

uniform vec2 u_cropScale;
uniform vec2 u_cropOffset;
uniform float u_rotation;
uniform vec2 u_resolution;

uniform float u_exposure;
uniform float u_contrast;
uniform float u_temperature;
uniform float u_tint;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_saturation;
uniform vec3 u_lift;
uniform vec3 u_gamma;
uniform vec3 u_gain;
uniform float u_halation;
uniform float u_grain;
uniform float u_vignette;
uniform float u_seed;

vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow(max(c, 0.0) + 0.055, vec3(2.4)) / pow(1.055, 2.4), step(vec3(0.04045), c));
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Deterministic hash for repeatable film grain (never Math.random).
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 computeSampleUv(vec2 uv) {
  vec2 centered = uv - 0.5;
  float aspect = u_resolution.x / max(1.0, u_resolution.y);
  centered.x *= aspect;
  float c = cos(-u_rotation);
  float s = sin(-u_rotation);
  vec2 rotated = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c);
  rotated.x /= aspect;
  vec2 frameUv = rotated + 0.5;
  return frameUv * u_cropScale + u_cropOffset;
}

vec3 applyHalation(vec2 baseUv, vec3 baseColor) {
  if (u_halation <= 0.001) return baseColor;
  vec2 texel = 4.0 / max(u_resolution, vec2(1.0));
  vec3 bloom = vec3(0.0);
  const int SAMPLES = 8;
  for (int i = 0; i < SAMPLES; i++) {
    float angle = float(i) * (6.2831853 / float(SAMPLES));
    vec2 dir = vec2(cos(angle), sin(angle));
    vec2 sUv = clamp(baseUv + dir * texel, 0.0, 1.0);
    vec3 sc = srgbToLinear(texture(u_image, sUv).rgb);
    float bright = smoothstep(0.65, 1.0, luma(sc));
    bloom += sc * bright;
  }
  bloom /= float(SAMPLES);
  // Warm red-amber halation tint characteristic of film stock.
  vec3 tint = vec3(1.0, 0.42, 0.22);
  return baseColor + bloom * tint * u_halation * 0.65;
}

void main() {
  vec2 uv = computeSampleUv(v_uv);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  vec4 raw = texture(u_image, uv);
  if (u_before) {
    fragColor = raw;
    return;
  }

  vec3 color = srgbToLinear(raw.rgb);

  // 1. Exposure (EV stops)
  color *= pow(2.0, u_exposure);

  // 2. White balance (temperature & tint)
  color.r *= 1.0 + u_temperature * 0.22;
  color.b *= 1.0 - u_temperature * 0.22;
  color.g *= 1.0 + u_tint * 0.16;

  // 3. Lift / Gamma / Gain (3-way color balance)
  color = color + u_lift * (1.0 - clamp(color, 0.0, 1.0));
  color = pow(max(color, 0.0), 1.0 / max(u_gamma, vec3(0.05)));
  color = color * u_gain;

  // 4. Highlights & Shadows recovery
  float lum = luma(color);
  float shadowMask = 1.0 - smoothstep(0.0, 0.55, lum);
  float highlightMask = smoothstep(0.45, 1.0, lum);
  color += u_shadows * shadowMask * 0.25;
  color += u_highlights * highlightMask * 0.25;

  // 5. Contrast around mid-grey pivot
  float pivot = 0.18;
  float cFactor = 1.0 + u_contrast * 0.85;
  color = (color - pivot) * cFactor + pivot;
  color = max(color, 0.0);

  // 6. Saturation
  float postLum = luma(color);
  color = mix(vec3(postLum), color, max(0.0, 1.0 + u_saturation));

  // 7. Halation
  color = applyHalation(uv, color);

  // 8. Convert to sRGB for LUT sampling & final output
  vec3 srgb = clamp(linearToSrgb(color), 0.0, 1.0);

  if (u_hasLut && u_lutIntensity > 0.001) {
    float scale = (u_lutSize - 1.0) / max(u_lutSize, 1.0);
    float offset = 0.5 / max(u_lutSize, 1.0);
    vec3 lutCoord = srgb * scale + offset;
    vec3 graded = texture(u_lut, lutCoord).rgb;
    srgb = mix(srgb, graded, u_lutIntensity);
  }

  // 9. Vignette
  if (u_vignette > 0.001) {
    vec2 distVec = (v_uv - 0.5) * 1.45;
    float vig = 1.0 - smoothstep(0.45, 1.25, length(distVec));
    srgb *= mix(1.0 - u_vignette * 0.72, 1.0, vig);
  }

  // 10. Deterministic organic film grain
  if (u_grain > 0.001) {
    vec2 px = floor(v_uv * u_resolution) + vec2(u_seed * 13.7, u_seed * 7.3);
    float n = hash21(px) - 0.5;
    float grainMask = 1.0 - 0.45 * abs(luma(srgb) - 0.5) * 2.0;
    srgb = clamp(srgb + n * u_grain * 0.14 * grainMask, 0.0, 1.0);
  }

  fragColor = vec4(srgb, raw.a);
}
`;
