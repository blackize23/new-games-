import { ACT_STRIDE, ACTS, PROP } from './moods';
import { CLOTH } from './people';
import { poseIndex, POSE_NAMES, type PoseName } from './poses';
import { HATS, RIG_GLSL } from './rig';

/** Keen supporters never sit: what they do instead of each sitting pose. The sitting poses open the list. */
const UPRIGHT: readonly PoseName[] = ['stand', 'cross', 'mouth', 'clap', 'clapOpen', 'slump'];
const VEC4_PER_MOOD = (ACTS * ACT_STRIDE) / 4;

/**
 * What a spectator does at `uTime`, from the acts of their group, their seat and their seed. Declares the instanced
 * attributes; `perform()` fills a `Show`.
 */
export const BEHAVIOUR_GLSL = /* glsl */ `
#define POSE_COUNT ${POSE_NAMES.length}
attribute vec4 aSeat, aTraits, aTop, aSkin, aHair, aExtra;
uniform float uTime;
uniform vec4 uActs[${6 * VEC4_PER_MOOD}];
uniform vec4 uNews[3];
uniform vec3 uWave, uGaze;
uniform vec3 uKit[4];
uniform float uVoice[3], uJoy[3];
${RIG_GLSL}
const float UPRIGHT[6] = float[6](${UPRIGHT.map((p) => poseIndex(p).toFixed(1)).join(', ')});
struct Show { Figure body; float hop; float prop; float turned; float frame; float raised; float joy; };
/** Repeatable random numbers from the seed of the person. */
float chance(float salt) { return fract(sin(aTraits.x * 91.17 + aExtra.w * 37.719 + salt * 12.9898) * 4375.8545); }
int groupOf() { return int(aSkin.w * 255.0 + 0.5); }
/** Scarf wearers and couples share a byte: 1 = scarf, 2 = friend at the left hand, 4 = friend at the right hand. */
int bondOf() { return int(aExtra.y * 255.0 + 0.5); }
bool wearsScarf() { return (bondOf() & 1) == 1; }
float friendSide() { int b = bondOf() >> 1; return b == 1 ? 1.0 : b == 2 ? -1.0 : 0.0; }
float poseOf(float i) { return aTraits.w > 0.75 && i < 5.5 ? UPRIGHT[int(i + 0.5)] : i; }
/** What the act of a mood looks like on this person; they change their mind every epoch. */
Show enact(int base, float epoch) {
  float salt = uActs[base].x + uActs[base].z * 3.1 + uActs[base + 1].y + epoch * 1.7;
  float mate = friendSide();
  // Couples do the same thing, and so do some of the people of a corner.
  vec2 corner = floor(vec2(aSeat.x + aSeat.z, aSeat.y) / vec2(3.4, 1.7));
  float roll = mate != 0.0 ? fract(sin(aExtra.w * 337.19 + salt * 12.9898) * 4375.8545)
    : chance(26.0) < 0.3 ? fract(sin(dot(corner, vec2(127.1, 311.7)) + salt * 7.31) * 43758.5453) : chance(salt);
  roll = min(0.999, roll * mix(1.12, 0.84, aTraits.w));
  int k = base;
  for (int i = 0; i < ${ACTS - 1}; i++) { if (roll > uActs[k + 1].y) k += 2; }
  vec4 a = uActs[k], b = uActs[k + 1];
  float own = 1.0 - b.x;
  float beat = uTime * a.z * (1.0 + own * 0.34 * (chance(2.0) - 0.5)) + own * chance(3.0) + b.x * (0.09 * chance(3.0) + aSeat.x * 0.011);
  float swing = smoothstep(0.12, 0.88, 0.5 - 0.5 * cos(6.28318 * beat));
  float pa = poseOf(a.x), pb = poseOf(a.y);
  Show s;
  s.prop = b.w;
  // Without a scarf or a friend the gesture is another one.
  if (pa == ${poseIndex('scarf')}.0 && !wearsScarf()) { pa = pb = a.w > 0.01 ? ${poseIndex('arms')}.0 : chance(27.0) < 0.5 ? ${poseIndex('stand')}.0 : ${poseIndex('cross')}.0; s.prop = 0.0; }
  if (pa == ${poseIndex('hug')}.0 && mate == 0.0 && a.w < 0.01) pa = pb = chance(27.0) < 0.5 ? ${poseIndex('cross')}.0 : ${poseIndex('mouth')}.0;
  // Joy takes the scarves off the necks.
  if (a.w > 0.2 && wearsScarf() && chance(33.0) < 0.5) { pa = pb = ${poseIndex('fist')}.0; s.prop = ${PROP.twirl}.0; }
  if (s.prop == ${PROP.twirl}.0 && !wearsScarf()) s.prop = 0.0;
  s.body = blendFigure(figure(int(pa + 0.5)), figure(int(pb + 0.5)), swing);
  if (pa == ${poseIndex('hug')}.0 && mate != 0.0) {
    // One arm round the friend, the other hand on the chest, in the air or at the mouth.
    Figure free = figure(a.w > 0.01 ? ${poseIndex('fist')} : chance(28.0) < 0.5 ? ${poseIndex('mouth')} : ${poseIndex('pray')});
    if (mate > 0.0) s.body.right.xyz = free.right.xyz; else s.body.left.xyz = free.right.xyz;
    s.body.trunk.y -= mate * 0.09;
  }
  s.body.trunk.y += b.z * sin(3.14159 * beat + aTraits.x * 6.28 * own);
  s.hop = a.w * (0.65 + 0.7 * chance(4.0)) * abs(sin(3.14159 * beat)) * s.body.left.w;
  float side = mate != 0.0 ? mate : chance(29.0) < 0.5 ? -1.0 : 1.0;
  s.turned = b.w == ${PROP.away}.0 ? side * (1.7 + 1.2 * chance(30.0)) : b.w == ${PROP.friend}.0 ? side * (0.55 + 0.35 * chance(30.0)) : 0.0;
  s.frame = swing > 0.5 ? pb : pa;
  s.raised = 0.0; s.joy = 0.0;
  return s;
}
/** Go from one show to another. */
void turnInto(inout Show s, Show old, float w) {
  s.body = blendFigure(old.body, s.body, w);
  s.hop = mix(old.hop, s.hop, w); s.turned = mix(old.turned, s.turned, w);
  if (w < 0.5) { s.prop = old.prop; s.frame = old.frame; }
}
Show perform() {
  int g = groupOf();
  vec4 news = uNews[g];
  float since = uTime - news.x - length(aSeat.xz) * news.y - chance(5.0) * news.z;
  float w = smoothstep(0.0, 0.34, since);
  int base = g * ${2 * VEC4_PER_MOOD};
  // Nobody keeps the same gesture for ever; friends change together.
  float life = uTime / 7.0 + (friendSide() != 0.0 ? fract(aExtra.w * 7.7) : chance(25.0)), epoch = floor(life), age = fract(life) * 7.0;
  Show now = enact(base, epoch);
  if (w < 1.0) turnInto(now, enact(base + ${VEC4_PER_MOOD}, epoch), w);
  else if (age < 0.5) turnInto(now, enact(base, epoch - 1.0), smoothstep(0.0, 0.5, age));
  // A goal lifts everybody at once as the news reaches them; grief makes a stand smaller.
  float leap = uActs[base].w > 0.3 && since > 0.0 && since < 1.2 ? sin(3.14159 * fract(since / 0.6)) * (since < 0.6 ? 1.0 : 0.55) : 0.0;
  now.hop = max(now.hop, leap * uActs[base].w * (1.1 + 0.3 * chance(4.0)) * now.body.left.w) - 0.09 * max(0.0, -uJoy[g]);
  // The Mexican wave overrules everything else.
  float turnOf = atan(aSeat.x, aSeat.z - 52.0);
  float away = abs(mod(turnOf - uWave.x + 3.14159, 6.28318) - 3.14159) + 0.1 * chance(6.0);
  float up = uWave.z * (1.0 - smoothstep(uWave.y * 0.4, uWave.y, away));
  if (up > 0.0) {
    now.body = blendFigure(now.body, figure(${poseIndex('arms')}), up);
    now.hop += 0.16 * up;
    if (up > 0.5) { now.frame = ${poseIndex('arms')}.0; now.prop = 0.0; }
  }
  // Nobody is ever completely still, and restlessness runs along the rows.
  now.body.trunk.x += 0.025 * sin(uTime * 0.83 + aTraits.x * 40.0) + 0.035 * sin((aSeat.x + aSeat.z) * 0.22 - aSeat.y * 0.5 + uTime * 0.7);
  now.body.trunk.y += 0.03 * sin(uTime * 0.57 + aTraits.x * 63.0);
  now.body.trunk.z += 0.05 * sin(uTime * 0.41 + aTraits.x * 97.0);
  now.raised = uVoice[g]; now.joy = uJoy[g];
  return now;
}
vec2 sizeOf() { return vec2(mix(0.96, 1.22, aTraits.z), mix(0.78, 1.08, aTraits.y)); }
/** Angle from the direction of the seat to the ball, limited to what a neck and a waist can do. */
float gazeTurn() {
  vec2 d = uGaze.xy - aSeat.xz;
  float a = mod(atan(d.x, d.y) - aSeat.w + 3.14159, 6.28318) - 3.14159;
  return clamp(a, -1.25, 1.25) * uGaze.z + 0.22 * sin(uTime * 0.37 + aTraits.x * 70.0) * (1.1 - uGaze.z);
}
vec3 decode(vec3 c) { return c * c; }
/** Colours of the club this person follows; neutrals lean to the home side. */
void clubColours(out vec3 first, out vec3 second) {
  int k = aSkin.w * 255.0 > 1.5 ? 2 : 0;
  // Washed, sun-bleached, bought ten seasons ago: no two shirts have the same colour.
  float worn = mix(0.42, 1.15, chance(8.0)), faded = 0.3 * chance(19.0) * chance(20.0);
  first = mix(uKit[k], vec3(dot(uKit[k], vec3(0.3, 0.55, 0.15))) + 0.05, faded) * worn; second = uKit[k + 1] * worn;
}
int clothOf() { return int(aTop.w * 255.0 + 0.5); }
void clothColours(out vec3 base, out vec3 trim) {
  vec3 a, b; clubColours(a, b);
  int c = clothOf();
  bool own = c < ${CLOTH.kit};
  // In yellow or white alone, shirts and faces would melt together: many wear the second colour.
  if (c == ${CLOTH.kit} && dot(a, vec3(0.3, 0.55, 0.15)) > 0.25 && chance(32.0) < 0.5) { vec3 swap = a; a = b; b = swap; }
  base = own ? decode(aTop.rgb) : c == ${CLOTH.away} ? b : a;
  trim = own ? base * 0.45 + 0.02 : c == ${CLOTH.away} ? a : b;
}
int hairOf() { return int(aHair.w * 255.0 + 0.5); }
vec3 hairColour(int style) {
  if (style == 0) return decode(aSkin.rgb) * 0.8;
  if (style < ${HATS.from} || style > ${HATS.to}) return decode(aHair.rgb);
  if (aExtra.z < 0.5) return decode(aTop.bgr) * 0.8 + 0.01;
  vec3 a, b; clubColours(a, b);
  return chance(9.0) < 0.62 ? a : b;
}
vec3 legColour() { float t = chance(10.0); return t < 0.45 ? vec3(0.016, 0.026, 0.055) : t < 0.8 ? vec3(0.012, 0.012, 0.014) : vec3(0.06, 0.045, 0.03); }`;
