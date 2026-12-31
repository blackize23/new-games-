import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType, Vector2, Vector3, type IUniform, type Texture } from 'three';
import type { SpriteAtlas } from './atlas';
import type { CrowdDirector } from './director';
import { packPoses } from './poses';

/** Uniform objects shared by every material of the crowd. */
export interface CrowdUniforms {
  [name: string]: IUniform;
  uTime: IUniform<number>;
  /** Point the heads follow on the ground and part of them that does. */
  uGaze: IUniform<Vector3>;
  /** Home primary, home secondary, away primary, away secondary, linear. */
  uKit: IUniform<Color[]>;
  uPhones: IUniform<number>;
  uFlashes: IUniform<number>;
  uTifo: IUniform<number>;
  /** Start of the smoke and group that lit it. */
  uSmoke: IUniform<Vector2>;
}

/** Colours before the first match. */
const DEFAULT_KIT = ['#E5361B', '#15181C', '#1463E0', '#FFFFFF'] as const;

/** Uniforms bound to the arrays of the director. */
export function crowdUniforms(director: CrowdDirector): CrowdUniforms {
  return {
    uTime: { value: 0 },
    uPose: { value: packPoses() },
    uActs: { value: director.acts },
    uNews: { value: director.news },
    uBurst: { value: director.burst },
    uWave: { value: director.levels.wave },
    uVoice: { value: director.levels.voice },
    uJoy: { value: director.levels.joy },
    uFlags: { value: director.levels.flags },
    uGaze: { value: new Vector3(0, 0, 0.6) },
    uKit: { value: DEFAULT_KIT.map((c) => new Color(c)) },
    uPhones: { value: 0 }, uFlashes: { value: 0 }, uTifo: { value: 0 },
    uSmoke: { value: new Vector2(-1e3, 0) },
  };
}

/** Layer of the sprite atlas. Set `needsUpdate` once it is baked. */
export function spriteTexture(atlas: SpriteAtlas, layer: 'masks' | 'relief'): Texture {
  const t = new DataTexture(atlas[layer], atlas.width, atlas.height, RGBAFormat, UnsignedByteType);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  return t;
}
