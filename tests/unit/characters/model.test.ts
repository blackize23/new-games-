import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPRESSIONS } from '../../../src/characters/assets';
import { FACE_PRESETS } from '../../../src/characters/palette';
import type { AccessoryId } from '../../../src/core/contracts';
import { CAPTAIN_OPTIONS, TEAMS } from '../../../src/tournaments';

/** The parts of a GLB header these tests read. */
interface Gltf {
  nodes: { name: string; mesh?: number }[];
  skins: { joints: number[] }[];
  meshes: { extras?: { targetNames?: string[] }; primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { count: number; bufferView?: number; byteOffset?: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  animations?: { name: string; channels: { target: { node: number } }[] }[];
}

const read = (name: string): { json: Gltf; bytes: number } => {
  const file = readFileSync(new URL(`../../../public/models/${name}`, import.meta.url));
  return { json: JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as Gltf, bytes: file.length };
};
/** Bones src/characters looks up by name. */
const POSED = ['root', 'hips', 'spine', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((s) =>
  ['eye', 'clavicle', 'upperArm', 'foreArm', 'hand', 'fingers1', 'upperLeg', 'lowerLeg', 'foot', 'toes', 'armpit'].map((b) => `${b}_${s}`))];
const BODY = ['skin_head', 'eyes', 'brows', 'mouth', 'shorts', 'socks', 'legs', 'boots'];
const FACE_PARTS = ['skin_head', 'brows', 'mouth', 'fhair_beard', 'fhair_goatee', 'fhair_moustache'];
const WORN: Partial<Record<AccessoryId, string>> = { captain: 'acc_captain', headband: 'acc_headband', wristbands: 'acc_wristbands', nosestrip: 'acc_nosestrip' };

/** What a player may cost. The light one is drawn by phones and by the ten men round a cup, the other only by strong machines from close by. */
const BUDGET = { 'footballer.glb': { bytes: 5_500_000, triangles: 64_000 }, 'footballer-lite.glb': { bytes: 2_600_000, triangles: 28_000 } } as const;

describe.each(['footballer.glb', 'footballer-lite.glb'] as const)('%s', (file) => {
  const { json: model, bytes } = read(file);
  const bones = new Set(model.skins[0]!.joints.map((i) => model.nodes[i]!.name));
  const parts = new Map(model.nodes.filter((n) => n.mesh !== undefined).map((n) => [n.name, model.meshes[n.mesh!]!]));
  const morphs = (part: string): string[] => parts.get(part)?.extras?.targetNames ?? [];
  const triangles = (names: string[]): number => names.reduce((a, n) => a + model.accessors[parts.get(n)!.primitives[0]!.indices]!.count / 3, 0);

  it('has every bone the code poses', () => {
    for (const b of POSED) expect(bones, b).toContain(b);
  });

  it('has every bone the clips move', () => {
    const { json: clips } = read('clips.glb');
    for (const a of clips.animations!) for (const c of a.channels) expect(bones, a.name).toContain(clips.nodes[c.target.node]!.name);
  });

  it('gives every part of a face the expressions and the head presets', () => {
    const wanted = [...EXPRESSIONS, ...Array.from({ length: FACE_PRESETS - 1 }, (_, i) => `face_${i + 1}`)];
    // A morph that moves nothing is not stored: only the head has lids to blink with, only the brows rise with it and they do not breathe.
    const still = (part: string, m: string): boolean => part !== 'skin_head' && (m === 'blink' || (part === 'brows' ? m === 'breath' : m === 'brows'));
    for (const p of FACE_PARTS) for (const m of wanted) if (!still(p, m)) expect(morphs(p), `${p} ${m}`).toContain(m);
    expect(morphs('skin_head')).not.toContain(`face_${FACE_PRESETS}`);
  });

  it('fits the shirt to every build', () => {
    for (const p of ['shirt_short', 'shirt_long', 'shorts']) expect(morphs(p)).toEqual(expect.arrayContaining(['build_lean', 'build_power']));
  });

  it('has a part for everything a look can ask for', () => {
    const looks = TEAMS.flatMap((t) => [...t.players.kickers, t.players.keeper]);
    const names = new Set([...BODY, 'shirt_short', 'shirt_long', 'arms', 'hands', 'gloves', ...Object.values(WORN)]);
    for (const h of [...CAPTAIN_OPTIONS.hair, ...looks.map((p) => p.hair)]) if (h !== 'bald') names.add(`hair_${h}`);
    for (const f of [...CAPTAIN_OPTIONS.facialHair, ...looks.map((p) => p.facialHair)]) if (f !== 'none' && f !== 'stubble') names.add(`fhair_${f}`);
    for (const n of names) expect(parts.has(n), n).toBe(true);
  });

  it('stores strands for hair, brows and beards', () => {
    for (const [name, mesh] of parts) if (/^(f?hair_|brows)/.test(name)) expect(mesh.primitives[0]!.attributes, name).toHaveProperty('TEXCOORD_0');
  });

  it('gives every vertex a normal: one of length zero turns into a block of broken pixels', () => {
    const data = readFileSync(new URL(`../../../public/models/${file}`, import.meta.url));
    const start = 20 + data.readUInt32LE(12) + 8;
    for (const [name, mesh] of parts) {
      const a = model.accessors[mesh.primitives[0]!.attributes.NORMAL!]!, view = model.bufferViews[a.bufferView!]!;
      const from = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? 3;
      let shortest = Infinity;
      for (let i = 0; i < a.count; i++) shortest = Math.min(shortest, Math.hypot(data.readInt8(from + i * step), data.readInt8(from + i * step + 1), data.readInt8(from + i * step + 2)));
      expect(shortest / 127, name).toBeGreaterThan(0.9);
    }
  });

  it('stays inside its budget, file and heaviest player', () => {
    expect(bytes).toBeLessThan(BUDGET[file].bytes);
    const heaviest = (prefix: string): number => Math.max(...[...parts.keys()].filter((n) => n.startsWith(prefix)).map((n) => triangles([n])));
    const head = heaviest('hair_') + heaviest('fhair_') + triangles(Object.values(WORN));
    expect(triangles([...BODY, 'shirt_short', 'arms', 'hands']) + head).toBeLessThan(BUDGET[file].triangles);
    expect(triangles([...BODY, 'shirt_long', 'gloves', 'acc_nosestrip', 'acc_headband']) + heaviest('hair_') + heaviest('fhair_')).toBeLessThan(BUDGET[file].triangles);
  });
});
