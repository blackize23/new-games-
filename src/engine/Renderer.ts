import { NoToneMapping, PCFShadowMap, SRGBColorSpace, Vector2, WebGLRenderer } from 'three';
import type { QualitySettings } from '../core/contracts';
import { pixelRatios, type DeviceInfo } from './quality';

/** Construction options. */
export interface RendererOptions {
  canvas: HTMLCanvasElement;
  /** Keep the picture readable after presenting it (captures only: it costs a copy per frame). */
  keepBuffer: boolean;
  onContextLost(): void;
  onContextRestored(): void;
}

const even = (pixels: number): number => Math.max(2, Math.round(pixels / 2) * 2);

/**
 * Owns the WebGL 2 context, the drawing-buffer size and the per-frame statistics. The default framebuffer has neither
 * MSAA nor depth: scenes are drawn into the post-processing target and only a full-screen pass ends up on the canvas.
 */
export class Renderer {
  readonly gl: WebGLRenderer;
  private readonly size = new Vector2(1, 1);
  private readonly inner = new Vector2(1, 1);
  private cssWidth = 1;
  private cssHeight = 1;
  private scale = 1;
  private quality: QualitySettings;
  private readonly undo: () => void;

  constructor(o: RendererOptions, quality: QualitySettings) {
    this.quality = quality;
    this.gl = new WebGLRenderer({
      canvas: o.canvas, antialias: false, alpha: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: o.keepBuffer,
    });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = NoToneMapping;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    // Several passes make one picture: counters are reset by hand once per frame.
    this.gl.info.autoReset = false;
    const lost = (e: Event): void => { e.preventDefault(); o.onContextLost(); };
    // three.js rebuilds its own state in a listener registered before this one.
    const restored = (): void => o.onContextRestored();
    o.canvas.addEventListener('webglcontextlost', lost);
    o.canvas.addEventListener('webglcontextrestored', restored);
    this.undo = () => {
      o.canvas.removeEventListener('webglcontextlost', lost);
      o.canvas.removeEventListener('webglcontextrestored', restored);
    };
  }

  /** Physical pixels of the drawing buffer: the finished picture. */
  get width(): number { return this.size.x; }
  get height(): number { return this.size.y; }
  /** Pixels at which the scene is drawn. Dynamic resolution moves these; the finished picture keeps its size where time rebuilds it. */
  get sceneWidth(): number { return this.inner.x; }
  get sceneHeight(): number { return this.inner.y; }
  get aspect(): number { return this.cssWidth / this.cssHeight; }
  /** Dynamic resolution factor in use. */
  get renderScale(): number { return this.scale; }

  /** Unmasked GPU name, '' when the browser hides it. */
  get gpu(): string {
    const gl = this.gl.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  }

  /** Hardware hints for `detectTier`. */
  describeDevice(): DeviceInfo {
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      gpu: this.gpu,
      cores: nav.hardwareConcurrency || 4,
      memory: nav.deviceMemory ?? 0,
      devicePixelRatio: window.devicePixelRatio || 1,
      mobile: matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100,
      pixels: this.cssWidth * this.cssHeight,
      screen: [screen.width, screen.height],
    };
  }

  /** Apply the canvas size in CSS pixels. Returns true when any of the two sizes changed. */
  resize(cssWidth: number, cssHeight: number): boolean {
    this.cssWidth = Math.max(1, Math.round(cssWidth));
    this.cssHeight = Math.max(1, Math.round(cssHeight));
    return this.applySize();
  }

  /** Dynamic resolution factor, 0..1. Returns true when any of the two sizes changed. */
  setRenderScale(scale: number): boolean { this.scale = scale; return this.applySize(); }

  /** New budget: only the pixel ratio matters here. */
  setQuality(q: QualitySettings): boolean { this.quality = q; return this.applySize(); }

  /** Start counting draw calls and triangles for a new picture. */
  beginFrame(): void { this.gl.info.reset(); }

  /** Block until the GPU has finished: honest frame costs for the start-up benchmark. */
  finish(): void {
    const gl = this.gl.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
  }

  /** Free the context. */
  dispose(): void { this.undo(); this.gl.dispose(); }

  private readonly pixel = new Uint8Array(4);

  private applySize(): boolean {
    const { quality: q, inner, size } = this, dots = window.devicePixelRatio || 1;
    const { scene, output: full } = pixelRatios(q, dots, this.cssWidth * this.cssHeight), ratio = scene * this.scale;
    // Even sizes keep half-resolution chains aligned.
    const w = even(this.cssWidth * ratio), h = even(this.cssHeight * ratio);
    const redrawn = w !== inner.x || h !== inner.y;
    inner.set(w, h);
    const ow = q.temporal ? even(this.cssWidth * full) : w, oh = q.temporal ? even(this.cssHeight * full) : h;
    if (ow === size.x && oh === size.y) return redrawn;
    size.set(ow, oh);
    // The canvas is sized by CSS: only the drawing buffer changes.
    this.gl.setPixelRatio(1);
    this.gl.setSize(ow, oh, false);
    return true;
  }
}
