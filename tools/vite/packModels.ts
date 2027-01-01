/** Packs the models of the production build for the journey (`src/engine/pack.ts`). The plain `.glb` files stay beside them as a way out. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { PACK_MAGIC, TABLE_WORDS } from '../../src/engine/pack.ts';

/** Parts of a glTF document that say where its numbers are. */
interface Accessor { bufferView?: number; componentType: number; type: keyof typeof WIDTH; count: number; sparse?: { count: number; indices: { bufferView: number; componentType: number }; values: { bufferView: number } } }
interface Gltf { accessors: Accessor[]; bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[] }

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 } as const;
const SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** Tables of a `.glb`: one per buffer view, in bytes from the start of the file. */
function tables(glb: Buffer): number[][] {
  const json = glb.readUInt32LE(12), data = 20 + json + 8;
  const { accessors, bufferViews } = JSON.parse(glb.toString('utf8', 20, 20 + json)) as Gltf;
  const kinds = new Map<number, { row: number; size: number }>();
  const note = (view: number | undefined, type: number, width: number): void => {
    if (view === undefined) return;
    const size = SIZE[type]!, known = kinds.get(view);
    // Several kinds of numbers woven into the same rows are treated as loose bytes.
    kinds.set(view, { row: Math.max(known?.row ?? 0, size * width), size: known && known.size !== size ? 1 : size });
  };
  for (const a of accessors) {
    note(a.bufferView, a.componentType, WIDTH[a.type]);
    if (a.sparse) { note(a.sparse.indices.bufferView, a.sparse.indices.componentType, 1); note(a.sparse.values.bufferView, a.componentType, WIDTH[a.type]); }
  }
  return [...kinds].map(([i, { row, size }]) => {
    const v = bufferViews[i]!, stride = v.byteStride ?? row;
    return [data + (v.byteOffset ?? 0), Math.floor(v.byteLength / stride), stride, stride % size === 0 ? size : 1];
  });
}

/** A `.glb` rearranged for `restore`, before it is compressed. */
export function rearrange(glb: Buffer): Buffer {
  const list = tables(glb), file = Buffer.from(glb);
  for (const [offset, rows, stride, size] of list as [number, number, number, number][]) {
    for (let column = 0; column < stride; column += size) {
      const plane = offset + column * rows;
      for (let row = 0, last = 0; row < rows; row++) {
        let value = 0;
        for (let b = 0; b < size; b++) value |= glb[offset + row * stride + column + b]! << (b * 8);
        for (let b = 0; b < size; b++) file[plane + b * rows + row] = (value - last) >> (b * 8);
        last = value;
      }
    }
  }
  const head = Buffer.alloc(8 + list.length * TABLE_WORDS * 4);
  head.writeUInt32LE(PACK_MAGIC, 0);
  head.writeUInt32LE(list.length, 4);
  list.flat().forEach((n, i) => { head.writeUInt32LE(n, 8 + i * 4); });
  return Buffer.concat([head, file]);
}

/** Build step: `models/<name>.glb` also ships as `models/<name>.bin`. */
export function packModels(names: readonly string[]): Plugin {
  return {
    name: 'm11-pack-models',
    apply: 'build',
    generateBundle() {
      for (const name of names) {
        const glb = readFileSync(resolve('public/models', `${name}.glb`));
        this.emitFile({ type: 'asset', fileName: `models/${name}.bin`, source: gzipSync(rearrange(glb), { level: 9 }) });
      }
    },
  };
}
