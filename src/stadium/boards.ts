import { Color, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type BufferGeometry, type CanvasTexture, type IUniform } from 'three';
import type { EventBus } from '../core/EventBus';
import type { MatchSetup, Side } from '../core/contracts';
import type { ScoreboardData } from '../engine/viewContracts';
import { party } from '../lighting/ceremony';
import { HUSH_FRAGMENT, HUSH_VERTEX, hushUniform } from '../shaders/hush';
import { Batch, FINISH } from './kit/Batch';
import { CUES, display, label, slashes, SPONSORS, text } from './kit/marks';
import type { VenueUniforms } from './kit/materials';
import { canvas2d, canvasTexture } from './kit/textures';

/** Panel: 7.6 m × 0.95 m of LED, 1024 × 128 texels. Two columns by eight lines fit in the atlas. */
const PANEL = { length: 7.6, height: 0.95, columns: 2, lines: 8 } as const;
const CELL = { width: 1024, height: 128 } as const;
const CUE_ORDER = ['goal', 'save', 'miss', 'edge'] as const;
type Cue = (typeof CUE_ORDER)[number];
/** Seconds a cue stays on the boards. */
const CUE_TIME: Record<Cue, number> = { goal: 6.5, save: 5, miss: 3.2, edge: 3.5 };

/** Words of the champions, after the cues in the atlas: one panel per language, and how fast the boards swell with the music at most. */
const CHAMPIONS = { es: 'CAMPEONES', en: 'CHAMPIONS' } as const;
const CROWNED = ['es', 'en'] as const;

/** One straight run of boards. The front faces local +Z; `dim` calms the run; `calm` runs show no sponsors, only the cues (behind the goal nothing may compete with the ball). */
export interface BoardRun { x: number; z: number; yaw: number; length: number; dim: number; calm?: boolean }

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uAtlas; uniform float uTime, uLed; uniform vec3 uCue, uCueColor, uCueInk; uniform float uParty;
varying vec4 vTint; varying vec2 vPoint;
${HUSH_FRAGMENT}
vec3 panel(float cell, vec2 uv, vec2 gx, vec2 gy) {
  vec2 grid = vec2(${PANEL.columns}.0, ${PANEL.lines}.0);
  vec2 corner = vec2(mod(cell, grid.x), grid.y - 1.0 - floor(cell / grid.x));
  // Half a texel of margin keeps neighbours out of the filter.
  vec2 inside = clamp(uv, vec2(0.003, 0.03), vec2(0.997, 0.97));
  return textureGrad(uAtlas, (corner + inside) / grid, gx / grid, gy / grid).rgb;
}
void main() {
  vec2 uv = vec2(vPoint.x / ${PANEL.length.toFixed(2)}, vPoint.y);
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  float n = floor(uv.x);
  vec2 q = vec2(uv.x - n, uv.y);
  float clock = uTime / 6.5 + n * 0.045 + vTint.r;
  float turn = floor(clock);
  const float ADS = ${SPONSORS.length}.0;
  vec3 now = panel(mod(n * 3.0 + turn, ADS), q, gx, gy);
  float k = smoothstep(0.93, 1.0, fract(clock));
  if (k > 0.0) {
    // Slanted wipe to the next sponsor with a bright leading edge.
    float front = q.x * 0.86 + (1.0 - q.y) * 0.04;
    vec3 next = panel(mod(n * 3.0 + turn + 1.0, ADS), q, gx, gy);
    now = mix(now, next, step(front, k)) + vec3(1.0) * smoothstep(0.035, 0.0, abs(front - k)) * step(k, 0.98);
  }
  now *= now * 0.35 + 0.62;
  now += vec3(0.35) * smoothstep(0.06, 0.0, abs(fract(uTime * 0.11 + n * 0.17) * 3.0 - q.x - q.y * 0.04)) * (now + 0.05);
  // A calm run idles as banked embers with a slow diagonal weave: dark, but never grey behind the net.
  if (vTint.b > 0.5) now = vec3(0.21, 0.05, 0.018) * (0.75 + 0.5 * smoothstep(0.46, 0.54, abs(fract(uv.x * 4.0 + q.y * 0.1 - uTime * 0.02) - 0.5)));
  if (uCue.x > 0.001) {
    float ink = panel(uCue.y, vec2(q.x, q.y), gx, gy).r;
    float chase = step(0.5, fract(uv.x * 1.5 - uTime * 2.2 + q.y * 0.06));
    float strobe = step(0.5, fract(uTime * 2.4));
    // The champions: slow waves of light along the boards that breathe with the song. Nothing blinks.
    if (uParty > 0.0) { strobe = 0.0; chase = (0.35 + 0.3 * sin(uv.x * 2.4 - uTime * 1.1 + q.y * 0.4)) * uParty; }
    vec3 field = mix(uCueColor, uCueInk, strobe * uCue.z) * mix(0.35, 0.8, chase);
    vec3 letters = mix(uCueInk, uCueColor, strobe * uCue.z) * 1.35;
    now = mix(now, mix(field, letters, ink), uCue.x);
  }
  // Diodes: only when the camera is close enough to see them.
  vec2 led = vec2(vPoint.x, vPoint.y * ${PANEL.height.toFixed(2)}) * 80.0;
  float fine = smoothstep(0.7, 0.25, fwidth(led.x) + fwidth(led.y));
  vec2 dot2 = fract(led) - 0.5;
  now *= mix(1.0, 1.9 * smoothstep(0.5, 0.2, length(dot2)), fine);
  gl_FragColor = vec4(now * vTint.g * uLed * 1.15 + 0.004, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 clear = gl_FragColor.rgb;
  #include <fog_fragment>
  // LEDs cut through haze much better than lit surfaces do.
  gl_FragColor.rgb = hushed(mix(gl_FragColor.rgb, clear, 0.6));
}`;

/** Perimeter LED boards: rotating invented sponsors, and full-perimeter cues in club colours when something happens. */
export class LedBoards {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly atlas: CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  /** x = strength, y = atlas cell, z = strobe. */
  private readonly cue: IUniform<Vector3> = { value: new Vector3(0, SPONSORS.length, 0) };
  private readonly cueColor: IUniform<Color> = { value: new Color('#ffffff') };
  private readonly cueInk: IUniform<Color> = { value: new Color('#000000') };
  /** Light of the boards of the champions, 0 when there are none. */
  private readonly party: IUniform<number> = { value: 0 };
  private lang: 'es' | 'en' = 'es';
  /** Who has won, once the kick is over. */
  private winner: Side = 'home';
  private undo: (() => void)[] = [];
  private left = 0;
  private setup: MatchSetup | null = null;
  private shooter: Side = 'home';

  constructor(solid: Batch, runs: readonly BoardRun[], uniforms: VenueUniforms) {
    this.ctx = canvas2d(CELL.width * PANEL.columns, CELL.height * PANEL.lines);
    this.atlas = canvasTexture(this.ctx, false, 8);
    this.paint();
    const face = new Batch();
    let offset = 0;
    for (const r of runs) {
      face.at(r.x, 0, r.z, r.yaw);
      solid.at(r.x, 0, r.z, r.yaw);
      const half = r.length / 2, y0 = 0.07, y1 = y0 + PANEL.height;
      const first = face.vertices;
      // Blue marks a calm run; the other channels are stamped below.
      face.paint(r.calm ? '#0000ff' : '#000000');
      // Leaning back a little, like every board that is filmed from above.
      face.quad([-half, y0, 0.05], [half, y0, 0.05], [half, y1, -0.05], [-half, y1, -0.05], [offset, 0, offset + r.length, 1]);
      face.stamp(first, (offset * 0.37) % 1, r.dim);
      offset += Math.ceil(r.length / PANEL.length) * PANEL.length;
      solid.paint('#15181b', FINISH.paint);
      solid.box(0, (y0 + y1) / 2 + 0.01, -0.09, r.length + 0.06, PANEL.height + 0.08, 0.1, 'xXYz', Math.ceil(r.length / 5));
      solid.box(0, 0.04, -0.02, r.length + 0.06, 0.08, 0.2, 'xXYZ', Math.ceil(r.length / 5));
      solid.paint('#3a4147', FINISH.metal);
      for (let x = -half + 0.5; x < half; x += 2.4) solid.tube([x, 0.05, -0.62], [x, 0.8, -0.14], 0.025, 0.025, 4);
    }
    const material = new ShaderMaterial({
      name: 'led', fog: true, uniforms: UniformsUtils.merge([UniformsLib.fog]), fragmentShader: FRAGMENT,
      vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aTint; varying vec4 vTint; varying vec2 vPoint;
${HUSH_VERTEX}
void main() {
  vTint = aTint; vPoint = uv; vHush = quietAt(position);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    });
    Object.assign(material.uniforms, { uAtlas: { value: this.atlas }, uTime: uniforms.uTime, uLed: uniforms.uLed, uCue: this.cue, uCueColor: this.cueColor, uCueInk: this.cueInk, uParty: this.party, uHush: hushUniform });
    this.mesh = new Mesh(face.build(), material);
    this.mesh.name = 'boards';
  }

  /** Start reacting to the match. */
  listen(bus: EventBus): void {
    this.undo = [
      bus.on('match:start', (setup) => { this.setup = setup; }),
      bus.on('match:kickSetup', (k) => { this.shooter = k.shooter; this.left = Math.min(this.left, 0.4); if (k.matchPoint) this.play('edge', k.shooter); }),
      bus.on('kick:outcome', (o) => {
        const other: Side = this.shooter === 'home' ? 'away' : 'home';
        this.winner = o.scored ? this.shooter : other;
        if (o.scored) this.play('goal', this.shooter); else if (o.kind === 'save') this.play('save', other); else this.play('miss', other);
      }),
    ];
  }

  /** Follow the match for club colours. */
  setData(data: ScoreboardData): void {
    this.setup = data.setup;
    this.lang = data.lang ?? 'es';
    if (data.kick) this.shooter = data.kick.shooter;
  }

  /** Repaint the atlas (the web fonts have arrived). */
  paint(): void {
    const c = this.ctx;
    const draw = (panel: (typeof SPONSORS)[number], cell: number): void => {
      c.save();
      c.translate((cell % PANEL.columns) * CELL.width, Math.floor(cell / PANEL.columns) * CELL.height);
      c.beginPath();
      c.rect(0, 0, CELL.width, CELL.height);
      c.clip();
      panel(c, CELL.width, CELL.height);
      c.restore();
    };
    SPONSORS.forEach(draw);
    CUE_ORDER.forEach((name, i) => draw(CUES[name], SPONSORS.length + i));
    CROWNED.forEach((lang, i) => draw((ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      const wide = text(ctx, CHAMPIONS[lang], w * 0.07, h * 0.55, display(h * 1.02), '#ffffff');
      text(ctx, '11 METERS', w * 0.07 + wide + h * 0.9, h * 0.56, label(h * 0.5), '#ffffff', 2);
      slashes(ctx, w * 0.01, h, h * 0.16, h * 0.14, 1, '#ffffff');
      slashes(ctx, w * 0.07 + wide + h * 0.12, h, h * 0.16, h * 0.14, 2, '#ffffff');
    }, SPONSORS.length + CUE_ORDER.length + i));
    this.atlas.needsUpdate = true;
  }

  /** Fade cues in and out. */
  update(dt: number): void {
    if (party.on) { this.crown(); return; }
    // The ceremony is over, perhaps in the middle: its words go at once.
    if (this.party.value > 0) { this.party.value = 0; this.left = 0; this.cue.value.x = 0; }
    if (this.left <= 0 && this.cue.value.x === 0) return;
    this.left = Math.max(0, this.left - dt);
    const to = this.left > 0 ? 1 : 0;
    const v = this.cue.value;
    v.x += (to - v.x) * (1 - Math.exp(-dt / (to ? 0.05 : 0.18)));
    if (to === 0 && v.x < 0.004) v.x = 0;
  }

  /** Free GPU memory and leave the bus. */
  dispose(): void {
    for (const u of this.undo) u();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.atlas.dispose();
  }

  private crown(): void {
    this.party.value = 1 + 0.45 * party.breath;
    this.cue.value.set(1, SPONSORS.length + CUE_ORDER.length + CROWNED.indexOf(this.lang), 0);
    this.paintCue(this.winner);
  }

  private paintCue(side: Side): void {
    const colors = this.setup?.[side].colors;
    this.cueColor.value.set(colors?.primary ?? '#d8dee2');
    this.cueInk.value.set(colors?.secondary ?? '#0b0f12');
  }

  private play(name: Cue, side: Side): void {
    this.left = CUE_TIME[name];
    this.cue.value.y = SPONSORS.length + CUE_ORDER.indexOf(name);
    this.cue.value.z = name === 'goal' ? 1 : 0;
    this.paintCue(side);
  }
}
