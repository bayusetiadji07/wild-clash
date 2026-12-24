/** Perkakas bersama untuk membangun arena: muka datar, balok, dan penanda gameplay. */
import { add, cross, mul, norm, smooth, sub, type MeshData, type V3 } from './sculpt.ts';

export interface ArenaNode { name: string; mesh: MeshData; material: 'stone' | 'wet' | 'leaf' | 'bark' | 'sky' | 'glow' | 'lava' | 'lavafall' | 'snow' | 'ice' | 'collider'
  /** Khusus dunia jelajah. */
  | 'terrain' | 'foliage' | 'water'; at?: V3 }
/** shade = pengali kecerahan: bangunan di latar dibuat teduh supaya petarung menonjol. tint = pewarnaan batu tiap arena. */
export const kit = { seed: 11, shade: 1, tint: (_p: V3, _up: number, base: V3): V3 => base, base: (): V3 => [0.5, 0.5, 0.5] };
export const R = () => ((kit.seed = (kit.seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
export const rr = (a: number, b: number) => a + (b - a) * R();
export const empty = (): MeshData => ({ pos: [], nor: [], col: [], idx: [] });

export function face(m: MeshData, pts: V3[], cols: V3[], uv?: [number, number][]) {
  const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), b = m.pos.length / 3;
  pts.forEach((p, i) => { m.pos.push(...p); m.nor.push(...n); m.col.push(...cols[i]); });
  uv?.forEach((u) => (m.uv ??= []).push(...u));
  for (let i = 1; i < pts.length - 1; i++) m.idx.push(b, b + i, b + i + 1);
}
/** Balok batu dengan tepi miring dan sedikit acak. */
export function block(m: MeshData, c: V3, h: V3, bev = 0.03, base: V3 = kit.base(), yaw = 0) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const W = (x: number, y: number, z: number): V3 => [c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs];
  const j = () => rr(-0.006, 0.006);
  const v = (sx: number, sy: number, sz: number, ax: number): V3 => {
    const q: V3 = [sx * h[0] + j(), sy * h[1] + j(), sz * h[2] + j()];
    for (let k = 0; k < 3; k++) if (k !== ax) q[k] -= [sx, sy, sz][k] * bev;
    return q;
  };
  const put = (pts: V3[], up: number) => {
    const w = pts.map((p) => W(...p));
    const n = cross(sub(w[1], w[0]), sub(w[2], w[0])), out = sub(mul(w.reduce((a, b) => add(a, b)), 1 / w.length), c);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) w.reverse();
    face(m, w, w.map((p) => mul(kit.tint(p, up, base), kit.shade * (0.66 + 0.34 * smooth(c[1] - h[1], c[1] + h[1], p[1])))));
  };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const u = (a + 1) % 3, w = (a + 2) % 3;
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const k = [0, 0, 0]; k[a] = s; k[u] = p; k[w] = q; return v(k[0], k[1], k[2], a); });
    put(ring, a === 1 ? s : 0);
  }
  for (let a = 0; a < 3; a++) for (const p of [-1, 1]) for (const q of [-1, 1]) { // tepi
    const u = (a + 1) % 3, w = (a + 2) % 3;
    const P = (t: number, ax: number) => { const k = [0, 0, 0]; k[a] = t; k[u] = p; k[w] = q; return v(k[0], k[1], k[2], ax); };
    const pts = [P(-1, u), P(1, u), P(1, w), P(-1, w)];
    put(pts, 0.3);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) put([v(x, y, z, 0), v(x, y, z, 1), v(x, y, z, 2)], 0.2); // sudut
}
/** Batas gameplay: terpisah dari dekorasi, tidak dirender, sama di semua arena. */
export function markers(): ArenaNode[] {
  const col = (c: V3, h: V3) => { const m = empty(); block(m, c, h, 0.001); return m; };
  return [{ name: 'collider_floor', mesh: col([0, -0.1, 0], [6.2, 0.1, 1]), material: 'collider' },
    { name: 'boundary_L', mesh: col([-6.25, 1.5, 0], [0.05, 1.5, 1]), material: 'collider' }, { name: 'boundary_R', mesh: col([6.25, 1.5, 0], [0.05, 1.5, 1]), material: 'collider' }];
}
