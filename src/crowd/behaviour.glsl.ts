import { LIGHT_LEAP, TURN } from './director';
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
uniform vec4 uNews[3], uBurst[3];
uniform vec3 uWave, uGaze;
uniform vec3 uKit[4];
uniform float uVoice[3], uJoy[3];
${RIG_GLSL}
const float UPRIGHT[6] = float[6](${UPRIGHT.map((p) => poseIndex(p).toFixed(1)).join(', ')});
/** crouch: how low the hips go; legs: see poseVertex; calm: 1 when the whole ground holds its breath. */
struct Show { Figure body; float hop; float prop; float turned; float frame; float raised; float joy; float crouch; vec2 legs; float calm; float surge; };
/** Repeatable random numbers from the seed of the person. */
float chance(float salt) { return fract(sin(aTraits.x * 91.17 + aExtra.w * 37.719 + salt * 12.9898) * 4375.8545); }
int groupOf() { return int(aSkin.w * 255.0 + 0.5); }
/** Scarf wearers and couples share a byte: 1 = scarf, 2 = friend at the left hand, 4 = friend at the right hand, 8 = every other row. */
int bondOf() { return int(aExtra.y * 255.0 + 0.5); }
bool wearsScarf() { return (bondOf() & 1) == 1; }
float friendSide() { int b = (bondOf() >> 1) & 3; return b == 1 ? 1.0 : b == 2 ? -1.0 : 0.0; }
/** Repeatable random number that friends have in common. */
float shared(float salt) { return friendSide() != 0.0 ? fract(sin(aExtra.w * 337.19 + salt * 12.9898) * 4375.8545) : chance(salt); }
/** Stands behind the front barrier of a stand. */
bool inFront() { return (int(aExtra.z * 3.0 + 0.5) & 1) == 1; }
bool isFan() { return aExtra.z > 0.5; }
float poseOf(float i) { return aTraits.w > 0.75 && i < 5.5 ? UPRIGHT[int(i + 0.5)] : i; }
/** What the act of a mood looks like on this person; they change their mind every epoch. */
Show enact(int base, float epoch) {
  float salt = uActs[base].x + uActs[base].z * 3.1 + uActs[base + 1].y + epoch * 1.7;
  float mate = friendSide();
  // Couples do the same thing, and so do some of the people of a corner.
  vec2 corner = floor(vec2(aSeat.x + aSeat.z, aSeat.y) / vec2(3.4, 1.7));
  float roll = mate != 0.0 ? shared(salt)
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
  if (pa == ${poseIndex('hug')}.0 && mate == 0.0) pa = pb = a.w > 0.01 ? ${poseIndex('vee')}.0 : chance(27.0) < 0.5 ? ${poseIndex('cross')}.0 : ${poseIndex('mouth')}.0;
  // Whoever has the barrier in front leans on it.
  if (inFront() && a.w < 0.01 && b.w == 0.0 && chance(47.0 + epoch) < 0.45) { pa = pb = ${poseIndex('rail')}.0; }
  // Some friends grab each other first.
  if (a.w > 0.2 && mate != 0.0 && shared(60.0 + epoch) < 0.16) { pa = pb = ${poseIndex('hug')}.0; s.prop = ${PROP.friend}.0; }
  // Joy takes the scarves off the necks: most hold them up, some swing them.
  if (a.w > 0.2 && pa != ${poseIndex('hug')}.0 && wearsScarf()) {
    float cloth = chance(33.0);
    if (cloth < 0.35) { pa = pb = ${poseIndex('scarf')}.0; s.prop = ${PROP.scarf}.0; }
    else if (cloth < 0.55) { pa = pb = ${poseIndex('fist')}.0; s.prop = ${PROP.twirl}.0; }
  }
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
  s.turned = s.prop == ${PROP.away}.0 ? side * (1.7 + 1.2 * chance(30.0)) : s.prop == ${PROP.friend}.0 ? side * (0.55 + 0.35 * chance(30.0)) : 0.0;
  s.frame = swing > 0.5 ? pb : pa;
  s.raised = 0.0; s.joy = 0.0; s.crouch = 0.0; s.legs = vec2(0.0); s.calm = 0.0; s.surge = 0.0;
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
  vec4 news = uNews[g], burst = uBurst[g];
  float since = uTime - news.x - length(aSeat.xz) * news.y - chance(5.0) * news.z;
  float w = smoothstep(0.0, burst.x > 0.0 ? ${TURN.burst} : ${TURN.usual}, since);
  int base = g * ${2 * VEC4_PER_MOOD};
  // Nobody keeps the same gesture for ever; friends change together.
  float life = uTime / 7.0 + (friendSide() != 0.0 ? fract(aExtra.w * 7.7) : chance(25.0)), epoch = floor(life), age = fract(life) * 7.0;
  Show now = enact(base, epoch);
  if (w < 1.0) turnInto(now, enact(base + ${VEC4_PER_MOOD}, epoch), w);
  else if (age < 0.5) turnInto(now, enact(base, epoch - 1.0), smoothstep(0.0, 0.5, age));
  now.calm = burst.w * (1.0 - w * step(0.001, burst.x));
  // A goal throws them into the air as the news reaches them, friends together: one real leap after another, each a little lower.
  if (burst.x > 0.0 && since > 0.0 && since < burst.y) {
    float zest = shared(4.0), high = burst.x * (shared(43.0) < burst.z ? 1.0 + 0.3 * zest : 0.2 + 0.35 * zest) * (1.0 - 0.4 * since / burst.y);
    // Time in the air of a free fall from that height plus the contact with the ground.
    float air = 0.9 * sqrt(high), t = mod(since, air + 0.12);
    float u = min(1.0, t / air), knees = smoothstep(air, air + 0.06, t) * (1.0 - smoothstep(air + 0.06, air + 0.12, t));
    now.hop = 4.0 * high * u * (1.0 - u) * now.body.left.w;
    // The heavier the goal, the more the stand rolls down towards the pitch.
    now.surge = max(0.0, burst.x - ${LIGHT_LEAP.toFixed(2)}) * (inFront() ? 0.0 : 1.7) * smoothstep(0.0, 0.5, since) * smoothstep(burst.y, burst.y - 0.8, since);
    now.crouch = 0.1 * knees; now.legs.y = 4.0 * u * (1.0 - u) * chance(48.0);
  }
  // Grief makes a stand smaller.
  now.hop -= 0.09 * max(0.0, -uJoy[g]);
  // The Mexican wave overrules everything else.
  float turnOf = atan(aSeat.x, aSeat.z - 52.0);
  float away = abs(mod(turnOf - uWave.x + 3.14159, 6.28318) - 3.14159) + 0.1 * chance(6.0);
  float up = uWave.z * (1.0 - smoothstep(uWave.y * 0.4, uWave.y, away));
  if (up > 0.0) {
    now.body = blendFigure(now.body, figure(${poseIndex('arms')}), up);
    now.hop += 0.16 * up; now.calm *= 1.0 - up;
    if (up > 0.5) { now.frame = ${poseIndex('arms')}.0; now.prop = 0.0; }
  }
  // Nobody is ever completely still, and restlessness runs along the rows; silence stops almost all of it and draws them in.
  float restless = 1.0 - 0.85 * now.calm;
  now.body.trunk.x += restless * (0.025 * sin(uTime * 0.83 + aTraits.x * 40.0) + 0.035 * sin((aSeat.x + aSeat.z) * 0.22 - aSeat.y * 0.5 + uTime * 0.7)) + 0.07 * now.calm * chance(49.0);
  now.body.trunk.y += restless * 0.03 * sin(uTime * 0.57 + aTraits.x * 63.0);
  now.body.trunk.z += restless * 0.05 * sin(uTime * 0.41 + aTraits.x * 97.0);
  // The weight on one leg: the hip goes out and the shoulders come back over it.
  float relaxed = now.body.left.w * (1.0 - smoothstep(0.0, 0.08, now.hop)) * (1.0 - 6.0 * now.crouch);
  now.legs.x = (chance(46.0) < 0.5 ? -1.0 : 1.0) * (0.35 + 0.65 * chance(50.0)) * relaxed * (inFront() ? 0.3 : 1.0);
  now.body.trunk.y += 0.055 * now.legs.x;
  now.crouch += 0.012 * now.body.left.w;
  now.raised = uVoice[g]; now.joy = uJoy[g];
  return now;
}
vec2 sizeOf() { return vec2(mix(0.96, 1.22, aTraits.z), mix(0.78, 1.08, aTraits.y)); }
/** Where somebody looks at the moment number n of their attention: the ball, whoever sits next to them, or anywhere. */
float glance(float ball, float n) {
  float idea = chance(44.0 + n * 0.37);
  if (idea < uGaze.z) return ball;
  float mate = friendSide(), side = mate != 0.0 ? mate : chance(51.0 + n) < 0.5 ? -1.0 : 1.0;
  return chance(52.0 + n) < 0.6 ? side * (0.7 + 0.5 * chance(53.0 + n)) : side * 0.35;
}
/** Angle from the direction of the seat to what they look at, limited to what a neck and a waist can do. */
float gazeTurn() {
  vec2 d = uGaze.xy - aSeat.xz;
  float ball = clamp(mod(atan(d.x, d.y) - aSeat.w + 3.14159, 6.28318) - 3.14159, -1.25, 1.25);
  float life = uTime / 4.3 + chance(45.0) * 7.0, n = floor(life);
  return mix(glance(ball, mod(n - 1.0, 64.0)), glance(ball, mod(n, 64.0)), smoothstep(0.0, 0.09, fract(life)));
}
/** Where somebody stands now: at their seat, or pushed forward by a goal. */
vec3 placeOf(Show s) { return aSeat.xyz + vec3(sin(aSeat.w), 0.0, cos(aSeat.w)) * s.surge; }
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
  if (!isFan()) return decode(aTop.bgr) * 0.8 + 0.01;
  vec3 a, b; clubColours(a, b);
  return chance(9.0) < 0.62 ? a : b;
}
/** Denim, washed denim, black, grey and sand. */
vec3 legColour() {
  float t = chance(10.0);
  return t < 0.32 ? vec3(0.02, 0.034, 0.075) : t < 0.5 ? vec3(0.06, 0.085, 0.14) : t < 0.72 ? vec3(0.014, 0.014, 0.017) : t < 0.86 ? vec3(0.06, 0.062, 0.068) : vec3(0.13, 0.1, 0.066);
}`;
