/** Roh naga milik Pandu: badan berupa tabung bersirip yang mengikuti jejak kepalanya. Seluruh bentuknya dibuat dari kode. */
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

type P = [t: number, x: number, y: number, z: number];
/** Lintasan kepala dalam tick jurus: x searah hadap petarung. Melilit naik, menyapu depan, mundur, lalu menerjang. */
const PATH: P[] = [
  [18, -0.5, 0.1, -0.9], [23, 0.75, 0.35, -0.75], [28, 0.95, 0.65, 0.55], [32, -0.45, 0.95, 0.85], [36, -1.0, 1.35, -0.3], [40, 0.15, 1.75, -0.8], [44, 1.35, 1.35, 0.2], [48, 0.85, 2.15, 0.6],
  [53, -0.55, 2.45, 0.2], [58, -1.35, 1.95, -0.35], [62, -0.9, 1.35, -0.2], [66, 0.5, 1.05, 0.05], [70, 2.1, 1.2, 0.1], [74, 3.5, 1.0, 0], [80, 4.9, 1.5, -0.1], [90, 6.6, 2.7, -0.4],
];
export const DRAGON_SPAN = [18, 90] as const;
const LAG = 15, R = 34, S = 8; // panjang badan dalam tick, jumlah ruas, sisi tabung

/** Catmull-Rom pada jarak waktu tak seragam. */
function at(t: number, out: Vector3) {
  const c = Math.max(PATH[0][0], Math.min(PATH.at(-1)![0], t));
  let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] < c) i++;
  const a = PATH[Math.max(0, i - 1)], b = PATH[i], d = PATH[i + 1], e = PATH[Math.min(PATH.length - 1, i + 2)], w = d[0] - b[0], u = (c - b[0]) / w;
  const h = (k: 1 | 2 | 3) => {
    const m0 = ((d[k] - a[k]) / Math.max(1, d[0] - a[0])) * w, m1 = ((e[k] - b[k]) / Math.max(1, e[0] - b[0])) * w, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * d[k] + (u3 - u2) * m1;
  };
  return out.set(h(1), h(2), h(3));
}

export class SpiritDragon {
  private root: TransformNode; private body: Mesh; private head: TransformNode; private mats: StandardMaterial[] = [];
  private pos = new Float32Array((R + 1) * (S + 3) * 3);
  private nor = new Float32Array((R + 1) * (S + 3) * 3);
  private pts = Array.from({ length: R + 1 }, () => new Vector3());

  constructor(scene: Scene, hot: string, deep: string) {
    const mat = (name: string, color: string, both = false) => {
      const m = new StandardMaterial(`dragon-${name}`, scene);
      // Sebagian menyala sendiri, sebagian disinari: bentuknya terbaca tetapi tetap tampak sebagai roh.
      const k = Color3.FromHexString(color); m.specularColor = Color3.Black(); m.diffuseColor = k.scale(0.28); m.emissiveColor = k.scale(0.62); m.backFaceCulling = !both; m.fogEnabled = false; m.needDepthPrePass = true; // tembus pandang tanpa memperlihatkan bagian dalamnya
      this.mats.push(m); return m;
    };
    const scale = new DynamicTexture('dragon-scale', { width: 64, height: 512 }, scene, true), c = scale.getContext() as unknown as CanvasRenderingContext2D;
    c.fillStyle = deep; c.fillRect(0, 0, 64, 512);
    for (let y = 0; y <= 48; y++) for (let x = 0; x <= 4; x++) { // sisik bertumpuk
      const g = c.createRadialGradient((x + (y % 2) / 2) * 16, y * 11, 1, (x + (y % 2) / 2) * 16, y * 11, 10);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.45, hot); g.addColorStop(1, deep); c.fillStyle = g; c.beginPath(); c.arc((x + (y % 2) / 2) * 16, y * 11, 9.5, 0, 7); c.fill();
    }
    scale.update();
    const skin = mat('skin', '#ffffff', true); skin.emissiveColor = Color3.Black(); skin.emissiveTexture = scale; skin.diffuseTexture = scale; scale.level = 0.8;
    const gold = mat('gold', '#ffbe3c'), red = mat('red', deep, true), pale = mat('pale', '#fffbe6');

    const uv: number[] = [], idx: number[] = [], W = S + 3; // S+1 titik keliling, 2 titik sirip
    for (let i = 0; i <= R; i++) { for (let k = 0; k <= S; k++) uv.push(k / S, i / R); uv.push(0.5, i / R, 0.5, i / R); }
    for (let i = 0; i < R; i++) {
      for (let k = 0; k < S; k++) { const a = i * W + k; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      const f = i * W + S + 1; idx.push(f, f + W, f + 1); // satu gerigi sirip tiap ruas
    }
    this.body = new Mesh('dragon', scene);
    const d = new VertexData(); d.positions = this.pos; d.normals = this.nor; d.uvs = uv; d.indices = idx; d.applyToMesh(this.body, true);
    this.body.material = skin; this.body.isPickable = false; this.body.alwaysSelectAsActiveMesh = true;

    // Kepala menghadap +Z.
    this.head = new TransformNode('dragon-head', scene);
    this.root = new TransformNode('dragon-root', scene); this.body.parent = this.head.parent = this.root;
    const add = (parts: Mesh[], m: StandardMaterial) => { const x = Mesh.MergeMeshes(parts, true)!; x.parent = this.head; x.material = m; x.isPickable = false; };
    const ball = (p: [number, number, number], s: [number, number, number]) => { const m = CreateSphere('b', { diameter: 2, segments: 8 }, scene); m.position.set(...p); m.scaling.set(...s); return m; };
    const spike = (a: [number, number, number], b: [number, number, number], r: number, r2 = 0) => {
      const A = new Vector3(...a), B = new Vector3(...b), dir = B.subtract(A), m = CreateCylinder('s', { height: dir.length(), diameterBottom: r * 2, diameterTop: r2 * 2, tessellation: 7 }, scene);
      m.position = A.add(B).scale(0.5); m.rotationQuaternion = new Quaternion(); Quaternion.FromUnitVectorsToRef(Vector3.Up(), dir.normalize(), m.rotationQuaternion); return m;
    };
    add([ball([0, 0.03, 0], [0.19, 0.17, 0.22]), ball([0, 0.04, 0.27], [0.12, 0.085, 0.2]), ball([0, -0.115, 0.22], [0.09, 0.035, 0.19]), ...[-1, 1].flatMap((s) => [ball([s * 0.1, 0.16, 0.1], [0.07, 0.045, 0.1]), ball([s * 0.06, 0.1, 0.43], [0.04, 0.035, 0.04])])], gold);
    add([-1, 1].flatMap((s) => [spike([s * 0.14, 0.02, -0.08], [s * 0.42, 0.12, -0.42], 0.06), spike([s * 0.15, -0.06, -0.04], [s * 0.36, -0.12, -0.36], 0.05), spike([s * 0.1, 0.12, -0.14], [s * 0.24, 0.36, -0.46], 0.055), spike([s * 0.08, 0.05, 0.42], [s * 0.34, 0.12, 0.16], 0.012, 0.004)]).concat([ball([0, -0.05, 0.2], [0.07, 0.03, 0.16])]), red);
    add([-1, 1].flatMap((s) => [spike([s * 0.09, 0.17, 0.0], [s * 0.18, 0.42, -0.22], 0.035), ball([s * 0.125, 0.125, 0.165], [0.032, 0.032, 0.032]), spike([s * 0.07, -0.02, 0.38], [s * 0.07, -0.11, 0.39], 0.018), spike([s * 0.09, -0.02, 0.24], [s * 0.09, -0.08, 0.25], 0.014)]), pale);
    this.hide();
  }

  /** Susun shader sebelum jurus dipakai; tanpa ini naga terlambat muncul pada pemakaian pertama. */
  warm() { for (const m of [this.body, ...this.head.getChildMeshes()]) void m.material!.forceCompilationAsync(m); }
  hide() { this.body.setEnabled(false); this.head.setEnabled(false); }
  /** x, y = kaki petarung pada bidang kerja efek (Vfx.plane); t = tick jurus. */
  pose(x: number, y: number, facing: number, t: number, origin: Vector3, turn: number) {
    if (t < DRAGON_SPAN[0] || t > DRAGON_SPAN[1]) return this.hide();
    this.body.setEnabled(true); this.head.setEnabled(true);
    this.root.position.copyFrom(origin); this.root.rotation.y = turn;
    const alpha = Math.min(1, (t - DRAGON_SPAN[0]) / 7, (DRAGON_SPAN[1] - t) / 12) * 0.94;
    for (const m of this.mats) m.alpha = alpha;
    const W = S + 3, { pts, pos, nor } = this, T = new Vector3(), N = new Vector3(), B = new Vector3();
    for (let i = 0; i <= R; i++) {
      const p = at(t - (i / R) * LAG, pts[i]);
      p.x *= facing; p.y += Math.sin(i * 0.55 - t * 0.35) * 0.05; p.x += x; p.y += y;
    }
    for (let i = 0; i <= R; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(R, i + 1)], u = i / R;
      T.copyFrom(a).subtractInPlace(b); if (T.lengthSquared() < 1e-6) T.set(facing, 0, 0); T.normalize();
      Vector3.CrossToRef(T, Vector3.UpReadOnly, B); if (B.lengthSquared() < 1e-3) B.set(0, 0, 1); B.normalize(); Vector3.CrossToRef(B, T, N);
      const r = 0.135 * Math.min(1, 0.72 + u * 3) * (1 - u) ** 0.55 + 0.004, put = (k: number, n: number, q: number) => { const o = (i * W + k) * 3; pos[o] = p.x + N.x * n + B.x * q; pos[o + 1] = p.y + N.y * n + B.y * q; pos[o + 2] = p.z + N.z * n + B.z * q; const l = Math.hypot(n, q) || 1; nor[o] = (N.x * n + B.x * q) / l; nor[o + 1] = (N.y * n + B.y * q) / l; nor[o + 2] = (N.z * n + B.z * q) / l; };
      for (let k = 0; k <= S; k++) { const w = (k / S) * Math.PI * 2; put(k, -Math.cos(w) * r, Math.sin(w) * r); }
      put(S + 1, r * 0.8, 0); put(S + 2, r * 2.15 + 0.02, 0);
    }
    this.body.updateVerticesData('position', pos); this.body.updateVerticesData('normal', nor);
    T.copyFrom(pts[0]).subtractInPlace(pts[2]); if (T.lengthSquared() < 1e-6) T.set(facing, 0, 0); T.normalize();
    Vector3.CrossToRef(Vector3.UpReadOnly, T, B); if (B.lengthSquared() < 1e-3) B.set(1, 0, 0); B.normalize(); Vector3.CrossToRef(T, B, N);
    this.head.rotationQuaternion ??= new Quaternion();
    Quaternion.FromRotationMatrixToRef(Matrix.FromXYZAxesToRef(B, N, T, new Matrix()), this.head.rotationQuaternion);
    this.head.position.copyFrom(pts[0]);
  }
}
