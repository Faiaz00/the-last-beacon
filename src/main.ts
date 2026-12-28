import '@fontsource/jetbrains-mono/latin-700.css';
import * as THREE from 'three';
import { buildNoise, NOISE_SIZE } from './core/noise';
import { buildShapes } from './debug/shapes';
import { createRenderer, showUnsupported } from './render/gl';
import { G } from './render/globals';
import { loadFont } from './render/glyphs';
import { Pipeline } from './render/pipeline';

async function start(): Promise<void> {
  const renderer = createRenderer(document.querySelector<HTMLCanvasElement>('#game')!);
  if (!renderer) return showUnsupported();
  await loadFont();
  const noise = new THREE.DataTexture(buildNoise(1274), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  G.uNoise.value = noise;

  const pipe = new Pipeline(renderer);
  pipe.resize(innerWidth, innerHeight, devicePixelRatio);
  const { list, update } = buildShapes(pipe);
  G.uSunDir.value.set(0.55, 0.5, 0.45).normalize();
  G.uSunColor.value.setRGB(2.6, 2.1, 1.5);
  G.uSkyTop.value.setRGB(0.12, 0.25, 0.5);
  G.uSkyLow.value.setRGB(0.55, 0.6, 0.65);
  G.uSunGlow.value.setRGB(1, 0.7, 0.4);
  G.uSkyParams.value.set(0.9995, 6, 0, 3);
  G.uCloudColor.value.setRGB(0.9, 0.85, 0.8);
  G.uCloudShade.value.setRGB(0.3, 0.33, 0.4);
  G.uCloud.value.set(0, 0, 0.5, 0.4);
  G.uAmbient.value.setRGB(0.3, 0.38, 0.55);
  G.uBounce.value.setRGB(0.18, 0.15, 0.12);
  G.uFogColor.value.setRGB(0.5, 0.55, 0.62);
  G.uFog.value.set(0.012, 0, 0, 1);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 3000);
  const q = new URLSearchParams(location.search);
  const a = Number(q.get('a') ?? 0.15);
  const dist = Number(q.get('d') ?? 4.2);
  camera.position.set(Math.sin(a) * dist, 1.9, Math.cos(a) * dist);
  camera.lookAt(0, 0.95, 0);
  update(Number(q.get('t') ?? 1));
  for (let i = 0; i < 3; i++) pipe.render(list, camera, new THREE.Vector3(0, 0.9, 0));
  document.documentElement.dataset.ready = '1';
}

void start();
