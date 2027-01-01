import { MeshStandardMaterial, type IUniform, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { catchBounce } from '../shaders/bounce';
import { quieten } from '../shaders/hush';
import { COLUMNS, SPRITE_FRAME, spriteTops, VIEWS, VIEW_STEP } from './atlas';
import { BEHAVIOUR_GLSL } from './behaviour.glsl';
import { HEAD } from './body';
import { CLOTH } from './people';
import { POSE_NAMES } from './poses';
import { BODY, BONE, HAIR, HATS, LEGS, SCARF, SKIN, TOP } from './rig';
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
    catchBounce(s);
    quieten(s, 1);
  };
  return m;
}

/** Light that reaches a point of the body: rows hide each other from the waist down. `least` is what is left at the feet. */
const OCCLUSION = 'mix(least, 1.0, smoothstep(0.62, 1.42, height))';

/** Heights and widths of the sculpted head in the rest pose of the shader. */
const tall = (y: number): string => (BODY.neck + (y - BODY.neck) * HEAD.tall).toFixed(4);
const wide = (x: number): string => (x * HEAD.wide).toFixed(4);

/** What the vertex shader tells the painter. `vMood`: joy, shout, seed and lids for faces; shell and rim for hair. */
const PAINT_VARYINGS = 'varying vec3 vRest, vBase, vTrim, vInk; varying vec4 vWho, vMood;';

/** Brows, sockets, eyes, nose shade, lips and beard over the sculpted head; they follow the mood of the stand. */
const FACE_GLSL = /* glsl */ `
  vec2 f = vec2(abs(vRest.x), vRest.y);
  float soft = max(px.x, px.y) * 0.75, joy = vMood.x, shout = vMood.y, seed = vMood.z;
  float side = vRest.x < 0.0 ? -1.0 : 1.0;
  vec3 ink = mix(vInk * 0.45, vBase * 0.2, 0.2), shade = paint * vec3(0.5, 0.4, 0.38);
  // The head hides its own chin, sockets and hairline from the floodlights.
  paint *= mix(vec3(0.62, 0.5, 0.48), vec3(1.0), smoothstep(${tall(1.506)}, ${tall(1.535)}, f.y));
  paint *= mix(vec3(1.0), vec3(0.72, 0.62, 0.6), smoothstep(${tall(1.745)}, ${tall(1.785)}, f.y));
  if (vRest.z > 0.03) {
    paint *= mix(vec3(1.0), vec3(1.06, 0.82, 0.78), 0.7 * (1.0 - smoothstep(0.2, 1.0, length((f - vec2(${wide(0.068)}, ${tall(1.615)})) / vec2(0.036, 0.03)))));
    // Beards and stubble end in a soft line over the cheeks.
    float beard = seed > 0.76 ? 0.86 : seed > 0.52 ? 0.26 : 0.0;
    float jawline = ${tall(1.578)} + 0.42 * max(f.x - 0.05, 0.0) + 0.02 * (1.0 - smoothstep(0.02, 0.05, f.x));
    paint = mix(paint, vInk * 0.8 + vBase * 0.06, beard * smoothstep(jawline + 0.006 + soft, jawline - 0.006 - soft, f.y));
    vec2 e = f - vec2(${wide(0.046)}, ${tall(1.668)});
    paint = mix(paint, shade, 0.75 * (1.0 - smoothstep(0.45, 1.0, length((e - vec2(-0.004, 0.006)) / vec2(0.04, 0.026)))));
    float lid = (0.0112 - 0.003 * abs(joy) + 0.0035 * shout) * (1.0 - pow(abs(e.x) / 0.026, 2.0)) * vMood.w;
    float open = smoothstep(-soft, soft, lid - abs(e.y));
    // Eyes in the shade of the brow: they only shine when the face opens up. vTrim carries where they look and how much they shine.
    paint = mix(paint, vec3(1.0, 0.95, 0.9) * vTrim.z, open);
    paint = mix(paint, vec3(0.016, 0.01, 0.008), open * smoothstep(soft, -soft, length(e - vec2(side * vTrim.x - 0.002, vTrim.y)) - 0.0105));
    paint = mix(paint, ink, smoothstep(soft, -soft, abs(e.y - max(lid, 0.0) - 0.002) - 0.0025) * step(abs(e.x), 0.029));
    // Thick brows: up when they shout, together when it hurts.
    float bx = (f.x - ${wide(0.018)}) / 0.066;
    // Joy lifts them in an arch, grief drops the outer end and only who shouts in anger knits them.
    float slope = joy > 0.0 ? 0.004 : mix(0.026 * joy, 0.034, smoothstep(0.55, 0.8, shout));
    float line = ${tall(1.697)} + 0.007 * shout + 0.004 * max(joy, 0.0) + (bx - 0.4) * slope + 0.018 * bx * (1.0 - bx) + 0.003 * side * (seed - 0.5);
    float brow = smoothstep(soft, -soft, abs(f.y - line) - mix(0.0115, 0.0055, clamp(bx, 0.0, 1.0))) * smoothstep(-soft * 15.0, soft * 15.0, 0.5 - abs(bx - 0.5));
    paint = mix(paint, ink, brow);
    paint = mix(paint, shade, 0.7 * smoothstep(soft + 0.004, -soft, abs(f.y - ${tall(1.594)}) - 0.004) * (1.0 - smoothstep(0.022, 0.034, f.x)));
    // Smiles are flat on top, groans are flat below.
    float gape = mix(0.0035, 0.036, shout), bend = joy * f.x * f.x * 8.0;
    float my = f.y - ${tall(1.561)} - bend + 0.01 * joy;
    float half1 = my > 0.0 ? gape * mix(1.3, 0.35, joy * 0.5 + 0.5) : gape * mix(0.5, 1.25, joy * 0.5 + 0.5);
    float around = length(vec2(f.x / 0.043, my / half1)), scale = soft / min(half1, 0.03);
    float lips = smoothstep(soft, -soft, abs(my) - half1 - 0.007) * smoothstep(0.05, 0.03, f.x);
    paint = mix(paint, vBase * vec3(0.78, 0.42, 0.4), lips * 0.8);
    float mouth = 1.0 - smoothstep(1.0 - scale, 1.0 + scale, around);
    paint = mix(paint, vec3(0.06, 0.012, 0.012), mouth);
    paint = mix(paint, vec3(0.5), mouth * step(0.4, shout) * smoothstep(half1 * 0.35, half1 * 0.6, my) * step(0.0, joy));
  }`;

/** Shirts, jackets and hoods with their seams, folds and shade. */
const CLOTHES_GLSL = /* glsl */ `
  bool trunk = bone == ${BONE.trunk}, upper = bone == ${BONE.armR} || bone == ${BONE.armL}, lower = bone == ${BONE.foreR} || bone == ${BONE.foreL};
  float mark = 0.0;
  if (trunk) {
    if (kind == ${CLOTH.stripes}) mark = smoothstep(-px.x, px.x, abs(fract(vRest.x * 4.6 + 0.25) - 0.5) / 4.6 - 0.054);
    else if (kind == ${CLOTH.hoops}) mark = smoothstep(-px.y, px.y, abs(fract(vRest.y * 3.8) - 0.5) / 3.8 - 0.066);
    else if (kind == ${CLOTH.sash}) mark = 1.0 - smoothstep(0.05 - px.x, 0.05 + px.x, abs(vRest.x - (vRest.y - 1.2) * 0.8));
    else if (kind == ${CLOTH.zip}) {
      // An open jacket over a light shirt.
      float gap = 0.018 + 0.13 * smoothstep(1.02, 1.5, vRest.y);
      mark = smoothstep(px.x, -px.x, abs(vRest.x) - gap) * step(0.0, vRest.z);
      paint *= 1.0 - 0.55 * smoothstep(px.x + 0.012, 0.0, abs(abs(vRest.x) - gap - 0.008)) * step(0.0, vRest.z);
    }
    if (kind >= ${CLOTH.kit} && kind != ${CLOTH.puffer}) {
      mark = max(mark, smoothstep(1.442, 1.452, vRest.y + 0.35 * abs(vRest.x) * step(0.0, vRest.z)));
      vec2 crest = abs(vRest.xy - vec2(0.085, 1.295));
      paint = mix(paint, vTrim * 0.6 + 0.16, smoothstep(px.x, -px.x, max(crest.x, crest.x * 0.5 + crest.y) - 0.02) * step(0.0, vRest.z));
    }
  } else if (upper && kind >= ${CLOTH.kit} && vWho.y > float(kind) + 0.2) mark = step(0.155, vRest.y);
  if (kind == ${CLOTH.puffer}) {
    // Down jackets: rounded chambers with a dark seam between them.
    float chamber = abs(fract((trunk ? vRest.y : vRest.y + 0.03) * 9.5) - 0.5) * 2.0;
    paint *= 1.12 - 0.62 * pow(chamber, 5.0);
  } else paint *= 1.0 + 0.12 * sin(vRest.y * (trunk ? 21.0 : 44.0) + vRest.x * 34.0 + 5.0 * vMood.z) * (trunk ? smoothstep(1.35, 0.95, vRest.y) + 0.15 : 0.9);
  paint = mix(paint, vTrim, mark);
  // Arms and chin keep the light from the sides of the chest and the neck.
  if (trunk) paint *= (1.0 - 0.42 * smoothstep(0.1, 0.19, abs(vRest.x)) * smoothstep(1.4, 1.25, vRest.y)) * mix(1.0, 0.7, smoothstep(1.4, 1.49, vRest.y) * step(0.0, vRest.z));
  if (lower) paint *= 1.0 - 0.45 * smoothstep(0.2, 0.215, vRest.y);`;

/** Spectators with a body: clothes, faces and scarves are painted in the fragment shader over the rest pose. */
export function bodyMaterial(uniforms: CrowdUniforms): MeshStandardMaterial {
  return patched('crowd-body', uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
${BEHAVIOUR_GLSL}
attribute vec4 aRig;
${PAINT_VARYINGS}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
Show show = perform();
float gaze = gazeTurn();
int hair = hairOf();
int matter = int(aRig.y + 0.5);
int cloth = clothOf();
vec3 person = position, objectNormal = normal;
float seed = chance(13.0) * (hair == 2 || hair == 9 ? 0.6 : 1.0);
if (matter == ${SKIN} && aRig.x == ${BONE.head}.0) {
  // Square, narrow and long jaws; a full beard makes them heavier.
  float jaw = smoothstep(${tall(1.66)}, ${tall(1.53)}, person.y);
  person.x *= 1.0 + jaw * (0.34 * chance(21.0) - 0.2 + (seed > 0.76 ? 0.1 : 0.0));
  person.y -= jaw * 0.02 * chance(22.0);
  person.z += jaw * (seed > 0.76 ? 0.014 : 0.0) + smoothstep(0.155, 0.19, person.z) * 0.03 * (chance(23.0) - 0.4);
} else if (matter == ${TOP} && aRig.x == ${BONE.trunk}.0) {
  // Bellies, and collars that stand up on jackets.
  person.z += 0.09 * pow(chance(24.0), 3.0) * max(normal.z, 0.0) * smoothstep(0.24, 0.0, abs(person.y - 1.05));
  if (aRig.z > 0.5 && (cloth == ${CLOTH.zip} || cloth == ${CLOTH.puffer})) person = vec3(person.x * 1.22, person.y + 0.03, person.z * 1.22);
}
float spin = uTime * 9.0 + aTraits.x * 30.0;
// No two pairs of arms go up alike.
vec3 own = vec3(chance(54.0), chance(55.0), chance(56.0)) - 0.5;
show.body.right.xyz += own * vec3(0.13, 0.07, 0.1); show.body.left.xyz += own.zxy * vec3(0.13, 0.07, 0.1);
float neck = clamp(gaze * 0.62 - show.turned * 0.4, -0.95, 0.95);
poseVertex(show.body, aRig, hair, neck, show.crouch + 0.035 * show.raised * (1.0 - smoothstep(0.0, 0.06, show.hop)), show.legs, show.prop, spin, person, objectNormal);
if (matter == ${SCARF} && !wearsScarf()) person = vec3(0.0, 1.2, 0.0);
float height = person.y;
vec2 size = sizeOf();
person *= vec3(size.x, size.y, size.x);
person.y += show.hop;
float facing = aSeat.w + gaze * 0.45 * show.body.left.w * step(abs(show.turned), 1.5) + show.turned;
person = turn(person, facing);
objectNormal = turn(objectNormal, facing);
vec3 first, second; clubColours(first, second);
vec3 skin = decode(aSkin.rgb);
vRest = position;
vTrim = second; vInk = decode(aHair.rgb);
bool sleeveless = cloth >= ${CLOTH.kit} && cloth != ${CLOTH.puffer} && chance(11.0) < 0.55;
if (matter == ${SKIN}) {
  vBase = skin;
  // The eyes arrive before the head: sideways to the neighbour, down to the pitch.
  vTrim = vec3(clamp(0.011 * gaze + 0.008 * (chance(57.0) - 0.5), -0.011, 0.011), -0.0032 + 0.003 * chance(58.0), 0.17 + 0.17 * max(show.raised, max(0.0, show.joy)));
}
else if (matter == ${LEGS}) {
  vBase = aRig.x == ${BONE.phone}.0 ? (normal.z < 0.0 ? vec3(0.5, 0.6, 0.75) : vec3(0.035, 0.04, 0.05)) : legColour();
  if (aRig.z > 0.5) vBase = chance(59.0) < 0.45 ? vec3(0.42) : chance(59.0) < 0.8 ? vec3(0.03) : first * 0.8;
}
else if (matter == ${SCARF}) { bool swap = chance(16.0) > 0.6; vBase = swap ? second : first; if (swap) vTrim = first; }
else if (matter == ${HAIR}) { vBase = hairColour(hair); vTrim = hair < ${HATS.from} || hair > ${HATS.to} ? skin : dot(vBase - second, vBase - second) < 0.002 ? first : second; }
else {
  clothColours(vBase, vTrim);
  // Half of the shirts have short sleeves.
  if (sleeveless && (aRig.x == ${BONE.foreR}.0 || aRig.x == ${BONE.foreL}.0)) vBase = skin;
}
float least = inFront() ? 0.5 : 0.1;
vWho = vec4(float(matter), matter == ${HAIR} ? float(hair) : float(cloth) + (sleeveless ? 0.3 : 0.0), aRig.x, ${OCCLUSION} * aExtra.x * (1.0 + 0.32 * min(show.joy, 0.0)));
vMood = matter == ${HAIR} ? vec4(aRig.zw, seed, 1.0)
  : vec4(clamp(show.joy + 0.9 * (chance(17.0) - 0.4), -1.0, 1.0), show.raised * (0.35 + 0.65 * chance(12.0)), seed, step(0.03, fract(uTime * 0.23 + aTraits.x * 7.0)) * step(show.body.trunk.z, 0.3));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + placeOf(show);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${PAINT_VARYINGS}`)
      .replace('#include <color_fragment>', /* glsl */ `
int matter = int(vWho.x + 0.5), kind = int(vWho.y + 0.1), bone = int(vWho.z + 0.5);
vec3 paint = vBase;
vec2 px = fwidth(vRest.xy) + 1e-4;
if (matter == ${TOP}) {${CLOTHES_GLSL}
} else if (matter == ${SCARF}) {
  if (bone == ${BONE.heldScarf}) {
    // Stretched out: two bands at each end, a line along both edges and the folds of the cloth.
    float end = abs(vRest.x);
    float bars = smoothstep(px.x, -px.x, min(abs(end - 0.68) - 0.06, abs(end - 0.87) - 0.05));
    paint = mix(vBase, vTrim, max(bars, smoothstep(-px.y, px.y, abs(vRest.y) - 0.066)));
    paint *= 0.86 + 0.2 * sin(vRest.x * 13.0 + vRest.y * 30.0);
  } else {
    // Worn: one colour with banded tips, wrinkled round the neck.
    float tip = vRest.y;
    if (tip < 1.36) paint = mix(paint, vTrim, step(1.1, tip) * step(tip, 1.135) + step(tip, 1.065) + step(1.235, tip) * step(tip, 1.27));
    else paint *= 0.8 + 0.28 * sin(atan(vRest.x, vRest.z) * 5.0 + vRest.y * 70.0);
  }
} else if (matter == ${HAIR}) {
  if (kind == 4) {
    // Peak of a cap: its own colour or the shade of the crown, with a seam.
    float peak = smoothstep(0.66, 0.7, vMood.x) * step(0.02, vRest.z);
    paint = mix(paint, vMood.z > 0.45 ? vTrim : paint * 0.62, peak) * (1.0 - 0.6 * peak * smoothstep(0.76, 0.7, vMood.x));
  } else if (kind == 6) paint *= 1.0 - 0.45 * smoothstep(0.66, 0.7, vMood.x) + 0.25 * smoothstep(0.74, 0.8, vMood.x);
  else if (kind == 5) { float cuff = smoothstep(0.62, 0.66, vMood.x); paint = mix(paint * (0.94 + 0.14 * sin(atan(vRest.x, vRest.z) * 26.0)), vTrim * 0.9, cuff); }
  else {
    // Clipped at the sides, full on top.
    if (kind == 1 || kind >= 7 && kind < 9) paint = mix(paint, vTrim * 0.6, 0.55 * smoothstep(0.55, 0.95, vMood.x) * smoothstep(0.5, 0.9, abs(vRest.x) * 9.0));
    paint *= (1.15 - 0.45 * vMood.x) * (1.0 + 0.09 * sin(vRest.x * 90.0 + vRest.z * 60.0 + vMood.z * 40.0));
  }
} else if (matter == ${SKIN} && bone == ${BONE.head}) {${FACE_GLSL}
} else if (matter == ${SKIN} && bone == ${BONE.trunk}) paint *= vec3(0.6, 0.48, 0.45);
else if (matter == ${LEGS} && bone != ${BONE.phone}) paint *= (1.0 + 0.16 * sin(vRest.y * 31.0 + vRest.x * 40.0 + vMood.z * 9.0)) * (1.0 - 0.35 * smoothstep(0.035, 0.0, abs(vRest.y - 0.375)));
else if (bone == ${BONE.phone}) paint += vec3(0.5) * smoothstep(0.014, 0.008, length(vRest.xy - vec2(0.024, 0.185)));
diffuseColor.rgb = paint * vWho.w;`);
  });
}

/** The two layers of the atlas in use. They may change while the crowd is on screen. */
export interface SpriteSheets { uMasks: IUniform<Texture>; uRelief: IUniform<Texture> }

/** Spectators far away: one quad each that shows the baked sprite of the pose, dressed and lit like the others. */
export function spriteMaterial(uniforms: CrowdUniforms, sheets: SpriteSheets, rows: number, smooth: boolean): MeshStandardMaterial {
  const frame = SPRITE_FRAME, span = frame.top - frame.bottom;
  const material = patched('crowd-sprite', uniforms, (s) => {
    Object.assign(s.uniforms, sheets, { uTops: { value: spriteTops() } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
${BEHAVIOUR_GLSL}
uniform vec4 uTops[(POSE_COUNT + 3) / 4];
varying vec2 vCell, vEdge; varying vec3 vSkin, vTop, vAccent, vBars, vHair, vLegs; varying vec4 vRight;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
Show show = perform();
float gaze = gazeTurn();
vec2 toEye = cameraPosition.xz - aSeat.xz;
float around = mod(atan(toEye.x, toEye.y) - aSeat.w - gaze * 0.85 - show.turned + 3.14159, 6.28318) - 3.14159;
float flip = around < 0.0 ? -1.0 : 1.0;
// A little noise hides the line where a stand changes to the next view.
float view = clamp(floor(abs(around) / ${VIEW_STEP.toFixed(5)} + 0.5 + 0.5 * (chance(14.0) - 0.5)), 0.0, ${(VIEWS - 1).toFixed(1)});
int style = hairOf();
bool hat = style >= 4 && style <= 6;
float look = hat ? 2.0 : style == 2 ? 1.0 : 0.0;
float cell = (look * ${POSE_NAMES.length.toFixed(1)} + show.frame) * ${VIEWS.toFixed(1)} + view;
int shown = int(show.frame + 0.5);
float high = uTops[shown / 4][shown % 4];
vec2 quad = vec2(position.x * ${(frame.width / 2).toFixed(4)}, position.y * high);
vCell = (vec2(mod(cell, ${COLUMNS.toFixed(1)}), floor(cell / ${COLUMNS.toFixed(1)})) + vec2(quad.x * flip / ${frame.width.toFixed(4)} + 0.5, quad.y / ${span.toFixed(4)})) / vec2(${COLUMNS.toFixed(1)}, ${rows.toFixed(1)});
vec2 size = sizeOf();
vec2 ahead = normalize(toEye);
vec3 right = vec3(ahead.y, 0.0, -ahead.x);
// How small they are on screen decides how much they melt into a mass: a long lens brings the other end close.
float distance2 = length(toEye), afar = smoothstep(28.0, 95.0, distance2 * 2.0 / projectionMatrix[1][1]), end = smoothstep(55.0, 100.0, distance2);
size.y = mix(size.y, 0.96, 0.6 * end);
// The other end sways in long slow waves that run along the rows, one row against the next; they carry the light with them.
float along = aSeat.x * cos(aSeat.w) - aSeat.z * sin(aSeat.w), swell = sin(uTime * 0.85 - along * 0.16 + floor(aSeat.y * 2.2) * 0.8);
float sway = show.body.trunk.y * position.y * 1.2 + 0.16 * position.y * max(afar, end) * swell;
vec3 person = right * (quad.x * size.x + sway) + vec3(0.0, quad.y * size.y + show.hop, 0.0);
vec3 objectNormal = vec3(ahead.x, 0.0, ahead.y);
vRight = vec4(mat3(viewMatrix) * right, flip);
vec3 first, second, trim; clubColours(first, second);
clothColours(vTop, trim);
int cloth = clothOf();
if (cloth == ${CLOTH.stripes} || cloth == ${CLOTH.hoops}) vTop = mix(vTop, trim, chance(15.0) * 0.7);
// From the other end a stand is rows, not thousands of single colours: heads and shoulders catch the light, the rest is the gap.
float row = (bondOf() & 8) == 8 ? 1.0 : -1.0;
float lit = aExtra.x * (1.0 + 0.32 * min(show.joy, 0.0)) * (1.0 + 0.15 * afar + 10.5 * end) * (1.0 + end * (0.28 * row + 0.16 * swell));
vEdge = vec2(end, 0.8 + 0.35 * row);
vSkin = decode(aSkin.rgb) * lit; vTop *= lit; vHair = hairColour(style) * lit; vLegs = legColour() * lit;
// At the other end half of them wear the club colour plainly: it is a stand of the club before it is thousands of people.
vec3 mass = (mix(first, second, (0.25 + 0.3 * end) * step(0.5, chance(31.0))) * 0.6 + vec3(0.05, 0.042, 0.038) * (1.0 - 0.7 * end)) * lit;
vSkin = mix(vSkin, mass, 0.64 * afar); vTop = mix(vTop, mass, 0.72 * afar); vHair = mix(vHair, mass, 0.7 * afar);
// The scarf of who does not wear one takes the colour of the top.
vAccent = wearsScarf() ? first * lit : vTop * 0.8;
vBars = wearsScarf() ? second * lit : vAccent;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = person + placeOf(show);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMasks, uRelief; varying vec2 vCell, vEdge; varying vec3 vSkin, vTop, vAccent, vBars, vHair, vLegs; varying vec4 vRight;')
      .replace('#include <color_fragment>', /* glsl */ `
vec4 mask = texture2D(uMasks, vCell), relief = texture2D(uRelief, vCell);
float cover = max(mask.a, 0.004);
vec2 inCell = fract(vCell * vec2(${COLUMNS.toFixed(1)}, ${rows.toFixed(1)}));
// Bands at the ends of a stretched scarf; round a neck it has one colour.
float end = abs(inCell.x - 0.5);
vec3 accent = mix(vAccent, vBars, step(0.19, end) * step(end, 0.25));
diffuseColor.a = mask.a;
diffuseColor.rgb = (vSkin * mask.r + vTop * mask.g + accent * mask.b + vHair * relief.b + vLegs * max(0.0, mask.a - mask.r - mask.g - mask.b - relief.b)) / cover;
float height = relief.a * 0.9 + 0.5, least = 0.1;
diffuseColor.rgb *= ${OCCLUSION};
// The floodlights draw one edge of light along every row of the other end: hair and shoulders shine, chests fall back.
float upwards = relief.g * 2.0 - 1.0;
diffuseColor.rgb *= mix(1.0, 0.4 + 1.9 * smoothstep(0.05, 0.6, upwards), vEdge.x);
diffuseColor.rgb += (vec3(0.55, 0.48, 0.4) + 1.6 * vTop) * vEdge.x * vEdge.y * smoothstep(0.2, 0.65, upwards) * smoothstep(1.16, 1.34, height);`)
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
