import * as THREE from 'three';
import { TextGrid } from '../ui/textgrid';
import { ASCII_FRAG, GRID_FRAG } from './ascii';
import { DrawList } from './drawlist';
import { G } from './globals';
import { makeTarget, ScreenPass, type Uniforms } from './gl';
import { Glyphs } from './glyphs';
import { EDGE_FRAG, LIGHT_FRAG, OCCLUSION_BLUR_FRAG, OCCLUSION_FRAG, RESOLVE_FRAG, SHAFT_FRAG } from './lighting';
import { BLUR_FRAG, BRIGHT_FRAG, FINAL_FRAG } from './post';
import { Shadows } from './shadows';

const { HalfFloatType, UnsignedByteType, LinearFilter } = THREE;

export interface GridSize {
  cols: number;
  rows: number;
}
export const GRID_NORMAL: GridSize = { cols: 320, rows: 120 };
export const GRID_LARGE: GridSize = { cols: 240, rows: 90 };

const u = <T>(value: T): THREE.IUniform<T> => ({ value });

export class Pipeline {
  readonly glyphs: Glyphs;
  readonly shadows: Shadows;
  readonly text: TextGrid;
  /** Look settings, adjusted per place. */
  readonly look = {
    contrast: u(1.6),
    exposure: u(1.15),
    hold: u(0.1),
    ink: u(2.0),
    paper: u(0.34),
    wet: u(0),
    shafts: u(0),
    bloom: u(1),
    saturation: u(1.12),
    shadowTint: u(new THREE.Vector3(0.94, 0.98, 1.08)),
    lightTint: u(new THREE.Vector3(1.03, 1.0, 0.95)),
  };
  private readonly t;
  private readonly p;
  private ascii: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private screen: THREE.WebGLRenderTarget;
  private bloom: THREE.WebGLRenderTarget[] = [];
  private flip = 0;
  private fresh = true;
  width = 0;
  height = 0;

  constructor(readonly renderer: THREE.WebGLRenderer, readonly grid: GridSize = GRID_NORMAL) {
    this.glyphs = new Glyphs(renderer);
    this.shadows = new Shadows();
    this.text = new TextGrid(grid.cols, grid.rows);
    const sw = grid.cols * 2;
    const sh = grid.rows * 3;
    const t = {
      g: makeTarget(sw * 2, sh * 2, { count: 3, types: [UnsignedByteType, HalfFloatType, UnsignedByteType], depth: true }),
      occ: makeTarget(sw, sh, { filter: LinearFilter }),
      occBlur: makeTarget(sw, sh, { filter: LinearFilter }),
      lit: makeTarget(sw * 2, sh * 2, { types: [HalfFloatType], filter: LinearFilter }),
      shafts: makeTarget(sw / 2, sh / 2, { types: [HalfFloatType], filter: LinearFilter }),
      sample: makeTarget(sw, sh, { count: 2, types: [HalfFloatType, UnsignedByteType] }),
      edge: makeTarget(sw, sh),
    };
    this.t = t;
    const cells = (): THREE.WebGLRenderTarget =>
      makeTarget(grid.cols, grid.rows, { count: 4, types: [HalfFloatType, HalfFloatType, UnsignedByteType, UnsignedByteType] });
    this.ascii = [cells(), cells()];
    this.screen = makeTarget(16, 9, { types: [HalfFloatType], filter: LinearFilter, depth: true });

    const depth = u(t.g.depthTexture);
    const [g0, g1, g2] = t.g.textures.map((x) => u(x));
    const pass = (frag: string, uniforms: Uniforms, options = {}): ScreenPass => new ScreenPass(frag, { ...G, ...uniforms }, options);
    const L = this.look;
    this.p = {
      occ: pass(OCCLUSION_FRAG, { uDepth: depth, uG1: g1! }),
      occBlur: pass(OCCLUSION_BLUR_FRAG, { uSource: u(t.occ.texture), uDepth: depth }),
      light: pass(LIGHT_FRAG, { uDepth: depth, uG0: g0!, uG1: g1!, uG2: g2!, uOcclusion: u(t.occBlur.texture), uWet: L.wet }),
      shafts: pass(SHAFT_FRAG, { uDepth: depth, uShaftPower: L.shafts }),
      resolve: pass(RESOLVE_FRAG, {
        uDepth: depth, uG0: g0!, uG1: g1!, uG2: g2!, uLit: u(t.lit.texture), uShafts: u(t.shafts.texture),
      }),
      edge: pass(EDGE_FRAG, { uColor: u(t.sample.textures[0]), uInfo: u(t.sample.textures[1]), uG1: g1! }),
      ascii: pass(ASCII_FRAG, {
        uColor: u(t.sample.textures[0]), uInfo: u(t.sample.textures[1]), uEdge: u(t.edge.texture),
        uLookup: u(this.glyphs.lookup.texture), uHoldA: u<THREE.Texture | null>(null), uHoldB: u<THREE.Texture | null>(null),
        uContrast: L.contrast, uExposure: L.exposure, uHold: u(0), uInkGain: L.ink, uPaperGain: L.paper,
      }),
      grid: pass(
        GRID_FRAG,
        {
          uInk: u<THREE.Texture | null>(null), uPaper: u<THREE.Texture | null>(null), uAtlas: u<THREE.Texture>(this.glyphs.atlas),
          uDepth: depth, uG1: g1!, uGrid: u(new THREE.Vector2(grid.cols, grid.rows)),
        },
        { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth },
      ),
      bright: pass(BRIGHT_FRAG, { uScreen: u<THREE.Texture | null>(null) }),
      blur: pass(BLUR_FRAG, { uSource: u<THREE.Texture | null>(null), uStep: u(new THREE.Vector2()) }),
      final: new ScreenPass(FINAL_FRAG, {
        uScreen: u<THREE.Texture | null>(null), uBloomA: u<THREE.Texture | null>(null), uBloomB: u<THREE.Texture | null>(null),
        uText: u(this.text.texture), uAtlas: u<THREE.Texture>(this.glyphs.atlas), uBig: u(this.glyphs.big), uGrid: u(new THREE.Vector2(grid.cols, grid.rows)),
        uShadowTint: L.shadowTint, uLightTint: L.lightTint, uSaturation: L.saturation, uBloom: L.bloom, uSeed: u(0),
        uTextColors: u(this.text.palette),
      }),
    };
  }

  /** Lit colour and ids, read by surface letters to stay in step with the lighting. */
  get litTexture(): THREE.Texture {
    return this.t.lit.texture;
  }
  get idTexture(): THREE.Texture {
    return this.t.g.textures[1]!;
  }
  get cells(): THREE.WebGLRenderTarget {
    return this.ascii[this.flip]!;
  }

  /** Fits a 16:9 picture into the window at full device resolution. */
  resize(windowW: number, windowH: number, ratio: number): void {
    const cssW = Math.floor(Math.min(windowW, (windowH * 16) / 9));
    const cssH = Math.floor((cssW * 9) / 16);
    const cap = Math.min(ratio, 2880 / cssW);
    const w = Math.max(320, Math.round(cssW * cap));
    const h = Math.round((w * 9) / 16);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    const style = this.renderer.domElement.style;
    style.width = `${cssW}px`;
    style.height = `${cssH}px`;
    this.screen.dispose();
    this.screen = makeTarget(w, h, { types: [HalfFloatType], filter: LinearFilter, depth: true });
    this.bloom.forEach((b) => b.dispose());
    const half = (d: number): THREE.WebGLRenderTarget => makeTarget(Math.ceil(w / d), Math.ceil(h / d), { types: [HalfFloatType], filter: LinearFilter });
    this.bloom = [half(4), half(4), half(12), half(12)];
    this.glyphs.resize(w / this.grid.cols, h / this.grid.rows);
    this.p.grid.uniforms.uAtlas!.value = this.p.final.uniforms.uAtlas!.value = this.glyphs.atlas;
    G.uScreen.value.set(w, h);
    G.uGeoScale.value = h / this.t.g.height;
  }

  /** Forget held characters, for cuts and new scenes. */
  reset(): void {
    this.fresh = true;
  }

  render(list: DrawList, camera: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const r = this.renderer;
    const { t, p } = this;
    r.info.reset();
    camera.updateMatrixWorld();
    list.scene.updateMatrixWorld();
    G.uCamPos.value.copy(camera.position);
    const e = camera.matrixWorld.elements;
    G.uCamRight.value.set(e[0]!, e[1]!, e[2]!);
    G.uCamUp.value.set(e[4]!, e[5]!, e[6]!);
    G.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    G.uInvViewProj.value.copy(G.uViewProj.value).invert();
    G.uNearFar.value.set(camera.near, camera.far);
    G.uPixelsPerMetre.value = (this.height * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));

    this.shadows.render(r, list, camera, focus, this.fresh);

    r.setRenderTarget(t.g);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    list.prepare('geometry');
    r.render(list.scene, camera);

    p.occ.render(r, t.occ);
    p.occBlur.render(r, t.occBlur);
    p.light.render(r, t.lit);
    if (this.look.shafts.value > 0) p.shafts.render(r, t.shafts);
    else {
      r.setRenderTarget(t.shafts);
      r.clear(true, false, false);
    }
    p.resolve.render(r, t.sample);
    p.edge.render(r, t.edge);

    const before = this.ascii[this.flip]!;
    this.flip ^= 1;
    const now = this.ascii[this.flip]!;
    p.ascii.uniforms.uHoldA!.value = before.textures[2];
    p.ascii.uniforms.uHoldB!.value = before.textures[3];
    p.ascii.uniforms.uHold!.value = this.fresh ? 0 : this.look.hold.value;
    p.ascii.render(r, now);
    this.fresh = false;

    p.grid.uniforms.uInk!.value = now.textures[0];
    p.grid.uniforms.uPaper!.value = now.textures[1];
    p.grid.render(r, this.screen);
    list.prepare('letters');
    r.render(list.scene, camera);

    const [a, b, c, d] = this.bloom as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
    p.bright.uniforms.uScreen!.value = this.screen.texture;
    p.bright.render(r, a);
    this.blur(a.texture, b, 1 / a.width, 0);
    this.blur(b.texture, a, 0, 1 / a.height);
    this.blur(a.texture, c, 2 / a.width, 0);
    this.blur(c.texture, d, 0, 1 / c.height);
    this.blur(d.texture, c, 1.5 / c.width, 0);
    p.final.uniforms.uScreen!.value = this.screen.texture;
    p.final.uniforms.uBloomA!.value = a.texture;
    p.final.uniforms.uBloomB!.value = c.texture;
    p.final.uniforms.uSeed!.value = Math.floor(G.uTime.value * 12) % 64;
    p.final.render(r, null);
  }

  private blur(source: THREE.Texture, target: THREE.WebGLRenderTarget, x: number, y: number): void {
    this.p.blur.uniforms.uSource!.value = source;
    (this.p.blur.uniforms.uStep!.value as THREE.Vector2).set(x, y);
    this.p.blur.render(this.renderer, target);
  }
}
