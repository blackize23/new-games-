/**
 * Models travel packed: a static server may not compress `.glb` files, and numbers compress badly as they are stored. The production
 * build (`tools/vite/packModels.ts`) writes every column of a table as differences between rows, byte by byte, and compresses the lot.
 * Nothing is lost: what comes out is the `.glb`, byte for byte.
 *
 * Layout after gzip: magic, number of tables, 4 words per table (offset, rows, bytes per row, bytes per number), file.
 */
export const PACK_MAGIC = 0x5031314d; // "M11P"
/** First word of every `.glb`. */
const GLB_MAGIC = 0x46546c67;
/** Words that describe one table. */
export const TABLE_WORDS = 4;

/** True when the browser can open packed models. */
export const canUnpack = (): boolean => typeof DecompressionStream === 'function';

/** Bytes of a gzip file. A server that announced the compression has had it undone by the browser already. */
async function inflate(data: ArrayBuffer): Promise<ArrayBuffer> {
  const [a, b] = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  if (a !== 0x1f || b !== 0x8b) return data;
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Put the tables of a packed file back in their place. */
export function restore(packed: ArrayBuffer): ArrayBuffer {
  const view = new DataView(packed);
  if (packed.byteLength < 8 || view.getUint32(0, true) !== PACK_MAGIC) throw new Error('not a packed model');
  const tables = view.getUint32(4, true);
  const from = 8 + tables * TABLE_WORDS * 4;
  const source = new Uint8Array(packed, from), file = source.slice();
  for (let t = 0; t < tables; t++) {
    const [offset, rows, stride, size] = [0, 1, 2, 3].map((w) => view.getUint32(8 + (t * TABLE_WORDS + w) * 4, true)) as [number, number, number, number];
    for (let column = 0; column < stride; column += size) {
      const plane = offset + column * rows;
      let value = 0;
      for (let row = 0; row < rows; row++) {
        for (let b = 0, add = 0; b < size; b++) { add |= source[plane + b * rows + row]! << (b * 8); if (b === size - 1) value = (value + add) | 0; }
        for (let b = 0; b < size; b++) file[offset + row * stride + column + b] = value >> (b * 8);
      }
    }
  }
  return file.buffer;
}

/** The `.glb` inside a downloaded packed model; rejects anything else, such as the page that some servers send for a missing file. */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const file = restore(await inflate(data));
  if (file.byteLength < 12 || new DataView(file).getUint32(0, true) !== GLB_MAGIC) throw new Error('no model in the pack');
  return file;
}
