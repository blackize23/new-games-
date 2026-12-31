import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../src/core/contracts';
import { NET_PANELS, NET_SHAPE } from '../../../src/physics/goalGeometry';
import { NetSim } from '../../../src/physics/NetSim';
import { solveBallistic } from '../../../src/physics/ballistics';
import { R, STILL, flying, v3 } from './helpers';

const FRAME_DT = 1 / 60;

const farthest = (a: Float32Array, b: Float32Array): number => {
  let max = 0;
  for (let i = 0; i < a.length; i += 3) {
    max = Math.max(max, Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!));
  }
  return max;
};

/** Shoots at the goal and advances ball and cloth together, frame by frame. */
function goal(net: NetSim, at: { x: number; y: number }, seconds: number, each?: (ball: Vec3, t: number) => void, dt = FRAME_DT): void {
  const shot = solveBallistic({ from: v3(0, R, 11), target: at, flightTime: 0.5, sideSpin: 0, topSpin: 0 });
  const ball = flying(v3(0, R, 11), shot.velocity, undefined, shot.spin);
  for (let t = dt; t <= seconds; t += dt) {
    ball.step(dt, []);
    net.step(dt, ball.state.pos, ball.state.vel);
    each?.(ball.state.pos, t);
  }
}

describe.each([1, 2] as const)('NetSim detail %i', (detail) => {
  it('is a sensible mesh around the goal', () => {
    const net = new NetSim(detail);
    const knots = net.positions.length / 3;
    expect(knots).toBeGreaterThan(detail === 1 ? 500 : 1200);
    expect(knots).toBeLessThan(2200);
    expect(net.threads.length % 2).toBe(0);
    const cell = detail === 1 ? 0.24 : 0.16;
    for (let i = 0; i < net.threads.length; i += 2) {
      const a = net.threads[i]! * 3;
      const b = net.threads[i + 1]! * 3;
      expect(Math.max(a, b)).toBeLessThan(net.positions.length);
      const p = net.positions;
      const span = Math.hypot(p[a]! - p[b]!, p[a + 1]! - p[b + 1]!, p[a + 2]! - p[b + 2]!);
      expect(span).toBeGreaterThan(0.01);
      expect(span).toBeLessThan(cell * 1.35);
    }
  });

  it('hangs within a hand of the planes the ball collides with, mirrored left and right', () => {
    const { positions: p } = new NetSim(detail);
    let left = 0;
    let right = 0;
    for (let i = 0; i < p.length; i += 3) {
      const inside = Math.max(...NET_PANELS.map((n) => n.nx * p[i]! + n.ny * p[i + 1]! + n.nz * p[i + 2]! - n.d));
      expect(inside).toBeGreaterThan(-0.17);
      expect(inside).toBeLessThan(0.03);
      expect(p[i + 1]!).toBeGreaterThanOrEqual(0);
      if (p[i]! < 0) left += p[i]! + p[i + 1]! + p[i + 2]!; else right += -p[i]! + p[i + 1]! + p[i + 2]!;
    }
    expect(left).toBeCloseTo(right, 2);
  });

  it('hangs the same every time it is made, whatever happened to the one before', () => {
    const first = new NetSim(detail), shape = Float32Array.from(first.positions);
    goal(first, { x: 1, y: 1.4 }, 1);
    expect(first.positions).not.toEqual(shape);
    const second = new NetSim(detail);
    expect(second.positions).toEqual(shape);
    goal(second, { x: 1, y: 1.4 }, 1);
    expect(second.positions).toEqual(first.positions);
    first.reset();
    expect(first.positions).toEqual(shape);
  });

  it('stays asleep without ball or wind and wakes with wind', () => {
    const net = new NetSim(detail);
    const rest = Float32Array.from(net.positions);
    for (let i = 0; i < 60; i++) net.step(FRAME_DT, v3(0, R, 11), STILL);
    expect(net.energy).toBeLessThan(1e-9);
    expect(farthest(net.positions, rest)).toBeLessThan(1e-4);
    let sway = 0;
    for (let i = 0; i < 240; i++) {
      net.step(FRAME_DT, null, null, 1);
      sway = Math.max(sway, farthest(net.positions, rest));
    }
    expect(sway).toBeGreaterThan(0.03);
    expect(sway).toBeLessThan(0.5);
  });

  it('always keeps the ball on its side of the mesh, corners and slow frames included', () => {
    for (const at of [{ x: 0, y: 1.2 }, { x: 3.3, y: 2.2 }, { x: -3.4, y: R }, { x: 2, y: 2.25 }]) {
      for (const dt of [1 / 144, FRAME_DT, 1 / 30]) {
        const net = new NetSim(detail);
        const p = net.positions;
        let bulge = 0;
        goal(net, at, 1.6, (ball) => {
          if (ball.z > 0) return;
          let nearest = Infinity;
          for (let i = 0; i < p.length; i += 3) {
            nearest = Math.min(nearest, Math.hypot(p[i]! - ball.x, p[i + 1]! - ball.y, p[i + 2]! - ball.z));
          }
          expect(nearest, JSON.stringify({ at, dt, ball })).toBeGreaterThan(R - 0.03);
          bulge = Math.max(bulge, ...NET_PANELS.map((n) => n.nx * ball.x + n.ny * ball.y + n.nz * ball.z - n.d + R));
          // The knot right behind the ball is further out than the ball.
          const n = NET_PANELS[1]!;
          let cover = -Infinity;
          for (let i = 0; i < p.length; i += 3) {
            const dx = p[i]! - ball.x, dy = p[i + 1]! - ball.y, dz = p[i + 2]! - ball.z;
            const out = dx * n.nx + dy * n.ny + dz * n.nz;
            if (Math.hypot(dx - out * n.nx, dy - out * n.ny, dz - out * n.nz) < 0.18) cover = Math.max(cover, out);
          }
          if (ball.y < NET_SHAPE.height - 0.15) expect(cover).toBeGreaterThan(0.03);
        }, dt);
        expect(bulge).toBeGreaterThan(0.1);
      }
    }
  }, 30_000);

  it('ripples far from the impact and comes back to rest', () => {
    const net = new NetSim(detail);
    const rest = Float32Array.from(net.positions);
    let far = 0;
    let peak = 0;
    goal(net, { x: 2.6, y: 1.7 }, 8, (_, t) => {
      peak = Math.max(peak, net.energy);
      if (t > 1.4) return;
      for (let i = 0; i < rest.length; i += 3) {
        if (rest[i]! < 0.6 && rest[i]! > -1 && rest[i + 1]! > 0.6) far = Math.max(far, Math.hypot(net.positions[i + 2]! - rest[i + 2]!, net.positions[i + 1]! - rest[i + 1]!));
      }
    });
    expect(far).toBeGreaterThan(0.06);
    expect(peak).toBeGreaterThan(0.1);
    for (let i = 0; i < 60 * 8; i++) net.step(FRAME_DT, null, null);
    expect(net.energy).toBeLessThan(1e-5);
    expect(farthest(net.positions, rest)).toBeLessThan(0.01);
  });

  it('resets exactly and repeats a goal bit by bit', () => {
    const net = new NetSim(detail);
    const rest = Float32Array.from(net.positions);
    goal(net, { x: 3.2, y: 2.1 }, 1);
    const first = Float32Array.from(net.positions);
    expect(farthest(first, rest)).toBeGreaterThan(0.02);
    net.reset();
    expect(net.positions).toEqual(rest);
    expect(net.energy).toBe(0);
    goal(net, { x: 3.2, y: 2.1 }, 1);
    expect(net.positions).toEqual(first);
  });

  it('looks the same in slow motion', () => {
    const normal = new NetSim(detail);
    const slow = new NetSim(detail);
    goal(normal, { x: 1, y: 1.4 }, 0.75);
    goal(slow, { x: 1, y: 1.4 }, 0.75, undefined, 1 / 720);
    expect(farthest(normal.positions, slow.positions)).toBeLessThan(0.4);
  });

  it('is pushed inwards by a ball that hits the side netting from outside', () => {
    const net = new NetSim(detail);
    const ball = flying(v3(4.6, 0.8, 3), v3(-3.5, 3, -17));
    let dent = 0;
    for (let i = 0; i < 40; i++) {
      ball.step(FRAME_DT, []);
      net.step(FRAME_DT, ball.state.pos, ball.state.vel);
      for (let k = 0; k < net.positions.length; k += 3) {
        const [x, y, z] = [net.positions[k]!, net.positions[k + 1]!, net.positions[k + 2]!];
        if (x > 3 && y > 0.4 && y < 2 && z > -0.9 && z < -0.3) dent = Math.max(dent, NET_SHAPE.halfWidth - x);
      }
    }
    expect(dent).toBeGreaterThan(0.05);
    expect(dent).toBeLessThan(0.6);
  });
});

/** Threads a frame may look at: 11,284 at worst when it was measured, 0.4 ms of a budget of 1.2 on a quiet machine. */
const WORK = 15_000;

describe('cost', () => {
  it('does a bounded amount of work per frame on detail 2, and none asleep', () => {
    const net = new NetSim(2), shot = flying(v3(0.5, 1.4, 3), v3(0, 0, -26));
    let worst = 0;
    const start = performance.now();
    for (let i = 0; i < 240; i++) {
      shot.step(FRAME_DT, []);
      const before = net.work;
      net.step(FRAME_DT, shot.state.pos, shot.state.vel, 0.5);
      worst = Math.max(worst, net.work - before);
    }
    // For the record only: a busy machine is not a slower net.
    console.info(`net: ${worst} threads per frame, ${((performance.now() - start) / 240).toFixed(2)} ms with the ball`);
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(WORK);
    for (let i = 0; i < 1200; i++) net.step(FRAME_DT, null, null);
    const rest = net.work;
    net.step(FRAME_DT, null, null);
    expect(net.work).toBe(rest);
  });
});
