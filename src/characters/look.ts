/** Turns a CharacterLook into meshes, materials and colours. */
import * as THREE from 'three';
import type { CharacterLook, FacialHairId } from '../core/contracts';
import { EXPRESSIONS } from './assets';
import type { CharacterAssets, PartName } from './assets';
import { clubOf, crestImage, loadCrest } from './crest';
import { createKitTexture, paintKit } from './kitTexture';
import {
  createAccessoryMaterial, createClothMaterial, createEyeMaterial, createHairMaterial, createMouthMaterial, createSkinMaterial, createZoneMaterial,
} from './materials';
import { leaveTrace } from '../shaders/post/velocity';
import { FACE_PRESETS, hairPalette, IRIS, SKIN_TONES } from './palette';

const SCULPTED_BEARDS: readonly FacialHairId[] = ['goatee', 'beard', 'moustache'];

/**
 * What the shadow map draws footballers with. Left to itself three.js uses one material for everything that casts a shadow, and looks its
 * program up again, with long strings, every time a ball, a body and a face follow one another: five times per frame.
 */
export const SHADOW = { body: new THREE.MeshDepthMaterial(), face: new THREE.MeshDepthMaterial() } as const;

/** Owns the visible meshes of one actor and restyles them in place. */
export class CharacterBody {
  readonly group = new THREE.Group();
  /** Meshes whose expression morphs follow the face. */
  readonly expressive: THREE.SkinnedMesh[] = [];
  private readonly meshes = new Map<string, THREE.SkinnedMesh>();
  private readonly skinHead = createSkinMaterial(true, '#ff5a34');
  private readonly skinBody = createSkinMaterial(false, '#ff5a34');
  private readonly eye = createEyeMaterial();
  private readonly mouth = createMouthMaterial();
  private readonly hair = createHairMaterial();
  private readonly brow = createHairMaterial(true);
  private readonly boots = createZoneMaterial(true);
  private readonly gloves = createZoneMaterial(false);
  private readonly band = createAccessoryMaterial();
  private readonly strip = createAccessoryMaterial();
  private readonly kit: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  private readonly cloth: THREE.MeshStandardMaterial;
  private readonly c = new THREE.Color();
  /** Look on the kit canvas; null after `dispose`, so a late crest is ignored. */
  private dressed: CharacterLook | null = null;
  /** What every mesh is made of, to change its detail without touching the rest. */
  private readonly made = new Map<string, (fine: boolean) => THREE.BufferGeometry>();
  private fine = false;

  constructor(private readonly assets: CharacterAssets, private readonly skeleton: THREE.Skeleton, textureSize: number, private readonly shadows: boolean) {
    this.kit = createKitTexture(textureSize);
    this.cloth = createClothMaterial(this.kit.texture);
  }

  /** Detailed or light geometry; nothing else changes. */
  setFine(fine: boolean): void {
    if (fine === this.fine) return;
    this.fine = fine;
    for (const [slot, m] of this.meshes) m.geometry = this.made.get(slot)!(fine);
  }

  /** Rebuilds everything that depends on the look. */
  apply(look: CharacterLook): void {
    const keeper = look.role === 'keeper';
    const long = keeper || look.accessories.includes('longsleeves');
    const { build } = look;
    const face = THREE.MathUtils.clamp(Math.round(look.face), 0, FACE_PRESETS - 1);
    this.expressive.length = 0;
    const seen = new Set<string>();
    const put = (slot: string, parts: PartName[], material: THREE.Material, expressive = false, banded = false): void => {
      seen.add(slot);
      const make = (fine: boolean): THREE.BufferGeometry => this.assets.geometry(parts, build, face, expressive, banded, fine);
      this.made.set(slot, make);
      const g = make(this.fine);
      let m = this.meshes.get(slot);
      if (!m) {
        m = new THREE.SkinnedMesh(g, material);
        m.name = slot;
        m.frustumCulled = false;
        m.bind(this.skeleton, new THREE.Matrix4());
        leaveTrace(m);
        this.group.add(m);
        this.meshes.set(slot, m);
      }
      m.geometry = g;
      m.material = material;
      m.castShadow = this.shadows && slot !== 'eyes' && slot !== 'mouth' && slot !== 'brows' && slot !== 'strip';
      m.customDepthMaterial = expressive ? SHADOW.face : SHADOW.body;
      m.receiveShadow = this.shadows;
      if (expressive) {
        if (!m.morphTargetInfluences || m.morphTargetInfluences.length !== EXPRESSIONS.length) m.updateMorphTargets();
        this.expressive.push(m);
      }
    };

    put('head', ['skin_head'], this.skinHead.material, true);
    put('eyes', ['eyes'], this.eye.material);
    put('mouth', ['mouth'], this.mouth, true);
    const fuzzy = SCULPTED_BEARDS.includes(look.facialHair);
    put('brows', fuzzy ? ['brows', `fhair_${look.facialHair}`] : ['brows'], this.brow.material, true);
    if (look.hair !== 'bald') put('hair', [`hair_${look.hair}`], this.hair.material, false, look.accessories.includes('headband'));
    put('kit', [long ? 'shirt_long' : 'shirt_short', 'shorts', 'socks'], this.cloth);
    put('skin', keeper ? ['legs'] : long ? ['legs', 'hands'] : ['legs', 'arms', 'hands'], this.skinBody.material);
    put('boots', ['boots'], this.boots.material);
    if (keeper) put('gloves', ['gloves'], this.gloves.material);
    const bands: PartName[] = [];
    if (look.accessories.includes('headband')) bands.push('acc_headband');
    if (look.accessories.includes('wristbands') && !long) bands.push('acc_wristbands');
    if (look.accessories.includes('captain') && !long) bands.push('acc_captain');
    if (bands.length) put('bands', bands, this.band);
    if (look.accessories.includes('nosestrip')) put('strip', ['acc_nosestrip'], this.strip);
    for (const [slot, m] of this.meshes) if (!seen.has(slot)) { this.group.remove(m); this.meshes.delete(slot); this.made.delete(slot); }

    this.paint(look, long);
  }

  private paint(look: CharacterLook, long: boolean): void {
    const skin = THREE.MathUtils.clamp(Math.round(look.skin), 0, SKIN_TONES.length - 1);
    const tone = SKIN_TONES[skin]!, hair = hairPalette(look.hairColor, skin);
    const { c } = this;
    for (const s of [this.skinHead, this.skinBody]) {
      s.material.color.set(tone.base);
      s.uniforms.uLip.value.set(tone.lip);
      s.uniforms.uBlush.value.set(tone.blush);
      // The sides of a mohawk are clipped down to the roots: natural hair, never the dye of the crest.
      s.uniforms.uHair.value.set(look.hair === 'mohawk' ? hair.browRoot : hair.scalp);
      s.uniforms.uBeard.value.set(hair.browRoot);
      s.uniforms.uStubble.value = look.facialHair === 'none' ? 0.03 : look.facialHair === 'beard' ? 0.7 : 0.28;
      s.uniforms.uScalp.value = look.hair === 'bald' ? 0.10 : 0.9;
      s.uniforms.uFade.value = look.hair === 'fade' || look.hair === 'mohawk' ? 1 : 0;
    }
    const iris = IRIS[skin]!;
    this.eye.iris.value.set(iris[THREE.MathUtils.clamp(Math.round(look.face), 0, FACE_PRESETS - 1)]!);
    this.hair.root.value.set(hair.root);
    this.hair.tip.value.set(hair.tip);
    this.hair.sheen.value.set(hair.sheen);
    this.hair.band.value = look.accessories.includes('headband') ? 1 : 0;
    this.brow.root.value.set(hair.browRoot);
    this.brow.tip.value.set(hair.browTip);
    this.brow.sheen.value.set(hair.browTip);

    const hsl = { h: 0, s: 0, l: 0 };
    const zone = this.boots.uniforms.uZone.value;
    c.set(look.boots).getHSL(hsl);
    const darkBoot = hsl.l < 0.25;
    zone[0]!.set(look.boots);
    // Coloured boots are one colour from laces to studs, in tones; black and white ones keep a sole and a wedge that contrast.
    const tonal = !darkBoot && hsl.l <= 0.8 && hsl.s > 0.5;
    zone[1]!.set(darkBoot ? '#e9edf0' : '#14181d');
    if (tonal) zone[1]!.set(look.boots).multiplyScalar(0.55);
    zone[2]!.set(look.boots).multiplyScalar(tonal ? 0.82 : 0.45);
    zone[3]!.set(darkBoot ? look.kit.accent : hsl.l > 0.8 ? '#14181d' : '#ffffff');
    if (tonal) zone[3]!.set(look.boots).multiplyScalar(0.86);
    const gz = this.gloves.uniforms.uZone.value;
    gz[0]!.set(look.gloves);
    gz[1]!.set('#f1efe6');
    c.set(look.gloves).getHSL(hsl);
    gz[2]!.set(hsl.l < 0.3 ? '#e9edf0' : '#15191f');
    gz[3]!.set(look.gloves).multiplyScalar(0.55);
    this.band.color.set(look.kit.accent);
    this.strip.color.set('#e8d9c4');
    this.dress(look, long);
  }

  /** Paint the kit now; when the crest of the club is still decoding, paint it again as soon as it arrives. */
  private dress(look: CharacterLook, long: boolean): void {
    this.dressed = look;
    const club = clubOf(look);
    const crest = club && crestImage(club);
    paintKit(this.kit.canvas, look, long, crest);
    this.kit.texture.needsUpdate = true;
    if (club && !crest) void loadCrest(club).then((image) => { if (image && this.dressed === look) this.dress(look, long); });
  }

  /** 0..1 sheen of sweat under pressure. */
  setSweat(v: number): void {
    this.skinHead.uniforms.uSweat.value = v;
    this.skinBody.uniforms.uSweat.value = v * 0.6;
  }

  /** Frees everything this actor owns on the GPU, the bone texture and the kit canvas included; geometry is shared and stays. */
  dispose(): void {
    this.dressed = null;
    this.kit.texture.dispose();
    // Browsers keep the pixels of a detached canvas until it is collected: drop them now.
    this.kit.canvas.width = this.kit.canvas.height = 0;
    this.skeleton.dispose();
    for (const m of [this.skinHead.material, this.skinBody.material, this.eye.material, this.mouth, this.hair.material, this.brow.material,
      this.boots.material, this.gloves.material, this.band, this.strip, this.cloth]) m.dispose();
    this.group.clear();
    this.meshes.clear();
  }
}
