import { MeshStandardMaterial, Mesh, type BufferGeometry } from 'three';
import { PITCH } from '../core/constants';
import { FRAME, NET_SHAPE } from '../physics/goalGeometry';
import { Batch, FINISH, type P3 } from './kit/Batch';
import type { VenueUniforms } from './kit/materials';

const WHITE = '#f4f6f7';
const SHADOW = '#5d6a72';

/** Rounded bend: points along the arc between two directions around a corner. */
function bend(corner: P3, from: P3, to: P3, radius: number, steps: number): P3[] {
  const dir = (p: P3): P3 => {
    const d: P3 = [p[0] - corner[0], p[1] - corner[1], p[2] - corner[2]];
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l, d[2] / l];
  };
  const a = dir(from), b = dir(to);
  return Array.from({ length: steps + 1 }, (_, i) => {
    // Quadratic arc: close enough to a circle at this radius and always tangent to both tubes.
    const t = i / steps;
    const p = (1 - t) * (1 - t) * radius, q = t * t * radius;
    return [corner[0] + a[0] * p + b[0] * q, corner[1] + a[1] * p + b[1] * q, corner[2] + a[2] * p + b[2] * q] as P3;
  });
}

/** Continuous tube through points with smooth joints (rings are shared by direction averaging). */
function hose(b: Batch, points: readonly P3[], r: number, sides: number): void {
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1]!, q = points[i]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
    // Overlap by a hair so no light leaks through the outside of a bend.
    const e = 0.004 / l;
    b.tube([p[0] - (q[0] - p[0]) * e, p[1] - (q[1] - p[1]) * e, p[2] - (q[2] - p[2]) * e], q, r, r, sides);
  }
}

/** The woodwork at full detail: tubes, mitred corners, seams, sleeves, sockets, clips, rear frame and its hardware. */
function detailedGoal(b: Batch, sides: number, frame: string): void {
  const { x: X, y: Y, radius: R } = FRAME;
  const back = NET_SHAPE.roofBack, foot = NET_SHAPE.groundBack, r = NET_SHAPE.tubeRadius;
  b.paint(WHITE, FINISH.paint);
  for (const s of [-1, 1]) {
    const x = s * X;
    const elbow = bend([x, Y, 0], [x, 0, 0], [0, Y, 0], 0.075, 5);
    hose(b, [[x, 0, 0], ...elbow], R, sides);
    hose(b, [elbow[5]!, [0, Y, 0]], R, sides);
    // Mitred joint and the seam between the bar halves and the posts.
    b.paint(SHADOW, FINISH.metal);
    b.tube([x, Y - 0.16, 0], [x, Y - 0.154, 0], R + 0.0012, R + 0.0012, sides);
    b.tube([x - s * 0.16, Y, 0], [x - s * 0.154, Y, 0], R + 0.0012, R + 0.0012, sides);
    // Ground sleeve: rubber collar in a steel socket.
    b.paint('#20262b', FINISH.paint);
    b.lathe(x, 0, 0, [[R + 0.05, 0], [R + 0.05, 0.012], [R + 0.016, 0.018], [R + 0.012, 0.05], [R - 0.002, 0.056]], sides);
    b.paint('#8a949e', FINISH.metal);
    b.lathe(x, 0, 0, [[R + 0.085, 0.002], [R + 0.08, 0.01], [R + 0.05, 0.01]], sides);
    for (let i = 0; i < 4; i++) {
      const q = Math.PI / 4 + (i * Math.PI) / 2;
      b.tube([x + Math.cos(q) * 0.128, 0.004, Math.sin(q) * 0.128], [x + Math.cos(q) * 0.128, 0.018, Math.sin(q) * 0.128], 0.011, 0.011, 6, true);
    }
    // Countersunk bolts at the joint, on the goal side.
    for (const [dx, dy] of [[0, -0.1], [0, -0.22], [-s * 0.1, 0], [-s * 0.22, 0]] as const) {
      b.tube([x + dx, Y + dy, -R + 0.002], [x + dx, Y + dy, -R - 0.006], 0.012, 0.012, 6, true);
    }
    // Rear frame: roof tube, elbow, sloping tube, elbow, ground bar.
    b.paint(WHITE, FINISH.paint, 0.86);
    const roof: P3 = [x, back.y, back.z], base: P3 = [x, foot.y + r, foot.z];
    const crest = bend(roof, [x, Y, 0], base, 0.1, 5);
    const heel = bend(base, roof, [0, base[1], base[2]], 0.09, 4);
    // White where the net hangs, the colour of the ground from the knee down: the bar on the grass stays quiet and never
    // breaks into dashes from the far end of the box.
    const knee: P3 = [x, 0.85, back.z + ((foot.z - back.z) * (back.y - 0.85)) / (back.y - base[1])];
    hose(b, [[x, Y, -R * 0.6], ...crest, knee], r, 10);
    b.paint(frame, FINISH.paint);
    hose(b, [knee, ...heel, [0, base[1], base[2]]], r, 10);
    // Straps that tie the net to the frame: what makes the cloth hang from something.
    b.paint('#20262b', FINISH.paint);
    for (let i = 1; i < 7; i++) {
      const t = i / 7, y = back.y + (base[1] - back.y) * t, z = back.z + (base[2] - back.z) * t;
      const l = Math.hypot(base[1] - back.y, base[2] - back.z), dy = ((base[1] - back.y) / l) * 0.014, dz = ((base[2] - back.z) / l) * 0.014;
      b.tube([x, y - dy, z - dz], [x, y + dy, z + dz], r + 0.007, r + 0.007, 8);
      b.box(x - s * (r + 0.02), y, z + 0.004, 0.04, 0.03, 0.022);
    }
    for (const t of [0.3, 0.65]) b.tube([x, Y, back.z * t - 0.014], [x, Y, back.z * t + 0.014], r + 0.007, r + 0.007, 8);
    // Clamps and the turnbuckle that tightens the crest rope.
    b.paint('#8a949e', FINISH.metal);
    b.tube([x, Y, -R - 0.012], [x, Y, -R - 0.05], r + 0.009, r + 0.009, 10, true);
    b.tube([x, back.y - 0.1, back.z - 0.05], [x, back.y - 0.16, back.z - 0.079], r + 0.008, r + 0.008, 10, true);
    b.tube([x - s * 0.05, back.y, back.z], [x - s * 0.2, back.y - 0.004, back.z], 0.011, 0.011, 6, true);
    b.tube([x - s * 0.08, back.y, back.z], [x - s * 0.16, back.y, back.z], 0.019, 0.019, 6, true);
    // Ground anchors of the sloping tube.
    b.box(x + s * 0.02, 0.012, foot.z - 0.05, 0.16, 0.024, 0.12, 'xXYzZ');
    for (const k of [-0.05, 0.05]) b.tube([x + k, 0.02, foot.z - 0.085], [x + k, 0.045, foot.z - 0.085], 0.012, 0.012, 6, true);
    // Net clips along the back of the post.
    b.paint('#dfe5e8', FINISH.paint);
    for (let y = 0.2; y < Y - 0.2; y += 0.32) b.box(x, y, -R - 0.006, 0.022, 0.034, 0.016);
  }
  b.paint(SHADOW, FINISH.metal);
  b.tube([-0.003, Y, 0], [0.003, Y, 0], R + 0.0012, R + 0.0012, sides);
  b.paint('#dfe5e8', FINISH.paint);
  for (let x = -X + 0.3; x < X - 0.2; x += 0.32) b.box(x, Y, -R - 0.006, 0.034, 0.022, 0.016);
  // Pegs that hold the net to the grass between the stanchions.
  b.paint('#8a949e', FINISH.metal);
  for (let x = -X + 0.62; x < X - 0.4; x += 0.62) b.tube([x, 0, foot.z - 0.05], [x, 0.09, foot.z - 0.02], 0.008, 0.008, 4);
}

/** The goal at the other end: a hundred metres away it only needs its outline. */
function distantGoal(b: Batch): void {
  const { x: X, y: Y, radius: R } = FRAME;
  const z = PITCH.length;
  b.paint(WHITE, FINISH.paint);
  for (const s of [-1, 1]) {
    b.tube([s * X, 0, z], [s * X, Y, z], R, R, 6);
    b.path([[s * X, Y, z], [s * X, Y, z - NET_SHAPE.roofBack.z], [s * X, 0, z - NET_SHAPE.groundBack.z]], 0.035, 4);
  }
  b.tube([-X, Y, z], [X, Y, z], R, R, 6);
}

/** Powder-coated aluminium with a soft contact shade towards the grass. */
function goalMaterial(uniforms: VenueUniforms): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, envMapIntensity: 1.25 });
  m.name = 'goal';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = uniforms.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; varying vec4 vTint; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec4 vTint; varying vec3 vAt;')
      .replace('#include <color_fragment>', /* glsl */ `
float scuff = texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y) * 1.7).r;
float low = exp(-vAt.y * 5.0);
// Grass stains and scuffs near the ground, a green bounce above them.
vec3 coat = vTint.rgb * mix(vec3(1.0), vec3(0.66, 0.8, 0.62), low * 0.75);
coat *= 1.0 - 0.35 * smoothstep(0.62, 0.8, scuff) * exp(-vAt.y * 2.2);
coat *= 0.72 + 0.28 * smoothstep(0.0, 0.14, vAt.y);
diffuseColor.rgb = coat;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.24 + 0.22 * scuff + 0.2 * low;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.75 * smoothstep(0.5, 1.0, vTint.w);');
  };
  return m;
}

/** Both goals of the pitch as one mesh. */
export function createGoals(uniforms: VenueUniforms, sides: number, frame: string): Mesh<BufferGeometry, MeshStandardMaterial> {
  const b = new Batch();
  detailedGoal(b, sides, frame);
  distantGoal(b);
  const mesh = new Mesh(b.build(), goalMaterial(uniforms));
  mesh.name = 'goal';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // The far goal stretches the bounds; the near one is in almost every shot anyway.
  mesh.frustumCulled = false;
  return mesh;
}
