import type { App } from '../core/App';
import type { ScreenParams } from '../core/AppApi';
import type { CaptainStyle, KickSnapshot, MatchSetup, MatchStage, ScoreState, ScreenId, Settings } from '../core/contracts';
import { clock } from '../core/tween';
import type { Loop } from './Loop';
import type { Renderer } from './Renderer';
import { isSoftwareGpu } from './quality';
import type { KickScript } from './ScriptedKick';
import type { World, WorldStats } from './World';

/** Serializable view of the game for tests. */
export interface CaptureState {
  screen: ScreenId;
  stage: MatchStage | null;
  stageTime: number;
  role: string;
  /** Index of the kick, -1 outside a match. */
  kick: number;
  snapshot: KickSnapshot | null;
  score: ScoreState | null;
  pressure: number;
  paused: boolean;
  /** Second of the champions' song, null outside of their ceremony. */
  ceremony: number | null;
  /** What the player's captain brought to the match. */
  captain: CaptainStyle | null;
  quality: string;
}

/** GPU objects the game did not free when it was torn down. */
export interface GpuLeftovers { geometries: number; textures: number }

/** `window.__M11`: drives the game from tests and capture tools. Present in every build. */
export interface CaptureApi {
  /** Resolves when the critical assets are loaded and the first frame has been drawn. */
  ready: Promise<void>;
  /** Step simulation, views and UI animations; only the last frame is drawn (none with `draw: false`, much faster). */
  advance(seconds: number, fps?: number, draw?: boolean): void;
  goto(screen: ScreenId, params?: ScreenParams): Promise<void>;
  startMatch(partial?: Partial<MatchSetup>): Promise<void>;
  startTraining(mode?: 'shoot' | 'save', keeper?: boolean): Promise<void>;
  state(): CaptureState;
  stats(): WorldStats & { gpu: string; software: boolean };
  settings(patch: Partial<Settings>): void;
  playKick(script: KickScript): void;
  /** Advance until `stage` begins (or the match ends). Returns false on timeout. */
  until(stage: MatchStage, timeout?: number): boolean;
  /** NDC of a world point with the current camera; null when it is behind it. */
  project(x: number, y: number, z: number): { x: number; y: number } | null;
  club(id: string): ReturnType<App['team']>;
  /** Listen to the events of the game. Returns the function that stops listening. */
  on: App['bus']['on'];
  tournament: App['tournament'];
  /** Tear the game down. Returns what the game did not free; three.js itself keeps one placeholder texture. */
  dispose(): GpuLeftovers;
}

declare global { interface Window { __M11?: CaptureApi } }

/** Longest step of the interface clock, seconds. */
const UI_SLICE = 1 / 30;

/** Moves the tweens and the CSS animations with the manual clock, so screenshots do not depend on how fast the machine is. */
class UiClock {
  private attached = false;

  /** Take over from the display clock, going on from where it is. */
  attach(): void { clock.take(); this.attached = true; }

  step(dt: number): void {
    if (this.attached) clock.step(dt);
    for (const a of document.getAnimations()) {
      if (a.playState === 'running') a.pause();
      if (a.playState !== 'paused') continue;
      a.currentTime = Number(a.currentTime ?? 0) + dt * 1000;
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end === 'number' && Number(a.currentTime) >= end) a.finish();
    }
  }
}

/** What the capture API needs. */
export interface CaptureDeps { app: App; world: World; loop: Loop; renderer: Renderer; ready: Promise<void>; dispose(): GpuLeftovers }

/** Publish `window.__M11`. */
export function installCapture({ app, world, loop, renderer, ready, dispose }: CaptureDeps): void {
  const ui = loop.manual ? new UiClock() : null;
  const point = { x: 0, y: 0 };
  // The simulation and the interface move together in short slices, so transitions and their callbacks happen when they should.
  const advance = (seconds: number, fps = 60, draw = true): void => {
    const steps = Math.max(1, Math.round(seconds * fps));
    const slice = Math.max(1, Math.round(UI_SLICE * fps));
    for (let done = 0; done < steps; done += slice) {
      const n = Math.min(slice, steps - done);
      const dt = (seconds * n) / steps;
      loop.advance(dt, fps, draw && done + n >= steps);
      ui?.step(dt);
    }
  };
  window.__M11 = {
    ready: ready.then(() => ui?.attach()).then(() => { if (loop.manual) advance(0); }),
    advance,
    goto: async (screen, params) => { await app.goto(screen, params); },
    startMatch: (partial) => app.startMatch(partial),
    startTraining: (mode, keeper) => app.startTraining(mode, keeper),
    state: () => {
      const flow = app.match ?? app.training;
      return structuredClone({
        screen: app.screen, stage: flow?.stage ?? null, stageTime: flow?.stageTime ?? 0, role: flow?.humanRole ?? 'none', kick: app.match?.kick.index ?? -1,
        snapshot: flow?.view ?? null, score: app.match?.score ?? app.lastResult?.result.score ?? null, pressure: flow?.pressure ?? 0, paused: app.paused, ceremony: app.match?.ceremony ?? null,
        captain: (app.match && app.matchSetup?.captain) ?? null,
        quality: world.tier,
      });
    },
    stats: () => { const gpu = renderer.gpu; return { ...world.stats, gpu, software: isSoftwareGpu(gpu) }; },
    settings: (patch) => app.setSettings(patch),
    playKick: (script) => world.playScript(script),
    until: (stage, timeout = 30) => {
      for (let t = 0; t < timeout; t += 1 / 60) {
        const now = (app.match ?? app.training)?.stage;
        if (now === stage) { advance(0); return true; }
        if (now === undefined) break;
        advance(1 / 60, 60, false);
      }
      advance(0);
      return false;
    },
    project: (x, y, z) => (world.projection.toScreen({ x, y, z }, point) ? { x: point.x, y: point.y } : null),
    club: (id) => app.team(id),
    on: (type, handler) => app.bus.on(type, handler),
    tournament: app.tournament,
    dispose,
  };
}
