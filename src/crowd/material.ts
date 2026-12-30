import { MeshStandardMaterial, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { quieten } from '../shaders/hush';
import { COLUMNS, SPRITE_FRAME, spriteTops, VIEWS, VIEW_STEP } from './atlas';
import { BEHAVIOUR_GLSL } from './behaviour.glsl';
import { CLOTH } from './people';
import { poseIndex, POSE_NAMES } from './poses';
import { BONE, HAIR, LEGS, SCARF, SKIN, TOP } from './rig';
import type { CrowdUniforms } from './uniforms';

/** Matte cloth and skin: only the diffuse half of the environment is worth its price. */
const CHEAP_ENVIRONMENT = /* glsl */ `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
iblIrradiance += getIBLIrradiance( geometryNormal );
#endif`;

/** Standard material whose program is patched; the key keeps programs of different patches apart. */
export function patched(name: string, uniforms: CrowdUniforms, patch: (s: WebGLProgramParametersWithUniforms) => void): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.name = name;
  m.customProgramCacheKey = () => name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', CHEAP_ENVIRONMENT);
    patch(s);
    quieten(s, 1);
  };
  return m;
}

/** Light that reaches a point of the body: rows hide each other from the waist down. */
const OCCLUSION = 'mix(0.1, 1.0, smoothstep(0.62, 1.42, height))';

/** Spectators with a body: clothes, faces and scarves are painted in the fragment shader over the rest pose. */
export function bodyMaterial(uniforms: CrowdUniforms): MeshStandardMaterial {
  return patched('crowd-body', uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
${BEHAVIOUR_GLSL}
attribute vec4 aRig;
varying vec3 vRest, vBase, vTrim, vInk; varying vec4 vWho; varying vec3 vMood;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
Show show = perform();
float gaze = gazeTurn();
int hair = hairOf();
vec3 person = position, objectNormal = normal;
float spin = uTime * 9.0 + aTraits.x * 30.0;
poseVertex(show.body, aRig, hair, gaze * 0.5, 0.035 * show.raised * (1.0 - smoothstep(0.0, 0.06, show.hop)), show.scarf, spin, person, objectNormal);
if (aExtra.y < 0.5 && aRig.x > ${(BONE.heldScarf - 0.5).toFixed(1)}) person = vec3(0.0, 1.2, 0.0);
float height = person.y;
vec2 size = sizeOf();
person *= vec3(size.x, size.y, size.x);
person.y += show.hop;
person = turn(person, aSeat.w + gaze * 0.6 * show.body.left.w);
objectNormal = turn(objectNormal, aSeat.w + gaze * 0.6 * show.body.left.w);
int matter = int(aRig.y + 0.5);
int cloth = clothOf();
vec3 first, second; clubColours(first, second);
vec3 skin = decode(aSkin.rgb);
vRest = position;
vTrim = second; vInk = decode(aHair.rgb);
if (matter == ${SKIN}) { vBase = skin; vTrim = first; }
else if (matter == ${LEGS}) vBase = legColour();
else if (matter == ${SCARF}) { bool swap = chance(16.0) > 0.6; vBase = swap ? second : first; if (swap) vTrim = first; if (chance(18.0) < 0.65) vTrim = mix(vTrim, vBase, 0.8); }
else if (matter == ${HAIR}) { vBase = hairColour(hair); vTrim = dot(vBase - second, vBase - second) < 0.002 ? first : second; }
else {
  clothColours(vBase, vTrim);
  // Half of the shirts have short sleeves.
  bool fore = aRig.x == ${BONE.foreR}.0 || aRig.x == ${BONE.foreL}.0;
  if (fore && cloth >= ${CLOTH.kit} && cloth != ${CLOTH.puffer} && chance(11.0) < 0.55) vBase = skin;
}
vWho = vec4(float(matter), float(matter == ${HAIR} ? hair : cloth), aRig.x, ${OCCLUSION} * aExtra.x);
vMood = vec3(clamp(show.joy + 0.5 * (chance(17.0) - 0.5), -1.0, 1.0), show.raised * (0.35 + 0.65 * chance(12.0)), chance(13.0));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + aSeat.xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest, vBase, vTrim, vInk; varying vec4 vWho; varying vec3 vMood;')
      .replace('#include <color_fragment>', /* glsl */ `
int matter = int(vWho.x + 0.5), kind = int(vWho.y + 0.5), bone = int(vWho.z + 0.5);
vec3 paint = vBase;
vec2 px = fwidth(vRest.xy) + 1e-4;
if (matter == ${TOP}) {
  if (bone == ${BONE.trunk}) {
    float mark = 0.0;
    if (kind == ${CLOTH.stripes}) mark = smoothstep(-px.x, px.x, abs(fract(vRest.x * 5.5 + 0.25) - 0.5) / 5.5 - 0.045);
    else if (kind == ${CLOTH.hoops}) mark = smoothstep(-px.y, px.y, abs(fract(vRest.y * 5.0) - 0.5) / 5.0 - 0.05);
    else if (kind == ${CLOTH.sash}) mark = 1.0 - smoothstep(0.045 - px.x, 0.045 + px.x, abs(vRest.x - (vRest.y - 1.2) * 0.8));
    else if (kind == ${CLOTH.puffer}) mark = 0.4 * smoothstep(0.32, 0.5, abs(fract(vRest.y * 9.0) - 0.5));
    else if (kind == ${CLOTH.zip}) mark = (1.0 - smoothstep(0.012, 0.012 + px.x, abs(vRest.x))) * step(0.0, vRest.z);
    if (kind != ${CLOTH.puffer}) mark = max(mark, smoothstep(1.415, 1.43, vRest.y));
    paint = mix(paint, vTrim, mark);
  }
} else if (matter == ${SCARF}) {
  float along = bone == ${BONE.heldScarf} ? vRest.x * 2.2 : vRest.y > 1.375 ? atan(vRest.x, vRest.z) * 0.8 : vRest.y * 6.5;
  paint = mix(vBase, vTrim, smoothstep(0.24, 0.26, abs(fract(along) - 0.5)));
} else if (matter == ${HAIR}) {
  if (kind == 5) paint = mix(paint, vTrim, step(1.755, vRest.y) * step(vRest.y, 1.815) + step(1.86, vRest.y));
  else paint *= 0.72 + 0.5 * smoothstep(1.7, 1.88, vRest.y);
} else if (matter == ${SKIN} && bone == ${BONE.head} && vRest.z > 0.03) {
  // Eyes, brows and a mouth that follow the mood of the stand.
  vec2 f = vec2(abs(vRest.x), vRest.y);
  float soft = max(px.x, px.y) * 0.8, joy = vMood.x, shout = vMood.y;
  float brow = 1.0 - smoothstep(0.0, soft, max(abs(f.y - 1.704 - 0.008 * shout - (f.x - 0.062) * mix(-0.35, 0.3, joy * 0.5 + 0.5)) - 0.009, abs(f.x - 0.062) - 0.032));
  float white = 1.0 - smoothstep(1.0 - soft * 38.0, 1.0 + soft * 38.0, length((f - vec2(0.06, 1.655)) / vec2(0.026, 0.026 - 0.008 * joy * joy)));
  float pupil = 1.0 - smoothstep(1.0 - soft * 60.0, 1.0 + soft * 60.0, length((f - vec2(0.057, 1.653)) / vec2(0.0135, 0.018)));
  // Smiles are flat on top, groans are flat below.
  float gape = mix(0.008, 0.042, shout), bend = joy * f.x * f.x * 7.0;
  float my = f.y - 1.57 - bend + 0.012 * joy;
  float half1 = my > 0.0 ? gape * mix(1.3, 0.35, joy * 0.5 + 0.5) : gape * mix(0.5, 1.25, joy * 0.5 + 0.5);
  float mouth = 1.0 - smoothstep(1.0 - soft * 25.0, 1.0 + soft * 25.0, length(vec2(f.x / 0.05, my / half1)));
  if (vMood.z > 0.74) paint = mix(paint, mix(vBase, vInk, 0.72), smoothstep(1.612 - 0.35 * f.x + soft, 1.612 - 0.35 * f.x - soft, f.y));
  else if (vMood.z < 0.09) paint = mix(paint, vTrim, step(abs(f.y - 1.613), 0.013) * step(0.045, f.x) * step(f.x, 0.11));
  paint = mix(paint, mix(vInk * 0.6, vBase * 0.3, 0.3), brow);
  paint = mix(paint, vec3(0.62), white);
  paint = mix(paint, vec3(0.012, 0.008, 0.006), pupil);
  paint = mix(paint, vec3(0.085, 0.014, 0.014), mouth);
  paint = mix(paint, vec3(0.6), mouth * step(0.45, shout) * smoothstep(half1 * 0.35, half1 * 0.55, my) * step(0.0, joy));
}
diffuseColor.rgb = paint * vWho.w;`);
  });
}

/** Spectators far away: one quad each that shows the baked sprite of the pose, dressed and lit like the others. */
export function spriteMaterial(uniforms: CrowdUniforms, masks: Texture, relief: Texture, rows: number, smooth: boolean): MeshStandardMaterial {
  const frame = SPRITE_FRAME, tall = frame.top - frame.bottom;
  const material = patched('crowd-sprite', uniforms, (s) => {
    Object.assign(s.uniforms, { uMasks: { value: masks }, uRelief: { value: relief }, uTops: { value: spriteTops() } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
${BEHAVIOUR_GLSL}
uniform float uTops[POSE_COUNT];
varying vec2 vCell; varying vec3 vSkin, vTop, vAccent, vBars, vHair, vLegs; varying vec4 vRight;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
Show show = perform();
float gaze = gazeTurn();
vec2 toEye = cameraPosition.xz - aSeat.xz;
float around = mod(atan(toEye.x, toEye.y) - aSeat.w - gaze * 0.85 + 3.14159, 6.28318) - 3.14159;
float flip = around < 0.0 ? -1.0 : 1.0;
// A little noise hides the line where a stand changes to the next view.
float view = clamp(floor(abs(around) / ${VIEW_STEP.toFixed(5)} + 0.5 + 0.5 * (chance(14.0) - 0.5)), 0.0, ${(VIEWS - 1).toFixed(1)});
int style = hairOf();
bool hat = style >= 4 && style <= 6;
float look = hat ? 2.0 : style == 2 ? 1.0 : 0.0;
if (aExtra.y < 0.5 && int(show.frame + 0.5) == ${poseIndex('scarf')}) show.frame = ${poseIndex('clapHighOpen')}.0;
float cell = (look * ${POSE_NAMES.length.toFixed(1)} + show.frame) * ${VIEWS.toFixed(1)} + view;
float high = uTops[int(show.frame + 0.5)];
vec2 quad = vec2(position.x * ${(frame.width / 2).toFixed(4)}, position.y * high);
vCell = (vec2(mod(cell, ${COLUMNS.toFixed(1)}), floor(cell / ${COLUMNS.toFixed(1)})) + vec2(quad.x * flip / ${frame.width.toFixed(4)} + 0.5, quad.y / ${tall.toFixed(4)})) / vec2(${COLUMNS.toFixed(1)}, ${rows.toFixed(1)});
vec2 size = sizeOf();
vec2 ahead = normalize(toEye);
vec3 right = vec3(ahead.y, 0.0, -ahead.x);
float sway = show.body.trunk.y * position.y * 1.2;
vec3 person = right * (quad.x * size.x + sway) + vec3(0.0, quad.y * size.y + show.hop, 0.0);
vec3 objectNormal = vec3(ahead.x, 0.0, ahead.y);
vRight = vec4(mat3(viewMatrix) * right, flip);
vec3 first, second, trim; clubColours(first, second);
clothColours(vTop, trim);
int cloth = clothOf();
if (cloth == ${CLOTH.stripes} || cloth == ${CLOTH.hoops}) vTop = mix(vTop, trim, chance(15.0) * 0.7);
vSkin = decode(aSkin.rgb) * aExtra.x; vTop *= aExtra.x; vHair = hairColour(style) * aExtra.x; vLegs = legColour() * aExtra.x;
// The scarf of who does not wear one takes the colour of the top.
vAccent = aExtra.y > 0.5 ? first * aExtra.x : vTop * 0.8;
vBars = aExtra.y > 0.5 ? mix(second, first, step(chance(18.0), 0.65) * 0.8) * aExtra.x : vAccent;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + aSeat.xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMasks, uRelief; varying vec2 vCell; varying vec3 vSkin, vTop, vAccent, vBars, vHair, vLegs; varying vec4 vRight;')
      .replace('#include <color_fragment>', /* glsl */ `
vec4 mask = texture2D(uMasks, vCell), relief = texture2D(uRelief, vCell);
float cover = max(mask.a, 0.004);
vec2 inCell = fract(vCell * vec2(${COLUMNS.toFixed(1)}, ${rows.toFixed(1)}));
vec3 accent = mix(vAccent, vBars, step(0.25, abs(fract(inCell.x * 7.0) - 0.5)));
diffuseColor.a = mask.a;
diffuseColor.rgb = (vSkin * mask.r + vTop * mask.g + accent * mask.b + vHair * relief.b + vLegs * max(0.0, mask.a - mask.r - mask.g - mask.b - relief.b)) / cover;
float height = relief.a * 0.9 + 0.5;
diffuseColor.rgb *= ${OCCLUSION};`)
      // Edges are cut half-way and blended by the samples: minified people do not dissolve.
      .replace('#include <alphatest_fragment>', smooth
        ? 'diffuseColor.a = clamp((diffuseColor.a - 0.42) / max(fwidth(diffuseColor.a), 0.08) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard;'
        : 'if (diffuseColor.a < 0.45) discard;')
      .replace('#include <normal_fragment_begin>', /* glsl */ `
float faceDirection = 1.0;
vec3 up = viewMatrix[1].xyz, side = normalize(vRight.xyz);
vec2 slope = (relief.rg * 2.0 - 1.0) * vec2(vRight.w, 1.0);
vec3 normal = normalize(side * slope.x + up * slope.y + cross(side, up) * sqrt(max(0.04, 1.0 - dot(slope, slope))));
vec3 nonPerturbedNormal = normal;`);
  });
  material.alphaToCoverage = smooth;
  return material;
}
