/** Stadium department: venues, pitch, goals and net. */
import type { QualitySettings, StadiumId } from '../core/contracts';
import type { EventBus } from '../core/EventBus';
import type { StadiumView } from '../engine/viewContracts';
import { CALDERA } from './themes/caldera';
import { HARBOR } from './themes/harbor';
import { ROOFTOP } from './themes/rooftop';
import { Venue, type VenueTheme } from './Venue';

export { createNetView } from './net';

const THEMES: Record<StadiumId, VenueTheme> = { caldera: CALDERA, harbor: HARBOR, rooftop: ROOFTOP };

/** Build a stadium. Seats are stored stand by stand: home end first (front row to back), then main stand, popular side and far end. */
export function createStadium(id: StadiumId, quality: QualitySettings, bus: EventBus): StadiumView {
  return new Venue(id, THEMES[id], quality, bus);
}
