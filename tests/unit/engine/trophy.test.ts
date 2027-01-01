import { Mesh, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cupGeometry } from '../../../src/engine/trophyShape';
import { TrophyView } from '../../../src/engine/TrophyView';

describe('the cup', () => {
  it('stays inside its budget and keeps the height that the hands know', () => {
    const view = new TrophyView();
    let draws = 0, triangles = 0;
    view.object.traverse((o) => { if (o instanceof Mesh) { draws++; triangles += o.geometry.getAttribute('position').count / 3; } });
    expect(draws).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThan(12_000);
    const g = cupGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 5);
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.58);
    expect(g.boundingBox!.max.y).toBeLessThan(0.68);
    const normal = g.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 3);
    view.dispose();
  });

  it('follows the hands and their turn, and stands upright again on the plinth', () => {
    const view = new TrophyView(), cup = view.object.children[0]!, plinth = view.object.children[1]!;
    const hands = new Vector3(1, 2, 7.5), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5), grip = new Vector3();
    view.hold(hands, turn);
    view.update(0.1);
    view.object.updateMatrixWorld(true);
    expect(plinth.visible).toBe(false);
    expect(cup.quaternion.angleTo(turn)).toBeCloseTo(0, 5);
    expect(cup.localToWorld(grip.set(0, 0.14, 0)).distanceTo(hands)).toBeLessThan(1e-6);
    view.display({ x: 0, z: 7.5 });
    expect(cup.quaternion.angleTo(new Quaternion())).toBeCloseTo(0, 5);
    expect(plinth.visible).toBe(true);
    view.hide();
    expect(view.object.visible).toBe(false);
  });
});
