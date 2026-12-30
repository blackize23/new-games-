/** Stadium department: venues, pitch, goals and net. */
import type { QualitySettings, StadiumId } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { StadiumView } from '../engine/viewContracts';
import { CALDERA } from './themes/caldera';
import { HARBOR } from './themes/harbor';
import { ROOFTOP } from './themes/rooftop';
import { assemble, releasePainted, Venue, type Assembly, type VenueTheme } from './Venue';

export { createNetView } from './net';

const THEMES: Record<StadiumId, VenueTheme> = { caldera: CALDERA, harbor: HARBOR, rooftop: ROOFTOP };

/** Longest stretch of work before the page gets a turn, ms. */
const SLICE = 6;
/** The ground that was prepared ahead, if nobody has moved in yet. */
let ready: Assembly | null = null;
/** Goes up with every request, so that an older one notices it is no longer wanted. */
let request = 0;

/**
 * Prepare a stadium in slices of a few milliseconds while the old one is still on screen. The next `createStadium` with the
 * same ground and tier uses it and is then immediate. Skipping this call is always safe. Resolves to false when a newer
 * request has replaced this one, in which case there is nothing to move into.
 */
export async function prepareStadium(id: StadiumId, quality: QualitySettings): Promise<boolean> {
  if (ready?.id === id && ready.tier === quality.tier) return true;
  const mine = ++request;
  ready = null;
  const work = assemble(id, THEMES[id], quality);
  let since = performance.now();
  for (let step = work.next(); ; step = work.next()) {
    if (step.done) { ready = step.value; return true; }
    if (performance.now() - since < SLICE) continue;
    await new Promise<void>((done) => { setTimeout(done, 0); });
    // Nothing has reached the GPU yet: an abandoned ground is only garbage.
    if (mine !== request) return false;
    since = performance.now();
  }
}

/** Nobody will ask for a stadium any more: drop the one prepared ahead and the textures all of them shared. */
export function releaseStadiums(): void {
  request++;
  ready = null;
  releasePainted();
}

/** Build a stadium. Seats are stored stand by stand: home end first (front row to back), then main stand, popular side and far end. */
export function createStadium(id: StadiumId, quality: QualitySettings, bus: EventBus): StadiumView {
  const waiting = ready;
  request++;
  ready = null;
  if (waiting?.id === id && waiting.tier === quality.tier) return new Venue(waiting, bus);
  const work = assemble(id, THEMES[id], quality);
  let step = work.next();
  while (!step.done) step = work.next();
  return new Venue(step.value, bus);
}
