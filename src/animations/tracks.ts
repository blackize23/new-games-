import type { ClipName, Vec3 } from '../core/contracts';
import { CLIP_TRACKS, TRACK_FPS } from './clipTracks.generated';

/** Which baked clip-space track to read. */
export type TrackKind = 'root' | 'chest' | 'hands' | 'foot';

interface TrackRef { data: number[]; size: 2 | 3; start: number; fps: number; sign: 1 | -1 }

const TABLES: Record<TrackKind, Map<ClipName, TrackRef>> = { root: new Map(), chest: new Map(), hands: new Map(), foot: new Map() };

for (const key of Object.keys(CLIP_TRACKS) as ClipName[]) {
  const track = CLIP_TRACKS[key]!;
  const side = key.slice(-2);
  const twin = side === '_L' ? `${key.slice(0, -1)}R` : side === '_R' ? `${key.slice(0, -1)}L` : null;
  const add = (kind: TrackKind, data: number[] | undefined, size: 2 | 3, start = 0, fps = TRACK_FPS): void => {
    if (!data) return;
    TABLES[kind].set(key, { data, size, start, fps, sign: 1 });
    if (twin) TABLES[kind].set(twin as ClipName, { data, size, start, fps, sign: -1 });
  };
  add('root', track.root, 2);
  add('chest', track.chest, 3);
  add('hands', track.hands, 3);
  add('foot', track.foot?.data, 3, track.foot?.start, track.foot?.fps);
}

/**
 * Clip-space position of a baked track at `time` (clamped, linear). Missing tracks read as the origin,
 * which is correct for clips that never leave their spot.
 */
export function sampleTrack(kind: TrackKind, clip: ClipName, time: number, out: Vec3): Vec3 {
  const ref = TABLES[kind].get(clip);
  out.x = 0; out.y = 0; out.z = 0;
  if (!ref) return out;
  const { data, size } = ref;
  const last = data.length / size - 1;
  const f = Math.min(last, Math.max(0, (time - ref.start) * ref.fps));
  const i = Math.min(Math.floor(f), Math.max(0, last - 1));
  const u = last > 0 ? f - i : 0;
  const a = i * size;
  const b = last > 0 ? a + size : a;
  const mix = (k: number): number => data[a + k]! + (data[b + k]! - data[a + k]!) * u;
  out.x = mix(0) * ref.sign;
  if (size === 3) { out.y = mix(1); out.z = mix(2); } else out.z = mix(1);
  return out;
}
