import { Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { CharacterPose, ClipName, KickSetup, KickSnapshot, MatchSetup } from '../../../src/core/contracts';
import { Actors } from '../../../src/engine/Actors';
import { QUALITY } from '../../../src/engine/quality';
import type { CharacterFactory, FrameContext } from '../../../src/engine/viewContracts';
import { getTeam } from '../../../src/tournaments';
import { MARKERS, playKick } from '../animations/helpers';

/** Footballers without a body: they only remember the main clip of their last pose. */
class Stage {
  readonly clips = new Map<string, ClipName>();
  readonly factory: CharacterFactory = {
    markers: MARKERS as CharacterFactory['markers'],
    create: (look) => {
      let name = look.name;
      return {
        object: new Object3D(),
        applyPose: (p: CharacterPose) => { this.clips.set(name, p.layers.reduce((a, l) => (l.weight > a.weight ? l : a)).clip); },
        setLook: (l) => { name = l.name; }, getPoint: (_n, out) => out, setVisible: () => undefined, dispose: () => undefined,
      };
    },
    dispose: () => undefined,
  };
}

/** Final snapshot of a goal low into the corner while the keeper goes the other way. */
function goal(): KickSnapshot {
  const sim = playKick({ aim: { x: 2.8, y: 0.6 }, diveTo: { x: -2.4, y: 0.8 }, diveAt: 0 }, () => undefined);
  expect(sim.snapshot.outcome?.scored).toBe(true);
  return structuredClone(sim.snapshot);
}

/** Clip the shooter performs one second after scoring. */
function celebrate(snapshot: KickSnapshot, setup: MatchSetup, kick: Partial<KickSetup>, importance: number, decisive: boolean): ClipName | undefined {
  const stage = new Stage();
  const actors = new Actors(stage.factory, QUALITY.low);
  actors.setMatch(setup);
  const round = kick.round ?? 1;
  const shooter = kick.shooter ?? 'home';
  actors.setKick({ index: (round - 1) * 2, round, shooter } as KickSetup);
  actors.setState({ stage: 'reaction', stageTime: 0, stageDuration: 3, snapshot, keeperVisible: true });
  actors.react(snapshot, importance, decisive, 1234);
  const frame = { dt: 1, realDt: 1, time: 1, snapshot, pressure: 0, camera: new PerspectiveCamera() } as unknown as FrameContext;
  actors.update(frame);
  return stage.clips.get(setup[shooter].players.kickers[(round - 1) % 5]!.name);
}

const setup = (celebration: ClipName | null): MatchSetup => ({
  mode: 'quick', home: getTeam('caldera'), away: getTeam('kites'), humans: ['home'], difficulty: 'pro', stadium: 'caldera', firstShooter: 'home', seed: 1, stakes: 0.2,
  ...(celebration ? { captain: { celebration, ball: '', title: '' } } : {}),
});

describe('captain celebration', () => {
  const snapshot = goal();
  const CHOICES = ['celebrate_kneeslide', 'celebrate_fistpump', 'celebrate_plane', 'celebrate_shush'] as const;

  it.each(CHOICES)('performs %s whatever the moment', (clip) => {
    for (const importance of [0.05, 0.45, 0.95]) for (const decisive of [false, true]) expect(celebrate(snapshot, setup(clip), {}, importance, decisive)).toBe(clip);
  });

  it('leaves team mates, rivals and matches without a captain to the reaction director', () => {
    const free = celebrate(snapshot, setup(null), { round: 2 }, 0.95, true);
    for (const clip of CHOICES) {
      expect(celebrate(snapshot, setup(clip), { round: 2 }, 0.95, true)).toBe(free);
      expect(celebrate(snapshot, setup(clip), { shooter: 'away' }, 0.95, true)).toBe(celebrate(snapshot, setup(null), { shooter: 'away' }, 0.95, true));
    }
  });
});
