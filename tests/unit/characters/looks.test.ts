import { describe, expect, it } from 'vitest';
import { BROW_CONTRAST, clearOf, FACE_PRESETS, HAIR_CONTRAST, hairPalette, IRIS, LIGHT_TIP_CONTRAST, RED_CONTRAST, SKIN_TONES } from '../../../src/characters/palette';
import { CAPTAIN_OPTIONS, TEAMS } from '../../../src/tournaments';
import { colorDistance, toLab } from '../../../src/tournaments/color';
import { UNLOCKABLES } from '../../../src/tournaments/unlockables';

const CAST = TEAMS.flatMap((t) => [...t.players.kickers, t.players.keeper]);
const SKINS = SKIN_TONES.map((_, i) => i);
const inSteps = (v: number, n: number): boolean => Number.isInteger(v) && v >= 0 && v < n;

/** Every colour of hair in the game: the clubs', the captain's free ones and the ones that are earned. */
const HAIR = [...new Set([...CAST.map((p) => p.hairColor), ...CAPTAIN_OPTIONS.hairColors, ...UNLOCKABLES.filter((u) => u.kind === 'hair').map((u) => u.value)].map((c) => c.toLowerCase()))];

describe('looks of the cast', () => {
  it.each(CAST.map((p) => [p.name, p] as const))('%s asks for a head, a skin and hair that exist', (_, p) => {
    expect(inSteps(p.face, FACE_PRESETS)).toBe(true);
    expect(inSteps(p.skin, SKIN_TONES.length)).toBe(true);
    expect(CAPTAIN_OPTIONS.hair).toContain(p.hair);
    expect(CAPTAIN_OPTIONS.facialHair).toContain(p.facialHair);
    for (const a of p.accessories) expect(CAPTAIN_OPTIONS.accessories).toContain(a);
  });

  it('shows every head preset, and none on more than a fifth of the players', () => {
    for (let f = 0; f < FACE_PRESETS; f++) {
      const n = CAST.filter((p) => p.face === f).length;
      expect(n, `face ${f}`).toBeGreaterThan(0);
      expect(n, `face ${f}`).toBeLessThan(CAST.length / 5);
    }
  });

  it('gives the captain only heads that exist, and every head an iris on every skin', () => {
    expect(CAPTAIN_OPTIONS.faces).toBeLessThanOrEqual(FACE_PRESETS);
    expect(CAPTAIN_OPTIONS.skins).toBe(SKIN_TONES.length);
    expect(IRIS).toHaveLength(SKIN_TONES.length);
    for (const row of IRIS) expect(row).toHaveLength(FACE_PRESETS);
  });
});

describe('contrast of hair and brows with the skin', () => {
  it.each(HAIR)('keeps %s apart from every skin', (color) => {
    for (const s of SKINS) {
      const { base } = SKIN_TONES[s]!, h = hairPalette(color, s);
      const [l, a] = toLab(color), hair = a > 0.12 ? RED_CONTRAST : HAIR_CONTRAST, tip = l > 0.72 ? LIGHT_TIP_CONTRAST : hair;
      expect(colorDistance(h.root, base), `roots on skin ${s}`).toBeGreaterThanOrEqual(hair);
      expect(colorDistance(h.tip, base), `tips on skin ${s}`).toBeGreaterThanOrEqual(tip);
      expect(colorDistance(h.browRoot, base), `inner brow on skin ${s}`).toBeGreaterThanOrEqual(BROW_CONTRAST);
      expect(colorDistance(h.browTip, base), `outer brow on skin ${s}`).toBeGreaterThanOrEqual(BROW_CONTRAST);
    }
  });

  it('leaves a colour alone when it already stands out', () => {
    expect(clearOf('#14110f', SKIN_TONES[0]!.base, HAIR_CONTRAST)).toBe('#14110f');
  });

  it('keeps the hue of a colour it has to move', () => {
    const angle = (c: string): number => { const [, a, b] = toLab(c); return Math.atan2(b, a); };
    const ember = '#e2501a', moved = clearOf(ember, SKIN_TONES[4]!.base, HAIR_CONTRAST);
    expect(moved).not.toBe(ember);
    expect(Math.abs(angle(moved) - angle(ember))).toBeLessThan(0.15);
  });

  it('never turns an ember crimson or salmon: root, lock and tip keep one family of reds', () => {
    const hue = (c: string): number => { const [, a, b] = toLab(c); return Math.atan2(b, a); };
    for (const s of SKINS) for (const c of ['#e2501a', '#e04418', '#dd3b15', '#dc3514']) {
      expect(Math.abs(hue(hairPalette(c, s).tip) - hue(c)), `${c} on skin ${s}`).toBeLessThan(0.2);
    }
  });

  it('puts natural brows under dyed hair', () => {
    const pink = hairPalette('#ff4f9a', 1);
    expect(colorDistance(pink.browTip, '#ff4f9a')).toBeGreaterThan(20);
  });
});
