/**
 * Character materials. Every surface is a MeshStandardMaterial extended with one
 * shared stylised chunk: wrapped diffuse with a warm terminator, baked vertex AO
 * and a crisp cool rim. Masks come from the `_mask` vertex attribute written by
 * tools/blender/build_character.py (x = ambient occlusion, yzw = per-part zones).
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
float m11Fall( float a, float b, float x ) { return 1.0 - smoothstep( a, b, x ); }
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
    vec3 m11Warm = mix( uTerminator, vec3( 1.0 ), smoothstep( 0.0, 0.55, m11W ) );
    reflectedLight.directDiffuse += m11W * m11Warm * directLight.color * diffuseBRDF * ( 1.0 - F );
    #ifdef M11_STRANDS
    reflectedLight.directSpecular += m11StrandSheen( directLight.direction, geometryViewDir, geometryNormal ) * directLight.color * smoothstep( -0.1, 0.5, m11Raw );
    #endif`,
  );

const AO_FRAGMENT = /* glsl */ `
  float m11Ao = clamp( vMask.x, 0.0, 1.0 );
  m11Ao = mix( 1.0, m11Ao, 0.92 );
  vec3 m11AoTint = mix( uTerminator * 0.35, vec3( 1.0 ), m11Ao );
  reflectedLight.indirectDiffuse *= m11Ao * m11AoTint;
  reflectedLight.indirectSpecular *= m11Ao * m11Ao;
  reflectedLight.directDiffuse *= mix( 0.52, 1.0, smoothstep( 0.0, 0.75, m11Ao ) );
  reflectedLight.directSpecular *= smoothstep( 0.05, 0.7, m11Ao );
`;

const RIM_FRAGMENT = /* glsl */ `
  {
    vec3 m11V = normalize( vViewPosition );
    float m11F = 1.0 - saturate( dot( normal, m11V ) );
    vec3 m11L = normalize( ( viewMatrix * vec4( uRimDir, 0.0 ) ).xyz );
    float m11Side = smoothstep( -0.25, 0.65, dot( normal, m11L ) );
    // A line, not a wash: it starts late, and the last pixels fade, where multisampling would turn it into a white fringe.
    float m11Edge = smoothstep( 0.62, 0.92, m11F ) * ( 1.0 - 0.55 * smoothstep( 0.93, 1.0, m11F ) );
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
    outgoingLight += m11Rim * ( 1.0 - smoothstep( 0.25, 0.9, max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ) ) );
  }
`;

interface StyleOptions {
  /** 0 = hard Lambert, 0.5 = soft skin. */
  wrap: number;
  terminator: THREE.ColorRepresentation;
  rim: number;
  /** Share of the rim that keeps the colour of the lamp whatever it falls on. Too much of it is a pale stain on black cloth. */
  white?: number;
  /** Extra uniforms visible to the snippets. */
  uniforms?: Record<string, THREE.IUniform>;
  /** GLSL placed after `#include <map_fragment>`; edits `diffuseColor`. */
  color?: string;
  /** GLSL placed after the roughness fetch; edits `roughnessFactor`. */
  roughness?: string;
  /** GLSL placed after the normal is ready; edits `normal`, `m11Cavity` (light lost in the relief) and `m11Rough` (the final roughness). */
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
    uTerminator: { value: new THREE.Color(o.terminator) },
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
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat m11Cavity = 1.0, m11Rough = roughnessFactor;\n${o.normal ?? ''}\nroughnessFactor = m11Rough;\ndiffuseColor.rgb *= m11Cavity;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? ''}`)
      .replace('#include <aomap_fragment>', AO_FRAGMENT)
      .replace('#include <opaque_fragment>', `float m11Gain = 1.0;\n${o.edge ?? ''}\n${RIM_FRAGMENT}\n#include <opaque_fragment>`);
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
  uHair: { value: THREE.Color };
  /** Opacity of the painted scalp (buzz, fade) and of the painted stubble. */
  uScalp: { value: number };
  /** 1 = skin fade: the clippers leave less and less hair towards the nape. */
  uFade: { value: number };
  uStubble: { value: number };
  uSweat: { value: number };
}

const HEAD_COLOR = /* glsl */ `
  // Lip and hairline masks are signed distances centred on 0.5.
  float m11Lip = smoothstep( 0.42, 0.56, vMask.y );
  float m11Hairline = smoothstep( 0.42, 0.72, vMask.z + ( m11Noise( vRest.xy * 420.0 + vRest.z * 300.0 ) - 0.5 ) * 0.16 );
  {
    vec3 r = ( vRest - vec3( 0.0, 1.64, 0.008 ) ) / 1.11;   // metres from the eye line, face space (HS in char_head.py)
    float ax = abs( r.x );
    // Warm thin-skin areas: nose tip, cheeks, ears, chin.
    float blush = exp( -dot( ( r - vec3( 0.0, -0.036, 0.142 ) ) * vec3( 48.0, 52.0, 36.0 ), ( r - vec3( 0.0, -0.036, 0.142 ) ) * vec3( 48.0, 52.0, 36.0 ) ) ) * 0.55;
    vec3 c = vec3( ax, r.yz ) - vec3( 0.054, -0.037, 0.095 );
    blush += exp( -dot( c * vec3( 40.0, 55.0, 30.0 ), c * vec3( 40.0, 55.0, 30.0 ) ) ) * 0.42;
    blush += smoothstep( 0.088, 0.104, ax ) * m11Fall( 0.0, 0.03, r.y ) * 0.55;
    // Slightly cooler, darker sockets give the eyes weight.
    vec3 e = vec3( ax, r.yz ) - vec3( 0.039, 0.004, 0.105 );
    float socket = exp( -dot( e * vec3( 26.0, 40.0, 24.0 ), e * vec3( 26.0, 40.0, 24.0 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, uBlush, saturate( blush ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.80, 0.72, 0.74 ), socket * 0.62 );
    // Painted stubble: jaw, chin and upper lip, clear of the mouth.
    float az = atan( ax, r.z );
    float top = mix( -0.047, -0.030, smoothstep( 0.25, 1.1, az ) ) + smoothstep( 1.05, 1.42, az ) * 0.028;
    float st = m11Fall( top - 0.008, top + 0.006, r.y ) * smoothstep( -0.150, -0.112, r.y ) * m11Fall( 1.36, 1.50, az );
    float grain = 0.80 + 0.40 * m11Noise( vRest.xy * 1700.0 + vRest.z * 900.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, uHair * 0.75 + diffuseColor.rgb * 0.18, saturate( st * uStubble * grain * ( 1.0 - m11Lip ) ) );
    // Painted hair: solid under the sculpt, single short hairs along its edge, clean tones where a fade was clipped.
    float az2 = atan( r.x, r.z );
    float stray = m11Noise( vec2( az2 * 46.0, r.y * 55.0 + az2 * 9.0 ) );
    float near = 1.0 - smoothstep( 0.0006, 0.0022, length( fwidth( vRest ) ) );
    float roots = smoothstep( 0.24, 0.52, vMask.z ) * smoothstep( 0.50, 0.72, stray ) * near * ( 1.0 - uFade );
    float cut = mix( 1.0, 0.10 + 0.90 * smoothstep( -0.088, 0.034, r.y ), uFade );
    diffuseColor.rgb = mix( diffuseColor.rgb, uHair * 0.8 + diffuseColor.rgb * 0.12, saturate( max( m11Hairline * cut * mix( 1.0, grain, near ), roots * 0.75 ) * uScalp ) );
    // The hair shades the skin right below it.
    diffuseColor.rgb *= 1.0 - 0.22 * smoothstep( 0.10, 0.42, vMask.z ) * step( 0.5, uScalp ) * ( 1.0 - uFade );
    diffuseColor.rgb = mix( diffuseColor.rgb, uLip, m11Lip * 0.72 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.10, 0.012, 0.014 ), vMask.w );
  }
`;

/** Skin for heads (`head = true`) or for limbs. */
export function createSkinMaterial(head: boolean, terminator: THREE.ColorRepresentation): { material: THREE.MeshStandardMaterial; uniforms: SkinUniforms } {
  const uniforms: SkinUniforms = {
    uLip: { value: new THREE.Color() }, uBlush: { value: new THREE.Color() }, uHair: { value: new THREE.Color() },
    uScalp: { value: 0 }, uFade: { value: 0 }, uStubble: { value: 0 }, uSweat: { value: 0 },
  };
  const material = build({ roughness: 0.52, metalness: 0 }, {
    key: head ? 'skin-head' : 'skin-body',
    wrap: 0.38, terminator, rim: head ? 0.55 : 1.0,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    pars: 'uniform vec3 uLip; uniform vec3 uBlush; uniform vec3 uHair; uniform float uScalp; uniform float uFade; uniform float uStubble; uniform float uSweat;',
    color: head ? HEAD_COLOR : /* glsl */ `
      {
        // Knees, elbows and knuckles pick up colour where the skin is thin.
        float knee = exp( -pow2( ( vRest.y - 0.505 ) * 26.0 ) ) * smoothstep( 0.02, 0.055, vRest.z );
        float tips = m11Fall( 0.84, 0.90, vRest.y ) * step( 0.45, abs( vRest.x ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uBlush, saturate( knee * 0.45 + tips * 0.40 ) );
      }`,
    // Pores and fine creases, and the parts of a face that shine: forehead, nose, lids.
    normal: /* glsl */ `
      {
        vec2 pores = m11Wrap( normal, ${SURFACE.skin}, 0.05, 0.5 );
        m11Cavity = 0.9 + 0.14 * pores.y;
        ${head ? 'float oily = smoothstep( 0.05, 0.0, abs( vRest.x ) ) * smoothstep( 0.09, 0.13, vRest.z ) * smoothstep( 1.57, 1.62, vRest.y );' : 'float oily = 0.0;'}
        m11Rough = clamp( roughnessFactor - 0.10 * oily + 0.34 * pores.x, 0.22, 1.0 );
      }`,
    roughness: /* glsl */ `
      roughnessFactor = mix( roughnessFactor, 0.30, saturate( ${head ? 'm11Lip * 0.7 + ' : ''}uSweat * 0.75 ) );
      ${head ? 'roughnessFactor = mix( roughnessFactor, 0.72, m11Hairline * uScalp );' : ''}`,
  });
  return { material, uniforms };
}

/** Eyes: painted iris, limbal ring, pupil and catch light on a glossy sclera. */
export function createEyeMaterial(): { material: THREE.MeshStandardMaterial; iris: { value: THREE.Color } } {
  const iris = { value: new THREE.Color('#5a3a20') };
  const material = build({ roughness: 0.14, metalness: 0, color: '#f6f3ee' }, {
    key: 'eye', wrap: 0.35, terminator: '#d98a78', rim: 0.25,
    uniforms: { uIris: iris },
    pars: 'uniform vec3 uIris; varying vec2 vEyeUv;',
    color: /* glsl */ `
      vec2 eyeP = ( vEyeUv - 0.5 ) * 2.0;
      float eyeR = length( eyeP );
      float eyeA = atan( eyeP.y, eyeP.x );
      float aa = fwidth( eyeR ) * 1.2 + 0.004;
      float irisM = 1.0 - smoothstep( 0.335 - aa, 0.335 + aa, eyeR );
      float pupilM = 1.0 - smoothstep( 0.150 - aa, 0.150 + aa, eyeR );
      float fibre = 0.82 + 0.30 * m11Noise( vec2( eyeA * 9.0, eyeR * 5.0 ) );
      vec3 irisC = uIris * mix( 0.55, 1.85, smoothstep( -0.30, 0.30, eyeP.y ) ) * fibre;
      irisC *= mix( 1.0, 0.22, smoothstep( 0.265, 0.335, eyeR ) );
      vec3 sclera = diffuseColor.rgb * mix( vec3( 1.0 ), vec3( 0.86, 0.68, 0.64 ), smoothstep( 0.45, 0.95, eyeR ) );
      diffuseColor.rgb = mix( sclera, irisC, irisM );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.008 ), pupilM );
      diffuseColor.rgb *= mix( 0.45, 1.0, vMask.x );`,
    emissive: /* glsl */ `
      {
        // Catch lights painted in view space so eyes stay alive in any light.
        vec3 v = normalize( vViewPosition );
        vec3 n = normalize( normal );
        vec3 rr = reflect( -v, n );
        float g = smoothstep( 0.955, 0.985, dot( rr, normalize( vec3( -0.38, 0.62, 0.70 ) ) ) );
        float g2 = smoothstep( 0.982, 0.995, dot( rr, normalize( vec3( 0.42, -0.10, 0.90 ) ) ) );
        totalEmissiveRadiance += vec3( 0.95, 0.98, 1.0 ) * ( g * 0.95 + g2 * 0.25 ) * m11Fall( 0.5, 0.62, eyeR ) * vMask.x;
        totalEmissiveRadiance += irisC * irisM * ( 1.0 - pupilM ) * 0.10;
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
    key: 'mouth', wrap: 0.3, terminator: '#a03028', rim: 0,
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
uniform vec3 uRoot; uniform vec3 uTip; uniform vec3 uSheen;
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
/** Two highlights across the strands (Kajiya-Kay): a narrow pale one and, nearer the tip, a wide one in the colour of the hair. */
vec3 m11StrandSheen( vec3 l, vec3 v, vec3 n ) {
  vec3 h = normalize( l + v );
  float a = dot( normalize( m11Along + n * ( m11Shift + 0.10 ) ), h ), b = dot( normalize( m11Along + n * ( m11Shift - 0.16 ) ), h );
  float narrow = pow( max( 1.0 - a * a, 0.0 ), 90.0 ), wide = pow( max( 1.0 - b * b, 0.0 ), 14.0 );
  return ( uSheen * narrow * m11Gloss + uTip * wide * 0.16 ) * ( 1.0 - 0.92 * m11Fuzz );
}
`;

/** Hair, brows and sculpted beards. */
export function createHairMaterial(): { material: THREE.MeshStandardMaterial; root: { value: THREE.Color }; tip: { value: THREE.Color }; sheen: { value: THREE.Color }; band: { value: number } } {
  const root = { value: new THREE.Color() };
  const tip = { value: new THREE.Color() };
  const sheen = { value: new THREE.Color() };
  const band = { value: 0 };
  const material = build({ roughness: 0.62, metalness: 0, side: THREE.FrontSide }, {
    key: 'hair', wrap: 0.22, terminator: '#7a4636', rim: 1.0,
    uniforms: { uRoot: root, uTip: tip, uSheen: sheen, uBand: band },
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
        float hidden = uBand * smoothstep( 0.03, 0.06, vRest.z ) * smoothstep( 1.665, 1.68, vRest.y );
        if ( vMask.z < ( 0.12 + 0.76 * grow ) * ( 1.0 - hidden ) ) discard;
        float t = smoothstep( 0.05, 1.0, vMask.y );
        diffuseColor.rgb = mix( uRoot, uTip, saturate( t + ( m11Clump.x - 0.5 ) * 0.55 * m11Coarse ) );
        diffuseColor.rgb *= mix( 0.55, 1.06, smoothstep( 0.05, 0.85, vMask.x ) );
        float strand = mix( 0.5, m11Clump.x, m11Coarse ) * 0.55 + mix( 0.5, m11Hair.x, m11Fine ) * 0.45;
        diffuseColor.rgb *= 0.70 + 0.60 * mix( strand, 0.18 + 0.7 * m11Tuft.w, m11Fuzz );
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
        m11Gloss = mix( 0.07, 0.17, m11Coarse );
        m11Shift = ( m11Clump.x - 0.5 ) * 0.55 * m11Coarse + ( m11Hair.x - 0.5 ) * 0.35 * m11Fine;
        float relief = ( m11Clump.y * 0.34 * m11Coarse + m11Hair.y * 0.30 * m11Fine ) * ( 1.0 - m11Fuzz ) * ( 1.0 - 0.5 * m11Ring );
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
  vRound = position - vec3( 0.0, clamp( position.y, 1.40, 1.68 ), - 0.01 );
  #ifdef USE_SKINNING
  vAlong = mat3( skinMatrix ) * vAlong;
  vRound = mat3( skinMatrix ) * vRound;
  #endif
  vAlong = normalMatrix * vAlong;
  vRound = normalMatrix * vRound;`);
  };
  return { material, root, tip, sheen, band };
}

/** Kit cloth driven by the canvas atlas: folds of a loose shirt and the eyelets of a sports knit, which melt away with distance. */
export function createClothMaterial(map: THREE.Texture | null): THREE.MeshStandardMaterial {
  return build({ map, roughness: 0.82, metalness: 0 }, {
    key: 'cloth', wrap: 0.16, terminator: '#8a93b8', rim: 1.0, white: 0.02,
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
        vec2 knit = m11Wrap( normal, ${SURFACE.mesh}, 0.045, 0.55 );
        m11Cavity = mix( 1.0, 0.95 + 0.1 * fold, loose ) * ( 0.86 + 0.2 * knit.y );
        m11Rough = clamp( 0.8 + 0.3 * knit.x + 0.1 * ( 0.5 - fold ), 0.3, 1.0 );
      }`,
  });
}

/** Leather/latex with four crisp colour zones selected by `_mask.y` (0, 1/3, 2/3, 1). */
export interface ZoneUniforms { uZone: { value: THREE.Color[] }; uZoneRough: { value: THREE.Vector4 } }

/** Boots (`graphic = true` paints the heel wedge) and keeper gloves. */
export function createZoneMaterial(graphic: boolean): { material: THREE.MeshStandardMaterial; uniforms: ZoneUniforms } {
  const uniforms: ZoneUniforms = {
    uZone: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
    uZoneRough: { value: new THREE.Vector4(0.34, 0.6, 0.7, 0.5) },
  };
  const material = build({ roughness: 0.5, metalness: 0 }, {
    key: graphic ? 'boot' : 'glove', wrap: 0.14, terminator: '#8a93b8', rim: 1.0,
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
        vec2 grain = m11Wrap( normal, ${SURFACE.leather}, 0.055, 0.5 );
        m11Cavity = 0.84 + 0.2 * grain.y;
        m11Rough = clamp( roughnessFactor + 0.3 * grain.x, 0.16, 1.0 );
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
  return build({ roughness: 0.85, metalness: 0 }, {
    key: 'accessory', wrap: 0.18, terminator: '#8a93b8', rim: 1.0,
    normal: `{ vec2 knit = m11Wrap( normal, ${SURFACE.mesh}, 0.03, 0.7 ); m11Cavity = 0.8 + 0.28 * knit.y; }`,
  });
}
