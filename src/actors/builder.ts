import * as THREE from 'three';
import type { MatId } from '../materials/table';

export interface Skin {
  bones: [number, number?, number?, number?];
  weights?: [number, number?, number?, number?];
}

export interface Paint {
  /** sRGB hex colour. */
  color: number;
  mat: MatId;
  gloss?: number;
  through?: number;
  variant?: number;
}

export interface Ring {
  c: THREE.Vector3;
  /** Half width and half depth. */
  rx: number;
  rz: number;
  /** Direction of the tube here. Defaults to the direction toward the next ring. */
  dir?: THREE.Vector3;
  /** 2 is an ellipse, higher is boxier. */
  square?: number;
  skin?: Skin;
  paint?: Paint;
}

export interface TubeOptions {
  /** Faces inward, for the inside of a hat or a bowl. */
  inside?: boolean;
  sides?: number;
  capStart?: boolean;
  capEnd?: boolean;
  /** Reference for the x axis of every ring. */
  side?: THREE.Vector3;
  /** Part of the circle to cover, in turns. */
  arc?: [number, number];
  /** Radius multiplier by angle (0 to 1) and position along the tube (0 to 1). */
  shape?: (turn: number, along: number) => number;
  sway?: (along: number) => number;
  /** Brightness of the colour by angle and position, 1 as painted: the dark in a fold or between two muscles. */
  tint?: (turn: number, along: number) => number;
}

const tmpColor = new THREE.Color();

/** Collects shaped parts into one mesh. uv is measured in metres so letters keep an even size. */
export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uvs: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private bones: number[] = [];
  private weights: number[] = [];
  private index: number[] = [];
  private skin: Skin = { bones: [0] };
  private matrix = new THREE.Matrix4();
  private normalMatrix = new THREE.Matrix3();

  get triangles(): number {
    return this.index.length / 3;
  }

  bind(...bones: Skin['bones']): this {
    this.skin = { bones };
    return this;
  }

  /** Applied to every vertex added afterwards. */
  place(m: THREE.Matrix4 | null): this {
    if (m) this.matrix.copy(m);
    else this.matrix.identity();
    this.normalMatrix.getNormalMatrix(this.matrix);
    return this;
  }

  /** What `place` was given last. */
  get placed(): THREE.Matrix4 {
    return this.matrix.clone();
  }

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, paint: Paint, skin: Skin = this.skin, sway = 0, tint = 1): number {
    const q = p.clone().applyMatrix4(this.matrix);
    const m = n.clone().applyMatrix3(this.normalMatrix).normalize();
    this.pos.push(q.x, q.y, q.z);
    this.nor.push(m.x, m.y, m.z);
    this.uvs.push(u, v);
    tmpColor.setHex(paint.color, THREE.SRGBColorSpace);
    this.col.push(tmpColor.r * tint, tmpColor.g * tint, tmpColor.b * tint, sway);
    this.surf.push(paint.mat, paint.gloss ?? 0, paint.through ?? 0, paint.variant ?? 0);
    const w = skin.weights ?? [1];
    for (let i = 0; i < 4; i++) {
      this.bones.push(skin.bones[i] ?? 0);
      this.weights.push(w[i] ?? 0);
    }
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  /** A lofted tube through rings. */
  tube(rings: Ring[], paint: Paint, o: TubeOptions = {}): this {
    const sides = o.sides ?? 12;
    const [t0, t1] = o.arc ?? [0, 1];
    const side = o.side ?? new THREE.Vector3(1, 0, 0);
    const pts: THREE.Vector3[][] = [];
    const n = rings.length;
    for (let i = 0; i < n; i++) {
      const r = rings[i]!;
      const dir = r.dir?.clone() ?? rings[Math.min(i + 1, n - 1)]!.c.clone().sub(rings[Math.max(i - 1, 0)]!.c);
      dir.normalize();
      const z = side.clone().cross(dir).normalize();
      const x = dir.clone().cross(z).normalize();
      const row: THREE.Vector3[] = [];
      for (let k = 0; k <= sides; k++) {
        const turn = t0 + ((t1 - t0) * k) / sides;
        const a = turn * Math.PI * 2;
        let cx = Math.cos(a);
        let sz = Math.sin(a);
        const e = 2 / (r.square ?? 2);
        cx = Math.sign(cx) * Math.abs(cx) ** e;
        sz = Math.sign(sz) * Math.abs(sz) ** e;
        const s = o.shape ? o.shape(turn, n > 1 ? i / (n - 1) : 0) : 1;
        row.push(r.c.clone().addScaledVector(x, cx * r.rx * s).addScaledVector(z, sz * r.rz * s));
      }
      pts.push(row);
    }
    // Which way is outward decides winding once for the whole tube.
    const along = rings[n - 1]!.c.clone().sub(rings[0]!.c);
    const flip = (new THREE.Vector3()
      .crossVectors(pts[0]![1]!.clone().sub(pts[0]![0]!), along.lengthSq() > 1e-9 ? along : new THREE.Vector3(0, 1, 0))
      .dot(pts[0]![0]!.clone().sub(rings[0]!.c)) < 0) !== !!o.inside;
    const ids: number[][] = [];
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) v += rings[i]!.c.distanceTo(rings[i - 1]!.c) + Math.abs(rings[i]!.rx - rings[i - 1]!.rx) * 0.5;
      const girth = (rings[i]!.rx + rings[i]!.rz) * Math.PI * (t1 - t0);
      const widest = Math.max(...rings.map((r) => (r.rx + r.rz) * Math.PI * (t1 - t0)));
      const row: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const p = pts[i]![k]!;
        const prev = k > 0 ? pts[i]![k - 1]! : t1 - t0 === 1 ? pts[i]![sides - 1]! : p;
        const next = k < sides ? pts[i]![k + 1]! : t1 - t0 === 1 ? pts[i]![1]! : p;
        const down = pts[Math.max(i - 1, 0)]![k]!;
        const up = pts[Math.min(i + 1, n - 1)]![k]!;
        const nrm = next.clone().sub(prev).cross(up.clone().sub(down));
        if (flip) nrm.negate();
        if (nrm.lengthSq() < 1e-14) nrm.copy(p).sub(rings[i]!.c);
        nrm.normalize();
        // Keep whole letters per ring where the girth changes little, taper them where it changes a lot.
        const width = girth > widest * 0.7 ? widest : girth;
        const turn = k / sides - 0.5;
        row.push(this.vertex(p, nrm, (flip ? -turn : turn) * width, v, rings[i]!.paint ?? paint, rings[i]!.skin ?? this.skin, o.sway?.(i / Math.max(1, n - 1)) ?? 0, o.tint?.(t0 + ((t1 - t0) * k) / sides, i / Math.max(1, n - 1)) ?? 1));
      }
      ids.push(row);
    }
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const a = ids[i]![k]!;
        const b = ids[i]![k + 1]!;
        const c = ids[i + 1]![k + 1]!;
        const d = ids[i + 1]![k]!;
        if (flip) this.quad(a, d, c, b);
        else this.quad(a, b, c, d);
      }
    }
    const cap = (i: number, start: boolean): void => {
      const r = rings[i]!;
      const nrm = (r.dir?.clone() ?? rings[Math.min(i + 1, n - 1)]!.c.clone().sub(rings[Math.max(i - 1, 0)]!.c)).normalize();
      if (start) nrm.negate();
      const mid = this.vertex(r.c, nrm, 0, 0, r.paint ?? paint, r.skin ?? this.skin, o.sway?.(i / Math.max(1, n - 1)) ?? 0);
      const rim = pts[i]!.map((p, k) => {
        const a = (k / sides) * Math.PI * 2;
        return this.vertex(p, nrm, Math.cos(a) * r.rx, Math.sin(a) * r.rz, r.paint ?? paint, r.skin ?? this.skin, o.sway?.(i / Math.max(1, n - 1)) ?? 0);
      });
      for (let k = 0; k < sides; k++) {
        if (start !== flip) this.tri(mid, rim[k + 1]!, rim[k]!);
        else this.tri(mid, rim[k]!, rim[k + 1]!);
      }
    };
    if (o.capStart) cap(0, true);
    if (o.capEnd) cap(n - 1, false);
    return this;
  }

  /** Box centred on c with half sizes h, optionally rotated and tapered at the top. */
  box(c: THREE.Vector3, h: THREE.Vector3, paint: Paint, rot?: THREE.Quaternion, taper = 1): this {
    const q = rot ?? new THREE.Quaternion();
    const face = (n: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): void => {
      const w = Math.abs(a.dot(h));
      const t = Math.abs(b.dot(h));
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, u]) => {
        const p = new THREE.Vector3()
          .addScaledVector(n, Math.abs(n.dot(h)))
          .addScaledVector(a, w * s!)
          .addScaledVector(b, t * u!);
        if (p.y > 0) {
          p.x *= taper;
          p.z *= taper;
        }
        return this.vertex(p.applyQuaternion(q).add(c), n.clone().applyQuaternion(q), w * s!, t * u!, paint);
      });
      this.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
    };
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    const Z = new THREE.Vector3(0, 0, 1);
    face(X, Z.clone().negate(), Y);
    face(X.clone().negate(), Z, Y);
    face(Z, X, Y);
    face(Z.clone().negate(), X.clone().negate(), Y);
    face(Y, X, Z.clone().negate());
    face(Y.clone().negate(), X, Z);
    return this;
  }

  /** A curved sheet: point(u, v) for u and v from 0 to 1, width and height in metres. */
  sheet(nu: number, nv: number, w: number, h: number, point: (u: number, v: number) => THREE.Vector3, paint: Paint, skin?: (u: number, v: number) => Skin, sway?: (u: number, v: number) => number, tint?: (u: number, v: number) => number): this {
    const ids: number[][] = [];
    const e = 1e-3;
    for (let j = 0; j <= nv; j++) {
      const row: number[] = [];
      for (let i = 0; i <= nu; i++) {
        const a = i / nu;
        const b = j / nv;
        const du = point(Math.min(1, a + e), b).sub(point(Math.max(0, a - e), b));
        const dv = point(a, Math.min(1, b + e)).sub(point(a, Math.max(0, b - e)));
        const n = du.cross(dv).normalize();
        row.push(this.vertex(point(a, b), n, (a - 0.5) * w, b * h, paint, skin?.(a, b) ?? this.skin, sway?.(a, b) ?? 0, tint?.(a, b) ?? 1));
      }
      ids.push(row);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.quad(ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!);
    return this;
  }

  /** Lumpy ellipsoid for heads, rocks and leaf masses. */
  blob(c: THREE.Vector3, r: THREE.Vector3, paint: Paint, detail = 10, lump?: (n: THREE.Vector3) => number, facet = false, sway = 0, tint?: (n: THREE.Vector3) => number): this {
    const rows = detail;
    const cols = Math.round(detail * 1.6);
    const at = (i: number, j: number): THREE.Vector3 => {
      const th = (j / rows) * Math.PI;
      const ph = ((i % cols) / cols) * Math.PI * 2;
      const n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), -Math.cos(th), Math.sin(th) * Math.sin(ph));
      return n.clone().multiply(r).multiplyScalar(lump ? lump(n) : 1).add(c);
    };
    const girth = (r.x + r.z) * Math.PI;
    const tall = r.y * Math.PI;
    const emit = (ps: [number, number][], n?: THREE.Vector3): number[] =>
      ps.map(([i, j]) => {
        const p = at(i, j);
        const nn = n ?? at(i, j + 0.05 > rows ? rows : j + 0.05).sub(at(i, Math.max(0, j - 0.05))).cross(at(i + 0.05, j).sub(at(i - 0.05 + cols, j)));
        if (!n && (nn.lengthSq() < 1e-12 || j === 0 || j === rows)) nn.copy(p).sub(c);
        return this.vertex(p, nn.normalize(), -(i / cols) * girth, (j / rows) * tall, paint, this.skin, sway, tint?.(p.clone().sub(c).divide(r).normalize()) ?? 1);
      });
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let n: THREE.Vector3 | undefined;
        if (facet) {
          n = at(i, j + 1).sub(at(i + 1, j)).cross(at(i + 1, j + 1).sub(at(i, j)));
          const out = at(i, j).add(at(i + 1, j + 1)).multiplyScalar(0.5).sub(c);
          if (n.dot(out) < 0) n.negate();
          if (n.lengthSq() < 1e-14) n.copy(out);
        }
        const [a, b, d, e] = emit([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], n) as [number, number, number, number];
        this.quad(a, e, d, b);
      }
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 4));
    g.setAttribute('aBones', new THREE.Float32BufferAttribute(this.bones, 4));
    g.setAttribute('aWeights', new THREE.Float32BufferAttribute(this.weights, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}
