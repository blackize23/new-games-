import { PITCH } from '../core/constants';
import { FINISH, type Batch, type P3 } from './kit/Batch';
import { GLOW_RANGE } from './kit/materials';
import type { BakedLight } from './kit/light';
import { railing } from './kit/stand';

/** Batches the props write to. */
export interface PropBatches { solid: Batch; glow: Batch }

/** Broadcast camera with its zoom lens looking along local +Z, on a tripod. */
export function tripodCamera(out: PropBatches, x: number, y: number, z: number, yaw: number, height = 1.5, pitch = -0.06): void {
  const { solid, glow } = out;
  solid.at(x, y, z, yaw);
  glow.at(x, y, z, yaw);
  solid.paint('#23282d', FINISH.metal);
  for (let i = 0; i < 3; i++) {
    const q = 0.5 + (i * 2 * Math.PI) / 3;
    solid.tube([0, height - 0.18, 0], [Math.cos(q) * 0.55, 0.02, Math.sin(q) * 0.55], 0.028, 0.02, 5);
    solid.tube([0, height * 0.45, 0], [Math.cos(q) * 0.3, height * 0.42, Math.sin(q) * 0.3], 0.012, 0.012, 3);
  }
  solid.tube([0, height * 0.4, 0], [0, height, 0], 0.04, 0.04, 6);
  const tilt = (a: number, b: number): P3 => [0, height + 0.16 + a * Math.cos(pitch) + b * Math.sin(pitch), b * Math.cos(pitch) - a * Math.sin(pitch)];
  solid.paint('#14171a', FINISH.paint);
  solid.box(0, height + 0.05, 0, 0.16, 0.1, 0.2);
  solid.box(0, height + 0.18, -0.06, 0.19, 0.24, 0.42);
  // Box lens, hood and glass.
  solid.box(0, tilt(0.02, 0.4)[1], 0.4, 0.23, 0.23, 0.52);
  solid.paint('#2c3238', FINISH.paint);
  solid.box(0, tilt(0.02, 0.7)[1], 0.71, 0.28, 0.27, 0.12);
  solid.paint('#3b4a63', FINISH.metal);
  solid.disc([0, tilt(0.02, 0.77)[1], 0.775], [0, 0, 1], 0.1, 10);
  // Viewfinder, pan bars and cable.
  solid.paint('#14171a', FINISH.paint);
  solid.box(-0.16, height + 0.36, -0.1, 0.17, 0.13, 0.15);
  solid.tube([0.08, height + 0.05, -0.1], [0.24, height - 0.12, -0.62], 0.014, 0.014, 4);
  solid.tube([-0.08, height + 0.05, -0.1], [-0.24, height - 0.12, -0.62], 0.014, 0.014, 4);
  glow.paint('#ff2a1c', 5 / GLOW_RANGE);
  glow.box(0, height + 0.32, 0.12, 0.03, 0.03, 0.03);
  glow.paint('#7fb0ff', 1.2 / GLOW_RANGE);
  glow.quad([-0.08, height + 0.31, -0.178], [-0.235, height + 0.31, -0.178], [-0.235, height + 0.41, -0.178], [-0.08, height + 0.41, -0.178]);
}

/** Camera crane: a wheeled base, a long counterweighted arm and a hanging camera head. */
export function crane(out: PropBatches, x: number, z: number, yaw: number, reach: number, lift: number): void {
  const { solid, glow } = out;
  solid.at(x, 0, z, yaw);
  glow.at(x, 0, z, yaw);
  solid.paint('#2a3036', FINISH.metal);
  solid.box(0, 0.16, 0, 1.1, 0.12, 1.3);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    solid.tube([sx * 0.55, 0.14, sz * 0.5], [sx * 0.66, 0.14, sz * 0.5], 0.14, 0.14, 10, true);
  }
  for (const s of [-1, 1]) solid.tube([s * 0.32, 0.2, 0.3], [0, 1.45, 0], 0.045, 0.045, 5);
  solid.tube([0, 0.2, -0.4], [0, 1.5, 0], 0.06, 0.05, 6);
  const tip: P3 = [0, 1.5 + lift, reach], tail: P3 = [0, 1.5 - lift * 0.28, -reach * 0.3];
  solid.paint('#c9cfd3', FINISH.metal);
  for (const [dx, dy] of [[-0.09, 0], [0.09, 0], [0, 0.17]] as const) {
    solid.tube([tail[0] + dx, tail[1] + dy, tail[2]], [tip[0] + dx, tip[1] + dy, tip[2]], 0.024, 0.024, 5);
  }
  const n = Math.round(reach * 1.3 * 1.4);
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const p = (t: number, dx: number, dy: number): P3 => [dx, tail[1] + (tip[1] - tail[1]) * t + dy, tail[2] + (tip[2] - tail[2]) * t];
    solid.tube(p(t0, -0.09, 0), p(t1, 0, 0.17), 0.01, 0.01, 3);
    solid.tube(p(t0, 0.09, 0), p(t1, 0, 0.17), 0.01, 0.01, 3);
  }
  solid.paint('#15181b', FINISH.paint);
  solid.box(tail[0], tail[1], tail[2] - 0.1, 0.42, 0.46, 0.4);
  solid.tube(tip, [tip[0], tip[1] - 0.42, tip[2]], 0.03, 0.03, 5);
  solid.box(tip[0], tip[1] - 0.55, tip[2] + 0.04, 0.2, 0.22, 0.4);
  solid.box(tip[0], tip[1] - 0.55, tip[2] + 0.34, 0.15, 0.15, 0.24);
  glow.paint('#ff2a1c', 5 / GLOW_RANGE);
  glow.box(tip[0], tip[1] - 0.42, tip[2] + 0.2, 0.03, 0.03, 0.03);
}

/** Photographers' station: folding stools, long lenses on monopods, open cases, laptops and a jacket left behind. */
export function photoBench(out: PropBatches, x: number, z: number, yaw: number, seats: number, seed: number): void {
  const { solid, glow } = out;
  solid.at(x, 0, z, yaw);
  glow.at(x, 0, z, yaw);
  const step = 0.92;
  for (let i = 0; i < seats; i++) {
    const cx = (i + 0.5 - seats / 2) * step;
    const kind = (i * 7 + seed) % 4;
    // Stool: canvas seat on crossed legs.
    solid.paint(['#9a4a22', '#3f5a70', '#77694c'][(i + seed) % 3]!, FINISH.paint);
    solid.box(cx, 0.43, -0.18, 0.4, 0.035, 0.32);
    solid.paint('#aab2b8', FINISH.metal);
    for (const s of [-1, 1]) {
      solid.tube([cx + s * 0.18, 0, -0.32], [cx + s * 0.18, 0.43, -0.04], 0.013, 0.013, 4);
      solid.tube([cx + s * 0.18, 0, -0.04], [cx + s * 0.18, 0.43, -0.32], 0.013, 0.013, 4);
    }
    if (kind < 2) {
      const h = 0.78 + 0.08 * ((i + seed) % 3);
      solid.paint('#8c949a', FINISH.metal);
      solid.tube([cx, 0, 0.36], [cx, h, 0.33], 0.016, 0.016, 5);
      solid.paint('#15181b', FINISH.paint);
      solid.box(cx, h + 0.09, 0.14, 0.2, 0.16, 0.13);
      solid.box(cx, h + 0.19, 0.14, 0.09, 0.06, 0.1);
      solid.tube([cx, h + 0.08, 0.2], [cx, h + 0.07, 0.36], 0.05, 0.06, 9);
      // White telephoto barrels are the signature of a press pit.
      solid.paint('#e4e5e0', FINISH.paint);
      solid.tube([cx, h + 0.07, 0.36], [cx, h + 0.04, 0.68], 0.068, 0.088, 10);
      solid.paint('#15181b', FINISH.paint);
      solid.tube([cx, h + 0.045, 0.62], [cx, h + 0.042, 0.65], 0.091, 0.091, 10);
      solid.tube([cx, h + 0.04, 0.68], [cx, h + 0.02, 0.86], 0.104, 0.112, 10);
      solid.paint('#2b3b55', FINISH.metal);
      solid.disc([cx, h + 0.032, 0.76], [0, -0.1, 0.99], 0.1, 10);
    } else if (kind === 2) {
      // Hard case with a laptop sending pictures to the desk.
      solid.paint('#3b4249', FINISH.paint);
      solid.box(cx, 0.16, 0.34, 0.52, 0.32, 0.34);
      solid.paint('#aab2b8', FINISH.metal);
      solid.box(cx, 0.335, 0.32, 0.36, 0.02, 0.25);
      const [l, r] = [cx - 0.18, cx + 0.18];
      solid.quad([l, 0.34, 0.455], [r, 0.34, 0.455], [r, 0.57, 0.53], [l, 0.57, 0.53]);
      glow.paint('#a9cdf2', 1.3 / GLOW_RANGE);
      glow.quad([r - 0.015, 0.35, 0.448], [l + 0.015, 0.35, 0.448], [l + 0.015, 0.56, 0.52], [r - 0.015, 0.56, 0.52]);
    } else {
      solid.paint('#d06a2a', FINISH.paint);
      solid.box(cx, 0.47, -0.18, 0.44, 0.06, 0.36);
      solid.box(cx, 0.3, 0.01, 0.4, 0.3, 0.03);
    }
  }
  solid.paint(seed % 2 ? '#8a3a1c' : '#2f4a63', FINISH.paint);
  const bag = (seats / 2) * step + 0.3;
  solid.lathe(bag, 0, 0.05, [[0.2, 0], [0.23, 0.12], [0.2, 0.27], [0.08, 0.33]], 8);
}

/** Corner flag with a cloth that hangs in the breeze. */
export function cornerFlag(b: Batch, x: number, z: number, cloth: string, lean: number): void {
  b.at(x, 0, z, 0);
  b.paint('#e9edf0', FINISH.paint);
  b.tube([0, 0, 0], [0, 1.52, 0], 0.017, 0.015, 6);
  b.paint(cloth, FINISH.paint);
  const n = 5;
  const at = (i: number, low: number): P3 => {
    const t = i / n;
    return [t * 0.42 * Math.cos(lean), 1.5 - low * 0.32 * (1 - t * 0.12) - t * t * 0.1, t * 0.42 * Math.sin(lean) + Math.sin(t * 6) * 0.03 * t];
  };
  for (let i = 0; i < n; i++) {
    b.quad(at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0));
    b.quad(at(i + 1, 1), at(i, 1), at(i, 0), at(i + 1, 0));
  }
}

/** Supporters' flag on a pole: a smooth cloth of `width` × `height` metres in two bands. */
export function poleFlag(b: Batch, x: number, y: number, z: number, pole: number, width: number, height: number, colors: readonly [string, string], phase: number): void {
  b.paint('#c9d1d5', FINISH.metal);
  b.tube([x, y, z], [x, y + pole, z], 0.04, 0.028, 6);
  const nx = 12, ny = 3;
  const strip = (from: number, to: number, side: 1 | -1): void => {
    const first = b.vertices;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const s = i / nx, t = from + ((to - from) * j) / ny;
      const wave = Math.sin(s * 6.2 + phase + t * 0.9) * 0.17 * s * width * 0.5;
      const slope = Math.cos(s * 6.2 + phase + t * 0.9) * 0.75 * s, l = Math.hypot(slope, 1);
      b.vertex(x + 0.03 + s * width * 0.93, y + pole - 0.06 - t * height - s * s * 0.14 * width - Math.abs(wave) * 0.12, z + wave, (-slope / l) * side, 0, side / l, s * width, t * height);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = first + j * (nx + 1) + i, r = p + nx + 1;
      if (side > 0) { b.tri(p, r, r + 1); b.tri(p, r + 1, p + 1); } else { b.tri(p, r + 1, r); b.tri(p, p + 1, r + 1); }
    }
  };
  for (const side of [1, -1] as const) colors.forEach((c, i) => { b.paint(c, FINISH.paint); strip(i * 0.56, i ? 1 : 0.56, side); });
}

/** Marker cone with a match ball resting on it. */
export function ballCone(b: Batch, x: number, z: number, color: string): void {
  b.at(x, 0, z, 0);
  b.paint(color, FINISH.paint);
  b.box(0, 0.012, 0, 0.36, 0.024, 0.36, 'xXYzZ');
  b.lathe(0, 0, 0, [[0.14, 0.02], [0.075, 0.3], [0.07, 0.31]], 12);
  b.paint('#e8ebec', FINISH.paint);
  b.lathe(0, 0, 0, [[0.123, 0.105], [0.108, 0.17]], 12);
  const y = 0.41, r = 0.115;
  for (let j = 0; j < 8; j++) {
    // Dark bands stand for the panels: at this size it only has to read as a football.
    b.paint(j === 2 || j === 5 ? '#23282c' : '#eef0f1', FINISH.paint);
    const a = -Math.PI / 2 + (j * Math.PI) / 8, c = -Math.PI / 2 + ((j + 1) * Math.PI) / 8;
    b.lathe(0, y, 0, [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(c) * r, Math.sin(c) * r]], 12);
  }
}

/** Curved dugout: glazed shell on ribs, a row of padded seats and a light strip. */
export function dugout(out: PropBatches, glass: Batch, lights: BakedLight[], x: number, z: number, yaw: number, length: number, color: string): void {
  const { solid, glow } = out;
  for (const b of [solid, glow, glass]) b.at(x, 0, z, yaw);
  const arc = (r: number): P3[] => Array.from({ length: 7 }, (_, i) => {
    const q = (i / 6) * 1.95;
    return [0, 0.1 + r * Math.sin(q) * 1.18, -0.6 - r * 0.62 * Math.cos(q) + (i > 4 ? (i - 4) * 0.2 : 0)] as P3;
  });
  const curve = arc(1.75);
  const half = length / 2;
  solid.paint('#c9cfd3', FINISH.paint);
  const ribs = Math.round(length / 1.6);
  for (let i = 0; i <= ribs; i++) {
    const px = -half + (length * i) / ribs;
    solid.path(curve.map((p) => [px, p[1], p[2]] as P3), 0.035, 5);
  }
  glass.paint('#9fc4d8');
  for (let i = 1; i < curve.length; i++) {
    const p = curve[i - 1]!, q = curve[i]!;
    glass.quad([-half, p[1], p[2]], [half, p[1], p[2]], [half, q[1], q[2]], [-half, q[1], q[2]]);
  }
  for (const s of [-1, 1]) for (let i = 1; i < curve.length - 1; i++) {
    const p = curve[i - 1]!, q = curve[i]!;
    glass.quad([s * half, p[1], p[2]], [s * half, p[1], -0.5], [s * half, q[1], -0.5], [s * half, q[1], q[2]]);
  }
  solid.paint('#2b3238', FINISH.concrete);
  solid.box(0, 0.06, -0.9, length + 0.2, 0.12, 2.1, 'xXYZ');
  solid.paint(color, FINISH.paint);
  const n = Math.floor(length / 0.62);
  for (let i = 0; i < n; i++) {
    const px = (i + 0.5) * 0.62 - (n * 0.62) / 2;
    solid.box(px, 0.52, -1.2, 0.52, 0.14, 0.5);
    solid.quad([px - 0.26, 0.58, -1.42], [px + 0.26, 0.58, -1.42], [px + 0.23, 1.3, -1.56], [px - 0.23, 1.3, -1.56]);
  }
  const top = curve[4]!;
  glow.paint('#fff0d8', 2.4 / GLOW_RANGE);
  glow.box(0, top[1] - 0.06, top[2] + 0.05, length * 0.8, 0.04, 0.08);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  for (const s of [-0.3, 0.3]) lights.push({ x: x + s * length * cos - sin, y: 1.7, z: z - s * length * sin - cos, color: '#ffe2b8', power: 1.6, reach: 1.8 });
}

/** Players' tunnel: a deep, bright mouth with a canopy, side walls and a rail. */
export function playerTunnel(out: PropBatches, lights: BakedLight[], x: number, z: number, yaw: number, wall: string, trim: string): void {
  const { solid, glow } = out;
  for (const b of [solid, glow]) b.at(x, 0, z, yaw);
  const w = 4.2, h = 2.9, front = 1.8, back = -9;
  const half = w / 2;
  solid.paint(wall, FINISH.paint);
  for (const s of [-1, 1]) {
    solid.box(s * (half + 0.15), h / 2, front / 2, 0.3, h, front, 'xXZ');
    if (s < 0) solid.quad([-half, 0, 0], [-half, 0, back], [-half, h, back], [-half, h, 0], undefined, 6);
    else solid.quad([half, 0, back], [half, 0, 0], [half, h, 0], [half, h, back], undefined, 6);
  }
  solid.paint(trim, FINISH.paint);
  solid.box(0, h + 0.3, front / 2, w + 0.9, 0.6, front + 0.3, 'xXyYZ');
  solid.paint('#f1efe9', FINISH.paint);
  solid.quad([-half, h, back], [half, h, back], [half, h, front], [-half, h, front], undefined, 2, 8);
  solid.quad([-half, 0, back], [half, 0, back], [half, h, back], [-half, h, back], undefined, 3, 2);
  // Rubber floor running out to the grass.
  solid.paint('#1a2024', FINISH.paint, 1.6);
  solid.quad([-half, 0.02, front + 2], [half, 0.02, front + 2], [half, 0.02, back], [-half, 0.02, back], undefined, 2, 10);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const world = (lx: number, y: number, lz: number): P3 => [x + lx * cos + lz * sin, y, z - lx * sin + lz * cos];
  for (let i = 0; i < 4; i++) {
    const lz = 0.6 - i * 2.4;
    glow.paint('#fff2dc', 9 / GLOW_RANGE);
    glow.box(0, h - 0.04, lz, w * 0.62, 0.05, 0.22, 'yzZ');
    const p = world(0, h - 0.4, lz);
    lights.push({ x: p[0], y: p[1], z: p[2], color: '#ffe3b6', power: 3.2, reach: 2.6 });
  }
  const p = world(0, 1.6, front + 1);
  lights.push({ x: p[0], y: p[1], z: p[2], color: '#ffd9a0', power: 1.1, reach: 3 });
  solid.paint(trim, FINISH.paint);
  for (const s of [-1, 1]) solid.path([[s * (half + 0.15), 0, front + 2.2], [s * (half + 0.15), 1, front + 2.2], [s * (half + 0.15), 1, front]], 0.035, 5);
}

/** Stack of speakers hanging from the roof edge. */
export function speakers(b: Batch, x: number, y: number, z: number, yaw: number): void {
  b.at(x, y, z, yaw);
  b.paint('#101316', FINISH.paint);
  for (let i = 0; i < 4; i++) b.box(0, -i * 0.42, i * 0.06 - i * i * 0.03, 0.9, 0.38, 0.5);
  b.paint('#59636b', FINISH.metal);
  for (const s of [-0.35, 0.35]) b.tube([s, 0.2, 0], [s, 1.6, 0], 0.02, 0.02, 3);
}

/** Corner flags of the four corners. */
export function cornerFlags(b: Batch, cloth: string): void {
  let lean = 0.4;
  for (const x of [-PITCH.halfWidth, PITCH.halfWidth]) for (const z of [0, PITCH.length]) cornerFlag(b, x, z, cloth, (lean += 1.3));
}

/** Low crowd barrier around a camera platform. */
export function cameraPlatform(out: PropBatches, x: number, y: number, z: number, yaw: number, width: number): void {
  const { solid } = out;
  solid.at(x, y, z, yaw);
  solid.paint('#343b41', FINISH.paint);
  solid.box(0, -0.06, 0, width, 0.12, 2.2);
  railing(solid, -width / 2, width / 2, 0, 1.05, '#aab3b9', 0.95, 1.2);
}
