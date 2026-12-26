import {
  ColorRangeModeMeta,
  FitMode,
  SourceItem,
  SourceKind,
} from '../scene/models';
import { FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE } from './shaders';

interface CachedTexture {
  texture: WebGLTexture;
  width: number;
  height: number;
  signature: string;
}

interface TextCacheEntry {
  canvas: HTMLCanvasElement;
  signature: string;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function computeQuadTransform(
  srcW: number,
  srcH: number,
  canvasW: number,
  canvasH: number,
  source: SourceItem
): { scaleX: number; scaleY: number; transX: number; transY: number } {
  const t = source.transform;
  const cropW = Math.max(0.1, 1 - t.cropLeft - t.cropRight);
  const cropH = Math.max(0.1, 1 - t.cropTop - t.cropBottom);
  const effW = Math.max(1, srcW * cropW);
  const effH = Math.max(1, srcH * cropH);
  const srcAspect = effW / effH;
  const dstAspect = canvasW / Math.max(1, canvasH);

  let baseScaleX = 1;
  let baseScaleY = 1;

  if (source.kind === SourceKind.TEXT_LABEL || source.kind === SourceKind.IMAGE_OVERLAY) {
    // Overlays draw at natural proportional size relative to 1280x720 stage
    const relW = effW / Math.max(1, canvasW);
    const relH = effH / Math.max(1, canvasH);
    const clampFactor = source.kind === SourceKind.IMAGE_OVERLAY
      ? Math.min(1, 0.45 / Math.max(relW, relH, 0.001))
      : 1;
    baseScaleX = relW * clampFactor;
    baseScaleY = relH * clampFactor;
  } else if (t.fitMode === FitMode.FILL) {
    if (srcAspect > dstAspect) {
      baseScaleX = srcAspect / dstAspect;
      baseScaleY = 1;
    } else {
      baseScaleX = 1;
      baseScaleY = dstAspect / srcAspect;
    }
  } else {
    // FIT or CROP: fit cropped region cleanly inside viewport
    if (srcAspect > dstAspect) {
      baseScaleX = 1;
      baseScaleY = dstAspect / srcAspect;
    } else {
      baseScaleX = srcAspect / dstAspect;
      baseScaleY = 1;
    }
  }

  return {
    scaleX: baseScaleX * t.scale,
    scaleY: baseScaleY * t.scale,
    transX: t.posX,
    transY: -t.posY, // NDC Y is upward
  };
}

function renderTextToCanvas(source: SourceItem, targetH: number): HTMLCanvasElement {
  const tp = source.textProps;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const fontSizePx = Math.max(14, Math.round((tp.fontSize / 720) * targetH));
  const weight = tp.bold ? '800' : '500';
  const font = `${weight} ${fontSizePx}px "Plus Jakarta Sans", sans-serif`;
  ctx.font = font;

  const lines = (tp.text || ' ').split('\n');
  const padX = Math.round(fontSizePx * 0.65);
  const padY = Math.round(fontSizePx * 0.4);
  const lineH = Math.round(fontSizePx * 1.25);

  let maxW = 0;
  for (const line of lines) {
    maxW = Math.max(maxW, ctx.measureText(line).width);
  }

  canvas.width = Math.max(4, Math.ceil(maxW + padX * 2));
  canvas.height = Math.max(4, Math.ceil(lines.length * lineH + padY * 2));

  // Background pill
  if (tp.bgOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = tp.bgOpacity;
    ctx.fillStyle = tp.bgColor || '#0F111A';
    const r = Math.min(18, canvas.height / 4);
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, r);
    ctx.fill();
    ctx.restore();
  }

  // Crisp text
  ctx.font = font;
  ctx.fillStyle = tp.color || '#FFFFFF';
  ctx.textBaseline = 'middle';
  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, padY + lineH * idx + lineH / 2);
  });

  return canvas;
}

/**
 * Low-overhead WebGL (OpenGL ES 2.0 equivalent) compositor.
 * Preserves drawing buffer only when requested for snapshots, reuses GPU textures per source ID.
 */
export class GlCompositor {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private vbo: WebGLBuffer | null = null;
  private textures = new Map<string, CachedTexture>();
  private images = new Map<string, { img: HTMLImageElement; loaded: boolean; url: string }>();
  private textCanvases = new Map<string, TextCacheEntry>();
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private attribs: { pos: number; uv: number } = { pos: -1, uv: -1 };

  public readonly backendName: 'WebGL ES 2.0' | 'Canvas 2D Fallback';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      desynchronized: true,
      preserveDrawingBuffer: true, // Needed for instant Snapshot PNG export
      powerPreference: 'low-power',
    });

    if (gl && this.initGl(gl)) {
      this.gl = gl;
      this.backendName = 'WebGL ES 2.0';
    } else {
      this.ctx2d = canvas.getContext('2d');
      this.backendName = 'Canvas 2D Fallback';
    }
  }

  private initGl(gl: WebGLRenderingContext): boolean {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
    if (!vs || !fs) return false;

    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;
    gl.useProgram(prog);

    // Full-screen quad: x, y, u, v (triangle strip)
    const vertices = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    this.vbo = vbo;

    this.attribs.pos = gl.getAttribLocation(prog, 'aPosition');
    this.attribs.uv = gl.getAttribLocation(prog, 'aTexCoord');
    gl.enableVertexAttribArray(this.attribs.pos);
    gl.vertexAttribPointer(this.attribs.pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.attribs.uv);
    gl.vertexAttribPointer(this.attribs.uv, 2, gl.FLOAT, false, 16, 8);

    const names = [
      'uTexture',
      'uScale',
      'uTranslate',
      'uCrop',
      'uRangeMode',
      'uBrightness',
      'uContrast',
      'uSaturation',
      'uGamma',
      'uOpacity',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }

    gl.uniform1i(this.uniforms.uTexture, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.035, 0.043, 0.07, 1.0);
    return true;
  }

  private getOrCreateTexture(id: string): CachedTexture | null {
    const gl = this.gl;
    if (!gl) return null;
    const existing = this.textures.get(id);
    if (existing) return existing;

    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const entry: CachedTexture = { texture: tex, width: 0, height: 0, signature: '' };
    this.textures.set(id, entry);
    return entry;
  }

  private ensureImage(id: string, url: string): HTMLImageElement | null {
    const cur = this.images.get(id);
    if (cur && cur.url === url) {
      return cur.loaded ? cur.img : null;
    }
    const img = new Image();
    const record = { img, loaded: false, url };
    img.onload = () => {
      record.loaded = true;
    };
    img.src = url;
    this.images.set(id, record);
    return null;
  }

  public render(
    sources: SourceItem[],
    videoElements: Record<string, HTMLVideoElement | null>
  ): number {
    const activeIds = new Set(sources.map((s) => s.id));
    this.pruneUnused(activeIds);

    const w = this.canvas.width;
    const h = this.canvas.height;
    let renderedCount = 0;

    if (this.gl && this.program) {
      const gl = this.gl;
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);

      for (const source of sources) {
        if (!source.visible || source.kind === SourceKind.AUDIO_IN) continue;

        let uploadEl: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null = null;
        let srcW = 0;
        let srcH = 0;
        let signature = '';
        let forceUpload = false;

        if (source.kind === SourceKind.UVC_VIDEO) {
          const video = videoElements[source.id];
          if (!video || video.readyState < 2 || video.videoWidth === 0) continue;
          uploadEl = video;
          srcW = video.videoWidth;
          srcH = video.videoHeight;
          forceUpload = true;
        } else if (source.kind === SourceKind.IMAGE_OVERLAY) {
          if (!source.imageDataUrl) continue;
          const img = this.ensureImage(source.id, source.imageDataUrl);
          if (!img || img.naturalWidth === 0) continue;
          uploadEl = img;
          srcW = img.naturalWidth;
          srcH = img.naturalHeight;
          signature = source.imageDataUrl;
        } else if (source.kind === SourceKind.TEXT_LABEL) {
          const tp = source.textProps;
          const sig = `${tp.text}|${tp.fontSize}|${tp.color}|${tp.bgColor}|${tp.bgOpacity}|${tp.bold}|${h}`;
          let cached = this.textCanvases.get(source.id);
          if (!cached || cached.signature !== sig) {
            cached = { canvas: renderTextToCanvas(source, h), signature: sig };
            this.textCanvases.set(source.id, cached);
          }
          uploadEl = cached.canvas;
          srcW = cached.canvas.width;
          srcH = cached.canvas.height;
          signature = sig;
        }

        if (!uploadEl || srcW === 0 || srcH === 0) continue;

        const texEntry = this.getOrCreateTexture(source.id);
        if (!texEntry) continue;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texEntry.texture);
        if (forceUpload || texEntry.signature !== signature) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uploadEl);
          texEntry.width = srcW;
          texEntry.height = srcH;
          texEntry.signature = signature;
        }

        const xform = computeQuadTransform(srcW, srcH, w, h, source);
        gl.uniform2f(this.uniforms.uScale, xform.scaleX, xform.scaleY);
        gl.uniform2f(this.uniforms.uTranslate, xform.transX, xform.transY);
        gl.uniform4f(
          this.uniforms.uCrop,
          source.transform.cropLeft,
          source.transform.cropTop,
          source.transform.cropRight,
          source.transform.cropBottom
        );

        const c = source.color;
        const applyColorFix = source.kind === SourceKind.UVC_VIDEO;
        gl.uniform1i(
          this.uniforms.uRangeMode,
          applyColorFix ? ColorRangeModeMeta[c.rangeMode].uniformValue : 0
        );
        gl.uniform1f(this.uniforms.uBrightness, applyColorFix ? c.brightness : 0);
        gl.uniform1f(this.uniforms.uContrast, applyColorFix ? c.contrast : 1);
        gl.uniform1f(this.uniforms.uSaturation, applyColorFix ? c.saturation : 1);
        gl.uniform1f(this.uniforms.uGamma, applyColorFix ? c.gamma : 1);
        gl.uniform1f(this.uniforms.uOpacity, source.opacity);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        renderedCount++;
      }
      return renderedCount;
    }

    // Minimal 2D fallback if WebGL is unavailable
    const ctx = this.ctx2d;
    if (ctx) {
      ctx.fillStyle = '#090B12';
      ctx.fillRect(0, 0, w, h);
      for (const source of sources) {
        if (!source.visible || source.kind === SourceKind.AUDIO_IN) continue;
        if (source.kind === SourceKind.UVC_VIDEO) {
          const video = videoElements[source.id];
          if (!video || video.readyState < 2) continue;
          ctx.save();
          ctx.globalAlpha = source.opacity;
          ctx.drawImage(video, 0, 0, w, h);
          ctx.restore();
          renderedCount++;
        } else if (source.kind === SourceKind.TEXT_LABEL) {
          const tc = renderTextToCanvas(source, h);
          ctx.drawImage(tc, (w - tc.width) / 2, (h - tc.height) / 2);
          renderedCount++;
        }
      }
    }
    return renderedCount;
  }

  private pruneUnused(activeIds: Set<string>): void {
    if (this.gl) {
      this.textures.forEach((entry, id) => {
        if (!activeIds.has(id)) {
          this.gl?.deleteTexture(entry.texture);
          this.textures.delete(id);
        }
      });
    }
    this.images.forEach((_, id) => {
      if (!activeIds.has(id)) this.images.delete(id);
    });
    this.textCanvases.forEach((_, id) => {
      if (!activeIds.has(id)) this.textCanvases.delete(id);
    });
  }

  public dispose(): void {
    if (this.gl) {
      this.textures.forEach((e) => this.gl?.deleteTexture(e.texture));
      this.textures.clear();
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.images.clear();
    this.textCanvases.clear();
  }
}
