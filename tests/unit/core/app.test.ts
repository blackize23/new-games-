import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/core/App';
import type { GameEvents, MatchResult, MatchSetup, ScreenId, Side } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { SaveStore } from '../../../src/core/SaveStore';
import { MatchFlow, type KickFlow } from '../../../src/gameplay/MatchFlow';
import { Shootout } from '../../../src/gameplay/Shootout';
import type { World } from '../../../src/engine/World';
import type { Assets } from '../../../src/engine/Assets';
import type { AudioEngine } from '../../../src/engine/viewContracts';

const FRAME = 1 / 30;

/** The world as App sees it, without a picture: it runs the flow under the same rule as the real one. */
class FakeWorld {
  readonly input = { enabled: false, lastDevice: 'pointer', on: (): (() => void) => () => undefined };
  readonly controllers = { panenkaArmed: false, padDive: (): void => undefined, padShuffle: (): void => undefined };
  readonly screen = { reticle: { x: 0, y: 0 }, ball: { x: 0, y: 0 } };
  readonly projection = { toScreen: (): boolean => true };
  stadium = 'caldera';
  flow: KickFlow | null = null;
  held = false;
  stopped = false;
  /** Frames that go by while the shaders of a match compile. */
  compiling = 0;
  constructor(private readonly tick: (world: FakeWorld) => void) {}
  bindFlow(flow: KickFlow | null): void { this.flow = flow; this.held = flow !== null; }
  play(): void { this.held = false; }
  setPaused(on: boolean): void { this.stopped = on; }
  frame(dt: number): void { if (!this.stopped && !this.held) this.flow?.update(dt); }
  /** Unlike the manual clock, real time does not stop for an `await`. */
  async warmUp(): Promise<void> { for (let i = 0; i < this.compiling; i++) { this.tick(this); await Promise.resolve(); } }
  async setStadium(id: string): Promise<void> { this.stadium = id; }
  setBall(): void { /* no picture */ }
  setTeams(): void { /* no picture */ }
  setHero(): void { /* no picture */ }
  setHeroFocus(): void { /* no picture */ }
  setTrainingTeam(): void { /* no picture */ }
  showMenu(): void { /* no picture */ }
  lightUp(): void { /* no picture */ }
}

/** A device that forgets nothing. */
const shelf = (): Storage => {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); },
    clear: () => data.clear(), key: (i) => [...data.keys()][i] ?? null, get length() { return data.size; },
  };
};

interface Game { app: App; bus: EventBus; world: FakeWorld; log: string[]; step(seconds?: number): void }

/** A game on a given device: opening a second one is reloading the page. */
function open(storage: Storage): Game {
  const bus = new EventBus();
  const log: string[] = [];
  const watch = <K extends keyof GameEvents>(type: K, name: (e: GameEvents[K]) => string): void => { bus.on(type, (e) => { log.push(name(e)); }); };
  watch('app:screen', (e) => `screen ${e.screen}`);
  watch('match:start', () => 'match:start');
  watch('match:stage', (e) => `stage ${e.stage}`);
  let app: App | null = null;
  const frame = (w: FakeWorld): void => { w.frame(FRAME); app?.frame(FRAME); };
  const world = new FakeWorld(frame);
  const audio = { setScene: () => undefined, setPaused: () => undefined, unlock: async () => undefined } as unknown as AudioEngine;
  let seed = 11;
  app = new App({
    bus, world: world as unknown as World, audio, assets: { state: {}, onProgress: () => () => undefined } as unknown as Assets,
    save: new SaveStore(storage), viewport: () => ({ width: 100, height: 100 }), nextSeed: () => seed++, lang: 'es', reducedMotion: false,
  });
  return { app, bus, world, log, step: (seconds = FRAME) => { for (let t = 0; t < seconds; t += FRAME) frame(world); } };
}

/** What a match ends with: five kicks each at most, the losing side misses all of its own. */
const result = (setup: MatchSetup, winner: Side = 'home'): MatchResult => {
  const rules = new Shootout(setup.firstShooter);
  while (!rules.finished) rules.register(rules.shooter === winner);
  return {
    setup, score: rules.score,
    stats: { perfect: { home: 1, away: 0 }, saves: { home: 1, away: 0 }, topCorners: { home: 0, away: 0 }, bestSpeedKmh: { home: 90, away: 80 } },
  };
};

let device: Storage;
let game: Game;
beforeEach(async () => {
  device = shelf();
  game = open(device);
  await game.app.goto('title');
  game.log.length = 0;
});

describe('a flow starts when its screen is up', () => {
  const order = (log: string[], screen: ScreenId): void => {
    expect(log[0]).toBe(`screen ${screen}`);
    expect(log[1]).toBe(screen === 'match' ? 'match:start' : 'stage walkup');
  };

  it('for the first match, a rematch and training, however long the shaders take', async () => {
    const { app, world, log, step } = game;
    world.compiling = 60;
    await app.startMatch({ humans: ['home'], firstShooter: 'home' });
    step();
    order(log, 'match');
    log.length = 0;
    await app.rematch();
    step();
    order(log, 'match');
    log.length = 0;
    await app.startTraining('save');
    step();
    order(log, 'training');
  });

  it('keeps standing still while paused, and plays the intro from its first second', async () => {
    const { app, world, log, step } = game;
    world.compiling = 20;
    await app.startMatch();
    app.pause();
    step(3);
    expect(log).toEqual(['screen match']);
    app.resume();
    step();
    expect(app.hud.stage).toBe('intro');
    expect(app.hud.stageTime).toBeLessThan(0.1);
  });

  it('forgets a match that is still loading when the player goes elsewhere', async () => {
    const { app, world, log, step } = game;
    world.compiling = 10;
    const starting = app.startMatch();
    await Promise.resolve();
    await app.goto('teamselect');
    await starting;
    step(1);
    expect(app.screen).toBe('teamselect');
    expect(app.match).toBeNull();
    expect(log).toEqual(['screen teamselect']);
  });
});

describe('the result of a match', () => {
  /** Start a cup tie and stop right before anybody has won. */
  const tie = async (): Promise<MatchSetup> => {
    await game.app.tournament.start('', 'rookie');
    await game.app.tournament.playNext();
    return game.app.matchSetup!;
  };
  /** The human side of the current tie wins. */
  const win = (setup: MatchSetup): MatchResult => result(setup, setup.humans[0]);

  it('is in the save the moment the shootout is decided', async () => {
    const setup = await tie();
    game.bus.emit('match:decided', win(setup));
    expect(game.app.screen).toBe('match');
    // The tab is closed during the ceremony.
    const next = open(device).app;
    expect(next.tournament.view!.round).toBe(1);
    expect(next.career.matches).toBe(1);
  });

  it('survives leaving the ceremony, and lands on the bracket', async () => {
    const setup = await tie();
    game.bus.emit('match:decided', win(setup));
    game.app.pause();
    await game.app.quit();
    expect(game.app.screen).toBe('tournament');
    expect(game.app.tournament.view!.round).toBe(1);
    expect(game.app.match).toBeNull();
  });

  it('counts a won final as a title from the deciding kick on', async () => {
    await game.app.tournament.start('', 'rookie');
    for (let i = 0; i < 4; i++) {
      if (game.app.screen !== 'tournament') await game.app.goto('tournament');
      await game.app.tournament.playNext();
      game.bus.emit('match:decided', win(game.app.matchSetup!));
      if (i < 3) { game.bus.emit('match:end', win(game.app.matchSetup!)); game.step(); expect(game.app.screen).toBe('results'); }
    }
    await game.app.quit();
    const next = open(device).app;
    expect(next.tournament.view!.status).toBe('champion');
    expect(next.career.titles).toBe(1);
    expect(next.career.matches).toBe(4);
  });

  it('is recorded once, whoever announces it', async () => {
    const both = await tie();
    game.bus.emit('match:decided', win(both));
    game.bus.emit('match:end', win(both));
    expect(game.app.career.matches).toBe(1);
    expect(game.app.screen).toBe('match');
    game.step();
    expect(game.app.screen).toBe('results');
    expect(game.app.lastResult!.tournament).toBe('advanced');

    await game.app.goto('tournament');
    await game.app.tournament.playNext();
    game.bus.emit('match:end', win(game.app.matchSetup!));
    expect(game.app.career.matches).toBe(2);
    expect(game.app.tournament.view!.round).toBe(2);
  });

  it('of a quick match stays too, and leads home', async () => {
    await game.app.startMatch({ humans: ['home'] });
    game.bus.emit('match:decided', result(game.app.matchSetup!, 'away'));
    await game.app.quit();
    expect(game.app.screen).toBe('title');
    expect(open(device).app.career.matches).toBe(1);
  });

  it('is not invented when the player leaves an open match', async () => {
    await tie();
    game.step(3);
    await game.app.quit();
    expect(game.app.tournament.view!.round).toBe(0);
    expect(game.app.career.matches).toBe(0);
  });

  it('of a real match reaches the save before the ceremony', async () => {
    const { app, step } = game;
    await app.startMatch({ humans: [], seed: 5 });
    const flow = app.match!;
    expect(flow).toBeInstanceOf(MatchFlow);
    let decidedAt = '';
    game.bus.on('match:decided', () => { decidedAt = app.screen; });
    for (let i = 0; i < 60 * 30 * 10 && !flow.decided; i++) step();
    expect(flow.decided).toBe(true);
    expect(decidedAt).toBe('match');
    expect(app.lastResult!.result.score.winner).toBe(flow.score.winner);
  });
});

describe('a cup tie that is left half way', () => {
  const saved = (): { playing: { kicks: string; resumed: number } | null } => (JSON.parse(device.getItem('m11.tournament')!) as { data: { playing: { kicks: string; resumed: number } | null } }).data;
  const real = (g: Game): MatchFlow => g.world.flow as MatchFlow;
  /** Plays on until so many kicks are settled. The person never dives, and shoots at the middle or wide. */
  const kicks = (g: Game, n: number, wide = false): void => {
    for (let i = 0; i < 60_000 && marks(g).length < n && !real(g).decided; i++) {
      const flow = real(g);
      if (flow.humanRole === 'shooter' && flow.stage === 'ready') { flow.shooterCommands.aim({ x: wide ? 5 : 3, y: 1.8 }); flow.shooterCommands.startRun(); }
      if (flow.humanRole === 'shooter' && flow.view.meter.value > 0.9) flow.shooterCommands.release();
      flow.skip();
      g.step();
    }
  };
  const marks = (g: Game): string[] => { const m = real(g).score.marks; return [...m.home, ...m.away].filter((v): v is 'goal' | 'miss' => v !== null); };
  const score = (g: Game): [number, number] => [real(g).score.home, real(g).score.away];
  const cup = async (): Promise<void> => { await game.app.tournament.start('kites', 'pro'); await game.app.tournament.playNext(); };

  it('goes on at the same score and the same kick after leaving it', async () => {
    await cup();
    kicks(game, 3);
    const before = score(game), setup = real(game).kick;
    expect(setup.index).toBe(2);
    await game.app.quit();
    expect(game.app.tournament.view!.status).toBe('playing');
    expect(game.app.tournament.view!.resume).toEqual(before);
    await game.app.tournament.playNext();
    expect(score(game)).toEqual(before);
    expect(real(game).kick.index).toBe(3);
    expect(marks(game)).toHaveLength(3);
    // Leaving again without a kick changes nothing but the luck of what is left.
    game.step();
    expect(saved().playing).toMatchObject({ resumed: 1 });
    expect(saved().playing!.kicks).toHaveLength(3);
  });

  it('goes on after closing the page, in the middle of a kick that is played again', async () => {
    await cup();
    kicks(game, 4);
    const before = score(game);
    for (let i = 0; i < 4000 && real(game).stage !== 'live'; i++) { if (real(game).humanRole === 'shooter' && real(game).stage === 'ready') real(game).shooterCommands.startRun(); real(game).skip(); game.step(); }
    expect(real(game).stage).toBe('live');
    const later = open(device);
    expect(later.app.tournament.view!.resume).toEqual(before);
    await later.app.goto('title');
    await later.app.tournament.playNext();
    expect(score(later)).toEqual(before);
    expect(real(later).kick.index).toBe(4);
  });

  it('is another throw of the dice every time: the rival never repeats himself', async () => {
    await cup();
    const seen = new Set<string>();
    for (let n = 0; n < 5; n++) {
      game.step();
      const strikes: string[] = [];
      const off = game.bus.on('kick:strike', (e) => { strikes.push(JSON.stringify(e.solution.target)); });
      const flow = real(game);
      for (let i = 0; i < 8000 && strikes.length === 0; i++) { if (flow.humanRole === 'shooter') { if (flow.stage === 'ready') flow.shooterCommands.startRun(); } flow.skip(); game.step(); if (flow.humanRole === 'shooter' && strikes.length) strikes.length = 0; if (flow.decided) break; }
      off();
      seen.add(strikes[0]!);
      // Closing the page before the kick is settled.
      game = open(device);
      await game.app.goto('title');
      await game.app.tournament.playNext();
    }
    expect(seen.size).toBe(5);
  });

  it('counts a ball that is in the air when the player leaves', async () => {
    await cup();
    const flow = real(game);
    for (let i = 0; i < 20_000 && !(flow.humanRole === 'shooter' && flow.view.meter.released); i++) {
      if (flow.humanRole === 'shooter' && flow.stage === 'ready') { flow.shooterCommands.aim({ x: 5, y: 1 }); flow.shooterCommands.startRun(); }
      if (flow.view.meter.value > 0.9) flow.shooterCommands.release();
      flow.skip(); game.step();
    }
    const index = flow.kick.index, heard: string[] = [];
    for (const t of ['kick:strike', 'kick:outcome', 'match:score'] as const) game.bus.on(t, () => { heard.push(t); });
    expect(marks(game)).toHaveLength(index);
    await game.app.quit();
    expect(saved().playing!.kicks).toHaveLength(index + 1);
    expect(saved().playing!.kicks[index]).toBe('0');
    expect(heard).toEqual([]);
  });

  /** Goes on to the next kick of one side, up to a point of the run. */
  const running = (g: Game, role: 'shooter' | 'keeper', until: number): MatchFlow => {
    const flow = real(g);
    for (let i = 0; i < 20_000 && !(flow.humanRole === role && flow.stage === 'live' && flow.view.kicker.run01 >= until); i++) {
      if (flow.humanRole === 'shooter' && flow.stage === 'ready') { flow.shooterCommands.aim({ x: 5, y: 1 }); flow.shooterCommands.startRun(); }
      if (flow.humanRole === 'shooter' && role !== 'shooter' && flow.view.meter.value > 0.9) flow.shooterCommands.release();
      flow.skip(); g.step();
    }
    return flow;
  };
  const leave: Record<string, (g: Game) => Promise<unknown> | void> = { menu: (g) => g.app.quit(), 'closing the page': (g) => g.app.keep() };

  it('counts the shot of a rival who has started his run, whatever way out the goalkeeper takes', async () => {
    for (const [way, out] of Object.entries(leave)) {
      device = shelf(); game = open(device); await game.app.goto('title');
      await cup();
      const flow = running(game, 'keeper', 0.05), { index } = flow.kick;
      expect(flow.view.meter.released, way).toBe(false);
      expect(game.app.leavingCounts, way).toBe(true);
      await out(game);
      expect(saved().playing!.kicks, way).toHaveLength(index + 1);
      // It is what the page finds when it opens again.
      const later = open(device);
      await later.app.goto('title');
      await later.app.tournament.playNext();
      expect(real(later).kick.index, way).toBe(index + 1);
    }
  });

  it('counts a run of the player from the first footfall on, and nothing before it', async () => {
    await cup();
    const flow = running(game, 'shooter', 0.3), { index } = flow.kick;
    expect(game.app.leavingCounts).toBe(true);
    await game.app.quit();
    expect(saved().playing!.kicks).toHaveLength(index + 1);
    await game.app.tournament.playNext();
    for (let i = 0; i < 4000 && real(game).stage !== 'ready'; i++) { real(game).skip(); game.step(); }
    expect(game.app.leavingCounts).toBe(false);
    await game.app.quit();
    expect(saved().playing!.kicks).toHaveLength(index + 1);
  });

  it('never punishes a pause', async () => {
    await cup();
    const flow = running(game, 'keeper', 0.2), { index } = flow.kick;
    game.app.pause(); game.step(2);
    expect(marks(game)).toHaveLength(index);
    game.app.resume(); game.step();
    expect(flow.kick.index).toBe(index);
    expect(flow.stage).toBe('live');
  });

  it('goes on where it was if the page comes back from the background, and says the score', async () => {
    await cup();
    const flow = running(game, 'keeper', 0.2), { index } = flow.kick;
    game.app.keep();
    const heard: string[] = [];
    for (const t of ['match:score', 'match:stage'] as const) game.bus.on(t, () => { heard.push(t); });
    game.step();
    expect(heard.slice(0, 2)).toEqual(['match:score', 'match:stage']);
    expect(flow.stage).toBe('reaction');
    for (let i = 0; i < 4000 && flow.kick.index === index; i++) { flow.skip(); game.step(); }
    expect(flow.kick.index).toBe(index + 1);
    expect(marks(game)).toHaveLength(index + 1);
  });

  it('counts the deciding kick when the page closes on it: an elimination is one', async () => {
    await cup();
    game.step();
    const first = real(game).kick.shooter, me = real(game)['o'].setup.humans[0]!;
    // Three down with two left, or the last chance to stay in: the player misses and closes the page.
    const raw = JSON.parse(device.getItem('m11.tournament')!) as { data: { playing: { kicks: string } } };
    raw.data.playing.kicks = first === me ? '011101' : '1010101';
    device.setItem('m11.tournament', JSON.stringify(raw));
    const later = open(device);
    await later.app.goto('title');
    await later.app.tournament.playNext();
    const flow = running(later, 'shooter', 0.3);
    expect(flow.kick.shooter).toBe(me);
    later.app.keep();
    expect(flow.decided).toBe(true);
    expect(open(device).app.tournament.view!.status).toBe('eliminated');
  });

  it('belongs to the last tab that played it: an older one never writes over it', async () => {
    await cup();
    kicks(game, 1);
    const other = open(device);
    await other.app.goto('title');
    await other.app.tournament.playNext();
    other.step();
    other.bus.emit('match:decided', result(real(other)['o'].setup, real(other)['o'].setup.humans[0] === 'home' ? 'away' : 'home'));
    expect(other.app.tournament.view!.status).toBe('eliminated');
    const lost = device.getItem('m11.tournament');
    // The first tab does not know and plays on to a win.
    kicks(game, 3);
    game.bus.emit('match:decided', result(real(game)['o'].setup, real(game)['o'].setup.humans[0]!));
    expect(device.getItem('m11.tournament')).toBe(lost);
    expect(game.app.tournament.view!.status).toBe('eliminated');
    await game.app.quit();
    expect(open(device).app.tournament.view!.status).toBe('eliminated');
    // The careers of both add up, and that tie counts once.
    expect(open(device).app.career.matches).toBe(1);
  });

  it('that was left for good in one tab does not come back from another', async () => {
    await cup();
    kicks(game, 1);
    const other = open(device);
    await other.app.goto('title');
    other.app.tournament.abandon();
    kicks(game, 2);
    await game.app.quit();
    expect(open(device).app.tournament.view).toBeNull();
  });

  it('keeps sudden death, and counts the whole tie once when it ends', async () => {
    await cup();
    game.step();
    const setup = real(game).kick;
    // Ten goals: level after five each.
    const raw = JSON.parse(device.getItem('m11.tournament')!) as { data: { playing: { kicks: string } } };
    raw.data.playing.kicks = '1111111111';
    device.setItem('m11.tournament', JSON.stringify(raw));
    const later = open(device);
    await later.app.goto('title');
    await later.app.tournament.playNext();
    expect(score(later)).toEqual([5, 5]);
    expect(real(later).score.suddenDeath).toBe(true);
    expect(real(later).kick).toMatchObject({ index: 10, round: 6, shooter: setup.shooter });
    kicks(later, 40, true);
    expect(real(later).decided).toBe(true);
    expect(later.app.tournament.view!.resume).toBeNull();
    expect(saved().playing).toBeNull();
    expect(later.app.career.matches).toBe(1);
    expect(later.app.career.goals).toBeGreaterThanOrEqual(5);
  });

  it('can be a final, and the trophy still comes', async () => {
    await cup();
    const { tournament } = game.app;
    for (let r = 0; r < 3; r++) {
      await tournament.playNext();
      const flow = real(game);
      game.bus.emit('match:decided', result(flow['o'].setup, flow['o'].setup.humans[0]!));
      await game.app.quit();
    }
    expect(tournament.view!.round).toBe(3);
    await tournament.playNext();
    kicks(game, 2);
    const before = score(game);
    const later = open(device);
    await later.app.goto('title');
    expect(later.app.tournament.view!.resume).toEqual(before);
    await later.app.tournament.playNext();
    const flow = real(later);
    expect(flow['o'].setup.stakes).toBe(1);
    later.bus.emit('match:decided', result(flow['o'].setup, flow['o'].setup.humans[0]!));
    expect(later.app.tournament.view!.status).toBe('champion');
  });

  it('starts from zero in the next round, and in another cup', async () => {
    await cup();
    kicks(game, 2);
    const flow = real(game);
    game.bus.emit('match:decided', result(flow['o'].setup, flow['o'].setup.humans[0]!));
    await game.app.quit();
    expect(game.app.tournament.view!.resume).toBeNull();
    await game.app.tournament.playNext();
    expect(marks(game)).toHaveLength(0);
    await game.app.quit();
    await game.app.tournament.start('kites', 'pro');
    expect(game.app.tournament.view!.resume).toBeNull();
  });
});

describe('a career from a newer version', () => {
  it('is kept aside, like every other save', () => {
    const raw = JSON.stringify({ v: 1, data: { lastTeam: 'kites', career: { schema: 99, stats: { matches: 40 } } } });
    const shelfOf = shelf();
    shelfOf.setItem('m11.progress', raw);
    open(shelfOf);
    expect(shelfOf.getItem('m11.progress.bad')).toBe(raw);
  });
});

describe('training', () => {
  it('stores its record when the page may disappear, once, and again only if it grows', async () => {
    const { app } = game;
    await app.startTraining('shoot');
    let writes = 0;
    const save = device.setItem.bind(device);
    device.setItem = (k, v) => { writes++; save(k, v); };
    app.keep();
    expect(writes).toBe(0);
    app.training!.score = 300;
    app.keep();
    app.keep();
    expect(writes).toBe(1);
    expect(open(device).app.career.bestTraining).toBe(300);
    await app.quit();
    expect(writes).toBe(1);
  });
});

describe('a lost picture', () => {
  it('pauses play and stays paused until the player goes on', async () => {
    const { app, step } = game;
    await app.startMatch();
    step();
    app.setPictureLost(true);
    expect(app.paused).toBe(true);
    app.resume();
    expect(app.paused).toBe(true);
    app.setPictureLost(false);
    expect(app.paused).toBe(true);
    app.resume();
    expect(app.paused).toBe(false);
  });

  it('does not let a match that was loading start unseen', async () => {
    const { app, world, log, step } = game;
    world.compiling = 5;
    const starting = app.startMatch();
    await Promise.resolve();
    app.setPictureLost(true);
    await starting;
    step(1);
    expect(app.paused).toBe(true);
    expect(log).toEqual(['screen match']);
  });

  it('in a menu interrupts nothing', () => {
    game.app.setPictureLost(true);
    expect(game.app.paused).toBe(false);
    game.app.setPictureLost(false);
  });
});
