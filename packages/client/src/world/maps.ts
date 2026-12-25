/**
 * Peta dunia jelajah: satu wilayah bundar per bab Petualangan. Tanpa DOM dan tanpa Babylon, karena dipakai
 * oleh simulasi, tampilan, dan pembuat model (tools/world.ts) sekaligus. Isinya selalu sama untuk semua pemain.
 *
 * Sumbu: x ke timur, z ke selatan. Pemain mulai di selatan dan gerbang bos ada di utara.
 */
export interface Spot { x: number; z: number }
export interface Placement extends Spot { kind: string; yaw: number; s: number; y?: number }
/** air memperlambat, es licin, lava membakar. */
export interface Pool extends Spot { r: number; kind: 'air' | 'es' | 'lava' }
export interface Solid extends Spot { r: number }
interface Scatter { kind: string; n: number; s: [number, number]; /** Jari-jari badan pada skala 1; 0 = bisa ditembus. */ r: number; gap: number; /** Jarak paling dekat ke jalan setapak. */ off: number; edge?: boolean; /** Menghadap ke jalan, atau sejajar dengannya. */ aim?: 'jalan' | 'sejajar' }
interface Plan {
  arena: string; rivals: Spot[]; shards: Spot[]; fruits: Spot[]; roam: Spot[]; pools: Pool[];
  /** Tinggi bukit dan tinggi tebing di tepi. */
  hill: number; rim: number; scatter: Scatter[]; fixed: [string, number, number, number, number][];
}
export interface Region extends Omit<Plan, 'scatter' | 'fixed'> { start: Spot; hub: Spot; gate: Spot; paths: Spot[][]; props: Placement[]; solids: Solid[] }

/** Semua letak di bawah ditulis untuk wilayah berjari-jari 46, lalu direntangkan sebesar ini. */
const K = 1.32;
export const RADIUS = 46 * K;
/** Pemain dan bayangan tidak bisa melewati lingkaran ini. */
export const EDGE = RADIUS - 5.5;
const at = (x: number, z: number): Spot => ({ x: x * K, z: z * K });
export const START = at(0, 36);
export const GATE = at(0, -34);
const HUB = at(0, 11);

const PLANS: Plan[] = [
  {
    arena: 'jungle-temple', rivals: [at(-19, -5), at(18, -7), at(-15, -19)], shards: [at(-26, 20), at(27, 8), at(16, -20)], fruits: [at(-9, 26), at(20, 25), at(-30, 3), at(6, -9), at(-14, -24)], roam: [at(4, 0), at(-3, -17), at(-27, -14), at(27, -8)],
    pools: [{ ...at(14, 17), r: 4.6, kind: 'air' }, { ...at(-13, 6), r: 3.4, kind: 'air' }], hill: 2.2, rim: 9,
    scatter: [
      { kind: 'tree', n: 34, s: [0.85, 1.3], r: 0.62, gap: 3.6, off: 3 }, { kind: 'tree', n: 40, s: [1, 1.5], r: 0.7, gap: 3, off: 3, edge: true }, { kind: 'palm', n: 20, s: [0.85, 1.25], r: 0.3, gap: 2.4, off: 2 },
      { kind: 'rock', n: 26, s: [0.6, 1.7], r: 0.72, gap: 2, off: 1.9 }, { kind: 'pillar', n: 12, s: [0.8, 1.2], r: 0.55, gap: 3, off: 2 }, { kind: 'fern', n: 90, s: [0.7, 1.4], r: 0, gap: 1.1, off: 1.4 }, { kind: 'grass', n: 170, s: [0.7, 1.4], r: 0, gap: 0.8, off: 1.1 },
    ],
    fixed: [['face', -23, -9, 60, 1.1], ['face', 6, -34, -14, 1], ['face', -6, -34, 14, 1], ['wall', 21, -23, 40, 1], ['wall', 11, -24, -35, 1], ['wall', -31, 24, 50, 1], ['wall', 32, 4, 80, 1]],
  },
  {
    arena: 'neon-city', rivals: [at(19, -3), at(-20, -3), at(16, -17)], shards: [at(-27, 13), at(27, 21), at(-15, -20)], fruits: [at(10, 27), at(-20, 28), at(30, -8), at(-6, -7), at(12, -22)], roam: [at(-3, 1), at(3, -18), at(-28, -5), at(29, 6)],
    pools: [], hill: 0, rim: 0,
    scatter: [
      { kind: 'tower', n: 13, s: [0.9, 1.15], r: 3.4, gap: 9, off: 5.2, aim: 'jalan' }, { kind: 'stall', n: 14, s: [0.95, 1.1], r: 1.25, gap: 4.5, off: 2.7, aim: 'jalan' }, { kind: 'car', n: 12, s: [1, 1], r: 1.35, gap: 5, off: 2.6, aim: 'sejajar' },
      { kind: 'lamp', n: 26, s: [1, 1], r: 0.2, gap: 6, off: 1.9, aim: 'jalan' }, { kind: 'crate', n: 26, s: [0.7, 1.2], r: 0.6, gap: 2.4, off: 1.9 }, { kind: 'plant', n: 30, s: [0.8, 1.2], r: 0.5, gap: 2.4, off: 1.8 }, { kind: 'sign', n: 14, s: [1, 1.2], r: 0.22, gap: 5, off: 2, aim: 'jalan' },
    ],
    fixed: Array.from({ length: 34 }, (_, i): [string, number, number, number, number] => { const a = ((i + 0.5) / 34) * Math.PI * 2; return [i % 2 ? 'tower' : 'block', Math.sin(a) * 46.6, Math.cos(a) * 46.6, (a * 180) / Math.PI + 180, 1.15 + (i % 3) * 0.16]; }),
  },
  {
    arena: 'frozen-mountain', rivals: [at(-20, 1), at(20, -5), at(-21, -15)], shards: [at(25, 22), at(-26, 23), at(18, -17)], fruits: [at(9, 25), at(-31, 6), at(31, 2), at(-4, -6), at(-16, -22)], roam: [at(4, 2), at(-4, -19), at(-29, -9), at(30, -6)],
    pools: [{ ...at(12, 6), r: 6, kind: 'es' }, { ...at(-12, -13), r: 4.6, kind: 'es' }], hill: 3, rim: 13,
    scatter: [
      { kind: 'pine', n: 52, s: [0.8, 1.5], r: 0.45, gap: 2.7, off: 2.6 }, { kind: 'pine', n: 54, s: [1.1, 1.8], r: 0.5, gap: 2.5, off: 2.6, edge: true }, { kind: 'rock', n: 26, s: [0.7, 1.9], r: 0.74, gap: 2.2, off: 1.9 },
      { kind: 'crystal', n: 20, s: [0.7, 1.4], r: 0.5, gap: 3, off: 2 }, { kind: 'lantern', n: 16, s: [0.9, 1.1], r: 0.35, gap: 6, off: 1.7, aim: 'jalan' }, { kind: 'pillar', n: 10, s: [0.8, 1.2], r: 0.5, gap: 4, off: 2.2 }, { kind: 'tuft', n: 90, s: [0.7, 1.3], r: 0, gap: 1.1, off: 1.2 },
    ],
    fixed: [['flags', -4, 30, 0, 1], ['flags', 4, 30, 0, 1], ['flags', -24, -2, 60, 1], ['wall', 23, -20, 30, 1], ['wall', 30, 25, 60, 1], ['wall', -31, 27, -50, 1]],
  },
  {
    arena: 'lava-kingdom', rivals: [at(-20, 3), at(20, -6), at(14, -19)], shards: [at(-25, 23), at(27, 16), at(-15, -21)], fruits: [at(8, 26), at(-31, 8), at(31, 2), at(3, -4), at(12, -24)], roam: [at(-4, 0), at(4, -18), at(-29, -3), at(31, -8)],
    pools: [{ ...at(19, 7), r: 4.6, kind: 'lava' }, { ...at(-4.6, -9), r: 3.2, kind: 'lava' }, { ...at(-13, 15), r: 3.2, kind: 'lava' }, { ...at(28, -17), r: 5, kind: 'lava' }, { ...at(-30, -12), r: 5, kind: 'lava' }, { ...at(19, 28), r: 3.4, kind: 'lava' }], hill: 2, rim: 11,
    scatter: [
      { kind: 'basalt', n: 30, s: [0.8, 1.5], r: 0.95, gap: 3.4, off: 2.6 }, { kind: 'basalt', n: 34, s: [1.3, 2.4], r: 0.95, gap: 3.4, off: 3, edge: true }, { kind: 'spike', n: 26, s: [0.7, 1.5], r: 0.45, gap: 2.4, off: 2 },
      { kind: 'rock', n: 28, s: [0.6, 1.6], r: 0.72, gap: 2, off: 1.9 }, { kind: 'dead', n: 16, s: [0.9, 1.3], r: 0.3, gap: 4, off: 2.1 }, { kind: 'brazier', n: 14, s: [1, 1], r: 0.42, gap: 6, off: 1.8 }, { kind: 'shardling', n: 80, s: [0.6, 1.4], r: 0, gap: 1.2, off: 1.2 },
    ],
    fixed: [['ribs', -6, 27, 20, 1.1], ['ribs', 24, 5, -40, 1.2], ['wall', -31, 26, 50, 1], ['wall', 32, 19, 70, 1], ['wall', -20, -25, -30, 1]],
  },
];

/* ---------- hitungan yang sama di semua mesin: hash bilangan bulat, bukan Math.sin ---------- */
const hash = (x: number, y: number, k: number) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
const ease = (t: number) => t * t * (3 - 2 * t);
export const smooth = (a: number, b: number, x: number) => ease(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** Derau halus, -1 sampai 1. */
export function hum(x: number, z: number, k = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j);
  return ((hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v) * 2 - 1;
}
export const gapOf = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
function toSegment(p: Spot, a: Spot, b: Spot) {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
/** Titik jalan setapak yang paling dekat. */
export function nearestOnPath(r: Pick<Region, 'paths'>, p: Spot): Spot {
  let best = p, d = 1e9;
  for (const l of r.paths) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))), q = { x: a.x + dx * t, z: a.z + dz * t }, g = gapOf(p, q);
    if (g < d) { d = g; best = q; }
  }
  return best;
}
export const toPath = (r: Pick<Region, 'paths'>, p: Spot) => Math.min(...r.paths.map((l) => { let d = 1e9; for (let i = 1; i < l.length; i++) d = Math.min(d, toSegment(p, l[i - 1], l[i])); return d; }));

function build(p: Plan, k: number): Region {
  const { scatter, fixed, ...rest } = p;
  // Jalan setapak berkelok dari api unggun ke persimpangan, lalu ke tiap tempat penting.
  const bend = (a: Spot, b: Spot, s: number): Spot[] => {
    const nx = -(b.z - a.z), nz = b.x - a.x, L = Math.hypot(nx, nz) || 1, N = 8;
    return Array.from({ length: N + 1 }, (_, i) => { const t = i / N, w = Math.sin(t * Math.PI) * s + Math.sin(t * Math.PI * 2) * s * 0.4; return { x: a.x + (b.x - a.x) * t + (nx / L) * w, z: a.z + (b.z - a.z) * t + (nz / L) * w }; });
  };
  const paths = [bend(START, HUB, 1.6), bend(HUB, GATE, -2.6), ...p.shards.map((s, i) => bend(HUB, s, i % 2 ? 2 : -2)), ...p.rivals.map((s) => bend(HUB, s, 1.6))];
  const keep: [Spot, number][] = [[START, 5], [HUB, 3.4], [GATE, 7], ...p.shards.map((s): [Spot, number] => [s, 5.6]), ...p.rivals.map((s): [Spot, number] => [s, 4.4]), ...p.fruits.map((s): [Spot, number] => [s, 1.3])];
  const props: Placement[] = [], solids: Solid[] = [];
  const put = (kind: string, x: number, z: number, yaw: number, s: number, r: number) => { props.push({ kind, x, z, yaw, s }); if (r) solids.push({ x, z, r: r * s }); };
  const BULK: Record<string, number> = { face: 1, tower: 3.4, block: 3.4, flags: 0.2, ribs: 0 };
  for (const [kind, ox, oz, deg, s] of fixed) {
    const { x, z } = at(ox, oz), yaw = (deg * Math.PI) / 180;
    put(kind, x, z, yaw, s, BULK[kind] ?? 0);
    if (kind === 'wall') for (const d of [-1.25, 0, 1.25]) solids.push({ x: x + Math.cos(yaw) * d, z: z - Math.sin(yaw) * d, r: 0.72 });
    if (kind === 'ribs') for (const d of [-1.5, 1.5]) solids.push({ x: x + Math.cos(yaw) * d * s, z: z - Math.sin(yaw) * d * s, r: 0.4 });
  }
  // Bangunan di tempat penting. Sudutnya dihitung dari arah datangnya jalan, supaya tidak pernah menghalangi.
  const off = (c: Spot, a: number, d: number): Spot => ({ x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }), way = (c: Spot) => Math.atan2(HUB.x - c.x, HUB.z - c.z);
  for (const s of p.shards) for (const n of [1, 3, 5]) { const a = way(s) + (n * Math.PI) / 3, q = off(s, a, 3.4); put('monolith', q.x, q.z, a + Math.PI, 1, 0.5); }
  for (const s of p.rivals) for (const n of [-1, 1]) { const q = off(s, way(s) + n * 1.75, 3); put('banner', q.x, q.z, way(s), 1, 0.2); }
  put('fire', START.x + 2.3, START.z - 0.4, 0, 1, 0.6); put('tent', START.x - 3.1, START.z + 2.2, 2.3, 1, 1.25);
  put('gate', GATE.x, GATE.z - 3.4, 0, 1, 0);
  for (const x of [-4.3, -3.4, 3.4, 4.3]) solids.push({ x: GATE.x + x, z: GATE.z - 3.4, r: 1.05 });
  for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) solids.push({ x: GATE.x + x, z: GATE.z - 4, r: 0.8 });
  let seed = 977 * (k + 1);
  const rnd = () => hash(seed++, k, 5);
  for (const c of scatter) for (let i = 0, tries = 0, n = Math.round(c.n * (c.edge ? K : K * K)); i < n && tries < n * 14; tries++) {
    const a = rnd() * Math.PI * 2, d = c.edge ? EDGE - 0.6 + rnd() * 5 : Math.sqrt(rnd()) * (EDGE - 0.6), q = { x: Math.sin(a) * d, z: Math.cos(a) * d }, s = c.s[0] + rnd() * (c.s[1] - c.s[0]), to = nearestOnPath({ paths }, q), yaw = rnd() * Math.PI * 2 * (c.aim ? 0 : 1) + (c.aim ? Math.atan2(to.x - q.x, to.z - q.z) + (c.aim === 'sejajar' ? Math.PI / 2 : 0) : 0);
    const body = c.r * s;
    if (toPath({ paths }, q) < c.off + body * 0.5 || keep.some(([t, r]) => gapOf(t, q) < r + body) || p.pools.some((t) => gapOf(t, q) < t.r + body + 0.3)) continue;
    if (body ? solids.some((o) => gapOf(o, q) < o.r + body + 0.9) || props.some((o) => o.kind === c.kind && gapOf(o, q) < c.gap) : solids.some((o) => gapOf(o, q) < o.r + 0.15) || props.some((o) => o.kind === c.kind && gapOf(o, q) < c.gap)) continue;
    put(c.kind, q.x, q.z, yaw, s, c.r);
    i++;
  }
  return { ...rest, start: START, hub: HUB, gate: GATE, paths, props, solids };
}
const built = new Map<number, Region>();
export const REGIONS = PLANS.length;
export function region(chapter: number): Region {
  let r = built.get(chapter);
  if (!r) built.set(chapter, (r = build(PLANS[chapter], chapter)));
  return r;
}

/** Tinggi tanah. Rata di jalan dan di tempat penting, berbukit di antaranya, menjadi tebing di tepi. */
export function heightAt(r: Region, x: number, z: number): number {
  const p = { x, z }, d = Math.hypot(x, z);
  let y = 0;
  if (r.hill) {
    let flat = smooth(1.2, 8, toPath(r, p));
    for (const s of [r.start, r.hub, r.gate, ...r.shards, ...r.rivals]) flat = Math.min(flat, smooth(4.5, 9.5, gapOf(s, p)));
    for (const s of r.pools) flat = Math.min(flat, smooth(s.r + 0.4, s.r + 5, gapOf(s, p)));
    y = (hum(x * 0.075 + 3, z * 0.075, 1) * 0.72 + 0.42 + hum(x * 0.21, z * 0.21, 2) * 0.24) * r.hill * flat;
    for (const s of r.pools) y -= smooth(s.r + 0.5, s.r - 1.1, gapOf(s, p)) * (s.kind === 'es' ? 0.05 : 0.42);
  }
  return y + (r.rim ? smooth(EDGE - 0.5, RADIUS + 3, d) * r.rim * (0.8 + 0.32 * hum(x * 0.16, z * 0.16, 3)) : 0);
}
