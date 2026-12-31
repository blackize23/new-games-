import { COC_GLSL } from './dof';

/** The one full-screen pass that turns linear HDR light into the final picture. Without LENS_BLUR it never reads depth or blur. */
export const COMPOSITE = /* glsl */ `
uniform sampler2D tScene, tBloom;
uniform vec2 uFocus; uniform vec3 uFlashColor, uLift, uShadows, uHighlights;
uniform float uExposure, uSaturation, uContrast, uVignette, uBloom, uChroma, uRadial, uGrain, uFlash, uTension, uTime, uAspect;
#ifdef LENS_BLUR
uniform sampler2D tBlur; uniform float uDof;
${COC_GLSL}
#endif
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/**
 * Shoulder driven by the strongest channel: colours keep their hue and their strength up to 0.82 (brand lime stays lime,
 * skin stays skin); brighter light is compressed, and only real lamps burn out to white.
 */
vec3 shoulder(vec3 c) {
  const float START = 0.82, ROOM = 1.0 - START;
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= START) return c;
  float np = 1.0 - ROOM * ROOM / (peak + ROOM - START);
  c *= np / peak;
  return mix(vec3(np), c, 1.0 / (0.16 * max(peak - 2.0, 0.0) + 1.0));
}

void main() {
  vec2 d = vUv - uFocus;
  vec3 c;
  if (uRadial > 0.0005) {
    // Jittered steps: eight fetches read as a continuous smear.
    float j = ign(gl_FragCoord.xy);
    c = vec3(0.0);
    for (int i = 0; i < 8; i++) c += texture(tScene, vUv - d * uRadial * (float(i) + j) / 8.0).rgb;
    c /= 8.0;
  } else c = texture(tScene, vUv).rgb;
  if (uChroma > 0.0001) c.rb = mix(c.rb, vec2(texture(tScene, vUv + d * uChroma).r, texture(tScene, vUv - d * uChroma).b), 0.85);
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
  // Filmic toe, channel by channel: shadows gather and colours deepen, highlights stay where they were.
  float bend = 0.62 * (uContrast + 0.06 * uTension);
  c *= pow(c / (c + 0.12), vec3(bend)) * 1.06;
  // Saturation stops where a channel would hit zero, so vivid kits keep their folds.
  l = dot(c, LUMA);
  float room = l / max(l - min(c.r, min(c.g, c.b)), 1e-5);
  c = mix(vec3(l), c, min(uSaturation * (1.0 - 0.24 * uTension), max(1.0, room * 0.97)));
  // Secondary on the grass: floodlit green, not olive and not neon. It pulls the hue towards the brand turf and leaves the
  // brightness alone, so stripes, wear and shadows survive. Lime has no blue and teal has too much: both stay out of the mask.
  // Grass under violet or white haze gains blue and red together, teal only blue, which tells them apart.
  vec2 hue = c.rb / max(c.g, 1e-4);
  float turf = smoothstep(0.6, 0.42, hue.x) * smoothstep(0.03, 0.12, hue.y) * smoothstep(mix(0.62, 0.86, smoothstep(0.24, 0.38, hue.x)), 0.44, hue.y);
  c.rb = mix(c.rb, c.g * vec2(0.056, 0.178), 0.8 * turf);
  // Split toning: tints weigh less the more saturated the colour is, so kits and lime keep theirs.
  float peak = max(c.r, max(c.g, c.b)), grey = 1.0 - 0.75 * (peak - min(c.r, min(c.g, c.b))) / max(peak, 1e-4);
  c *= mix(vec3(1.0), mix(uShadows, uHighlights, smoothstep(0.02, 0.5, l)), grey);
  c = mix(c, c * vec3(0.84, 0.97, 1.16), uTension * 0.65);
  c = shoulder(c);
  // Night has a floor: a blue-black that lets the deepest shapes read.
  c += uLift * pow(1.0 - clamp(l, 0.0, 1.0), 6.0);
  // A flash is light: it catches on what is already bright (frame, net, chalk, edges) and leaves the shadows their colour.
  if (uFlash > 0.0) { l = dot(c, LUMA); c = mix(c, uFlashColor * max(l, 0.9), min(uFlash * 7.0, 0.9) * smoothstep(0.4, 0.85, l)); }

  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  // Grain sits in the mid tones; a triangular dither of one step hides banding in the sky and the haze.
  vec2 g = gl_FragCoord.xy + floor(uTime * 24.0) * vec2(17.0, 59.0);
  float n = hash(g) - 0.5, tri = hash(g + 0.5) + hash(g + 91.7) - 1.0, y = dot(c, LUMA);
  outColor = vec4(c + n * uGrain * (0.35 + 2.6 * y * (1.0 - y)) + tri / 255.0, 1.0);
}`;
