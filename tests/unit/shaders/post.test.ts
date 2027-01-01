import type { DataTexture} from 'three';
import { BoxGeometry, Layers, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3, Vector4, type IUniform } from 'three';
import { describe, expect, it } from 'vitest';
import { Reticle } from '../../../src/engine/markers/Reticle';
import { OVERLAY, overlay } from '../../../src/shaders/post/overlay';
import { rayOf } from '../../../src/shaders/post/space';
import { Temporal } from '../../../src/shaders/post/temporal';
import { leaveTrace } from '../../../src/shaders/post/velocity';
import { SURFACE, surfaceUniform } from '../../../src/shaders/surface';

const box = (): Mesh => new Mesh(new BoxGeometry(), new MeshBasicMaterial());

describe('from the depth buffer back to metres', () => {
  it('finds the point that was drawn, also through a shifted lens', () => {
    const camera = new PerspectiveCamera(40, 0.46, 0.1, 100);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 0.03;
    camera.projectionMatrix.elements[9] = -0.02;
    const at = new Vector3(0.7, -1.2, -9), e = camera.projectionMatrix.elements;
    const ndc = at.clone().applyMatrix4(camera.projectionMatrix), ray = rayOf(camera, new Vector4());
    const near = camera.near, far = camera.far, metres = (near * far) / (far - (ndc.z * 0.5 + 0.5) * (far - near));
    expect(metres).toBeCloseTo(9, 4);
    expect((ndc.x * ray.x + ray.z) * metres).toBeCloseTo(at.x, 5);
    expect((ndc.y * ray.y + ray.w) * metres).toBeCloseTo(at.y, 5);
    expect(e[11]).toBe(-1);
  });
});

describe('the lens of the temporal pass', () => {
  it('visits sixteen different places inside one pixel, and their middle is the middle of it', () => {
    const t = new Temporal(), seen = new Set<string>(), sum = { x: 0, y: 0 };
    for (let i = 0; i < 16; i++) {
      const { x, y } = t.next();
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.5);
      seen.add(`${x},${y}`); sum.x += x / 16; sum.y += y / 16;
    }
    expect(seen.size).toBe(16);
    expect(Math.hypot(sum.x, sum.y)).toBeLessThan(0.07);
    t.dispose();
  });
});

describe('layers of the picture', () => {
  const eye = new Layers();
  it('who moves is in the picture and in the motion vectors', () => {
    const m = box(), moving = new Layers();
    leaveTrace(m);
    moving.set(1);
    expect(m.layers.test(eye)).toBe(true);
    expect(m.layers.test(moving)).toBe(true);
  });

  it('what helps to aim is never part of the scene that is graded, blurred and accumulated', () => {
    const m = box(), over = new Layers();
    over.set(OVERLAY);
    overlay(m);
    for (const o of [m, new Reticle().object]) {
      expect(o.layers.test(eye)).toBe(false);
      expect(o.layers.test(over)).toBe(true);
    }
  });
});

describe('material maps', () => {
  it('are level and half rough until the GPU has worked them out', () => {
    const { value } = surfaceUniform as IUniform<DataTexture>;
    expect((value.image as unknown as { depth: number }).depth).toBe(Object.keys(SURFACE).length);
    expect([...(value.image.data as Uint8Array)].every((v) => v === 128)).toBe(true);
  });
});
