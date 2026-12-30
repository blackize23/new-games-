/** Stadium department: venues, pitch, goals and net. */
import type { QualitySettings, QualityTier, StadiumId } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { SeatLayout, StadiumView } from '../engine/viewContracts';
import { CALDERA } from './themes/caldera';
import { HARBOR } from './themes/harbor';
import { ROOFTOP } from './themes/rooftop';
import { assemble, releasePainted, Venue, type Assembly, type VenueTheme } from './Venue';

export { createNetView } from './net';

const THEMES: Record<StadiumId, VenueTheme> = { caldera: CALDERA, harbor: HARBOR, rooftop: ROOFTOP };

/** Work on the seats of a ground that is going up; every `yield` is a place where the page may breathe. */
export type Furnish = (seats: SeatLayout) => Generator<void, void>;

/** Longest stretch of work before the page gets a turn, ms. */
const SLICE = 6;
/** The ground that was prepared ahead, if nobody has moved in yet. */
let ready: Assembly | null = null;
/** The ground that is going up. Whoever asks for the same one waits for the same work. */
let site: { readonly id: StadiumId; readonly tier: QualityTier; done: Promise<boolean> } | null = null;

/**
 * Prepare a stadium in slices of a few milliseconds while the old one is still on screen. The next `createStadium` with the
 * same ground and tier uses it and is then immediate. Skipping this call is always safe.
 *
 * Asking again for the ground that is going up joins the work in progress. Asking for another one replaces it: the older
 * promise resolves to false and there is nothing to move into. Ask again if that ground is still wanted. `furnish` is more
 * work of the same kind that needs the seats, such as the public that will sit in them:
 *
 * ```ts
 * while (wanted === 'harbor' && !(await prepareStadium('harbor', quality, (seats) => prepareCrowd(seats, quality))));
 * ```
 */
export function prepareStadium(id: StadiumId, quality: QualitySettings, furnish?: Furnish): Promise<boolean> {
  const { tier } = quality;
  if (ready?.id === id && ready.tier === tier) return Promise.resolve(true);
  if (site?.id === id && site.tier === tier) return site.done;
  const mine: NonNullable<typeof site> = { id, tier, done: Promise.resolve(false) };
  ready = null;
  site = mine;
  return (mine.done = raise(build(id, quality, furnish), () => site === mine).finally(() => { if (site === mine) site = null; }));
}

function* build(id: StadiumId, quality: QualitySettings, furnish?: Furnish): Generator<void, Assembly> {
  const built = yield* assemble(id, THEMES[id], quality);
  if (furnish) yield* furnish(built.seats);
  return built;
}

/** Do the work with a pause after every slice. False when it was not wanted any more. */
async function raise(work: Generator<void, Assembly>, wanted: () => boolean): Promise<boolean> {
  let since = performance.now();
  for (let step = work.next(); ; step = work.next()) {
    if (step.done) { ready = step.value; return true; }
    if (performance.now() - since < SLICE) continue;
    await new Promise<void>((done) => { setTimeout(done, 0); });
    // Nothing has reached the GPU yet: an abandoned ground is only garbage.
    if (!wanted()) return false;
    since = performance.now();
  }
}

/** Nobody wants to move after all: stop the work and drop the ground prepared ahead. */
export function cancelStadium(): void { ready = site = null; }

/** Nobody will ask for a stadium any more: like `cancelStadium`, and the textures all of them shared go too. */
export function releaseStadiums(): void {
  cancelStadium();
  releasePainted();
}

/** Build a stadium. Seats are stored stand by stand: home end first (front row to back), then main stand, popular side and far end. */
export function createStadium(id: StadiumId, quality: QualitySettings, bus: EventBus): StadiumView {
  const waiting = ready;
  cancelStadium();
  if (waiting?.id === id && waiting.tier === quality.tier) return new Venue(waiting, bus);
  const work = assemble(id, THEMES[id], quality);
  let step = work.next();
  while (!step.done) step = work.next();
  return new Venue(step.value, bus);
}
