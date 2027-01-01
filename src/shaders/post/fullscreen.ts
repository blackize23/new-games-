import {
  BufferGeometry, Float32BufferAttribute, GLSL3, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, Scene,
  type Blending, type IUniform, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';

const VERTEX = /* glsl */ `
in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Material of a full-screen pass. `fragment` receives `vUv` and writes `outColor`. */
export function passMaterial(name: string, uniforms: Record<string, IUniform>, fragment: string, blending: Blending = NoBlending): RawShaderMaterial {
  return new RawShaderMaterial({
    name, glslVersion: GLSL3, uniforms, vertexShader: VERTEX, blending, depthTest: false, depthWrite: false,
    fragmentShader: `precision highp float;\nin vec2 vUv; out vec4 outColor;\n${fragment}`,
  });
}

/** Draws one triangle that covers the target: cheaper than a quad, no seam along a diagonal. */
export class FullScreen {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;

  constructor(first: RawShaderMaterial) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new Mesh(g, first);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.scene.matrixAutoUpdate = this.mesh.matrixAutoUpdate = false;
  }

  /** Run `material` over `target` (null = canvas), or over one layer of it. The target is not cleared. */
  draw(renderer: WebGLRenderer, material: RawShaderMaterial, target: WebGLRenderTarget | null, layer = 0): void {
    this.mesh.material = material;
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}
