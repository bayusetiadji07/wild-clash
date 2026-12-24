/** Robot penjelajah: mencari jalan di peta dan melawan bayangan. Dipakai tes, penyetel, dan uji browser. */
import { IN } from '@wild-clash/shared';
import { EDGE, gapOf, region, type Spot } from '../packages/client/src/world/maps.ts';
import type { World, WorldInput } from '../packages/client/src/world/sim.ts';

const CELL = 0.75, N = Math.ceil((EDGE * 2) / CELL) + 2, idx = (i: number, j: number) => j * N + i;
const at = (v: number) => Math.round((v + EDGE) / CELL), pos = (i: number) => i * CELL - EDGE;
const walls = new Map<number, Uint8Array>();
/** Petak yang bisa diinjak badan pemain; lava dianggap tembok. */
export function blocked(chapter: number, pad = 0.45): Uint8Array {
  let g = walls.get(chapter);
  if (g) return g;
  const r = region(chapter);
  g = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = { x: pos(i), z: pos(j) };
    if (Math.hypot(p.x, p.z) > EDGE - 0.3 || r.solids.some((s) => gapOf(s, p) < s.r + pad) || r.pools.some((s) => s.kind === 'lava' && gapOf(s, p) < s.r + 0.3)) g[idx(i, j)] = 1;
  }
  walls.set(chapter, g);
  return g;
}
/** Jarak langkah dari tiap petak ke tujuan. */
export function field(chapter: number, goal: Spot): Float32Array {
  const g = blocked(chapter), d = new Float32Array(N * N).fill(1e9), q: number[] = [];
  const gi = at(goal.x), gj = at(goal.z);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = idx(gi + i, gj + j); if (!g[k]) { d[k] = 0; q.push(k); } }
  for (let h = 0; h < q.length; h++) {
    const k = q[h], i = k % N, j = (k / N) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = idx(i + a, j + b); if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N && !g[n] && d[n] > d[k] + 1) { d[n] = d[k] + 1; q.push(n); } }
  }
  return d;
}
export const reach = (f: Float32Array, p: Spot) => f[idx(at(p.x), at(p.z))];

export class Bot {
  private goal: Spot | null = null;
  private f: Float32Array | null = null;
  private seed = 7;
  private tapAt = 0;
  /** @param skill 0 = memencet asal, 1 = menangkis hampir semua serangan */
  constructor(private skill = 0.5) {}
  private rnd() { return (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 2 ** 32; }
  input(w: World, goal: Spot): WorldInput {
    const h = w.hero;
    if (!this.goal || gapOf(this.goal, goal) > 0.1) { this.goal = goal; this.f = field(w.chapter, goal); }
    const foes = w.foes.filter((b) => b.hp > 0 && b.mood !== 'tenang' && gapOf(b, h) < 9).sort((a, b) => gapOf(a, h) - gapOf(b, h)), o = foes[0];
    if (o) {
      const d = gapOf(o, h), way = Math.atan2(o.x - h.x, o.z - h.z), risky = foes.some((b) => gapOf(b, h) < 2.4 && (b.mood === 'siap' && b.wait < 7 || b.status === 'attack' && b.t < 16));
      if (risky && ((w.tick >> 5) * 0.618) % 1 < this.skill) return { x: 0, z: 0, bits: IN.BLOCK };
      let bits = 0;
      if (d < 2.3 && --this.tapAt <= 0) { this.tapAt = 7 + Math.floor(this.rnd() * (22 - this.skill * 12)); const k = this.rnd(); bits = h.meter >= 100 ? IN.ULT : h.meter >= 25 && k < 0.12 ? IN.SPECIAL : k < 0.78 ? IN.LIGHT : IN.HEAVY; }
      return d > 1.4 ? { x: Math.sin(way), z: Math.cos(way), bits } : { x: 0, z: 0, bits };
    }
    // Turuni medan jarak; lihat beberapa petak ke depan supaya jalannya tidak bergerigi.
    let i = at(h.x), j = at(h.z);
    for (let n = 0; n < 3; n++) { let best = idx(i, j), bi = i, bj = j; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = idx(i + a, j + b); if (this.f![k] < this.f![best]) { best = k; bi = i + a; bj = j + b; } } i = bi; j = bj; }
    let dx = pos(i) - h.x, dz = pos(j) - h.z;
    if (gapOf(goal, h) < 3) { dx = goal.x - h.x; dz = goal.z - h.z; }
    const L = Math.hypot(dx, dz) || 1;
    return { x: dx / L, z: dz / L, bits: 0 };
  }
}
