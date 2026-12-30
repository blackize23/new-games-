import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StadiumId } from '../../../src/core/contracts';
import { EventBus } from '../../../src/core/EventBus';
import { QUALITY } from '../../../src/engine/quality';
import { assemble, Venue, type VenueTheme } from '../../../src/stadium/Venue';

/** Paintings of the boards, screens and banners after they were put up. */
const painted = vi.hoisted(() => ({ times: 0 }));
vi.mock('../../../src/stadium/boards', () => ({ LedBoards: class { mesh = { traverse: () => undefined }; listen(): void {} paint(): void { painted.times++; } dispose(): void {} } }));
vi.mock('../../../src/stadium/screens', () => ({ GiantScreens: class { mesh = {}; paint(): void { painted.times++; } dispose(): void {} } }));

/** Web fonts that arrive when the test says so. */
const fonts = { here: false, check: () => fonts.here, load: () => Promise.resolve([]) };
vi.stubGlobal('document', { fonts });

describe('letters of a ground', () => {
  afterEach(() => { painted.times = 0; fonts.here = false; });

  /** The view alone: a real assembly paints on canvases. */
  const move = async (draft: boolean): Promise<number> => {
    const view = (): object => ({ listen: () => undefined, paint: () => { painted.times++; } });
    const built = { object: { traverse: () => undefined, clear: () => undefined }, uniforms: {}, boards: view(), screens: view(), banners: view(), trash: [], draft };
    const venue = new Venue(built as never, new EventBus());
    await new Promise((done) => { setTimeout(done, 0); });
    venue.dispose();
    return painted.times;
  };

  it('are painted again when it was built before the fonts arrived, even if they are there when somebody moves in', async () => {
    fonts.here = true;
    expect(await move(true)).toBe(3);
  });

  it('are left alone when they were right from the start', async () => { expect(await move(false)).toBe(0); });

  it('are looked at before the first one is painted', () => {
    const work = assemble('caldera' satisfies StadiumId, {} as VenueTheme, QUALITY.low), looked = vi.spyOn(fonts, 'check');
    try { work.next(); } catch { /* No canvas here: the paint starts after the question. */ }
    expect(looked).toHaveBeenCalled();
  });
});
