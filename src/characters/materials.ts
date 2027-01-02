/**
 * Character materials. Every surface is a MeshStandardMaterial extended with one
 * shared stylised chunk: wrapped diffuse whose dusk keeps the colour of the surface,
 * baked vertex AO that darkens into that colour instead of grey, a shoulder that holds
 * the hue of strong light and a crisp cool rim. Masks come from the `_mask` vertex
 * attribute written by tools/blender/build_character.py (x = ambient occlusion, yzw = per-part zones).
 */
import * as THREE from 'three';
import { SURFACE, SHEET, SURFACE_GLSL, surfaceUniform } from '../shaders/surface';

type ShaderPatch = (shader: THREE.WebGLProgramParametersWithUniforms) => void;

/** Uniforms shared by all characters; the light rig may drive them through {@link setCharacterRim}. */
export const characterLight = {
  uRimColor: { value: new THREE.Color('#a9ccff') },
  uRimStrength: { value: 1.0 },
  /** World-space direction the rim light comes from. */
  uRimDir: { value: new THREE.Vector3(0.25, 0.75, -0.6).normalize() },
};

/** Tint and intensity of the stylised rim light on every character. */
export function setCharacterRim(color: THREE.ColorRepresentation, strength: number, direction?: THREE.Vector3): void {
  characterLight.uRimColor.value.set(color);
  characterLight.uRimStrength.value = strength;
  if (direction) characterLight.uRimDir.value.copy(direction).normalize();
}

const VERT_PARS = /* glsl */ `
attribute vec4 _mask;
varying vec4 vMask;
varying vec3 vRest;
varying vec3 vRestNormal;
varying vec2 vStrand;
`;
const VERT_MAIN = /* glsl */ `
  vMask = _mask;
  vRest = position;
  vRestNormal = normal;
  vStrand = uv;
`;
const FRAG_PARS = /* glsl */ `
varying vec4 vMask;
varying vec3 vRest;
varying vec3 vRestNormal;
varying vec2 vStrand;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uRimDir;
uniform vec3 uTerminator;
uniform float uWrap;
uniform float uRimAmount;
uniform float uRimWhite;
/** Colour of the light where it leaves the surface, and how much of the mirror-like reflection is kept. Every material sets them before the lights. */
vec3 m11Dusk = vec3( 1.0 );
float m11Spec = 1.0;
/** Hue of a colour at full brightness, k of the way from white: what a surface sends from one fold to the next. */
vec3 m11Hue( vec3 c, float k ) { return mix( vec3( 1.0 ), c / max( max( c.r, c.g ), max( c.b, 0.02 ) ), k ); }
float m11Fall( float a, float b, float x ) { return 1.0 - smoothstep( a, b, x ); }
#ifndef M11_BREATH
#define M11_BREATH 0.045
#endif
${SURFACE_GLSL}
/**
 * A surface wrapped round the body at rest, seen from the front and from the side: normal (in place), roughness and height of what it shows.
 * size = metres per tile, deep = strength of the relief.
 */
vec2 m11Wrap( inout vec3 n, int layer, float size, float deep ) {
  vec2 a = vRest.xy / size, b = vec2( vRest.z / size + 0.37, a.y );
  float side = smoothstep( 0.35, 0.65, abs( vRestNormal.x ) / ( abs( vRestNormal.x ) + abs( vRestNormal.z ) + 1e-4 ) );
  vec4 s = surfaceAt( a, layer ), t = surfaceAt( b, layer );
  vec3 at = - vViewPosition;
  n = normalize( mix( carve( n, at, a, s.xy * deep ), carve( n, at, b, t.xy * deep ), side ) );
  return mix( s.zw, t.zw, side );
}
float m11Hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float m11Noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( m11Hash( i ), m11Hash( i + vec2( 1, 0 ) ), f.x ), mix( m11Hash( i + vec2( 0, 1 ) ), m11Hash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
`;

/** Lambert term replaced by a wrapped one whose terminator glows with the subsurface colour. */
const LIGHTS_PARS = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    /* glsl */ `
    float m11Raw = dot( geometryNormal, directLight.direction );
    float m11W = saturate( ( m11Raw + uWrap ) / ( 1.0 + uWrap ) );
    vec3 m11Warm = mix( m11Dusk, vec3( 1.0 ), smoothstep( 0.0, 0.62, m11W ) );
    reflectedLight.directDiffuse += m11W * m11Warm * directLight.color * diffuseBRDF * ( 1.0 - F );
    #ifdef M11_STRANDS
    reflectedLight.directSpecular += m11StrandSheen( directLight.direction, geometryViewDir, geometryNormal ) * directLight.color * smoothstep( -0.1, 0.5, m11Raw );
    #endif`,
  );

const AO_FRAGMENT = /* glsl */ `
  float m11Ao = mix( 1.0, clamp( vMask.x, 0.0, 1.0 ), 0.92 );
  {
    // Light bounces about in a crease and takes the colour of its walls (Jimenez 2016), so occlusion is dark and saturated, never grey.
    vec3 c = min( diffuseColor.rgb, vec3( 0.9 ) ), a = 2.0404 * c - 0.3324, b = -4.7951 * c + 0.6417, k = 2.7552 * c + 0.6903;
    vec3 bounce = max( vec3( m11Ao ), ( ( m11Ao * a + b ) * m11Ao + k ) * m11Ao );
    vec3 deep = 0.35 + 0.65 * m11Dusk;
    float open = smoothstep( 0.1, 0.9, m11Ao );
    // A blue sky on brown skin or yellow cloth is mud: part of it takes the colour of the surface even in the open.
    reflectedLight.indirectDiffuse *= bounce * mix( deep, vec3( 1.0 ), 0.7 * open );
    reflectedLight.directDiffuse *= mix( 0.50, 1.0, smoothstep( 0.0, 0.75, m11Ao ) ) * mix( deep, vec3( 1.0 ), open );
  }
  reflectedLight.indirectSpecular *= m11Ao * m11Ao * m11Spec;
  reflectedLight.directSpecular *= smoothstep( 0.05, 0.7, m11Ao ) * m11Spec;
`;

/**
 * Strong light on a saturated colour: a curve on each channel would push red to orange and then to pink. Here the strongest channel bends and the
 * others follow, so the hue of a kit, of skin and of dyed hair stays the one that was asked for. Greys and white pass untouched.
 */
const HOLD_FRAGMENT = /* glsl */ `
  {
    float top = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ), low = min( outgoingLight.r, min( outgoingLight.g, outgoingLight.b ) );
    // Yellow and cyan are bright by nature and get more room than red or blue.
    float mid = outgoingLight.r + outgoingLight.g + outgoingLight.b - top - low, room = mix( 0.50, 0.85, smoothstep( 0.15, 0.6, mid / max( top, 1e-4 ) ) );
    float bent = top < 0.40 ? top : 0.40 + room * ( 1.0 - exp( ( 0.40 - top ) / room ) );
    float hold = smoothstep( 0.10, 0.55, 1.0 - low / max( top, 1e-4 ) );
    // A breath of white comes back with what was bent, or lit skin and kits would look dyed through.
    outgoingLight = outgoingLight * mix( 1.0, bent / max( top, 1e-4 ), hold ) + min( top - bent, 1.0 ) * hold * M11_BREATH * m11Hue( outgoingLight, 0.4 );
  }
`;

const RIM_FRAGMENT = /* glsl */ `
  {
    vec3 m11V = normalize( vViewPosition );
    float m11F = 1.0 - saturate( dot( normal, m11V ) );
    vec3 m11L = normalize( ( viewMatrix * vec4( uRimDir, 0.0 ) ).xyz );
    float m11Side = smoothstep( -0.25, 0.65, dot( normal, m11L ) );
    // A line, not a wash: it starts late, and the last pixels fade, where multisampling would turn it into a white fringe.
    float m11Edge = smoothstep( 0.60, 0.92, m11F ) * ( 1.0 - 0.55 * smoothstep( 0.93, 1.0, m11F ) );
#ifndef M11_STRANDS
    {
      // A normal may look sideways where the surface does not: cloth stretched under an arm, the crease of the shorts. And a flat side seen
      // almost along itself is all edge. Both shone as pale patches on dark kits. So the surface has to turn away too, within a few centimetres.
      vec3 dpx = dFdx( vViewPosition ), dpy = dFdy( vViewPosition );
      m11Edge *= 1.0 - smoothstep( 0.5, 0.8, abs( dot( normalize( cross( dpx, dpy ) + vec3( 0.0, 0.0, 1e-12 ) ), m11V ) ) );
      float facing = max( dot( normalize( vNormal ), m11V ), 0.0 );
      float away = facing * length( abs( dpx.xy ) + abs( dpy.xy ) ) / max( fwidth( facing ), 1e-4 );
      m11Edge *= 1.0 - smoothstep( 0.015, 0.05, away );
    }
#endif
    vec3 m11Rim = uRimColor * ( uRimStrength * uRimAmount * m11Gain ) * m11Edge * m11Side * smoothstep( 0.15, 0.8, vMask.x ) * ( uRimWhite + ( 1.0 - uRimWhite ) * diffuseColor.rgb );
    // Capped: bright cloth needs no edge, and no edge is strong enough to hide the colour of the kit.
    m11Rim *= 0.75 / ( 0.75 + max( m11Rim.r, max( m11Rim.g, m11Rim.b ) ) );
    outgoingLight += m11Rim * ( 1.0 - 0.9 * smoothstep( 0.25, 0.9, max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ) ) );
  }
`;

interface StyleOptions {
  /** 0 = hard Lambert, 0.5 = soft skin. */
  wrap: number;
  /** Colour of the dusk between light and shade; without one the surface keeps its own hue there, only deeper. */
  terminator?: THREE.ColorRepresentation;
  /** Share of the mirror-like reflection that is kept, 0..1. It is white, so on matt things it only washes the colour out. */
  spec: number;
  rim: number;
  /** Share of the rim that keeps the colour of the lamp whatever it falls on. Too much of it is a pale stain on black cloth. */
  white?: number;
  /** Extra uniforms visible to the snippets. */
  uniforms?: Record<string, THREE.IUniform>;
  /** GLSL placed after `#include <map_fragment>`; edits `diffuseColor`. */
  color?: string;
  /** GLSL placed after the roughness fetch; edits `roughnessFactor`. */
  roughness?: string;
  /** GLSL placed after the normal is ready; edits `normal`, `m11Cavity` (light lost in the relief), `m11Rough` (the final roughness) and `m11Spec`. */
  normal?: string;
  /** GLSL placed after emissive; edits `totalEmissiveRadiance`. */
  emissive?: string;
  /** GLSL placed after the lights and before the rim; edits the `normal` the rim is drawn with and its strength, `m11Gain`. */
  edge?: string;
  pars?: string;
  key: string;
}

function patch(o: StyleOptions): ShaderPatch {
  const own: Record<string, THREE.IUniform> = {
    ...characterLight,
    uWrap: { value: o.wrap },
    uTerminator: { value: new THREE.Color(o.terminator ?? '#ffffff') },
    uRimAmount: { value: o.rim },
    uRimWhite: { value: o.white ?? 0.22 },
    uSurface: surfaceUniform,
    ...o.uniforms,
  };
  return (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${o.pars ?? ''}`)
      .replace('#include <lights_physical_pars_fragment>', LIGHTS_PARS)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.roughness ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat m11Cavity = 1.0, m11Rough = roughnessFactor;\nm11Spec = ${o.spec.toFixed(3)};\n${o.normal ?? ''}\nroughnessFactor = m11Rough;\ndiffuseColor.rgb *= m11Cavity;\nm11Dusk = ${o.terminator ? 'uTerminator' : 'm11Hue( diffuseColor.rgb, 0.6 )'};`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? ''}`)
      .replace('#include <aomap_fragment>', AO_FRAGMENT)
      .replace('#include <opaque_fragment>', `${HOLD_FRAGMENT}\nfloat m11Gain = 1.0;\n${o.edge ?? ''}\n${RIM_FRAGMENT}\n#include <opaque_fragment>`);
  };
}

function build(params: THREE.MeshStandardMaterialParameters, o: StyleOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = patch(o);
  m.customProgramCacheKey = () => `m11-${o.key}`;
  return m;
}

/** Colour uniforms of a skin material, editable without recompiling. */
export interface SkinUniforms {
  uLip: { value: THREE.Color };
  uBlush: { value: THREE.Color };
  /** Painted scalp, and painted stubble: dyed hair leaves a natural shadow on the jaw. */
  uHair: { value: THREE.Color };
  uBeard: { value: THREE.Color };
  /** Opacity of the painted scalp (buzz, fade) and of the painted stubble. */
  uScalp: { value: number };
  /** 1 = skin fade: the clippers leave less and less hair towards the nape. */
  uFade: { value: number };
  uStubble: { value: number };
  uSweat: { value: number };
}

const HEAD_COLOR = /* glsl */ `
  // Lip and hairline masks are signed distances centred on 0.5.
  float m11Lip = smoothstep( 0.36, 0.62, vMask.y );
  float m11Hairline, m11Oily;
  {
    vec3 r = ( vRest - vec3( 0.0, 1.625, 0.008 ) ) / 0.94;   // metres from the eye line, face space (HS in char_head.py)
    float ax = abs( r.x ), az = atan( ax, r.z );
    // Pixels narrower than a clipped hair see single ones; further away they melt into a tone.
    float near = 1.0 - smoothstep( 0.0006, 0.0022, length( fwidth( vRest ) ) );
    float grain = mix( 0.5, m11Noise( vRest.xy * 1150.0 + vRest.z * 800.0 ), near );
    m11Hairline = smoothstep( 0.42, 0.72, vMask.z + ( grain - 0.5 ) * 0.14 );
    // Warm where the skin is thin and blood shows: nose, cheeks, ears. Cooler and quieter along the jaw.
    vec3 n = ( r - vec3( 0.0, -0.036, 0.142 ) ) * vec3( 38.0, 42.0, 30.0 ), c = ( vec3( ax, r.yz ) - vec3( 0.054, -0.037, 0.095 ) ) * vec3( 30.0, 38.0, 24.0 );
    float blush = exp( -dot( n, n ) ) * 0.50 + exp( -dot( c, c ) ) * 0.30 + smoothstep( 0.086, 0.104, ax ) * m11Fall( 0.0, 0.03, r.y ) * 0.60;
    diffuseColor.rgb = mix( diffuseColor.rgb, uBlush, saturate( blush ) );
    float jaw = m11Fall( -0.105, -0.045, r.y ) * m11Fall( 1.1, 1.9, az );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.95, 0.98, 1.03 ), jaw );
    // Darker sockets give the eyes weight.
    vec3 e = ( vec3( ax, r.yz ) - vec3( 0.039, 0.004, 0.105 ) ) * vec3( 26.0, 40.0, 24.0 );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.80, 0.70, 0.70 ), exp( -dot( e, e ) ) * 0.5 );
    // Painted stubble: a shadow on jaw, chin and upper lip that nobody can say where it ends. It multiplies, so the skin stays warm under it.
    float st = m11Fall( -0.072, -0.022, r.y - 0.030 * smoothstep( 0.9, 1.5, az ) ) * smoothstep( -0.160, -0.105, r.y ) * m11Fall( 1.10, 1.75, az );
    st *= ( 0.8 + 0.4 * grain ) * ( 1.0 - m11Lip ) * uStubble;
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.25 + uBeard * 0.75, saturate( st ) );
    // Painted hair: solid under the sculpt, single short hairs along its edge; where a fade was clipped it thins out from the temple line to the ear.
    float stray = m11Noise( vec2( atan( r.x, r.z ) * 46.0, r.y * 55.0 + r.x * 90.0 ) );
    float roots = smoothstep( 0.24, 0.52, vMask.z ) * smoothstep( 0.50, 0.72, stray ) * near * ( 1.0 - uFade );
    float cut = mix( 1.0, smoothstep( -0.050, 0.095, r.y ), uFade );
    float scalp = m11Hairline * saturate( cut * 1.15 - ( 1.0 - cut ) * ( 1.0 - grain ) * 0.30 ) * ( 0.70 + 0.44 * grain );
    diffuseColor.rgb = mix( diffuseColor.rgb, uHair * 0.8 + diffuseColor.rgb * 0.16, saturate( max( scalp, roots * 0.75 ) * uScalp ) );
    // The hair shades the skin right below it.
    diffuseColor.rgb *= 1.0 - 0.22 * smoothstep( 0.10, 0.42, vMask.z ) * step( 0.5, uScalp ) * ( 1.0 - uFade );
    diffuseColor.rgb = mix( diffuseColor.rgb, uLip, m11Lip * 0.66 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.10, 0.012, 0.014 ), vMask.w );
    // What shines a little on a face: the ridge of the nose, the brow, the lower lip.
    vec3 b = ( vec3( ax, r.yz ) - vec3( 0.026, 0.030, 0.118 ) ) * vec3( 34.0, 60.0, 30.0 );
    m11Oily = saturate( m11Fall( 0.006, 0.022, ax ) * smoothstep( 0.118, 0.135, r.z ) * smoothstep( -0.050, -0.030, r.y ) + 0.55 * exp( -dot( b, b ) ) + 0.8 * m11Lip * m11Fall( -0.082, -0.070, r.y ) ) * ( 1.0 - m11Hairline * uScalp );
  }
`;

/** Skin for heads (`head = true`) or for limbs. */
export function createSkinMaterial(head: boolean, terminator: THREE.ColorRepresentation): { material: THREE.MeshStandardMaterial; uniforms: SkinUniforms } {
  const uniforms: SkinUniforms = {
    uLip: { value: new THREE.Color() }, uBlush: { value: new THREE.Color() }, uHair: { value: new THREE.Color() }, uBeard: { value: new THREE.Color() },
    uScalp: { value: 0 }, uFade: { value: 0 }, uStubble: { value: 0 }, uSweat: { value: 0 },
  };
  const material = build({ roughness: 0.6, metalness: 0 }, {
    key: head ? 'skin-head' : 'skin-body',
    wrap: 0.46, terminator, spec: 0.55, rim: head ? 0.3 : 0.9, white: 0.22,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    pars: 'uniform vec3 uLip; uniform vec3 uBlush; uniform vec3 uHair; uniform vec3 uBeard; uniform float uScalp; uniform float uFade; uniform float uStubble; uniform float uSweat;',
    color: head ? HEAD_COLOR : /* glsl */ `
      const float m11Oily = 0.0;
      {
        // Knees, elbows and knuckles pick up colour where the skin is thin.
        float knee = exp( -pow2( ( vRest.y - 0.505 ) * 26.0 ) ) * smoothstep( 0.02, 0.055, vRest.z );
        float tips = m11Fall( 0.84, 0.90, vRest.y ) * step( 0.45, abs( vRest.x ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uBlush, saturate( knee * 0.45 + tips * 0.45 ) );
      }`,
    // Pores are hinted at: they break the highlight more than the surface.
    normal: /* glsl */ `
      {
        vec2 pores = m11Wrap( normal, ${SURFACE.skin}, 0.05, 0.22 );
        m11Cavity = 0.95 + 0.07 * pores.y;
        m11Rough = clamp( roughnessFactor - 0.20 * m11Oily + 0.20 * pores.x, 0.28, 1.0 );
        m11Spec += 0.35 * m11Oily + 0.5 * uSweat;
      }`,
    roughness: /* glsl */ `
      roughnessFactor = mix( roughnessFactor, 0.34, saturate( uSweat * 0.75 ) );
      ${head ? 'roughnessFactor = mix( roughnessFactor, 0.85, m11Hairline * uScalp );' : ''}`,
  });
  // The head throws its shadow from the lit side: thrown from the underside of the chin, it left a bright striped patch on the throat.
  if (head) {
    material.shadowSide = THREE.FrontSide;
    // And a wider soft edge: one texel of the shadow map is a visible tooth on the throat in the close shots.
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replaceAll('directionalLightShadow.shadowRadius', 'directionalLightShadow.shadowRadius * 2.5'));
    };
  }
  return { material, uniforms };
}

/** Eyes: painted iris, limbal ring, pupil and catch light on a glossy sclera. */
export function createEyeMaterial(): { material: THREE.MeshStandardMaterial; iris: { value: THREE.Color } } {
  const iris = { value: new THREE.Color('#5a3a20') };
  const material = build({ roughness: 0.16, metalness: 0, color: '#f4efe8' }, {
    key: 'eye', wrap: 0.35, terminator: '#d98a78', spec: 0.6, rim: 0,
    uniforms: { uIris: iris },
    pars: 'uniform vec3 uIris; varying vec2 vEyeUv;',
    color: /* glsl */ `
      vec2 eyeP = ( vEyeUv - 0.5 ) * 2.0;
      float eyeR = length( eyeP );
      float eyeA = atan( eyeP.y, eyeP.x );
      float aa = fwidth( eyeR ) * 1.2 + 0.004;
      float irisM = 1.0 - smoothstep( 0.335 - aa, 0.335 + aa, eyeR );
      float pupilM = 1.0 - smoothstep( 0.140 - aa, 0.140 + aa * 1.5, eyeR );
      // The iris is a bowl: deep near the lid and round the pupil, glowing at the far side of the light, closed by a dark ring.
      float fibre = 0.90 + 0.20 * m11Noise( vec2( eyeA * 7.0, eyeR * 4.0 ) );
      vec3 irisC = uIris * mix( 0.60, 2.6, smoothstep( -0.26, 0.26, eyeP.y ) ) * mix( 0.72, 1.12, smoothstep( 0.13, 0.25, eyeR ) ) * mix( vec3( 1.0 ), vec3( 1.25, 0.92, 0.62 ), smoothstep( -0.1, 0.3, eyeP.y ) ) * fibre;
      irisC *= mix( 1.0, 0.16, smoothstep( 0.255, 0.335, eyeR ) );
      vec3 sclera = diffuseColor.rgb * mix( vec3( 1.0 ), vec3( 0.84, 0.68, 0.63 ), smoothstep( 0.42, 0.95, eyeR ) );
      diffuseColor.rgb = mix( sclera, irisC, irisM );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.008, 0.007 ), pupilM );
      // The upper lid lays a soft warm shadow on the ball.
      diffuseColor.rgb *= mix( vec3( 0.46, 0.38, 0.36 ), vec3( 1.0 ), smoothstep( 0.25, 1.0, vMask.x ) );`,
    emissive: /* glsl */ `
      {
        // One catch light, painted on the iris where the lid never covers it, so eyes stay alive in any light.
        float g = 1.0 - smoothstep( 0.066 - aa, 0.066 + aa, length( eyeP - vec2( 0.115, -0.085 ) ) );
        totalEmissiveRadiance += vec3( 1.0, 0.97, 0.92 ) * g * smoothstep( 0.05, 0.4, vMask.x );
        totalEmissiveRadiance += irisC * irisM * ( 1.0 - pupilM ) * 0.16;
      }`,
  });
  const base = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec4 vMask;', 'varying vec4 vMask;\nvarying vec2 vEyeUv;')
      .replace('vMask = _mask;', 'vMask = _mask;\n  vEyeUv = uv;');
  };
  return { material, iris };
}

/** Teeth, gums, tongue. */
export function createMouthMaterial(): THREE.MeshStandardMaterial {
  return build({ roughness: 0.32, metalness: 0 }, {
    key: 'mouth', wrap: 0.3, terminator: '#a03028', spec: 0.7, rim: 0,
    color: /* glsl */ `
      diffuseColor.rgb = vMask.y < 0.25 ? vec3( 0.90, 0.87, 0.80 ) : ( vMask.y < 0.75 ? vec3( 0.46, 0.12, 0.12 ) : vec3( 0.62, 0.20, 0.19 ) );
      diffuseColor.rgb *= mix( 0.18, 1.0, vMask.x );`,
  });
}

/**
 * Strands. The sculpt stores in `uv` how far a point is across and along its lock (64 cm per unit) and in `_strand` the direction
 * of growth, so relief, colour and highlights run with the hair whatever the lock does. Mask: x = occlusion, y = root to tip,
 * z = density at the hairline, w = kind of hair (0 smooth strands, 0.5 ringlets and twists, 1 tight curls; see FRIZZ in tools/blender/char_hair.py).
 */
const STRAND_PARS = /* glsl */ `
#define M11_STRANDS
#undef M11_BREATH
#define M11_BREATH 0.02
uniform vec3 uRoot; uniform vec3 uTip; uniform vec3 uSheen; uniform float uBrow;
varying vec3 vAlong;
varying vec3 vRound;
vec3 m11Along;
float m11Shift;
float m11Gloss;
float m11Fuzz;
/** Value noise and its slope along x. */
vec2 m11NoiseX( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f );
  float a = m11Hash( i ), b = m11Hash( i + vec2( 1, 0 ) ), c = m11Hash( i + vec2( 0, 1 ) ), d = m11Hash( i + vec2( 1, 1 ) );
  return vec2( mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ), 6.0 * f.x * ( 1.0 - f.x ) * mix( b - a, d - c, u.y ) );
}
/** Value noise in space with its gradient (xyz) and value (w): curls have no direction of their own. */
vec4 m11Curls( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f ), d = 6.0 * f * ( 1.0 - f );
  vec2 q = i.xy + i.z * vec2( 37.0, 17.0 ), e = q + vec2( 37.0, 17.0 );
  vec4 a = vec4( m11Hash( q ), m11Hash( q + vec2( 1, 0 ) ), m11Hash( q + vec2( 0, 1 ) ), m11Hash( q + vec2( 1, 1 ) ) );
  vec4 b = vec4( m11Hash( e ), m11Hash( e + vec2( 1, 0 ) ), m11Hash( e + vec2( 0, 1 ) ), m11Hash( e + vec2( 1, 1 ) ) );
  vec4 c = mix( a, b, u.z ), g = b - a;
  return vec4( d.x * mix( c.y - c.x, c.w - c.z, u.y ), d.y * mix( c.z - c.x, c.w - c.y, u.x ), d.z * mix( mix( g.x, g.y, u.x ), mix( g.z, g.w, u.x ), u.y ), mix( mix( c.x, c.y, u.x ), mix( c.z, c.w, u.x ), u.y ) );
}
/** Two highlights across the strands (Kajiya-Kay): a broad pale one and, nearer the tip, a wider one in the colour of the hair. Brows have none. */
vec3 m11StrandSheen( vec3 l, vec3 v, vec3 n ) {
  vec3 h = normalize( l + v );
  float a = dot( normalize( m11Along + n * ( m11Shift + 0.10 ) ), h ), b = dot( normalize( m11Along + n * ( m11Shift - 0.16 ) ), h );
  float narrow = pow( max( 1.0 - a * a, 0.0 ), 26.0 ), wide = pow( max( 1.0 - b * b, 0.0 ), 8.0 );
  return ( uSheen * narrow * m11Gloss + uTip * wide * 0.13 ) * ( 1.0 - 0.92 * m11Fuzz ) * ( 1.0 - 0.9 * uBrow );
}
`;

/** Hair, or brows with the sculpted beard (`brows = true`): brows are one matt solid shape, without loose strands along their edge. */
export function createHairMaterial(brows = false): { material: THREE.MeshStandardMaterial; root: { value: THREE.Color }; tip: { value: THREE.Color }; sheen: { value: THREE.Color }; band: { value: number } } {
  const root = { value: new THREE.Color() };
  const tip = { value: new THREE.Color() };
  const sheen = { value: new THREE.Color() };
  const band = { value: 0 };
  const material = build({ roughness: 0.66, metalness: 0, side: THREE.FrontSide }, {
    key: 'hair', wrap: 0.20, spec: 0.42, rim: brows ? 0.3 : 1.0,
    uniforms: { uRoot: root, uTip: tip, uSheen: sheen, uBand: band, uBrow: { value: brows ? 1 : 0 } },
    pars: `${STRAND_PARS}\nuniform float uBand;`,
    color: /* glsl */ `
      vec2 m11S = vStrand * 64.0;
      // Centimetres of hair under one pixel: strands thinner than that melt together instead of shimmering.
      float m11Px = length( vec2( dFdx( m11S.x ), dFdy( m11S.x ) ) );
      float m11Coarse = 1.0 - smoothstep( 0.20, 0.55, m11Px ), m11Fine = 1.0 - smoothstep( 0.05, 0.15, m11Px );
      vec2 m11Clump = m11NoiseX( vec2( m11S.x * 2.1, m11S.y * 0.22 + 3.0 ) );
      vec2 m11Hair = m11NoiseX( vec2( m11S.x * 7.5, m11S.y * 0.45 ) );
      m11Fuzz = smoothstep( 0.55, 1.0, vMask.w );
      // Ringlets and twists: a groove winds round the lock, dark inside; m11Coil is the angle on the turn.
      float m11Ring = ( 1.0 - smoothstep( 0.12, 0.25, abs( vMask.w - 0.5 ) ) ) * ( 1.0 - smoothstep( 0.18, 0.5, m11Px ) );
      float m11Coil = m11S.y * 4.4 + m11S.x * 1.9 + ( m11Clump.x - 0.5 ) * 1.6;
      // Tight curls: small springs on top of loose tufts, each size gone before it is thinner than a pixel.
      vec4 m11Tuft = vec4( 0.0, 0.0, 0.0, 0.5 );
      if ( m11Fuzz > 0.0 ) {
        float pf = length( fwidth( vRest ) );
        m11Tuft = mix( m11Tuft, m11Curls( vRest * 95.0 ), 0.55 * ( 1.0 - smoothstep( 0.004, 0.011, pf ) ) );
        m11Tuft += ( m11Curls( vRest * 260.0 ) - vec4( 0.0, 0.0, 0.0, 0.5 ) ) * 0.45 * ( 1.0 - smoothstep( 0.0014, 0.004, pf ) );
        m11Tuft *= vec4( vec3( m11Fuzz ), 1.0 );
      }
      {
        // The hairline thins out strand by strand, down to the painted scalp.
        float grow = mix( 0.5, mix( m11Clump.x, m11Hair.x, 0.6 ), max( m11Coarse, 0.25 ) );
        // Under a headband (uBand = 1) the front stays whole, or skin shows as bright specks along its upper edge.
        float hidden = uBand * smoothstep( 0.03, 0.06, vRest.z ) * smoothstep( 1.65, 1.665, vRest.y );
        // Brows lie above the eyes and in front; what is lower belongs to a beard.
        hidden = max( hidden, uBrow * step( 1.63, vRest.y ) * step( 0.06, vRest.z ) );
        if ( vMask.z < ( 0.12 + 0.76 * grow ) * ( 1.0 - hidden ) ) discard;
        // Deep colour at the roots and in the grooves, light on crests and tips. Strands only break the tone a little.
        float crest = smoothstep( 0.30, 0.95, vMask.x );
        float strand = mix( 0.5, m11Clump.x, m11Coarse ) * 0.7 + mix( 0.5, m11Hair.x, m11Fine ) * 0.3;
        float t = 0.55 * smoothstep( 0.05, 1.0, vMask.y ) + 0.45 * crest + ( strand - 0.5 ) * 0.95 - 0.10;
        diffuseColor.rgb = mix( uRoot, uTip, saturate( t ) ) * mix( 0.64, 0.92, crest );
        diffuseColor.rgb *= mix( 0.90 + 0.20 * strand, 0.81 + 0.42 * m11Tuft.w, m11Fuzz );
        diffuseColor.rgb *= mix( 1.0, 0.74 + 0.32 * smoothstep( -0.9, 0.6, sin( m11Coil ) ), m11Ring );
      }`,
    normal: /* glsl */ `
      {
        m11Along = normalize( vAlong - normal * dot( vAlong, normal ) + 1e-5 );
        vec3 across = cross( normal, m11Along );
        // Hair wound into a ringlet crosses it at an angle, so every turn catches its own light.
        normal = normalize( normal - ( m11Along + across * 0.43 ) * cos( m11Coil ) * 0.3 * m11Ring );
        m11Along = normalize( m11Along + across * 0.9 * m11Ring );
        // Far away the broken highlight melts into one band: dimmer, or dark hair would turn grey.
        m11Gloss = mix( 0.06, 0.10, m11Coarse );
        m11Shift = ( m11Clump.x - 0.5 ) * 0.30 * m11Coarse + ( m11Hair.x - 0.5 ) * 0.10 * m11Fine;
        float relief = ( m11Clump.y * 0.13 * m11Coarse + m11Hair.y * 0.08 * m11Fine ) * ( 1.0 - m11Fuzz ) * ( 1.0 - 0.5 * m11Ring );
        normal = normalize( normal - across * relief );
        normal = normalize( normal - mat3( viewMatrix ) * m11Tuft.xyz * 0.85 );
      }`,
    // The rim follows the outline of the whole head: drawn on every lock it turned the gaps between them into pale cracks. It
    // only catches the locks that stand out, or on dark hair it reads as the brim of a blue cap.
    edge: /* glsl */ `
      vec3 m11Round = normalize( vRound );
      m11Gain = smoothstep( 0.35, 0.95, dot( normal, m11Round ) ) * smoothstep( 0.42, 0.72, m11Clump.x ) * ( 0.3 + 0.7 * vStrand.y );
      normal = normalize( m11Round + normal * 0.25 );`,
  });
  const base = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec4 vMask;', 'varying vec4 vMask;\nattribute vec3 _strand;\nvarying vec3 vAlong;\nvarying vec3 vRound;')
      .replace('vMask = _mask;', `vMask = _mask;
  vAlong = _strand;
  // From the middle of the head outwards; hair that hangs lower points away from the neck.
  vRound = position - vec3( 0.0, clamp( position.y, 1.385, 1.665 ), - 0.01 );
  #ifdef USE_SKINNING
  vAlong = mat3( skinMatrix ) * vAlong;
  vRound = mat3( skinMatrix ) * vRound;
  #endif
  vAlong = normalMatrix * vAlong;
  vRound = normalMatrix * vRound;`);
  };
  return { material, root, tip, sheen, band };
}

/** Fibres that stand up catch the light along the edge of cloth: a soft bloom in its own colour. */
const SHEEN = /* glsl */ `
  outgoingLight *= 1.0 + 0.45 * pow3( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ) );`;

/**
 * Kit cloth driven by the canvas atlas (layout in kitTexture.ts): folds of a loose shirt, and on the same coordinates as the paint a fine knit for the
 * shirt, a smooth twill for the shorts and ribs for the socks. All of it melts away with distance.
 */
export function createClothMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  return build({ map, roughness: 0.9, metalness: 0 }, {
    key: 'cloth', wrap: 0.06,
    // Loose fibres scatter a little light of any colour: black cloth keeps its folds and a strong colour does not look like plastic.
    color: 'diffuseColor.rgb += 0.014 * ( 1.0 - diffuseColor.rgb );', spec: 0.3, rim: 1.0, white: 0.0,
    normal: /* glsl */ `
      {
        vec3 dpx = dFdx( vViewPosition ), dpy = dFdy( vViewPosition );
        // Cloth stretched under a raised arm keeps the normals it had at rest. Where they no longer match the
        // surface it shone like an edge seen from the side: a pale patch below the armpit.
        vec3 m11Facet = normalize( cross( dpx, dpy ) + vec3( 0.0, 0.0, 1e-12 ) );
        normal = normalize( mix( normal, m11Facet, 1.0 - smoothstep( 0.1, 0.65, dot( normal, m11Facet ) ) ) );
        // Shirt and shorts hang in folds, socks are drawn tight. Inside a fold less of the sky is seen and the knit is rougher.
        float loose = smoothstep( 0.50, 0.60, vRest.y ) * smoothstep( 1.53, 1.44, vRest.y );
        float fold;
        {
          // The sheet of folds lies on the body: front and back see it as it is, the sides turn round with the depth.
          float back = vRestNormal.z < 0.0 ? - 1.0 : 1.0, up = ( vRest.y - ${SHEET.low.toFixed(2)} ) / ${SHEET.height.toFixed(2)};
          vec2 a = vec2( back * vRest.x / ${SHEET.width.toFixed(2)} + 0.5, up ), b = vec2( vRest.z / ${SHEET.width.toFixed(2)} + 0.5, up );
          float side = smoothstep( 0.45, 0.75, abs( vRestNormal.x ) / ( abs( vRestNormal.x ) + abs( vRestNormal.z ) + 1e-4 ) );
          vec4 s = surfaceAt( a, ${SURFACE.folds} ), t = surfaceAt( b, ${SURFACE.folds} );
          vec3 at = - vViewPosition;
          normal = normalize( mix( carve( normal, at, a, s.xy * loose ), carve( normal, at, b, t.xy * loose ), side ) );
          fold = mix( s.w, t.w, side );
        }
        // Centimetres of cloth per unit of the atlas: body of the shirt, sleeves, shorts, socks.
        bool shorts = vMapUv.y > 0.5, sock = vMapUv.y > 0.8;
        vec2 cm = vMapUv * ( sock ? vec2( 73.8, 202.0 ) : ! shorts && vMapUv.x > 0.72 ? vec2( 187.0, 134.0 ) : vec2( 139.0, 140.0 ) );
        vec4 knit = surfaceAt( cm / ( shorts && ! sock ? 3.0 : 4.2 ), shorts && ! sock ? ${SURFACE.twill} : ${SURFACE.mesh} );
        vec2 slope = knit.xy * ( sock ? 0.18 : 0.24 );
        // The ribs are painted every 1.2 cm from the seam; here they are round.
        float rib = ( cm.x - 0.44 - 0.21 ) * 5.236, ribs = sock ? 1.0 - smoothstep( 0.25, 1.2, fwidth( rib ) ) : 0.0;
        slope.x += 0.34 * sin( rib ) * ribs;
        normal = carve( normal, - vViewPosition, cm, slope );
        m11Cavity = mix( 1.0, 0.93 + 0.12 * fold, loose ) * ( 0.72 + 0.22 * knit.w );
        m11Rough = clamp( roughnessFactor + 0.2 * knit.z, 0.3, 1.0 );
      }`,
    edge: SHEEN,
  });
}

/** Leather/latex with four crisp colour zones selected by `_mask.y` (0, 1/3, 2/3, 1). */
export interface ZoneUniforms { uZone: { value: THREE.Color[] }; uZoneRough: { value: THREE.Vector4 } }

/** Boots (`graphic = true` paints the heel wedge) and keeper gloves. */
export function createZoneMaterial(graphic: boolean): { material: THREE.MeshStandardMaterial; uniforms: ZoneUniforms } {
  const uniforms: ZoneUniforms = {
    uZone: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
    uZoneRough: { value: new THREE.Vector4(0.46, 0.68, 0.86, 0.5) },
  };
  const material = build({ roughness: 0.5, metalness: 0 }, {
    key: graphic ? 'boot' : 'glove', wrap: 0.22, spec: 0.7, rim: 1.0,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    pars: `uniform vec3 uZone[ 4 ]; uniform vec4 uZoneRough; ${graphic ? 'varying vec2 vBootUv;' : ''}`,
    color: /* glsl */ `
      int zone = int( floor( vMask.y * 3.0 + 0.5 ) );
      diffuseColor.rgb = zone == 0 ? uZone[ 0 ] : ( zone == 1 ? uZone[ 1 ] : ( zone == 2 ? uZone[ 2 ] : uZone[ 3 ] ) );
      ${graphic ? /* glsl */ `
      if ( zone == 0 ) {
        // One angular wedge that wraps the heel and dives 18 degrees into the midsole.
        vec2 cm = vec2( vBootUv.x * 34.0 - 10.0, vBootUv.y * 18.0 );
        float run = cm.x + 9.0;
        float axis = 9.6 - run * 0.325;
        float halfW = mix( 1.75, 0.55, clamp( run / 17.0, 0.0, 1.0 ) );
        float aa = fwidth( cm.y ) + 0.03;
        float band = m11Fall( halfW - aa, halfW + aa, abs( cm.y - axis ) );
        band *= m11Fall( 14.6 - aa, 14.6 + aa, run + ( cm.y - axis ) * 0.9 );
        diffuseColor.rgb = mix( diffuseColor.rgb, uZone[ 3 ], band );
      }` : ''}`,
    // Coated leather above, moulded rubber below.
    normal: /* glsl */ `
      {
        vec2 grain = m11Wrap( normal, ${SURFACE.leather}, 0.045, 0.28 );
        m11Cavity = 0.90 + 0.12 * grain.y;
        m11Rough = clamp( roughnessFactor + 0.2 * grain.x, 0.3, 1.0 );
        if ( zone == 2 ) m11Spec = 0.3;
      }`,
    roughness: 'roughnessFactor = zone == 0 ? uZoneRough.x : ( zone == 1 ? uZoneRough.y : ( zone == 2 ? uZoneRough.z : uZoneRough.w ) );',
  });
  if (graphic) {
    const base = material.onBeforeCompile.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      base(shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace('varying vec4 vMask;', 'varying vec4 vMask;\nvarying vec2 vBootUv;')
        .replace('vMask = _mask;', 'vMask = _mask;\n  vBootUv = uv;');
    };
  }
  return { material, uniforms };
}

/** Plain coloured accessory cloth. */
export function createAccessoryMaterial(): THREE.MeshStandardMaterial {
  return build({ roughness: 0.92, metalness: 0 }, {
    key: 'accessory', wrap: 0.24, spec: 0.25, rim: 0.8,
    normal: `{ vec2 knit = m11Wrap( normal, ${SURFACE.mesh}, 0.036, 0.3 ); m11Cavity = 0.92 + 0.18 * knit.y; }`,
    edge: SHEEN,
  });
}
