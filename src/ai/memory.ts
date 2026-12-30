import type { ShotStyle, Vec2 } from '../core/contracts';
import { clamp } from '../gameplay/math';

/** One remembered kick of the human shooter. */
export interface KickRecord { initial: Vec2; final: Vec2; style: ShotStyle; feinted: boolean; scored: boolean }

/** Digest of a shooter's habits, 0..1 frequencies weighted towards recent kicks. */
export interface Habits {
  /** Effective number of kicks behind the numbers. */
  weight: number;
  left: number; center: number; right: number;
  /** How often the final side differs from the first aim. */
  switches: number;
  panenka: number;
  feints: number;
  /** Mean height of the final aim and mean distance from the centre of the goal, metres. */
  height: number; width: number;
  /** 0..1 how alike the heights are: 1 = always the same shelf. */
  steady: number;
}

const MAX = 40;
const FADE = 0.86;
/** Spread of heights in metres (1σ) at which there is no habit left. */
const LOOSE = 0.6;
/** Half width of the central zone, metres. */
export const CENTER_ZONE = 1.1;
/** -1 left (−X), 0 centre, 1 right (+X). */
export const zoneOf = (x: number): -1 | 0 | 1 => (x < -CENTER_ZONE ? -1 : x > CENTER_ZONE ? 1 : 0);

const STYLES: readonly ShotStyle[] = ['placed', 'power', 'low', 'high', 'panenka'];
const isVec = (v: unknown): v is Vec2 =>
  typeof v === 'object' && v !== null && Number.isFinite((v as Vec2).x) && Number.isFinite((v as Vec2).y);
const isRecord = (v: unknown): v is KickRecord => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as KickRecord;
  return isVec(r.initial) && isVec(r.final) && STYLES.includes(r.style);
};

/** What rival keepers remember about the human shooter. JSON-safe through toJSON/fromJSON. */
export class ShooterHistory {
  private readonly list: KickRecord[];
  private digest: Habits | null = null;

  constructor(records: readonly KickRecord[] = []) { this.list = records.slice(-MAX); }

  /** Oldest first. */
  get records(): readonly KickRecord[] { return this.list; }

  /** Remember a kick; only the last 40 are kept. */
  add(record: KickRecord): void {
    this.list.push(record);
    if (this.list.length > MAX) this.list.shift();
    this.digest = null;
  }

  /** Recency-weighted habits. */
  habits(): Habits {
    if (this.digest) return this.digest;
    const h: Habits = { weight: 0, left: 0, center: 0, right: 0, switches: 0, panenka: 0, feints: 0, height: 0, width: 0, steady: 0 };
    let w = 1;
    let squares = 0;
    for (let i = this.list.length - 1; i >= 0; i--, w *= FADE) {
      const r = this.list[i]!;
      const z = r.style === 'panenka' ? 0 : zoneOf(r.final.x);
      h.weight += w;
      if (z < 0) h.left += w; else if (z > 0) h.right += w; else h.center += w;
      if (z !== 0 && zoneOf(r.initial.x) !== 0 && z !== zoneOf(r.initial.x)) h.switches += w;
      if (r.style === 'panenka') h.panenka += w;
      if (r.feinted) h.feints += w;
      const y = clamp(r.final.y, 0, 2.6);
      h.height += w * y;
      squares += w * y * y;
      h.width += w * Math.min(3.6, Math.abs(r.final.x));
    }
    if (h.weight > 0) {
      for (const k of ['left', 'center', 'right', 'switches', 'panenka', 'feints', 'height', 'width'] as const) h[k] /= h.weight;
      h.steady = clamp(1 - Math.sqrt(Math.max(0, squares / h.weight - h.height * h.height)) / LOOSE, 0, 1);
    }
    return (this.digest = h);
  }

  /** Plain copy for the save file. */
  toJSON(): KickRecord[] { return this.list.map((r) => ({ ...r, initial: { ...r.initial }, final: { ...r.final } })); }

  /** Rebuild from untrusted data: anything malformed is dropped. */
  static fromJSON(data: unknown): ShooterHistory {
    if (!Array.isArray(data)) return new ShooterHistory();
    return new ShooterHistory(data.filter(isRecord).map((r) => ({
      initial: { x: r.initial.x, y: r.initial.y }, final: { x: r.final.x, y: r.final.y }, style: r.style, feinted: !!r.feinted, scored: !!r.scored,
    })));
  }
}
