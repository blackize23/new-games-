import { COC_GLSL } from './dof';

/**
 * The one full-screen pass that turns linear HDR light into the final picture. Without LENS_BLUR it never reads depth or blur; SMEAR holds the
 * samples of the motion blur, and REBUILT means that the picture comes from the temporal pass and gets back the edge that averaging took.
 */
export const COMPOSITE = /* glsl */ `
uniform sampler2D tScene, tBloom;
uniform vec2 uFocus; uniform vec3 uLift, uShadows, uHighlights;
uniform float uExposure, uSaturation, uContrast, uVignette, uBloom, uRadial, uGrain, uTension, uTime, uAspect;
#ifdef SMEAR
uniform sampler2D tSmear, tVelocity; uniform float uShutter;
#endif
#ifdef LENS_BLUR
uniform sampler2D tBlur; uniform float uDof;
${COC_GLSL}
#endif
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/**
 * Film curve (Uchimura 2017): a toe that gathers the shadows, a straight middle where skin and kits live, and a long shoulder in which floodlights
 * and glints still have steps instead of ending in flat white. x = light, 1 = white of the page.
 */
vec3 film(vec3 x, float toe) {
  const float M = 0.22, A = 1.16, L = 0.40, S0 = M + L, S1 = M + A * L, C2 = A / (1.0 - S1);
  vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(M), x), w2 = step(vec3(S0), x);
  vec3 dark = M * pow(max(x, vec3(1e-5)) / M, vec3(toe)), line = M + A * (x - M), top = 1.0 - (1.0 - S1) * exp(-C2 * (x - S0));
  return dark * w0 + line * (1.0 - w0 - w2) + top * w2;
}
/**
 * The curve on every channel burns colours out to white as film does; on the strongest one it keeps their hue. Surfaces take two parts
 * of the second to one of the first, so brand lime stays lime and skin stays skin; what burns takes the first, so embers go from red to yellow to white.
 */
vec3 tone(vec3 c, float toe) {
  float peak = max(c.r, max(c.g, c.b));
  vec3 kept = c * (film(vec3(peak), toe).r / max(peak, 1e-4));
  kept = mix(film(vec3(peak), toe), kept, 1.0 / (1.0 + 0.05 * max(peak - 2.0, 0.0)));
  return mix(kept, film(c, toe), mix(0.16, 0.9, smoothstep(2.6, 6.0, peak)));
}

void main() {
  vec2 d = vUv - uFocus, texel = 1.0 / vec2(textureSize(tScene, 0));
  vec3 c;
#ifdef SMEAR
  // The shutter stays open while things move. Jittered steps, half before and half after: a few fetches read as a continuous smear.
  vec3 fast = texture(tSmear, vUv).rgb;
  vec2 trail = fast.rg * uShutter;
  trail *= min(1.0, 0.05 / max(length(trail), 1e-5));
  if (dot(trail / texel, trail / texel) > 1.5) {
    float j = ign(gl_FragCoord.xy);
    vec3 here = min(texture(tScene, vUv).rgb, vec3(12.0));
    bool body = texture(tVelocity, vUv).r < 4.0;
    c = here;
    for (int i = 1; i < SMEAR; i++) {
      vec2 q = vUv + trail * ((float(i) + j) / float(SMEAR) - 0.5);
      // A body drags its own edge over the grass; the grass next to it stays sharp, also on the way from one tile to the next.
      bool other = texture(tVelocity, q).r < 4.0;
      c += fast.b < 0.004 || other ? min(texture(tScene, q).rgb, vec3(12.0)) : body ? mix(here, min(texture(tScene, q).rgb, vec3(12.0)), 0.5) : here;
    }
    c /= float(SMEAR);
  } else
#endif
  if (uRadial > 0.0005) {
    // Jittered steps: eight fetches read as a continuous smear.
    float j = ign(gl_FragCoord.xy);
    c = vec3(0.0);
    for (int i = 0; i < 8; i++) c += texture(tScene, vUv - d * uRadial * (float(i) + j) / 8.0).rgb;
    c /= 8.0;
  } else {
    c = texture(tScene, vUv).rgb;
#ifdef REBUILT
    // Give the edges back what the accumulation softened, never past the neighbours: no white lines round the players.
    vec3 n = texture(tScene, vUv + vec2(0.0, texel.y)).rgb, s = texture(tScene, vUv - vec2(0.0, texel.y)).rgb, e = texture(tScene, vUv + vec2(texel.x, 0.0)).rgb, w = texture(tScene, vUv - vec2(texel.x, 0.0)).rgb;
    vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
    c = clamp(c + (c - 0.25 * (n + s + e + w)) * 0.55, lo, hi);
#endif
  }
#ifdef LENS_BLUR
  if (uDof > 0.001) {
    // Four fetches between texels melt the grain of the half-resolution gather.
    vec2 h = 0.75 / vec2(textureSize(tBlur, 0));
    vec4 blur = 0.25 * (texture(tBlur, vUv + h) + texture(tBlur, vUv - h) + texture(tBlur, vUv + vec2(h.x, -h.y)) + texture(tBlur, vUv + vec2(-h.x, h.y)));
    // The line between sharp and blurred comes from the depth of nine whole pixels: a clean step of two pixels round every body.
    vec2 px = 1.0 / vec2(textureSize(tDepth, 0));
    float lost = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
      lost += defocus(confusion(viewDepth(vUv + vec2(x, y) * px))) * float((2 - abs(x)) * (2 - abs(y)));
    c = mix(c, blur.rgb, max(lost / 16.0, blur.a));
  }
#endif
  c += texture(tBloom, vUv).rgb * uBloom;
  c *= uExposure;

  // Lens falloff belongs to the light, before the tone curve: corners get darker without going grey.
  vec2 p = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  c *= 1.0 - (uVignette + 0.3 * uTension) * smoothstep(0.12, 1.0, dot(p, p) * 2.1);

  float l;
  c = tone(c, 1.0 + 0.62 * (uContrast + 0.06 * uTension - 0.24));
  // Saturation stops where a channel would hit zero, so vivid kits keep their folds.
  l = dot(c, LUMA);
  float room = l / max(l - min(c.r, min(c.g, c.b)), 1e-5);
  c = mix(vec3(l), c, min(uSaturation * (1.0 - 0.24 * uTension), max(1.0, room * 0.97)));
  // Secondary on the grass: floodlit green, not olive and not neon. It pulls the hue towards the brand turf and leaves the
  // brightness alone, so stripes, wear and shadows survive. Lime has no blue and teal has too much: both stay out of the mask.
  // Grass under violet or white haze gains blue and red together, teal only blue, which tells them apart.
  vec2 hue = c.rb / max(c.g, 1e-4);
  float turf = smoothstep(0.6, 0.42, hue.x) * smoothstep(0.03, 0.12, hue.y) * smoothstep(mix(0.62, 0.86, smoothstep(0.24, 0.38, hue.x)), 0.44, hue.y);
  c.rb = mix(c.rb, c.g * vec2(0.135, 0.125), 0.74 * turf);
  // Split toning: tints weigh less the more saturated the colour is, so kits and lime keep theirs.
  float peak = max(c.r, max(c.g, c.b)), grey = 1.0 - 0.75 * (peak - min(c.r, min(c.g, c.b))) / max(peak, 1e-4);
  c *= mix(vec3(1.0), mix(uShadows, uHighlights, smoothstep(0.02, 0.5, l)), grey);
  c = mix(c, c * vec3(0.84, 0.97, 1.16), uTension * 0.65);
  c = min(c, vec3(1.0));
  // Night has a floor: a blue-black that lets the deepest shapes read.
  c += uLift * pow(1.0 - clamp(l, 0.0, 1.0), 6.0);

  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  // Grain sits in the mid tones; a triangular dither of one step hides banding in the sky and the haze.
  vec2 g = gl_FragCoord.xy + floor(uTime * 24.0) * vec2(17.0, 59.0);
  float n = hash(g) - 0.5, tri = hash(g + 0.5) + hash(g + 91.7) - 1.0, y = dot(c, LUMA);
  outColor = vec4(c + n * uGrain * (0.35 + 2.6 * y * (1.0 - y)) + tri / 255.0, 1.0);
}`;
