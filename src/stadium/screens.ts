import { Mesh, ShaderMaterial, UniformsLib, UniformsUtils, type BufferGeometry, type CanvasTexture } from 'three';
import type { Side, TeamDef } from '../core/contracts';
import type { ScoreboardData } from '../engine/viewContracts';
import { HUSH_FRAGMENT, HUSH_VERTEX, hushUniform } from '../shaders/hush';
import { Batch, FINISH } from './kit/Batch';
import { display, label, polygon, slashes, text } from './kit/marks';
import type { VenueUniforms } from './kit/materials';
import { canvas2d, canvasTexture } from './kit/textures';

/** A giant screen: centre of the picture, direction it faces and picture width. */
export interface ScreenPlace { x: number; y: number; z: number; yaw: number; width: number; tilt: number; legs: number }

const W = 1024, H = 512;
const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uPicture; uniform float uTime, uLed; varying vec2 vPoint;
${HUSH_FRAGMENT}
void main() {
  vec3 c = texture2D(uPicture, vPoint).rgb;
  vec2 grid = vPoint * vec2(256.0, 128.0);
  float fine = smoothstep(0.9, 0.3, fwidth(grid.x));
  vec2 d = fract(grid) - 0.5;
  c *= mix(1.0, 1.5 * smoothstep(0.56, 0.25, max(abs(d.x), abs(d.y))), fine);
  c *= 1.0 + 0.05 * sin(vPoint.y * 9.0 - uTime * 2.6);
  c += vec3(0.5, 0.55, 0.6) * smoothstep(0.03, 0.0, abs(vPoint.x + vPoint.y * 0.16 - fract(uTime * 0.09) * 2.4)) * 0.16;
  gl_FragColor = vec4(c * c * 0.4 + c * 0.75 * uLed, 1.0);
  gl_FragColor.rgb *= uLed;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 clear = gl_FragColor.rgb;
  #include <fog_fragment>
  // LEDs cut through haze much better than lit surfaces do.
  gl_FragColor.rgb = hushed(mix(gl_FragColor.rgb, clear, 0.6));
}`;

/** Words of the giant screens. `rounds` translates `MatchSetup.roundLabel`, which is written in English. */
const WORDS = {
  es: { sudden: 'MUERTE SÚBITA', round: 'RONDA', night: 'NOCHE DE PENALTIS', rounds: { 'LAST 16': 'OCTAVOS', 'QUARTER-FINAL': 'CUARTOS', 'SEMI-FINAL': 'SEMIFINAL', FINAL: 'FINAL' } as Readonly<Record<string, string>> },
  en: { sudden: 'SUDDEN DEATH', round: 'ROUND', night: 'PENALTY NIGHT', rounds: {} as Readonly<Record<string, string>> },
} as const;

/** Every giant screen of the ground, sharing one live picture. */
export class GiantScreens {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly ctx = canvas2d(W, H);
  private readonly picture: CanvasTexture;
  private data: ScoreboardData = { setup: null, score: null, kick: null, headline: null };

  constructor(solid: Batch, places: readonly ScreenPlace[], uniforms: VenueUniforms, private readonly venue: string, steel: string) {
    const face = new Batch();
    for (const p of places) {
      const h = p.width / 2, half = p.width / 2;
      const lean = Math.sin(p.tilt) * h;
      for (const b of [face, solid]) b.at(p.x, p.y, p.z, p.yaw);
      face.quad([-half, -h / 2, -lean / 2], [half, -h / 2, -lean / 2], [half, h / 2, lean / 2], [-half, h / 2, lean / 2], [0, 0, 1, 1]);
      solid.paint('#14181c', FINISH.paint);
      const e = 0.28;
      solid.box(0, h / 2 + e / 2, lean / 2 - 0.1, p.width + 2 * e, e, 0.5);
      solid.box(0, -h / 2 - e / 2, -lean / 2 - 0.1, p.width + 2 * e, e, 0.5);
      for (const s of [-1, 1]) solid.box(s * (half + e / 2), 0, -0.15, e, h, 0.5 + Math.abs(lean));
      solid.quad([half, -h / 2, -lean / 2 - 0.3], [-half, -h / 2, -lean / 2 - 0.3], [-half, h / 2, lean / 2 - 0.3], [half, h / 2, lean / 2 - 0.3]);
      solid.paint(steel, FINISH.paint);
      if (p.legs > 0) {
        for (const s of [-1, 1]) {
          const x = s * half * 0.62;
          solid.tube([x, -p.legs, -0.7], [x, h / 2, -0.7], 0.16, 0.13, 6);
          solid.tube([x, -p.legs, -2.2], [x, h / 2 - 0.4, -0.7], 0.1, 0.1, 5);
          for (let y = -p.legs + 1; y < h / 2 - 2; y += 2) solid.tube([x, y, -0.7], [x, y + 1, -2.2 + (1.5 * (y + 1 + p.legs)) / (p.legs + h / 2)], 0.045, 0.045, 4);
        }
        for (const y of [-h / 2 - 0.6, 0]) solid.tube([-half * 0.62, y, -0.7], [half * 0.62, y, -0.7], 0.08, 0.08, 4);
      }
    }
    this.picture = canvasTexture(this.ctx, false, 4);
    const material = new ShaderMaterial({
      name: 'screens', fog: true, uniforms: UniformsUtils.merge([UniformsLib.fog]), fragmentShader: FRAGMENT,
      vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vPoint;
${HUSH_VERTEX}
void main() {
  vPoint = uv; vHush = quietAt(position) * 0.6;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    });
    Object.assign(material.uniforms, { uPicture: { value: this.picture }, uTime: uniforms.uTime, uLed: uniforms.uLed, uHush: hushUniform });
    this.mesh = new Mesh(face.build(), material);
    this.mesh.name = 'screens';
    this.paint();
  }

  /** Show another state of the match. */
  setData(data: ScoreboardData): void {
    this.data = data;
    this.paint();
  }

  /** Redraw the picture. */
  paint(): void {
    const c = this.ctx;
    const { setup, score, kick, headline, headlineSide, lang = 'es' } = this.data;
    const words = WORDS[lang];
    c.fillStyle = '#07090b';
    c.fillRect(0, 0, W, H);
    if (setup && score) {
      this.team(setup.home, 'home', score.home);
      this.team(setup.away, 'away', score.away);
      polygon(c, '#07090b', W / 2 + 24, 86, W / 2 + 52, 86, W / 2 - 24, 370, W / 2 - 52, 370);
      const cup = setup.roundLabel;
      const title = cup ? words.rounds[cup] ?? cup : score.suddenDeath ? words.sudden : `${words.round} ${kick?.round ?? 1}`;
      c.fillStyle = '#12171b';
      c.fillRect(0, 0, W, 84);
      text(c, this.venue, 36, 45, display(44, 800), '#ffffff');
      c.font = label(46);
      text(c, title.toUpperCase(), W - 36 - c.measureText(title.toUpperCase()).width, 45, label(46), '#c9d2d8');
      this.marks(setup.home, 'home');
      this.marks(setup.away, 'away');
    } else {
      slashes(c, -40, H, 60, 60, 4, '#161d22');
      slashes(c, W - 420, H, 60, 60, 5, '#161d22');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.font = display(150);
      c.fillText(this.venue, W / 2, H * 0.42, W * 0.9);
      c.fillStyle = '#9aa6ae';
      c.font = label(58);
      c.fillText(words.night, W / 2, H * 0.68);
    }
    if (headline) {
      const side = headlineSide ?? kick?.shooter;
      const team = setup && side ? setup[side] : null;
      polygon(c, team?.colors.primary ?? '#e9eef0', 0, 92, W, 92, W, 372, 0, 372);
      slashes(c, 0, H, 70, 70, 3, 'rgba(0,0,0,0.22)');
      slashes(c, W - 460, H, 70, 70, 3, 'rgba(0,0,0,0.22)');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = display(270);
      c.lineWidth = 18;
      c.strokeStyle = '#07090b';
      c.strokeText(headline, W / 2, 244, W * 0.92);
      c.fillStyle = '#ffffff';
      c.fillText(headline, W / 2, 244, W * 0.92);
    }
    c.textAlign = 'left';
    this.picture.needsUpdate = true;
  }

  /** Free GPU memory. */
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.picture.dispose();
  }

  private team(t: TeamDef, side: Side, goals: number): void {
    const c = this.ctx;
    const home = side === 'home';
    const { primary, secondary } = t.colors;
    if (home) polygon(c, primary, 0, 86, W / 2 + 24, 86, W / 2 - 52, 370, 0, 370);
    else polygon(c, primary, W / 2 + 52, 86, W, 86, W, 370, W / 2 - 24, 370);
    const g = c.createLinearGradient(0, 86, 0, 370);
    g.addColorStop(0, 'rgba(0,0,0,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.5)');
    c.fillStyle = g;
    c.fillRect(home ? 0 : W / 2, 86, W / 2, 284);
    c.fillStyle = secondary;
    c.fillRect(home ? 0 : W - 18, 86, 18, 284);
    c.textBaseline = 'middle';
    c.textAlign = home ? 'left' : 'right';
    c.lineWidth = 10;
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.font = display(88, 800);
    const x = home ? 46 : W - 46;
    c.strokeText(t.short, x, 146);
    c.fillStyle = '#ffffff';
    c.fillText(t.short, x, 146);
    c.font = display(236);
    const at = home ? W / 2 - 146 : W / 2 + 146;
    c.textAlign = 'center';
    c.strokeText(String(goals), at, 246);
    c.fillText(String(goals), at, 246);
  }

  private marks(t: TeamDef, side: Side): void {
    const c = this.ctx;
    const list = this.data.score?.marks[side] ?? [];
    const last = list.slice(-Math.max(5, Math.min(7, list.length)));
    const home = side === 'home';
    c.fillStyle = t.colors.primary;
    c.fillRect(home ? 0 : W / 2, 376, W / 2, 8);
    last.forEach((m, i) => {
      const x = (home ? 62 : W - 62 - (last.length - 1) * 66) + i * 66, y = 448;
      c.beginPath();
      c.arc(x, y, 24, 0, 7);
      c.lineWidth = 6;
      c.strokeStyle = m === null ? '#59646c' : '#ffffff';
      c.stroke();
      if (m === 'goal') { c.beginPath(); c.arc(x, y, 15, 0, 7); c.fillStyle = '#ffffff'; c.fill(); }
      if (m === 'miss') { c.lineWidth = 8; c.beginPath(); c.moveTo(x - 10, y - 10); c.lineTo(x + 10, y + 10); c.moveTo(x + 10, y - 10); c.lineTo(x - 10, y + 10); c.stroke(); }
    });
  }
}
