import * as THREE from 'three';

export type Uniforms = Record<string, THREE.IUniform>;

export const GLSL_HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
`;

const FULLSCREEN_VERT = /* glsl */ `${GLSL_HEAD}
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const triangle = new THREE.BufferGeometry();
triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const flatCamera = new THREE.Camera();

/** One full-screen shader step. */
export class ScreenPass {
  readonly material: THREE.RawShaderMaterial;
  private readonly scene = new THREE.Scene();

  constructor(fragment: string, readonly uniforms: Uniforms, options: Partial<THREE.ShaderMaterialParameters> = {}) {
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GLSL_HEAD + fragment,
      uniforms,
      depthTest: false,
      depthWrite: false,
      ...options,
    });
    const mesh = new THREE.Mesh(triangle, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.scene.matrixWorldAutoUpdate = false;
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, layer = 0): void {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, flatCamera);
  }
}

export interface TargetOptions {
  count?: number;
  types?: THREE.TextureDataType[];
  filter?: THREE.MagnificationTextureFilter;
  depth?: boolean;
}

export function makeTarget(width: number, height: number, o: TargetOptions = {}): THREE.WebGLRenderTarget {
  const filter = o.filter ?? THREE.NearestFilter;
  const target = new THREE.WebGLRenderTarget(width, height, {
    count: o.count ?? 1,
    minFilter: filter,
    magFilter: filter,
    depthBuffer: !!o.depth,
    stencilBuffer: false,
    generateMipmaps: false,
    type: THREE.UnsignedByteType,
  });
  target.textures.forEach((t, i) => {
    t.type = o.types?.[i] ?? THREE.UnsignedByteType;
    t.format = THREE.RGBAFormat;
    t.colorSpace = THREE.NoColorSpace;
  });
  if (o.depth) {
    const depth = new THREE.DepthTexture(width, height, THREE.FloatType);
    depth.format = THREE.DepthFormat;
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    target.depthTexture = depth;
  }
  return target;
}

/** Returns null when the browser cannot run the game. */
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false;
  return renderer;
}

export function showUnsupported(): void {
  document.body.innerHTML =
    '<div id="fail" role="alert"><p>The Last Beacon needs WebGL2, which this browser does not provide.</p>' +
    '<p>Try a current version of Chrome, Edge, Firefox or Safari, and check that hardware acceleration is turned on.</p></div>';
}
