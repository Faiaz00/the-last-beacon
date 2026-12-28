import * as THREE from 'three';
import { createRenderer, GLSL_HEAD, makeTarget, ScreenPass, showUnsupported } from './render/gl';

/** M0 proof: a lit cube through multiple targets, a depth texture and a layered lookup texture. */
function start(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = createRenderer(canvas);
  if (!renderer) return showUnsupported();
  renderer.setSize(960, 540);

  const layers = new THREE.WebGLArrayRenderTarget(8, 8, 3, { depthBuffer: false });
  layers.texture.minFilter = layers.texture.magFilter = THREE.NearestFilter;
  for (let i = 0; i < 3; i++) {
    const fill = new ScreenPass('uniform vec3 c; out vec4 o; void main(){ o = vec4(c, 1.0); }', {
      c: { value: new THREE.Vector3(i === 0 ? 1 : 0.2, i === 1 ? 1 : 0.2, i === 2 ? 1 : 0.2) },
    });
    fill.render(renderer, layers as unknown as THREE.WebGLRenderTarget, i);
  }

  const g = makeTarget(960, 540, { count: 2, types: [THREE.UnsignedByteType, THREE.HalfFloatType], depth: true });
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `${GLSL_HEAD}
        in vec3 position; in vec3 normal; out vec3 vN;
        uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
        void main(){ vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${GLSL_HEAD}
        in vec3 vN; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
        void main(){ vec3 n = normalize(vN); a = vec4(vec3(0.25 + 0.75 * max(0.0, dot(n, normalize(vec3(0.5, 0.8, 0.4))))), 1.0); b = vec4(n, 2.0); }`,
    }),
  );
  const scene = new THREE.Scene();
  scene.add(cube);
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  camera.position.set(0, 0, 4);
  const show = new ScreenPass(
    `in vec2 vUv; out vec4 o; uniform sampler2D a, b, d; uniform sampler2DArray l;
     void main(){
       float depth = texture(d, vUv).r; vec3 n = texture(b, vUv).xyz;
       vec3 w = step(vec3(0.6), abs(n)); int layer = w.x > 0.0 ? 0 : (w.y > 0.0 ? 1 : 2);
       o = vec4(depth < 1.0 ? texture(a, vUv).rgb * texture(l, vec3(0.5, 0.5, float(layer))).rgb : vec3(0.02), 1.0);
     }`,
    { a: { value: g.textures[0] }, b: { value: g.textures[1] }, d: { value: g.depthTexture }, l: { value: layers.texture } },
  );
  cube.rotation.set(0.6, 0.7, 0);
  renderer.setRenderTarget(g);
  renderer.clear();
  renderer.render(scene, camera);
  show.render(renderer, null);
  document.documentElement.dataset.ready = '1';
}

start();
