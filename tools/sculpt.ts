/** Pemahat SDF: primitif bertulang → mesh halus (surface nets) dengan warna, AO, dan bobot rig. */
export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (h: string): V3 => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as V3;
};

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(p: V3): number {
  const i = p.map(Math.floor) as V3, f = p.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); }) as V3;
  let r = 0;
  for (let c = 0; c < 8; c++) {
    const o = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
    r += hash(i[0] + o[0], i[1] + o[1], i[2] + o[2]) * (o[0] ? f[0] : 1 - f[0]) * (o[1] ? f[1] : 1 - f[1]) * (o[2] ? f[2] : 1 - f[2]);
  }
  return r * 2 - 1;
}

export type Paint = V3 | ((p: V3) => V3);
export interface Prim { d: (p: V3) => number; bone: string; paint: Paint; k: number; c: V3; r: number }

/** Kerucut bulat dari a ke b. */
export function cone(bone: string, a: V3, b: V3, r1: number, r2: number, paint: Paint, k = 0.03): Prim {
  const ab = sub(b, a), l2 = dot(ab, ab);
  return {
    bone, paint, k, c: mix(a, b, 0.5), r: Math.sqrt(l2) / 2 + Math.max(r1, r2),
    d: (p) => { const t = clamp(dot(sub(p, a), ab) / l2); return len(sub(p, add(a, mul(ab, t)))) - (r1 + (r2 - r1) * t); },
  };
}
/** Elipsoid, opsional diputar (Euler derajat, urutan X lalu Y lalu Z). */
export function blob(bone: string, c: V3, r: V3, paint: Paint, k = 0.03, rot?: V3): Prim {
  const inv = rot ? invRot(rot) : null;
  return {
    bone, paint, k, c, r: Math.max(...r),
    d: (p) => {
      let q = sub(p, c);
      if (inv) q = inv(q);
      const k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
      const k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2);
      return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    },
  };
}
function invRot(deg: V3) {
  const [x, y, z] = deg.map((d) => (-d * Math.PI) / 180);
  return (p: V3): V3 => {
    let [a, b, c] = p;
    [a, b] = [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z)];
    [a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)];
    [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
    return [a, b, c];
  };
}
export const mirror = (list: Prim[]): Prim[] => list.flatMap((p) => {
  const f = (q: V3): V3 => [-q[0], q[1], q[2]];
  const paint = p.paint;
  return [p, { ...p, bone: p.bone.replace(/L$/, 'R'), c: f(p.c), d: (q: V3) => p.d(f(q)), paint: typeof paint === 'function' ? (q: V3) => paint(f(q)) : paint }];
});

const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const union = (prims: Prim[]) => (p: V3) => {
  let d = 1e9;
  for (const q of prims) {
    // Primitif yang jauh tidak bisa memengaruhi hasil.
    if (Math.hypot(p[0] - q.c[0], p[1] - q.c[1], p[2] - q.c[2]) - q.r - q.k > Math.max(d, 0) + 0.12) continue;
    d = smin(d, q.d(p), q.k);
  }
  return d;
};

export interface MeshData {
  pos: number[]; nor: number[]; col: number[]; idx: number[]; joints?: number[]; weights?: number[]; uv?: number[];
}

/** Surface nets jarang: blok yang jauh dari permukaan dilewati. */
export function polygonize(f: (p: V3) => number, min: V3, max: V3, cell: number): { pos: V3[]; idx: number[] } {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / cell) + 2);
  const [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz).fill(1);
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const P = (x: number, y: number, z: number): V3 => [min[0] + x * cell, min[1] + y * cell, min[2] + z * cell];
  const B = 8, rad = (B / 2 + 1) * cell * 1.74;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = f(P(bx + B / 2, by + B / 2, bz + B / 2));
    const far = Math.abs(c) > rad * 1.6 + 0.03;
    for (let z = bz; z < Math.min(bz + B, nz); z++) for (let y = by; y < Math.min(by + B, ny); y++) for (let x = bx; x < Math.min(bx + B, nx); x++)
      val[at(x, y, z)] = far ? c : f(P(x, y, z));
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: V3[] = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v: number[] = [];
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = val[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (b === a || (v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); m++;
    }
    vert[at(x, y, z)] = pos.length;
    pos.push([min[0] + (x + sx / m) * cell, min[1] + (y + sy / m) * cell, min[2] + (z + sz / m) * cell]);
  }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = val[at(x, y, z)] < 0;
    if (s !== val[at(x + 1, y, z)] < 0) quad(vert[at(x, y - 1, z - 1)], vert[at(x, y, z - 1)], vert[at(x, y, z)], vert[at(x, y - 1, z)], !s);
    if (s !== val[at(x, y + 1, z)] < 0) quad(vert[at(x - 1, y, z - 1)], vert[at(x - 1, y, z)], vert[at(x, y, z)], vert[at(x, y, z - 1)], !s);
    if (s !== val[at(x, y, z + 1)] < 0) quad(vert[at(x - 1, y - 1, z)], vert[at(x, y - 1, z)], vert[at(x, y, z)], vert[at(x - 1, y, z)], !s);
  }
  return { pos, idx };
}

export interface SculptOpts {
  cell: number;
  /** Medan jarak akhir; bawaan = gabungan halus semua primitif. */
  field?: (p: V3) => number;
  /** Medan untuk ambient occlusion (biasanya seluruh badan). */
  ao?: (p: V3) => number;
  bones?: string[];
  parents?: Record<string, string | null>;
  detail?: number;
}
export function sculpt(prims: Prim[], o: SculptOpts): MeshData {
  const f0 = o.field ?? union(prims);
  const f = o.detail ? (p: V3) => { const d = f0(p); return Math.abs(d) > 0.03 ? d : d + o.detail! * noise([p[0] * 90, p[1] * 38, p[2] * 90]); } : f0;
  const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (const q of prims) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q.c[k] - q.r); hi[k] = Math.max(hi[k], q.c[k] + q.r); }
  const pad = o.cell * 3 + 0.02;
  const { pos, idx } = polygonize(f, lo.map((v) => v - pad) as V3, hi.map((v) => v + pad) as V3, o.cell);
  const out: MeshData = { pos: [], nor: [], col: [], idx, ...(o.bones ? { joints: [], weights: [] } : {}) };
  const e = o.cell * 0.8, ao = o.ao ?? f0;
  for (const p of pos) {
    const n = norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
    const ds = prims.map((q) => q.d(p));
    const best = Math.min(...ds);
    let c: V3 = [0, 0, 0], w = 0;
    ds.forEach((d, i) => {
      if (d - best > 0.05) return;
      const k = Math.exp(-(d - best) / 0.006), pt = prims[i].paint;
      c = add(c, mul(typeof pt === 'function' ? pt(p) : pt, k)); w += k;
    });
    let occ = 0;
    for (let i = 1; i <= 4; i++) { const h = 0.022 * i; occ += Math.max(0, h - ao(add(p, mul(n, h)))) / h / i; }
    c = mul(c, (1 / w) * (1 - 0.55 * clamp(occ / 1.5)));
    out.pos.push(...p); out.nor.push(...n); out.col.push(...c);
    if (o.bones) {
      const near = new Map<string, number>();
      prims.forEach((q, i) => near.set(q.bone, Math.min(near.get(q.bone) ?? 1e9, ds[i])));
      const [main, dm] = [...near].reduce((a, b) => (b[1] < a[1] ? b : a));
      const ok = (b: string) => b === main || o.parents![b] === main || o.parents![main] === b;
      const ws = [...near].filter(([b]) => ok(b)).map(([b, d]) => [o.bones!.indexOf(b), Math.exp(-(d - dm) / 0.02)] as const)
        .sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = ws.reduce((a, b) => a + b[1], 0);
      let left = 255;
      for (let i = 3; i >= 0; i--) { // bobot 8-bit harus berjumlah tepat 255
        const x = ws[i] ? (i === 0 ? left : Math.round((ws[i][1] / sum) * 255)) : 0;
        left -= x;
        tmpJ[i] = x > 0 ? ws[i][0] : 0; tmpW[i] = x;
      }
      out.joints!.push(...tmpJ); out.weights!.push(...tmpW);
    }
  }
  return out;
}
const tmpJ = [0, 0, 0, 0], tmpW = [0, 0, 0, 0];

export function merge(list: MeshData[]): MeshData {
  const o: MeshData = { pos: [], nor: [], col: [], idx: [], ...(list[0].joints ? { joints: [], weights: [] } : {}) };
  for (const m of list) {
    const b = o.pos.length / 3;
    for (const v of m.pos) o.pos.push(v);
    for (const v of m.nor) o.nor.push(v);
    for (const v of m.col) o.col.push(v);
    for (const v of m.idx) o.idx.push(v + b);
    if (m.joints) { for (const v of m.joints) o.joints!.push(v); for (const v of m.weights!) o.weights!.push(v); }
  }
  return o;
}
