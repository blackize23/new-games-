import { PerspectiveCamera, type DataTexture, type Mesh, type MeshLambertMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { KickSnapshot } from '../../../src/core/contracts';
import { QUALITY } from '../../../src/engine/quality';
import type { FrameContext, NetView } from '../../../src/engine/viewContracts';
import { createNetView } from '../../../src/stadium/net';

const DT = 1 / 60;

/** The texture that carries the knots to the GPU: its version counts the uploads. */
function knots(net: NetView): DataTexture {
  const shader = { uniforms: {} as Record<string, { value: DataTexture }>, vertexShader: '', fragmentShader: '' };
  ((net.object.children[0] as Mesh).material as MeshLambertMaterial).onBeforeCompile(shader as never, undefined as never);
  return shader.uniforms.uKnots!.value;
}

function frame(ball: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number } } | null): FrameContext {
  return { dt: DT, realDt: DT, time: 0, pressure: 0, camera: new PerspectiveCamera(), snapshot: ball ? ({ ball } as unknown as KickSnapshot) : null };
}

function run(net: NetView, f: FrameContext, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) net.update(f);
}

/** Largest distance from rest over all knots, m. */
function bulge(net: NetView): number {
  const texels = knots(net).image.data as Float32Array;
  let most = 0;
  for (let i = 3; i < texels.length; i += 4) most = Math.max(most, texels[i]!);
  return most;
}

/** Fly a ball into the back of the net. */
function score(net: NetView): void {
  const ball = { pos: { x: 1, y: 1.4, z: 1 }, vel: { x: 0, y: 0, z: -24 } };
  const f = frame(ball);
  for (let i = 0; i < 12; i++) { ball.pos.z = Math.max(-2.1, ball.pos.z - 24 * DT); net.update(f); }
}

describe('the net on screen', () => {
  it('sends nothing to the GPU while it hangs at rest', () => {
    const net = createNetView(QUALITY.high);
    run(net, frame(null), 1);
    const before = knots(net).version;
    run(net, frame(null), 2);
    expect(knots(net).version).toBe(before);
  });

  it('marks the stretched threads of a goal and falls asleep again', () => {
    const net = createNetView(QUALITY.high);
    score(net);
    expect(bulge(net)).toBeGreaterThan(0.25);
    run(net, frame(null), 12);
    expect(bulge(net)).toBeLessThan(0.05);
    const before = knots(net).version;
    run(net, frame(null), 1);
    expect(knots(net).version).toBe(before);
  });

  it('forgets the bulge on reset', () => {
    const net = createNetView(QUALITY.high);
    score(net);
    net.reset();
    expect(bulge(net)).toBeLessThan(1e-6);
  });
});
