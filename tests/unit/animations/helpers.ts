import { readFileSync } from 'node:fs';
import type { CharacterPose, ClipName, Foot, KickSnapshot, Vec2 } from '../../../src/core/contracts';
import { SIM_DT } from '../../../src/core/constants';
import type { MarkerTable } from '../../../src/animations';
import { sampleTrack } from '../../../src/animations/tracks';
import { KickSim } from '../../../src/gameplay/KickSim';

/** The shipped marker table. */
export const MARKERS = JSON.parse(readFileSync(new URL('../../../public/models/clips.json', import.meta.url), 'utf8')) as MarkerTable;

export interface Script { foot?: Foot; aim?: Vec2; releaseAt?: number; panenka?: boolean; feintAt?: number; diveAt?: number; diveTo?: Vec2; seed?: number; shuffle?: number }

/** Play a scripted kick at the real simulation step and visit every snapshot. */
export function playKick(s: Script, visit: (snap: KickSnapshot, time: number) => void, seconds = 4): KickSim {
  const sim = new KickSim({
    foot: s.foot ?? 'R', shooter: { power: 75, accuracy: 85, curve: 60, composure: 80 }, keeper: { reflexes: 80, reach: 80, reading: 60, composure: 70 },
    seed: s.seed ?? 7, humanShooter: false, humanKeeper: false, difficulty: 'legend', pressure: 0.4,
  });
  sim.aim(s.aim ?? { x: 2.4, y: 1 });
  let time = 0;
  let dived = false;
  for (let i = 0; i < seconds / SIM_DT; i++) {
    if (time > 0.4) sim.startRun();
    sim.shuffle(time > 0.1 && time < 0.9 ? s.shuffle ?? 0 : 0);
    const k = sim.snapshot.kicker;
    if (s.feintAt !== undefined && k.phase === 'runup' && k.run01 >= s.feintAt) sim.feint();
    if (k.run01 >= (s.releaseAt ?? 0.75) && k.phase === 'runup') sim.release({ panenka: s.panenka ?? false });
    if (!dived && s.diveTo && sim.sinceStrike >= (s.diveAt ?? 0)) { sim.dive(s.diveTo); dived = true; }
    sim.step(SIM_DT);
    time += SIM_DT;
    visit(sim.snapshot, time);
  }
  return sim;
}

/** World position of the blended root bone plus the facing: what an eye would notice jumping. */
export function rootOf(p: CharacterPose): { x: number; z: number; yaw: number } {
  let x = 0, z = 0;
  const v = { x: 0, y: 0, z: 0 };
  for (const l of p.layers) { sampleTrack('root', l.clip, l.time, v); x += v.x * l.weight; z += v.z * l.weight; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  return { x: p.position.x + x * c + z * s, z: p.position.z + z * c - x * s, yaw: p.yaw };
}

/** Weights and times per clip. The end of a run-up is by construction the start of every strike, so both map to one key. */
export function layersOf(p: CharacterPose): Map<string, { w: number; t: number }> {
  const out = new Map<string, { w: number; t: number }>();
  for (const l of p.layers) {
    const m = MARKERS[l.clip];
    const strike = l.clip.startsWith('k_strike');
    const run = l.clip.startsWith('k_run');
    const key = strike || run ? `kick_${l.clip.slice(-1)}` : l.clip;
    const t = strike ? l.time + MARKERS[`k_run_${l.clip.slice(-1)}` as ClipName].duration : l.time;
    const loops = m.loop && !strike;
    // A keeper on the turf repeats the last breath of his dive; anim_verify.py proves that both ends of it are one pose.
    const breath = typeof m.breath === 'number' && t > m.duration - m.breath ? m.breath : 0;
    const from = breath ? m.duration - breath : 0, turn = loops ? m.duration : breath;
    out.set(key, { w: l.weight, t: turn ? from + (Math.sin(((t - from) / turn) * Math.PI * 2) * turn) / (Math.PI * 2) : t });
  }
  return out;
}

/** Largest change of layer weight, clip time and root between two consecutive poses. */
export function poseStep(a: ReturnType<typeof capture>, b: ReturnType<typeof capture>): { weight: number; time: number; root: number; yaw: number } {
  let weight = 0, time = 0;
  for (const key of new Set([...a.layers.keys(), ...b.layers.keys()])) {
    const p = a.layers.get(key), q = b.layers.get(key);
    weight = Math.max(weight, Math.abs((p?.w ?? 0) - (q?.w ?? 0)));
    if (p && q) time = Math.max(time, Math.abs(p.t - q.t) * Math.min(p.w, q.w));
  }
  return { weight, time, root: Math.hypot(a.root.x - b.root.x, a.root.z - b.root.z), yaw: Math.abs(a.root.yaw - b.root.yaw) };
}

/** Copy the parts of a reused pose that matter for continuity. */
export const capture = (p: CharacterPose): { layers: ReturnType<typeof layersOf>; root: ReturnType<typeof rootOf>; y: number } => ({ layers: layersOf(p), root: rootOf(p), y: p.position.y });
