import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { INSTEP_AT } from '../../../src/characters/actor';
import { CharacterAssets, EXPRESSIONS, type PartName } from '../../../src/characters/assets';
import { FACE_PRESETS } from '../../../src/characters/palette';
import type { ClipMarkers, ClipName } from '../../../src/core/contracts';

const file = (path: string): Buffer => readFileSync(new URL(`../../../${path}`, import.meta.url));

/**
 * Box each part must stay in and its longest edge, metres in the rest pose:
 * half width, lowest and highest y, rearmost and foremost z, edge. About two centimetres of slack.
 */
const BOXES: [RegExp, [number, number, number, number, number, number]][] = [
  [/^skin_head$/, [0.145, 1.39, 1.84, -0.145, 0.205, 0.07]],
  [/^(eyes|brows|mouth)$/, [0.105, 1.50, 1.74, 0.05, 0.185, 0.04]],
  [/^hair_/, [0.185, 1.45, 1.90, -0.195, 0.17, 0.05]],
  [/^fhair_/, [0.14, 1.435, 1.66, 0, 0.21, 0.11]],
  [/^acc_(headband|nosestrip)$/, [0.135, 1.58, 1.77, -0.18, 0.205, 0.11]],
  [/^acc_(wristbands|captain)$/, [0.54, 0.98, 1.39, -0.125, 0.095, 0.09]],
  [/^shirt_/, [0.57, 0.815, 1.56, -0.20, 0.185, 0.25]],
  [/^(arms|hands|gloves)$/, [0.66, 0.795, 1.42, -0.10, 0.145, 0.08]],
  [/^(shorts|legs)$/, [0.255, 0.38, 0.965, -0.165, 0.17, 0.14]],
  [/^(socks|boots)$/, [0.215, -0.005, 0.48, -0.14, 0.27, 0.105]],
];

let assets: CharacterAssets;
let parts: PartName[];

beforeAll(async () => {
  const glb = file('public/models/footballer.glb');
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length) as ArrayBuffer, '');
  assets = new CharacterAssets(scene, [], {} as Record<ClipName, ClipMarkers>);
  parts = [];
  scene.traverse((o) => { if ('isSkinnedMesh' in o) parts.push(o.name as PartName); });
});

/** What is wrong with the vertices a geometry uses, with an expression blended in at full strength. */
function faults(name: string, g: BufferGeometry, morph: number): string[] {
  const p = g.getAttribute('position'), d = morph < 0 ? undefined : g.morphAttributes.position![morph]!, index = g.getIndex()!;
  const box = BOXES.find(([r]) => r.test(name));
  if (!box) return ['no box in this test'];
  const [w, y0, y1, z0, z1, longest] = box[1];
  const at = (i: number): [number, number, number] => [p.getX(i) + (d?.getX(i) ?? 0), p.getY(i) + (d?.getY(i) ?? 0), p.getZ(i) + (d?.getZ(i) ?? 0)];
  const out: string[] = [];
  for (let i = 0; i < index.count; i++) {
    const [x, y, z] = at(index.getX(i)), [a, b, c] = at(index.getX(i % 3 === 2 ? i - 2 : i + 1));
    if (!(Math.abs(x) < w && y > y0 && y < y1 && z > z0 && z < z1)) out.push(`vertex ${index.getX(i)} at ${[x, y, z].map((n) => n.toFixed(3)).join(' ')}`);
    if (!(Math.hypot(x - a, y - b, z - c) < longest)) out.push(`edge of ${Math.hypot(x - a, y - b, z - c).toFixed(3)} m at vertex ${index.getX(i)}`);
  }
  return out.slice(0, 3);
}

describe('character geometry', () => {
  it('keeps every vertex of every part in its place, whatever the build, the head and the expression', () => {
    expect(parts.length).toBeGreaterThan(25);
    const found: string[] = [];
    for (const part of parts) for (const build of ['athletic', 'lean', 'power'] as const) for (let face = 0; face < FACE_PRESETS; face++) {
      if (build !== 'athletic' && face > 0) continue;   // builds shape the body, presets the head
      const g = assets.geometry([part], build, face, true);
      for (let m = -1; m < EXPRESSIONS.length; m++) {
        for (const f of faults(part, g, m)) found.push(`${part} ${build} face ${face} ${EXPRESSIONS[m] ?? 'neutral'}: ${f}`);
      }
    }
    expect(found).toEqual([]);
  }, 120_000);   // four million vertices: half a minute when other captures share the machine

  it('strikes the ball with the point the clips were built around', () => {
    const built = /^INSTEP_AT = ([\d.]+)/m.exec(file('tools/blender/build_clips.py').toString('utf8'));
    expect(Number(built?.[1])).toBe(INSTEP_AT);
  });
});
