import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Quaternion,
} from 'three';
import type { BallState } from '../core/contracts';
import { BALL, SPOT, STANDARD_BALL } from '../core/constants';
import { leaveTrace } from '../shaders/post/velocity';
import { SURFACE, SURFACE_GLSL, surfaceUniform } from '../shaders/surface';
import type { FrameContext, GameSystem } from './viewContracts';

const PHI = (1 + Math.sqrt(5)) / 2;
/** Subdivisions of each panel wedge: 180 wedges × 5² = 4 500 triangles. */
const DETAIL = 5;
/** Panel relief: how deep the seams sink and how much panels puff up, as shares of the radius. */
const SEAM_DEPTH = 0.028;

/** One face: corners counter-clockwise from outside, and the direction its print points to. */
interface Panel { corners: Vector3[]; hex: boolean; towards: Vector3 }

/** Corners of a truncated icosahedron and its 32 faces, computed from the 12 vertices of an icosahedron. */
function panels(): Panel[] {
  const ico: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-PHI, PHI]) ico.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  const near = (a: Vector3, b: Vector3): boolean => Math.abs(a.distanceTo(b) - 2) < 1e-3;
  const around = (centre: Vector3, points: Vector3[]): Vector3[] => {
    const n = centre.clone().normalize();
    const u = points[0]!.clone().sub(centre).projectOnPlane(n).normalize();
    const w = n.clone().cross(u);
    const angle = (p: Vector3): number => Math.atan2(p.clone().sub(centre).dot(w), p.clone().sub(centre).dot(u));
    return points.sort((a, b) => angle(a) - angle(b));
  };
  const cut = (a: Vector3, b: Vector3): Vector3 => a.clone().lerp(b, 1 / 3);
  const out: Panel[] = [];
  for (const v of ico) {
    const corners = around(v.clone(), ico.filter((w) => near(v, w)).map((w) => cut(v, w)));
    out.push({ corners, hex: false, towards: corners[0]! });
  }
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    const a = ico[i]!, b = ico[j]!, c = ico[k]!;
    if (!near(a, b) || !near(b, c) || !near(a, c)) continue;
    const centre = a.clone().add(b).add(c).divideScalar(3);
    out.push({ corners: around(centre, [cut(a, b), cut(b, a), cut(b, c), cut(c, b), cut(c, a), cut(a, c)]), hex: true, towards: a });
  }
  return out;
}

/**
 * Real 32-panel ball. Attribute `aPanel`: x = distance to the seam (0 at the seam, 1 at the panel centre), y = 1 for
 * hexagons, zw = position inside the panel, for the printed graphics.
 */
export function ballGeometry(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const panel: number[] = [];
  const p = new Vector3();
  const n = new Vector3();
  const relief = (edge: number): number => { const k = Math.min(1, edge / 0.16); return 1 - SEAM_DEPTH * (1 - Math.sqrt(1 - (1 - k) * (1 - k))); };
  for (const { corners, hex, towards } of panels()) {
    const centre = corners.reduce((a, c) => a.add(c), new Vector3()).divideScalar(corners.length);
    const axis = centre.clone().normalize();
    const u = towards.clone().sub(centre).projectOnPlane(axis).normalize();
    const w = axis.clone().cross(u);
    const size = corners[0]!.distanceTo(centre);
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      const mid = a.clone().add(b).multiplyScalar(0.5).sub(centre).normalize();
      const emit = (i1: number, j1: number): void => {
        // Barycentric point: `edge` runs from 1 at the centre to 0 on the seam.
        const edge = 1 - (i1 + j1) / DETAIL;
        p.copy(centre).multiplyScalar(edge).addScaledVector(a, i1 / DETAIL).addScaledVector(b, j1 / DETAIL);
        const local = p.clone().sub(centre);
        const x = local.dot(u) / size, y = local.dot(w) / size;
        n.copy(p).normalize();
        const k = Math.min(1, edge / 0.16);
        position.push(n.x * relief(edge) * BALL.radius, n.y * relief(edge) * BALL.radius, n.z * relief(edge) * BALL.radius);
        // Bend the normal into the seam so the stitching catches the floodlights.
        n.addScaledVector(mid, 0.55 * (1 - k) * (1 - k)).normalize();
        normal.push(n.x, n.y, n.z);
        panel.push(edge, hex ? 1 : 0, x, y);
      };
      for (let r = 0; r < DETAIL; r++) for (let c = 0; c <= r; c++) {
        emit(r - c, c); emit(r + 1 - c, c); emit(r - c, c + 1);
        if (c < r) { emit(r - c, c); emit(r - c, c + 1); emit(r - c - 1, c + 1); }
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('aPanel', new Float32BufferAttribute(panel, 4));
  return g;
}

const PRINT = /* glsl */ `
  float edge = vPanel.x;
  float aaE = fwidth(edge) + 1e-4;
  // Original print: from every graphite pentagon five leaning blades sweep into the white hexagons, like a turbine, and
  // each pentagon carries the two lime strokes of the "11". Hexagons are folded into three sectors, one per pentagon.
  vec2 q = vPanel.zw;
  float sector = mod(atan(q.y, q.x) + 1.0471976, 2.0943951) - 1.0471976;
  vec2 h = length(q) * vec2(cos(sector), sin(sector));
  float side = h.y - 0.62 * (0.9 - h.x);
  float width = 0.26 * smoothstep(0.02, 0.9, h.x);
  float aaB = fwidth(h.y) + fwidth(h.x) + 1e-4;
  float blade = (1.0 - smoothstep(width - aaB, width + aaB, abs(side))) * smoothstep(0.16, 0.16 + aaB, h.x);
  float trim = (1.0 - smoothstep(0.022, 0.022 + aaB, abs(side + width + 0.075))) * smoothstep(0.30, 0.30 + aaB, h.x);
  vec2 l = vec2(q.x + q.y * 0.325, q.y);
  float aaL = fwidth(l.x) + fwidth(l.y) + 1e-4;
  float strokes = 1.0 - smoothstep(-aaL, aaL, max(abs(abs(l.x) - 0.19) - 0.085, abs(l.y) - 0.34));
  vec3 hexCol = mix(mix(uWhite, uBlade, trim * 0.9), uBlade, blade);
  vec3 penCol = mix(uDark, uLime, strokes);
  vec3 body = mix(penCol, hexCol, step(0.5, vPanel.y));
  float seam = 1.0 - smoothstep(0.03, 0.03 + max(aaE, 0.02), edge);
  diffuseColor.rgb = mix(body, vec3(0.012, 0.014, 0.018), seam * 0.92);
`;

/** Panel, print and accent colours of the standard ball. */
const STANDARD = STANDARD_BALL.split(',') as [string, string, string];
const SKIN = /^#[0-9a-f]{6},#[0-9a-f]{6},#[0-9a-f]{6}$/i;

/** Least difference in luminance between panels and print for the ball to read in flight. */
const MIN_CONTRAST = 0.1;
const luminance = (c: Color): number => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

/** A footballer carries the ball: where the picture shows it instead of where the simulation left it. */
export interface BallGrip {
  position: Vector3;
  /** How far the hand has turned since it took the ball. */
  turn: Quaternion;
  /** 0 = still where the simulation holds it, 1 = in the visible hands. */
  weight: number;
}

/**
 * The match ball and its contact shadow. A pure function of `snapshot.ball` and of the hands that carry it; rests on the
 * spot without a snapshot.
 */
export class BallView implements GameSystem {
  readonly object = new Group();
  private readonly ball: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly shadow: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly rest: BallState = { pos: { x: 0, y: BALL.radius, z: 11 }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, rot: { x: 0.18, y: 0.3, z: 0.1, w: 0.93 }, inNet: false, held: false };

  private readonly colors = { uWhite: { value: new Color(STANDARD[0]) }, uDark: { value: new Color(STANDARD[1]) }, uLime: { value: new Color(STANDARD[2]) }, uBlade: { value: new Color(STANDARD[1]) } };

  constructor() {
    const material = new MeshStandardMaterial({ roughness: 0.3, metalness: 0 });
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.colors, { uSurface: surfaceUniform });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPanel; varying vec4 vPanel;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanel = aPanel;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPanel; uniform vec3 uWhite, uDark, uLime, uBlade;' + SURFACE_GLSL)
        .replace('#include <color_fragment>', PRINT)
        // Thermo-bonded panels: a fine grain under a clear coat, rubbed dull along the seams.
        .replace('#include <normal_fragment_maps>', /* glsl */ `
vec4 grain = surfaceAt(vPanel.zw * 1.6, ${SURFACE.leather});
normal = carve(normal, -vViewPosition, vPanel.zw * 1.6, grain.xy * 0.45);
diffuseColor.rgb *= 0.9 + 0.14 * grain.w;
roughnessFactor = clamp(roughnessFactor + 0.25 * grain.z + 0.3 * seam, 0.14, 1.0);`);
    };
    this.ball = new Mesh(ballGeometry(), material);
    this.ball.castShadow = true;
    this.ball.receiveShadow = true;
    this.ball.name = 'ball';
    leaveTrace(this.ball);
    this.shadow = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: { uAlpha: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float uAlpha; void main() { float r = length(vUv); gl_FragColor = vec4(0.0, 0.012, 0.01, uAlpha * (1.0 - smoothstep(0.35, 1.0, r))); }',
    }));
    this.shadow.renderOrder = 1;
    this.object.add(this.shadow, this.ball);
  }

  /** Paint the ball with `panel,print,accent` colours, e.g. `setSkin('#F4C430,#2B1D06,#FFF4C8')`. Anything else is the standard ball. */
  setSkin(skin: string): void {
    const [panel, print, accent] = SKIN.test(skin) ? skin.split(',') : STANDARD;
    this.colors.uWhite.value.set(panel!);
    this.colors.uDark.value.set(print!);
    this.colors.uLime.value.set(accent!);
    // Dark print on dark panels would leave a black dot in the air: then the blades take the accent colour.
    const { uWhite, uDark, uLime, uBlade } = this.colors;
    uBlade.value.copy(Math.abs(luminance(uWhite.value) - luminance(uDark.value)) < MIN_CONTRAST ? uLime.value : uDark.value);
  }

  /** Hands that carry the ball in this frame, or null. The simulation, and with it every replay, knows nothing about them. */
  grip: BallGrip | null = null;

  /** World position of the ball as drawn. */
  get position(): Vector3 { return this.ball.position; }

  update(frame: FrameContext): void {
    const b = frame.snapshot?.ball ?? this.rest;
    this.ball.position.set(b.pos.x, b.pos.y, b.pos.z);
    this.ball.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w);
    if (this.grip) {
      this.ball.position.lerp(this.grip.position, this.grip.weight);
      this.ball.quaternion.premultiply(this.grip.turn);
    }
    const at = this.ball.position;
    const h = Math.max(0, at.y - BALL.radius);
    this.shadow.position.set(at.x, 0.012, at.z);
    this.shadow.scale.setScalar(BALL.radius * (4 + h * 1.8));
    this.shadow.material.uniforms.uAlpha!.value = 0.7 / (1 + h * 3);
    this.shadow.visible = at.z > -7;
  }

  /** Draw the ball `k` times its size on the spot and as it is on the goal line, always on the same path. After `update`. */
  enlarge(k: number): void {
    const at = this.ball.position, size = 1 + (k - 1) * Math.min(1, Math.max(0, at.z / SPOT.z));
    this.ball.scale.setScalar(size);
    at.y += BALL.radius * (size - 1);
    this.shadow.scale.multiplyScalar(size);
  }

  dispose(): void {
    this.ball.geometry.dispose();
    this.ball.material.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }
}
