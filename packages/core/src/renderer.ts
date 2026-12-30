import type { CropParams, GradeParams } from "./schema";
import type { CubeLut } from "./cube-lut";
import { computeCropUvTransform } from "./crop";
import { VERTEX_SHADER_SRC, FRAGMENT_SHADER_SRC } from "./shader";
import { hashSeed } from "./runtime-helpers";

export interface RenderFrameOptions {
  id: string;
  crop: CropParams;
  grade: GradeParams;
  lut: CubeLut | null;
  before: boolean;
  width: number;
  height: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to create WebGL2 shader");
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "unknown shader error";
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile error: ${log}`);
  }
  return shader;
}

export class SharedGradeRenderer {
  private static instance: SharedGradeRenderer | null = null;
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private imageTextures = new WeakMap<object, WebGLTexture>();
  private lutTextures = new WeakMap<CubeLut, WebGLTexture>();
  private fallbackLut: WebGLTexture;

  private constructor() {
    this.canvas = document.createElement("canvas");
    const gl = this.canvas.getContext("webgl2", {
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
      antialias: true,
    });
    if (!gl) {
      throw new Error("WebGL2 is required for HyperLayer color grading");
    }
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const program = gl.createProgram();
    if (!program) throw new Error("Failed to create WebGL2 program");
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`WebGL2 link error: ${gl.getProgramInfoLog(program) ?? "unknown"}`);
    }
    this.program = program;

    const vao = gl.createVertexArray();
    if (!vao) throw new Error("Failed to create VAO");
    this.vao = vao;
    gl.bindVertexArray(vao);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const names = [
      "u_image", "u_lut", "u_hasLut", "u_lutIntensity", "u_lutSize", "u_before",
      "u_cropScale", "u_cropOffset", "u_rotation", "u_resolution",
      "u_exposure", "u_contrast", "u_temperature", "u_tint", "u_highlights",
      "u_shadows", "u_saturation", "u_lift", "u_gamma", "u_gain",
      "u_halation", "u_grain", "u_vignette", "u_seed",
    ];
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    // 1x1x1 fallback 3D texture so sampler3D is always bound cleanly.
    const fallback = gl.createTexture();
    if (!fallback) throw new Error("Failed to create fallback 3D texture");
    gl.bindTexture(gl.TEXTURE_3D, fallback);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.fallbackLut = fallback;
  }

  static getInstance(): SharedGradeRenderer {
    if (!SharedGradeRenderer.instance) {
      SharedGradeRenderer.instance = new SharedGradeRenderer();
    }
    return SharedGradeRenderer.instance;
  }

  private getImageTexture(source: ImageBitmap | HTMLImageElement): WebGLTexture {
    const existing = this.imageTextures.get(source);
    if (existing) return existing;
    const { gl } = this;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Failed to create image texture");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.imageTextures.set(source, tex);
    return tex;
  }

  private getLutTexture(lut: CubeLut): WebGLTexture {
    const existing = this.lutTextures.get(lut);
    if (existing) return existing;
    const { gl } = this;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Failed to create 3D LUT texture");
    gl.bindTexture(gl.TEXTURE_3D, tex);
    // Pack Float32 [0..1] into RGBA8 for broad software WebGL2 (SwiftShader) compatibility.
    const bytes = new Uint8Array(lut.data.length);
    for (let i = 0; i < lut.data.length; i++) {
      bytes[i] = Math.max(0, Math.min(255, Math.round(lut.data[i] * 255)));
    }
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    this.lutTextures.set(lut, tex);
    return tex;
  }

  renderToCanvas(
    targetCanvas: HTMLCanvasElement,
    source: ImageBitmap | HTMLImageElement,
    options: RenderFrameOptions
  ): void {
    const w = Math.max(1, Math.round(options.width));
    const h = Math.max(1, Math.round(options.height));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }

    const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    const uv = computeCropUvTransform(srcW, srcH, w, h, options.crop);

    const { gl, uniforms } = this;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.getImageTexture(source));
    gl.uniform1i(uniforms.u_image, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, options.lut ? this.getLutTexture(options.lut) : this.fallbackLut);
    gl.uniform1i(uniforms.u_lut, 1);
    gl.uniform1i(uniforms.u_hasLut, options.lut ? 1 : 0);
    gl.uniform1f(uniforms.u_lutIntensity, options.grade.lutIntensity);
    gl.uniform1f(uniforms.u_lutSize, options.lut ? options.lut.size : 1);
    gl.uniform1i(uniforms.u_before, options.before ? 1 : 0);

    gl.uniform2f(uniforms.u_cropScale, uv.scaleX, uv.scaleY);
    gl.uniform2f(uniforms.u_cropOffset, uv.offsetX, uv.offsetY);
    gl.uniform1f(uniforms.u_rotation, uv.rotationRad);
    gl.uniform2f(uniforms.u_resolution, w, h);

    const g = options.grade;
    gl.uniform1f(uniforms.u_exposure, g.exposure);
    gl.uniform1f(uniforms.u_contrast, g.contrast);
    gl.uniform1f(uniforms.u_temperature, g.temperature);
    gl.uniform1f(uniforms.u_tint, g.tint);
    gl.uniform1f(uniforms.u_highlights, g.highlights);
    gl.uniform1f(uniforms.u_shadows, g.shadows);
    gl.uniform1f(uniforms.u_saturation, g.saturation);
    gl.uniform3f(uniforms.u_lift, g.lift[0], g.lift[1], g.lift[2]);
    gl.uniform3f(uniforms.u_gamma, g.gamma[0], g.gamma[1], g.gamma[2]);
    gl.uniform3f(uniforms.u_gain, g.gain[0], g.gain[1], g.gain[2]);
    gl.uniform1f(uniforms.u_halation, g.halation);
    gl.uniform1f(uniforms.u_grain, g.grain);
    gl.uniform1f(uniforms.u_vignette, g.vignette);
    gl.uniform1f(uniforms.u_seed, hashSeed(options.id));

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const ctx = targetCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(this.canvas, 0, 0, w, h);
    }
  }

  dispose(): void {
    this.gl.deleteTexture(this.fallbackLut);
    this.gl.deleteProgram(this.program);
    this.gl.deleteVertexArray(this.vao);
    SharedGradeRenderer.instance = null;
  }
}
