import { describe, expect, it } from 'vitest';
import type { GoalPart, Vec2, Vec3 } from '../../../src/core/contracts';
import { BALL, GOAL, SIM_DT } from '../../../src/core/constants';
import { BallSim } from '../../../src/physics/BallSim';
import type { BodyHit, MovingCapsule } from '../../../src/physics/BallSim';
import { FRAME, NET_PANELS } from '../../../src/physics/goalGeometry';
import { WATER } from '../../../src/physics/grounds';
import { PHYSICS } from '../../../src/physics/tuning';
import { R, STILL, energy, flying, length, run, segmentDistance, still, v3 } from './helpers';

const MAX_SPEED = 45;
const REACH = R + GOAL.postRadius;
const BARS: Record<GoalPart, [Vec3, Vec3]> = {
  postL: [v3(-FRAME.x, 0, 0), v3(-FRAME.x, FRAME.y, 0)],
  postR: [v3(FRAME.x, 0, 0), v3(FRAME.x, FRAME.y, 0)],
  bar: [v3(-FRAME.x, FRAME.y, 0), v3(FRAME.x, FRAME.y, 0)],
};
/** Deterministic 0..1 sequence. */
const sequence = (seed: number) => (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const aimed = (from: Vec3, to: Vec3, speed: number): Vec3 => {
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  return v3(((to.x - from.x) / d) * speed, ((to.y - from.y) / d) * speed, ((to.z - from.z) / d) * speed);
};
/** How far the ball surface is beyond the resting net, worst panel. */
const netDepth = (p: Vec3): number => Math.max(...NET_PANELS.map((n) => n.nx * p.x + n.ny * p.y + n.nz * p.z - n.d)) + R;

describe('flight', () => {
  it('starts at rest on the spot and stays there', () => {
    const sim = new BallSim();
    run(sim, 0.5);
    expect(sim.state.pos).toEqual({ x: 0, y: R, z: 11 });
    expect(sim.settled).toBe(true);
  });

  it('follows the exact parabola when drag is negligible', () => {
    const sim = flying(v3(0, 5, 20), v3(0.5, 0, 0));
    run(sim, 0.5);
    expect(sim.state.pos.y).toBeCloseTo(5 - 0.5 * PHYSICS.gravity * 0.25, 1);
  });

  it('gives the same path for any step size', () => {
    const at = (dt: number): Vec3 => {
      const sim = flying(v3(0, R, 11), v3(2, 6, -18), undefined, v3(0, 50, 0));
      run(sim, 0.5, undefined, [], dt);
      return sim.state.pos;
    };
    const a = at(SIM_DT);
    const b = at(1 / 60);
    const c = at(1 / 480);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-9);
    expect(Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z)).toBeLessThan(2e-3);
  });

  it('turns the visible ball with the spin and keeps a unit quaternion', () => {
    const sim = flying(v3(0, 3, 20), STILL, undefined, v3(0, Math.PI, 0));
    run(sim, 0.5);
    const { rot } = sim.state;
    expect(Math.hypot(rot.x, rot.y, rot.z, rot.w)).toBeCloseTo(1, 9);
    expect(rot.y).toBeGreaterThan(0.55);
  });
});

describe('ground', () => {
  it('bounces lower every time, then rolls without slipping and stops', () => {
    const speeds: number[] = [];
    const sim = flying(v3(0, 2, 20), v3(0, 0, -5), { onBounce: (_, s) => speeds.push(s) });
    let rolled = false;
    run(sim, 14, () => {
      const { pos, vel, spin } = sim.state;
      expect(pos.y).toBeGreaterThanOrEqual(R - 1e-9);
      if (pos.y === R && Math.abs(vel.z) > 0.5 && Math.abs(vel.z - R * spin.x) < 0.02) rolled = true;
    });
    expect(speeds.length).toBeGreaterThan(3);
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]!).toBeLessThan(speeds[i - 1]!);
    expect(rolled).toBe(true);
    expect(sim.settled).toBe(true);
    expect(length(sim.state.vel)).toBe(0);
  });

  it('is never crossed at full speed', () => {
    for (let deg = 5; deg <= 90; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const sim = flying(v3(0, 4, 20), v3(0, -Math.sin(a) * MAX_SPEED, -Math.cos(a) * MAX_SPEED));
      run(sim, 1, () => expect(sim.state.pos.y).toBeGreaterThanOrEqual(R - 1e-9));
    }
  });
});

describe('energy', () => {
  it('never grows in flight, on the grass, off the woodwork, boards and walls', () => {
    const next = sequence(7);
    for (let k = 0; k < 250; k++) {
      const from = v3((next() - 0.5) * 8, R + next() * 2, 2 + next() * 9);
      const target = v3((next() - 0.5) * 11, next() * 3.6, 0);
      const spin = v3((next() - 0.5) * 120, (next() - 0.5) * 140, (next() - 0.5) * 60);
      const sim = flying(from, aimed(from, target, 6 + next() * 39), undefined, spin);
      let ceiling = energy(sim);
      run(sim, 3, () => {
        const now = energy(sim);
        expect(now, `shot ${k}`).toBeLessThanOrEqual(ceiling + 1e-3);
        // The net stores energy while it stretches and may return part of it, but never more than the ball brought.
        const onNet = sim.state.pos.z < 0 && sim.state.pos.z > -3.5;
        if (!onNet) ceiling = now;
      });
    }
  });

  it('the net only returns a walking pace', () => {
    for (const speed of [12, 24, 36, 45]) {
      const sim = flying(v3(0.4, 1.3, 1), v3(0, 0, -speed));
      let touched = false;
      run(sim, 2, () => {
        touched ||= sim.state.inNet;
        if (touched) expect(sim.state.vel.z).toBeLessThan(1.3);
      });
      expect(touched).toBe(true);
    }
  });
});

describe('woodwork', () => {
  it.each<[GoalPart, Vec3]>([
    ['postL', v3(-FRAME.x, 1.2, 0)], ['postR', v3(FRAME.x, 1.2, 0)], ['bar', v3(0.7, FRAME.y, 0)],
  ])('reports %s and bounces back lively', (part, point) => {
    const hits: { part: GoalPart; pos: Vec3; speed: number }[] = [];
    const from = v3(point.x, point.y + 0.004, 2);
    const sim = flying(from, v3(0, 0, -25), { onPost: (p, pos, speed) => hits.push({ part: p, pos: { ...pos }, speed }) });
    run(sim, 0.12);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.part).toBe(part);
    expect(hits[0]!.speed).toBeGreaterThan(20);
    expect(hits[0]!.pos.z).toBeCloseTo(GOAL.postRadius, 1);
    expect(sim.state.vel.z).toBeGreaterThan(12);
  });

  it('is never crossed at 45 m/s from any angle, at any step size', () => {
    const next = sequence(21);
    for (const dt of [SIM_DT, 1 / 60, 1 / 30]) {
      for (const [a, b] of Object.values(BARS)) {
        for (let k = 0; k < 120; k++) {
          const s = next();
          const p = v3(a.x + (b.x - a.x) * s, Math.max(R, a.y + (b.y - a.y) * s), 0);
          const angle = (next() - 0.5) * 2.6;
          const lift = (next() - 0.4) * 1.2;
          const off = (next() - 0.5) * 2 * REACH;
          const from = v3(p.x + Math.sin(angle) * 3 + off * Math.cos(angle), Math.max(R, p.y + lift), Math.cos(angle) * 3);
          const sim = flying(from, aimed(from, v3(p.x + off, Math.max(R, p.y), 0), MAX_SPEED));
          let nearest = Infinity;
          run(sim, 0.2, () => {
            for (const [u, w] of Object.values(BARS)) nearest = Math.min(nearest, segmentDistance(sim.state.pos, u, w));
          }, [], dt);
          expect(nearest).toBeGreaterThan(REACH - 2e-3);
        }
      }
    }
  });

  it('can go in off the inside of the post and off the underside of the bar', () => {
    let offPost = 0;
    let offBar = 0;
    for (let k = 0; k <= 40; k++) {
      const x = FRAME.x - REACH + 0.005 + k * 0.004;
      const crossings: boolean[] = [];
      let post = false;
      const sim = flying(v3(0, 1, 11), aimed(v3(0, 1, 11), v3(x, 1.4, 0), 25), {
        onPost: () => { post = true; }, onCross: (_, inside) => crossings.push(inside),
      });
      run(sim, 1.2);
      if (post && crossings.includes(true) && sim.state.pos.z < -R) offPost++;
      const y = FRAME.y - REACH + 0.005 + k * 0.004;
      let bar = false;
      const goal: boolean[] = [];
      const lob = flying(v3(0, 0.4, 5), aimed(v3(0, 0.4, 5), v3(0, y + 0.18, 0), 26), {
        onPost: (part) => { bar = part === 'bar'; }, onCross: (_, inside) => goal.push(inside),
      });
      run(lob, 1.2);
      if (bar && goal.includes(true) && lob.state.pos.z < -R) offBar++;
    }
    expect(offPost).toBeGreaterThan(3);
    expect(offBar).toBeGreaterThan(3);
  });

  it('does not freeze a ball that lands on top of the bar', () => {
    const sim = flying(v3(0, 3.2, 0.02), STILL);
    run(sim, 5);
    expect(sim.state.pos.y).toBeLessThan(FRAME.y + R + 0.01);
    expect(Math.abs(sim.state.pos.z)).toBeGreaterThan(0.1);
  });
});

describe('goal line and net', () => {
  it('moves the ball smoothly inside the net: no pops when a pocket closes', () => {
    for (const x of [-3.45, -3.2, 2.8, 3.4]) {
      for (const y of [R, 0.6, 1.4, 2.25]) {
        for (const speed of [15, 27]) {
          const sim = flying(v3(x * 0.95, y, 0.4), aimed(v3(x * 0.95, y, 0.4), v3(x, y, 0), speed));
          let last = { ...sim.state.pos };
          let before = speed;
          run(sim, 3, () => {
            const { pos: p, vel } = sim.state;
            const moved = Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z);
            expect(moved - Math.max(before, length(vel)) * SIM_DT, JSON.stringify({ x, y, speed, p })).toBeLessThan(0.07);
            before = length(vel);
            last = { ...p };
          });
        }
      }
    }
  });

  it('reports the crossing once, with its position and side', () => {
    const seen: { at: Vec2; inside: boolean }[] = [];
    const listeners = { onCross: (at: Vec2, inside: boolean) => { seen.push({ at: { ...at }, inside }); } };
    run(flying(v3(1, 1, 5), v3(0, 1, -20), listeners), 3);
    run(flying(v3(4.5, 1, 5), v3(0, 1, -20), listeners), 3);
    run(flying(v3(0, 3.4, 5), v3(0, 1, -20), listeners), 3);
    expect(seen.map((s) => s.inside)).toEqual([true, false, false]);
    expect(seen[0]!.at.x).toBeCloseTo(1, 6);
    expect(seen[0]!.at.y).toBeCloseTo(0.94, 1);
  });

  it('holds every shot up to 45 m/s inside and lets it die in the goal', () => {
    for (const speed of [10, 16, 24, 32, MAX_SPEED]) {
      for (const x of [-3.4, -1.7, 0, 2.6, 3.4]) {
        for (const y of [R, 0.7, 1.5, 2.25]) {
          for (const slant of [-0.3, 0, 0.3]) {
            const from = v3(x, y, 0.4);
            const sim = flying(from, v3(slant * speed, 0, -speed * 0.95));
            let entered = false;
            let deepest = 0;
            run(sim, 6, () => {
              const p = sim.state.pos;
              if (p.z < -R) entered = true;
              if (entered && p.z < 0) deepest = Math.max(deepest, netDepth(p));
            });
            if (!entered) continue;
            expect(deepest).toBeLessThanOrEqual(PHYSICS.net.maxBulge + 1e-6);
            const label = JSON.stringify({ speed, x, y, slant, rest: sim.state.pos });
            expect(sim.settled, label).toBe(true);
            expect(sim.state.inNet, label).toBe(true);
            expect(sim.state.pos.z, label).toBeLessThan(0);
            expect(netDepth(sim.state.pos), label).toBeLessThan(0.1);
          }
        }
      }
    }
  });

  it('bulges 0.5 to 0.9 m for hard central shots, more for harder ones', () => {
    const bulge = (speed: number): number => {
      const sim = flying(v3(0, 1.2, 0.3), v3(0, 0, -speed));
      let deepest = 0;
      run(sim, 1, () => { deepest = Math.max(deepest, netDepth(sim.state.pos)); });
      return deepest;
    };
    expect(bulge(16)).toBeGreaterThan(0.45);
    expect(bulge(24)).toBeGreaterThan(bulge(16));
    expect(bulge(36)).toBeGreaterThan(bulge(24));
    expect(bulge(36)).toBeLessThan(0.93);
  });

  it('keeps shots from outside out of the goal: sides, roof and back', () => {
    const next = sequence(99);
    for (let k = 0; k < 300; k++) {
      const to = v3((next() - 0.5) * 7, R + next() * 2.2, -0.2 - next() * 1.8);
      const from = k % 3 === 0 ? v3(6 * (next() < 0.5 ? -1 : 1), 0.4 + next() * 2, -1 - next())
        : k % 3 === 1 ? v3(to.x, 5, -1 + next()) : v3(to.x, 0.3 + next(), -5.5);
      from.z = Math.min(from.z, -0.4);
      const sim = flying(from, aimed(from, to, 5 + next() * 40));
      let shallowest = Infinity;
      run(sim, 3, () => {
        if (sim.state.pos.z < -0.05) shallowest = Math.min(shallowest, netDepth(sim.state.pos));
      });
      expect(shallowest, `ball ${k}`).toBeGreaterThan(2 * R - PHYSICS.net.maxBulgeOutside - 0.01);
      expect(sim.state.inNet).toBe(false);
      if (sim.state.pos.z < 0) expect(netDepth(sim.state.pos)).toBeGreaterThan(R);
    }
  });

  it('reports one net touch per impact and tells inside from outside', () => {
    const touches: boolean[] = [];
    const goal: BallSim = flying(v3(0, 1, 2), v3(0, 0, -25), { onNet: () => touches.push(goal.state.inNet) });
    run(goal, 0.6);
    expect(touches).toEqual([true]);
    touches.length = 0;
    const side: BallSim = flying(v3(4.6, 0.8, 3), v3(-3.5, 3, -17), { onNet: () => touches.push(side.state.inNet) });
    run(side, 0.6);
    expect(touches).toEqual([false]);
  });
});

describe('behind the goal', () => {
  it('stops low misses at the boards and keeps high ones on the set', () => {
    const next = sequence(5);
    const { boards, bounds } = PHYSICS;
    for (let k = 0; k < 200; k++) {
      const wide = 4.2 + next() * 6;
      const from = v3(0, R, 11);
      const over = k % 2 === 0;
      const to = over ? v3((next() - 0.5) * 8, 2.8 + next() * 3, 0) : v3(next() < 0.5 ? -wide : wide, R + next() * 0.6, 0);
      const sim = flying(from, aimed(from, to, 20 + next() * 25));
      let last = { ...sim.state.pos };
      run(sim, 4, () => {
        const p = sim.state.pos;
        expect(p.z).toBeGreaterThanOrEqual(bounds.back + R - 1e-6);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(bounds.halfWidth - R + 1e-6);
        const throughBoards = last.z > boards.z && p.z < boards.z - boards.thickness && Math.max(p.y, last.y) < boards.height - 0.05;
        expect(throughBoards).toBe(false);
        last = { ...p };
      });
    }
  });
});

describe('characters', () => {
  const across = (z: number, radius = 0.09): MovingCapsule => still(v3(-2, 1, z), v3(2, 1, z), radius, 'glove');

  it('meets thin limbs at 45 m/s from any angle at any step size', () => {
    for (const dt of [SIM_DT, 1 / 60]) {
      for (let k = 0; k < 90; k++) {
        const angle = ((k - 45) / 45) * 1.3;
        const hits: string[] = [];
        const from = v3(Math.sin(angle) * 4, 1.02, Math.cos(angle) * 4 + 0.5);
        const sim = flying(from, aimed(from, v3(0, 1.02, 0.5), MAX_SPEED), {
          onBody: (hit) => { hits.push(hit.tag); return { type: 'hold' }; },
        });
        run(sim, 0.2, undefined, [across(0.5)], dt);
        expect(hits).toEqual(['glove']);
        expect(sim.state.held).toBe(true);
      }
    }
  });

  it('sweeps fast limbs: a glove that jumps across the path in one step is still met', () => {
    const glove: MovingCapsule = {
      a: v3(0, 2.0, 5), b: v3(0.2, 2.0, 5), prevA: v3(0, 0.6, 5), prevB: v3(0.2, 0.6, 5), radius: 0.09, tag: 'glove',
    };
    let hit = false;
    const sim = flying(v3(0.1, 1.3, 5.1), v3(0, 0, -20), { onBody: () => { hit = true; return { type: 'ignore' }; } });
    sim.step(SIM_DT, [glove]);
    expect(hit).toBe(true);
  });

  it('describes the contact: normal, speeds, offset', () => {
    let hit: BodyHit | null = null;
    const copy = (h: BodyHit): { type: 'hold' } => {
      hit = { ...h, pos: { ...h.pos }, normal: { ...h.normal }, ballVel: { ...h.ballVel }, bodyVel: { ...h.bodyVel } };
      return { type: 'hold' };
    };
    const speed = 3;
    const body = across(0.5);
    body.prevA.z -= speed * SIM_DT;
    body.prevB.z -= speed * SIM_DT;
    const sim = flying(v3(0.4, 1, 0.75), v3(0, 0, -20), { onBody: copy });
    sim.step(SIM_DT, [body]);
    const got = hit as BodyHit | null;
    expect(got?.index).toBe(0);
    expect(got?.normal.z).toBeCloseTo(1, 2);
    expect(got?.ballVel.z).toBeCloseTo(-20, 0);
    expect(got?.bodyVel.z).toBeCloseTo(speed, 6);
    expect(got?.offset).toBeLessThan(0.1);

    const grazing = flying(v3(0.4, 1 + R + 0.08, 1.5), v3(0, 0, -20), { onBody: copy });
    run(grazing, 0.1, undefined, [across(0.5)]);
    expect((hit as BodyHit | null)?.offset).toBeGreaterThan(0.85);
  });

  it('obeys deflect, ignore and hold', () => {
    const deflected = flying(v3(0, 1, 2), v3(0, 0, -20), { onBody: () => ({ type: 'deflect', velocity: v3(5, 1, -9), spin: v3(0, 0, 4) }) });
    run(deflected, 0.12, undefined, [across(0.5)]);
    expect(deflected.state.vel.x).toBeCloseTo(5, 0);
    expect(deflected.state.vel.z).toBeCloseTo(-9, 0);

    let calls = 0;
    const ignored = flying(v3(0, 1, 2), v3(0, 0, -20), { onBody: () => { calls++; return { type: 'ignore' }; } });
    run(ignored, 0.15, undefined, [across(0.5)]);
    expect(calls).toBe(1);
    expect(ignored.state.pos.z).toBeLessThan(0);

    const held = flying(v3(0, 1, 2), v3(0, 0, -20), { onBody: () => ({ type: 'hold' }) });
    run(held, 0.2, undefined, [across(0.5)]);
    expect(held.settled).toBe(true);
    held.hold(v3(1, 1.4, 0.6));
    expect(held.state.pos).toEqual({ x: 1, y: 1.4, z: 0.6 });
    held.release(v3(0, 2, 6));
    run(held, 0.1);
    expect(held.state.held).toBe(false);
    expect(held.state.pos.z).toBeGreaterThan(1);
  });

  it('bounces off a body by itself when nobody listens', () => {
    const sim = flying(v3(0, 1, 2), v3(0, 0, -30));
    run(sim, 0.3, () => expect(sim.state.pos.z).toBeGreaterThan(0.5), [across(0.5, 0.2)]);
    expect(sim.state.vel.z).toBeGreaterThan(5);
  });
});

describe('determinism and symmetry', () => {
  const shots = (): [Vec3, Vec3][] => {
    const next = sequence(1234);
    return Array.from({ length: 60 }, () => {
      const target = v3((next() - 0.5) * 9, next() * 3, 0);
      return [aimed(v3(0, R, 11), target, 14 + next() * 26), v3((next() - 0.5) * 60, (next() - 0.5) * 120, 0)] as [Vec3, Vec3];
    });
  };

  it('repeats every kick bit by bit, also on a reused simulation', () => {
    const reused = new BallSim();
    for (const [vel, spin] of shots()) {
      const fresh = flying(v3(0, R, 11), vel, undefined, spin);
      reused.reset();
      reused.launch(vel, spin);
      run(fresh, 2.5);
      run(reused, 2.5);
      expect(reused.state).toEqual(fresh.state);
    }
  });

  it('treats left and right exactly alike', () => {
    for (const [vel, spin] of shots()) {
      const right = flying(v3(0, R, 11), vel, undefined, spin);
      const left = flying(v3(0, R, 11), v3(-vel.x, vel.y, vel.z), undefined, v3(spin.x, -spin.y, -spin.z));
      run(right, 2.5, undefined);
      run(left, 2.5, undefined);
      expect(left.state.pos.x).toBeCloseTo(-right.state.pos.x, 9);
      expect(left.state.pos.y).toBeCloseTo(right.state.pos.y, 9);
      expect(left.state.pos.z).toBeCloseTo(right.state.pos.z, 9);
    }
  });
});

describe('water behind the goal', () => {
  const dock = WATER.harbor!;
  const lob = (x: number, water: typeof dock | undefined): { sim: BallSim; splashes: number; bounces: number } => {
    const heard = { splashes: 0, bounces: 0 };
    const sim = new BallSim({ onSplash: (at) => { heard.splashes++; expect(at.y).toBe(dock.level); }, onBounce: () => { heard.bounces++; } }, water);
    sim.launch({ x: x / 0.9, y: 9.5, z: -24 }, { x: 0, y: 0, z: 0 });
    for (let i = 0; i < 600; i++) sim.step(SIM_DT, []);
    return { sim, ...heard };
  };

  it('keeps the ball that falls into it, once, out of sight and at rest', () => {
    const { sim, splashes, bounces } = lob(0, dock);
    expect([splashes, bounces]).toEqual([1, 0]);
    expect(sim.state.pos.y).toBeLessThan(dock.level - BALL.radius);
    expect(sim.state.held).toBe(false);
    expect(sim.settled).toBe(true);
    sim.reset();
    expect(sim.settled).toBe(false);
    expect(sim.state.pos.y).toBe(BALL.radius);
  });

  it('is only where it is: the quay beside it and any other ground are solid', () => {
    for (const { sim, splashes, bounces } of [lob(9, dock), lob(0, undefined)]) {
      expect(splashes).toBe(0);
      expect(bounces).toBeGreaterThan(0);
      expect(sim.state.pos.y).toBeGreaterThan(BALL.radius * 0.9);
    }
  });
});
