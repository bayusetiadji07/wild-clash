/** Frozen Mountain: pelataran biara di punggung gunung, atap bertingkat bersalju, air terjun beku, dan puncak berlapis. */
import { R, block, empty, face, kit, markers, rr, type ArenaNode } from './arena-kit.ts';
import { add, blob, clamp, cone, cross, dot, hex, merge, mix, mul, noise, norm, sculpt, smooth, sub, type MeshData, type Paint, type V3 } from './sculpt.ts';

const slate = hex('#6d7c90'), deep = hex('#38445c'), pale = hex('#9fb0c4'), snow = hex('#d6e2f4'), shade = hex('#8ea6cc');
const lacquer = hex('#8c2f2c'), timber = hex('#3a2a2e'), plaster = hex('#b9b3a8'), tile = hex('#27435e'), gold = hex('#d9a441');
const n3 = (p: V3, s: number, k = 0) => noise([p[0] * s, p[1] * s + k, p[2] * s]);

/** Seberapa banyak salju menempel di permukaan atas; lantai dibuat jauh lebih bersih supaya kaki dan bayangan terbaca. */
let cover = 1.2;
export function tint(p: V3, up: number, base: V3): V3 {
  const g = n3(p, 1.3) * 0.5 + n3(p, 5) * 0.25, stone = mix(mix(base, deep, clamp(0.28 + g)), pale, smooth(0.2, 0.6, g) * 0.35);
  return mix(stone, snow, up > 0.5 ? smooth(0.5 - cover, 0.75 - cover, g) : 0);
}
/** Muka yang selalu menghadap ke arah out. */
export function side(m: MeshData, pts: V3[], cols: V3[], out: V3) {
  const flip = dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), out) < 0;
  face(m, flip ? pts.slice().reverse() : pts, flip ? cols.slice().reverse() : cols);
}
/** Lembar mulus dari fungsi titik; normalnya dirata-ratakan, untuk salju dan tebing. */
function sheet(m: MeshData, nu: number, nv: number, P: (u: number, v: number) => V3, col: (p: V3, n: V3, u: number, v: number) => V3, up: V3) {
  const b = m.pos.length / 3, W = nu + 1;
  for (let k = 0; k <= nv; k++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = k / nv, e = 0.35 / nu, f = 0.35 / nv, p = P(u, v);
    let n = norm(cross(sub(P(u + e, v), P(u - e, v)), sub(P(u, v + f), P(u, v - f))));
    if (dot(n, up) < 0 || (!up[0] && !up[1] && !up[2] && n[0] * p[0] + n[2] * p[2] < 0)) n = mul(n, -1); // up nol: benda bubut, normal menjauhi poros
    m.pos.push(...p); m.nor.push(...n); m.col.push(...col(p, n, u, v));
  }
  const at = (i: number): V3 => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (let k = 0; k < nv; k++) for (let i = 0; i < nu; i++) {
    const a = b + k * W + i, q = [a, a + 1, a + W + 1, a + W], flip = dot(cross(sub(at(q[1]), at(q[0])), sub(at(q[2]), at(q[0]))), dot(up, up) ? up : [at(q[0])[0] + at(q[2])[0], 0, at(q[0])[2] + at(q[2])[2]]) < 0;
    m.idx.push(...(flip ? [q[0], q[2], q[1], q[0], q[3], q[2]] : [q[0], q[1], q[2], q[0], q[2], q[3]]));
  }
}
/** Tiang atau bongkah bersegi n dari titik a ke b. */
export function post(m: MeshData, a: V3, b: V3, r0: number, r1: number, n: number, col: (p: V3, t: number, k: number) => V3, cap = true) {
  const ring = (c: V3, r: number) => Array.from({ length: n }, (_, k): V3 => { const w = ((k + 0.5) / n) * 6.2832; return [c[0] + Math.cos(w) * r, c[1], c[2] + Math.sin(w) * r]; });
  const lo = ring(a, r0), hi = ring(b, r1);
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, w = ((k + 1) / n) * 6.2832;
    side(m, [lo[k], lo[j], hi[j], hi[k]], [col(lo[k], 0, k), col(lo[j], 0, k), col(hi[j], 1, k), col(hi[k], 1, k)], [Math.cos(w), 0.01, Math.sin(w)]);
  }
  if (cap) side(m, hi, hi.map((p) => col(p, 1, -1)), [0, 1, 0]);
}
/** Lempeng lantai berbentuk juring: menyusun lingkaran di tengah pelataran. */
function wedge(m: MeshData, r0: number, r1: number, a0: number, a1: number, y: number, base: V3) {
  const g = 0.012, P = (r: number, a: number, h: number): V3 => [Math.cos(a) * r, h, -0.1 + Math.sin(a) * r], c = (p: V3, u: number, k: number) => mul(tint(p, u, base), k);
  const da = (r: number) => g / Math.max(0.2, r), N = Math.max(1, Math.ceil((a1 - a0) / 0.2));
  for (let i = 0; i < N; i++) {
    const t = (u: number, r: number) => a0 + da(r) + (a1 - a0 - 2 * da(r)) * u, u0 = i / N, u1 = (i + 1) / N, i0 = r0 + g, i1 = r1 - g;
    const top = [P(i0, t(u0, i0), y), P(i0, t(u1, i0), y), P(i1, t(u1, i1), y), P(i1, t(u0, i1), y)];
    side(m, top, top.map((p) => c(p, 1, 1)), [0, 1, 0]);
    const rim = [P(i1, t(u0, i1), y), P(i1, t(u1, i1), y), P(r1 + 0.006, t(u1, i1), y - 0.05), P(r1 + 0.006, t(u0, i1), y - 0.05)];
    side(m, rim, rim.map((p) => c(p, 0, 0.6)), [Math.cos((a0 + a1) / 2), 0.4, Math.sin((a0 + a1) / 2)]);
  }
}
/** Atap limas melengkung dengan sudut terangkat. Salju menebal ke puncak dan menipis di tepi. */
function roof(m: MeshData, ice: MeshData, c: V3, w: number, d: number, h: number, tw: number, td: number, lift: number) {
  const NU = 16, NV = 7;
  for (let s = 0; s < 4; s++) {
    const P = (u: number, t: number, raise = 0): V3 => {
      const rw = w + (tw - w) * t, rd = d + (td - d) * t, y = c[1] + h * t ** 1.45 + lift * Math.abs(u) ** 4 * (1 - t) ** 2 + raise;
      return s === 0 ? [c[0] + u * rw, y, c[2] + rd] : s === 1 ? [c[0] + rw, y, c[2] - u * rd] : s === 2 ? [c[0] - u * rw, y, c[2] - rd] : [c[0] - rw, y, c[2] + u * rd];
    };
    const out: V3 = [[0, 0.5, 1], [1, 0.5, 0], [0, 0.5, -1], [-1, 0.5, 0]][s] as V3;
    const white = (u: number, t: number) => { const p = P(u, t); return smooth(0.1, 0.2, t + n3(p, 1.7, 3) * 0.22 + n3(p, 4.5) * 0.1 - 0.06); };
    for (let i = 0; i < NU; i++) for (let k = 0; k < NV; k++) {
      const q = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => [(a / NU) * 2 - 1, b / NV] as const);
      const pts = q.map(([u, t]) => P(u, t, white(u, t) * 0.09)), rib = i % 2 ? 1 : 0.72;
      side(m, pts, q.map(([u, t]) => mul(mix(mul(mix(tile, deep, 0.2), rib), mix(shade, snow, 0.4 + t * 0.6), white(u, t)), kit.shade * (s === 0 ? 1 : 0.86))), out);
    }
    for (let i = 0; i < NU; i++) { // tepi atap dan bagian bawahnya
      const u0 = (i / NU) * 2 - 1, u1 = ((i + 1) / NU) * 2 - 1, a = P(u0, 0), b = P(u1, 0), lo = (p: V3): V3 => [p[0], p[1] - 0.1, p[2]], inn = (u: number): V3 => { const p = P(u, 0.3); return [p[0], c[1] - 0.12, p[2]]; };
      const g = mul(gold, 0.62 * kit.shade), dk = mul(timber, 0.7 * kit.shade);
      side(m, [a, b, lo(b), lo(a)], [g, g, mul(lacquer, 0.6), mul(lacquer, 0.6)], out);
      side(m, [lo(a), lo(b), inn(u1), inn(u0)], [dk, dk, mul(dk, 0.6), mul(dk, 0.6)], [0, -1, 0]);
      if (s !== 2 && R() < 0.55) { const L = rr(0.14, 0.42), e = lo(P((u0 + u1) / 2, 0)); post(ice, [e[0], e[1] - L, e[2]], [e[0], e[1] + 0.03, e[2]], 0.004, rr(0.022, 0.04), 4, (_, t) => mix(hex('#e6f6ff'), hex('#7fb6e4'), t), false); }
    }
  }
}
/** Pinus bersalju: beberapa tajuk kerucut bergerigi. */
export function pine(m: MeshData, x: number, y: number, z: number, s: number) {
  const green = hex('#2b4a4c'), dark = hex('#1a2e38');
  post(m, [x, y - 0.4, z], [x, y + 0.6 * s, z], 0.1 * s, 0.07 * s, 5, () => mul(timber, kit.shade), false);
  for (let k = 0; k < 5; k++) {
    const r = (0.86 - k * 0.155) * s, y0 = y + (0.38 + k * 0.46) * s, y1 = y0 + (0.92 - k * 0.05) * s, n = 9, spin = R() * 6;
    const ring = Array.from({ length: n * 2 }, (_, i): V3 => { const a = (i / (n * 2)) * 6.2832 + spin, q = r * (i % 2 ? 0.74 : 1.06) * rr(0.92, 1.08); return [x + Math.cos(a) * q, y0 - (i % 2 ? 0 : 0.13 * s), z + Math.sin(a) * q]; });
    const mid = ring.map((p): V3 => [x + (p[0] - x) * 0.55, y0 + (y1 - y0) * 0.42, z + (p[2] - z) * 0.55]);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length, o: V3 = [ring[i][0] - x, 0.4, ring[i][2] - z], w = mul(mix(shade, snow, R()), kit.shade), g = mul(mix(green, dark, R()), kit.shade);
      side(m, [ring[i], ring[j], mid[j], mid[i]], [g, g, mix(g, w, 0.75), mix(g, w, 0.75)], o);
      side(m, [mid[i], mid[j], [x, y1, z]], [w, w, w], o);
    }
  }
}

export function frozenMountain(): ArenaNode[] {
  Object.assign(kit, { seed: 91, shade: 1, tint, base: () => mix(slate, pale, R() * 0.5) });
  const out: ArenaNode[] = [], floor = empty(), ice = empty();

  // Lantai: lempeng batu tulis dengan lingkaran latihan di tengah. Salju hanya tersisa di celah dan tepi.
  cover = 0.08;
  for (let r = 0; r < 9; r++) for (let x = -8.6 - R(); x < 8.6;) {
    const w = rr(0.8, 1.35), z = 2.35 - r * 0.6;
    const off = Math.max(Math.abs(x + w / 2) - 6.4, Math.abs(z) - 1.9);
    cover = 0.02 + clamp(off * 0.7) * 0.9;
    block(floor, [x + w / 2, -0.115 + rr(-0.006, 0), z], [w / 2 - 0.012, 0.1, 0.288], 0.022, mix(slate, pale, 0.15 + R() * 0.45));
    x += w;
  }
  cover = 0.02;
  const ring = (r0: number, r1: number, n: number, col: () => V3, twist = 0) => { for (let i = 0; i < n; i++) wedge(floor, r0, r1, ((i + twist) / n) * 6.2832, ((i + 1 + twist) / n) * 6.2832, rr(-0.006, 0), col()); };
  ring(0.02, 0.46, 6, () => mix(pale, snow, 0.35));
  ring(0.46, 1.06, 12, () => mix(slate, pale, R() * 0.4), 0.5);
  ring(1.06, 1.22, 24, () => mix(hex('#2f6f8f'), slate, R() * 0.3));
  ring(1.22, 1.86, 18, () => mix(slate, pale, 0.2 + R() * 0.45));
  ring(1.86, 2.1, 30, () => mix(deep, slate, R() * 0.5));
  out.push({ name: 'floor', mesh: floor, material: 'stone' });

  // Hamparan salju: menumpuk di tepi pelataran lalu naik ke lereng, terbelah tangga di tengah.
  const land = (x: number, z: number) => {
    const ax = Math.abs(x), d = Math.max(ax - 7.25, -z - 2.62, z - 2.7), lump = noise([x * 0.55, 1.5, z * 0.55]) * 0.22 + noise([x * 1.7, 0.4, z * 1.7]) * 0.06;
    const rise = Math.max(0, d) * 0.16 + Math.max(0, ax - 7.3) * 0.2 + Math.max(0, ax - 8) * Math.max(0, -z - 3) * 0.035;
    return -0.24 + smooth(-0.3, 0.55, d) * (0.34 + lump) + (z > 2 ? 0 : rise) - smooth(1.9, 1.2, ax) * smooth(-2.7, -3.6, z) * 0.5;
  };
  const drift = empty();
  sheet(drift, 96, 46, (u, v) => { const x = -26 + u * 52, z = 7 - v * 25; return [x, land(x, z), z]; }, (p, n) => mul(mix(shade, snow, clamp(smooth(0.72, 1, n[1]) * 0.8 + noise([p[0] * 0.8, 2, p[2] * 0.8]) * 0.35)), 0.98 - smooth(-3, -12, p[2]) * 0.3), [0, 1, 0]);
  out.push({ name: 'drift', mesh: drift, material: 'snow' });

  // Biara: alas batu, tiga tingkat balairung, dan dua menara lonceng.
  const hall = empty(), lit = empty(), Z = -8.7;
  cover = 1.2; kit.shade = 0.72;
  for (let s = 0; s < 6; s++) for (let i = -2; i <= 2; i++) block(hall, [i * 0.72, -0.2 + s * 0.15, -3.9 - s * 0.42], [0.35, 0.16, 0.24], 0.03);
  for (const x of [-1, 1]) for (let s = 0; s < 3; s++) block(hall, [x * 2.02, -0.05 + s * 0.3, -3.95 - s * 0.84], [0.2, 0.34, 0.43], 0.04);
  for (let r = 0; r < 3; r++) for (let i = -5; i <= 5; i++) block(hall, [i * 0.86 + (r % 2 ? 0.2 : 0), -0.1 + r * 0.3, Z + 1.95 - r * 0.07], [0.42, 0.148, 0.5], 0.035);
  const tier = (y0: number, y1: number, w: number, d: number, bays: number) => {
    const wall = mul(plaster, 0.62 * kit.shade), low = mul(plaster, 0.42 * kit.shade), wd = (p: V3, t: number) => mul(mix(lacquer, timber, 0.15 + (1 - t) * 0.4 + n3(p, 6) * 0.2), kit.shade * 1.05);
    side(hall, [[-w, y0, Z + d], [w, y0, Z + d], [w, y1, Z + d], [-w, y1, Z + d]], [low, low, wall, wall], [0, 0, 1]);
    for (const s of [-1, 1]) side(hall, [[s * w, y0, Z + d], [s * w, y0, Z - d], [s * w, y1, Z - d], [s * w, y1, Z + d]], [low, low, wall, wall].map((c) => mul(c, 0.8)), [s, 0, 0]);
    for (let i = 0; i <= bays; i++) { const x = -w + (2 * w * i) / bays; post(hall, [x, y0, Z + d + 0.06], [x, y1, Z + d + 0.06], 0.11, 0.1, 8, wd, false); }
    for (const y of [y1 - 0.09, y0 + 0.07]) block(hall, [0, y, Z + d + 0.05], [w + 0.1, 0.07, 0.09], 0.02, mix(lacquer, timber, 0.3));
    for (let i = 0; i < bays; i++) { // jendela kisi yang menyala hangat; pintu di tengah
      const x = -w + (2 * w * (i + 0.5)) / bays, door = bays === 5 && i === 2, hw = (w / bays) * (door ? 0.8 : 0.52), a = door ? y0 + 0.02 : y0 + (y1 - y0) * 0.32, b = y1 - 0.22, zz = Z + d + 0.02;
      side(lit, [[x - hw, a, zz], [x + hw, a, zz], [x + hw, b, zz], [x - hw, b, zz]], door ? [hex('#ffd98a'), hex('#ffd98a'), hex('#c7691f'), hex('#c7691f')] : [hex('#d9812c'), hex('#d9812c'), hex('#8f4a18'), hex('#8f4a18')], [0, 0, 1]);
      const bars = door ? 4 : 3;
      for (let k = 1; k < bars; k++) block(hall, [x - hw + (2 * hw * k) / bars, (a + b) / 2, zz + 0.03], [0.018, (b - a) / 2, 0.018], 0.004, timber);
      for (let k = 1; k < 3; k++) block(hall, [x, a + ((b - a) * k) / 3, zz + 0.03], [hw, 0.018, 0.018], 0.004, timber);
    }
  };
  cover = -9; // kayu di bawah atap tidak bersalju
  tier(0.62, 2.3, 3.3, 1.3, 5); tier(2.8, 3.5, 2.15, 0.9, 3); tier(4.0, 4.6, 1.15, 0.55, 1);
  roof(hall, ice, [0, 2.26, Z], 4.25, 2.2, 0.74, 2.3, 1.0, 0.34);
  roof(hall, ice, [0, 3.46, Z], 3.0, 1.65, 0.66, 1.3, 0.62, 0.3);
  roof(hall, ice, [0, 4.56, Z], 1.95, 1.2, 1.02, 0.6, 0.06, 0.28);
  const brass: Paint = (p) => mul(mix(gold, hex('#7a4f1c'), clamp(0.4 + n3(p, 9))), 0.75);
  const finials = [-0.55, 0.55].flatMap((x) => [cone('', [x, 5.56, Z], [x * 1.35, 5.98, Z], 0.09, 0.02, brass, 0.05)]).concat([blob('', [0, 5.68, Z], [0.15, 0.13, 0.15], brass, 0.05), cone('', [0, 5.7, Z], [0, 6.2, Z], 0.07, 0.012, brass, 0.05)]);
  cover = 1.2;
  for (const s of [-1, 1]) { // menara lonceng
    const x = s * 6.15, z = -7.0;
    for (let r = 0; r < 3; r++) for (const i of [-1, 0, 1]) block(hall, [x + i * 0.62 * (1 - r * 0.08), 0.1 + r * 0.36, z], [0.3, 0.178, 0.82 - r * 0.07], 0.04);
    for (const a of [-1, 1]) for (const b of [-1, 1]) post(hall, [x + a * 0.68, 1.1, z + b * 0.6], [x + a * 0.6, 2.75, z + b * 0.52], 0.1, 0.085, 8, (p, t) => mul(mix(lacquer, timber, 0.2 + (1 - t) * 0.4), kit.shade), false);
    cover = -9;
    block(hall, [x, 2.66, z + 0.55], [0.78, 0.08, 0.07], 0.02, mix(lacquer, timber, 0.3));
    roof(hall, ice, [x, 2.76, z], 1.28, 1.18, 0.95, 0.1, 0.1, 0.24);
    cover = 1.2;
  }
  out.push({ name: 'monastery', mesh: hall, material: 'stone' }, { name: 'windows', mesh: lit, material: 'glow' }, { name: 'finials', mesh: sculpt(finials, { cell: 0.036 }), material: 'stone' });
  // Lonceng perunggu: bentuk bubut dengan tiga gelang timbul.
  const bell = empty(), prof: [number, number][] = [[0.03, 0.02], [0.035, -0.12], [0.13, -0.14], [0.22, -0.2], [0.265, -0.32], [0.28, -0.4], [0.3, -0.41], [0.3, -0.45], [0.283, -0.46], [0.29, -0.66], [0.312, -0.67], [0.312, -0.71], [0.3, -0.72], [0.325, -0.86], [0.37, -0.94], [0.37, -0.99], [0.3, -0.99]];
  sheet(bell, 28, prof.length * 3, (u, v) => { const k = clamp(v) * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(k)), t = k - i, r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t; return [Math.cos(u * 6.2832) * r, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t, Math.sin(u * 6.2832) * r]; },
    (p) => mul(mix(gold, hex('#6b431a'), clamp(0.35 + smooth(-0.3, -0.95, p[1]) * 0.3 + n3(p, 4) * 0.25)), 0.72), [0, 0, 0]);
  for (const s of [-1, 1]) out.push({ name: 'sway_bell', mesh: bell, material: 'stone', at: [s * 6.15, 2.6, -7.0] });

  // Tebing berteras dan air terjun yang membeku di kedua sisi.
  const cliff = empty();
  for (const s of [-1, 1]) sheet(cliff, 30, 26, (u, v) => {
    const x = 8.4 + u * 17, k = v * 6, step = Math.floor(k) + smooth(0.62, 1, k - Math.floor(k)), H = 1.02 + u * 0.35 + noise([x * 0.35, 3, s]) * 0.2;
    const lip = (step - k + 0.4) * 0.7, y = -0.6 + (k * 0.55 + Math.min(k, Math.floor(k) + smooth(0, 0.7, k - Math.floor(k))) * 0.45) * H;
    return [s * x, y, -6.3 - step * 0.62 - lip * 0.4 - u * 2.2 + noise([x * 0.7, k * 0.8, s * 4]) * 0.55 + noise([x * 2.1, k * 2, s]) * 0.16];
  }, (p, n) => mul(mix(mix(slate, deep, clamp(0.45 + n3(p, 1.1) * 0.7)), snow, smooth(0.34, 0.62, n[1] + n3(p, 2.4) * 0.12)), 0.72), [0, 0.5, 1]);
  out.push({ name: 'cliffs', mesh: cliff, material: 'snow' });
  for (const s of [-1, 1]) for (let i = 0; i < 34; i++) {
    const u = rr(-1, 1), x = s * (10.5 + u * 1.25), top = rr(3.6, 4.7) - Math.abs(u) * 0.7, bot = R() < 0.62 ? 0 : rr(0.7, 2.4), z = -5.75 - Math.abs(u) * 0.5 + rr(-0.22, 0.12), r = rr(0.13, 0.3), c0 = mix(hex('#5aa3d6'), hex('#a9dcf5'), R());
    post(ice, [x, bot, z], [x + rr(-0.06, 0.06), top, z - 0.9], bot ? 0.015 : r * 1.35, r, 6, (_, t, k) => mul(mix(c0, hex('#e3f5ff'), t * 0.7), 0.72 + (k % 3) * 0.12), true);
  }
  out.push({ name: 'ice', mesh: ice, material: 'ice' });

  const wood = empty();
  kit.shade = 0.8;
  for (const [x, z, s] of [[-8.6, -3.6, 1.25], [8.9, -3.3, 1.35], [-9.9, -4.4, 1.6], [10.4, -4.1, 1.5], [-12.6, -4.2, 1.8], [12.9, -4.6, 1.9], [-4.6, -5.6, 0.9], [4.5, -5.7, 0.95], [-3.4, -5.0, 0.6], [3.5, -5.1, 0.62]]) pine(wood, x, land(x, z), z, s);
  kit.shade = 0.6;
  for (let i = 0; i < 46; i++) { const x = rr(-25, 25), z = rr(-17.5, -11); if (Math.abs(x) > 5) pine(wood, x, land(x, z) + Math.abs(x) * 0.03, z, rr(1.1, 1.9)); }
  out.push({ name: 'pines', mesh: wood, material: 'leaf' });

  // Lentera es di batas arena.
  const lamp = empty();
  kit.shade = 0.95;
  for (const x of [-7.15, 7.15]) { block(lamp, [x, 0.02, -1.7], [0.36, 0.12, 0.36], 0.04); block(lamp, [x, 0.38, -1.7], [0.2, 0.28, 0.2], 0.05); block(lamp, [x, 0.74, -1.7], [0.33, 0.09, 0.33], 0.04); }
  out.push({ name: 'pedestals', mesh: lamp, material: 'stone' });
  const crystal = empty();
  for (const [dx, dz, h, r, lx] of [[0, 0, 0.62, 0.13, 0.02], [-0.14, 0.05, 0.4, 0.09, -0.1], [0.15, 0.03, 0.46, 0.095, 0.1], [0.03, 0.14, 0.3, 0.075, 0.03]]) {
    const c: Parameters<typeof post>[6] = (_, t, k) => mul(mix(hex('#2f9fe8'), hex('#c9f4ff'), t), 0.72 + (Math.abs(k) % 2) * 0.26);
    post(crystal, [dx, 0, dz], [dx + lx * 0.7, h * 0.72, dz], r * 0.8, r, 6, c, false); post(crystal, [dx + lx * 0.7, h * 0.72, dz], [dx + lx, h, dz], r, 0.004, 6, () => hex('#d8f8ff'), false);
  }
  for (const s of [-1, 1]) out.push({ name: `torch_${s < 0 ? 'L' : 'R'}`, material: 'glow', at: [s * 7.15, 0.83, -1.7], mesh: crystal });

  // Umbul-umbul: kain panjang pada tiang yang ujungnya melengkung, dan untaian pita segitiga.
  const poles = empty();
  kit.shade = 0.8;
  const cloths = [hex('#a8322c'), hex('#2c6f86'), hex('#d8a03c')];
  for (const [i, x] of [-7.7, -3.05, 3.05, 7.7].entries()) {
    const z = Math.abs(x) > 5 ? -4.4 : -5.0, y0 = land(x, z) - 0.2, s = Math.sign(x), c = cloths[Math.abs(x) > 5 ? 1 : 0], H = 3.5;
    const at = (t: number): V3 => [x - s * 0.55 * smooth(0.72, 1, t) ** 1.2 * (1 + t * 0.2), y0 + H * (t - smooth(0.86, 1, t) * 0.05), z];
    for (let k = 0; k < 12; k++) post(poles, at(k / 12), at((k + 1) / 12), 0.034 - k * 0.0018, 0.032 - k * 0.0018, 5, () => mul(timber, 1.2 * kit.shade), false);
    const m = empty(), N = 12, L = 2.55;
    for (let r = 0; r < N; r++) for (let k = 0; k < 3; k++) {
      const q = (a: number, b: number): V3 => { const t = b / N; return [-s * ((a / 3) * (0.46 - t * 0.2) - 0.0) , -t * L, Math.sin(b * 0.7 + a * 0.8) * 0.05]; };
      const band = r === 0 || r === N - 1 || r === 5 || r === 7, col = mul(band ? cloths[2] : r === 6 ? snow : k === 1 ? c : mul(c, 0.82), 0.85), p = [q(k, r), q(k + 1, r), q(k + 1, r + 1), q(k, r + 1)];
      face(m, p, [col, col, col, col]); face(m, p.slice().reverse(), [col, col, col, col]);
    }
    out.push({ name: `sway_banner${i}`, mesh: m, material: 'leaf', at: [x - s * 0.05, y0 + H * 0.93, z + 0.02] });
  }
  out.push({ name: 'poles', mesh: poles, material: 'stone' });
  for (const s of [-1, 1]) for (const [a, b, sag, n] of [[[s * 2.6, 3.35, -7.0], [s * 6.0, 3.45, -6.1], 0.55, 13], [[s * 6.3, 3.4, -6.1], [s * 10.2, 4.3, -5.4], 0.6, 14]] as [V3, V3, number, number][]) {
    const m = empty(), P = (t: number): V3 => { const p = sub(mix(a, b, t), a); return [p[0], p[1] - sag * 4 * t * (1 - t), p[2]]; };
    for (let i = 0; i < n * 2; i++) { const p = P(i / (n * 2)), q = P((i + 1) / (n * 2)), k = mul(timber, 0.9); for (const f of [1, -1]) side(m, [p, q, add(q, [0, -0.022, 0]), add(p, [0, -0.022, 0])], [k, k, k, k], [0, 0, f]); }
    for (let i = 0; i < n; i++) { const p = P((i + 0.25) / n), q = P((i + 0.75) / n), c = mul([...cloths, snow][i % 4], 0.8), tip = add(mul(add(p, q), 0.5), [0.02, -0.3, 0.05]); for (const f of [1, -1]) side(m, [p, q, tip], [c, c, mul(c, 0.75)], [0, 0, f]); }
    out.push({ name: 'sway_flags', mesh: m, material: 'leaf', at: a });
  }

  // Puncak berlapis dan langit dingin.
  const far = empty(), sunDir = norm([0.75, 0.45, 0.3]);
  const ridge = (z: number, h: number, rock: V3, white: V3, f: number, L: number, line: number) => {
    const top = (x: number) => h * (0.45 + 0.75 * (1 - Math.abs(noise([x * 0.16 * f, L * 7, 0.5]) * 1.7)) + noise([x * 0.55 * f, L, 2]) * 0.16) + noise([x * 1.7, L, 5]) * h * 0.03;
    for (let x = -50; x < 50; x += 0.8) for (let k = 0; k < 7; k++) {
      const y = (X: number, b: number) => -1.5 + (top(X) + 1.5) * (b / 7);
      // Bidang terang dan gelap miring mengikuti lereng, seperti lipatan gunung.
      const c = (X: number, b: number): V3 => { const Y = y(X, b), T = top(X), lit = clamp(0.5 - (top(X + 0.5) - top(X - 0.5)) * 0.7 + noise([X * 0.42 * f + (T - Y) * 0.3, (T - Y) * 0.16, L * 3]) * 1.1), w = smooth(-0.1, 0.12, Y / h - line + noise([X * 0.5, Y * 0.6, L]) * 0.3 + noise([X * 1.6, Y * 0.5, L]) * 0.14); return mix(mix(mul(rock, 0.86 + lit * 0.2), mix(mul(white, 0.8), white, lit), w), hex('#a9c1dc'), smooth(3, -1.5, Y) * 0.55); };
      face(far, [[x, y(x, k), z], [x + 0.8, y(x + 0.8, k), z], [x + 0.8, y(x + 0.8, k + 1), z], [x, y(x, k + 1), z]], [c(x, k), c(x + 0.8, k), c(x + 0.8, k + 1), c(x, k + 1)]);
    }
  };
  // Puncak utama, dipahat dari kerucut bertulang.
  const PX = 13, PZ = -44, PH = 19;
  const peak = (u: number, v: number): V3 => { const a = u * 6.2832, rib = 1 - Math.abs(Math.sin(a * 2.5 + noise([Math.cos(a), v * 3.5, Math.sin(a)]) * 1.9)), rad = 0.25 + (1 - v) ** 1.12 * 16 * (0.76 + rib * 0.42) + (noise([Math.cos(a) * 4, v * 8, Math.sin(a) * 4]) * 1.5 + noise([Math.cos(a) * 9, v * 19, Math.sin(a) * 9]) * 0.7) * (1 - v) ** 0.6; return [PX + Math.cos(a) * rad, -1.5 + v * PH, PZ + Math.sin(a) * rad * 0.45]; };
  sheet(far, 96, 34, peak, (p, n, _u, v) => {
    const o = dot(n, [p[0] - PX, 2, p[2] - PZ]) < 0 ? mul(n, -1) : n, l = smooth(-0.35, 0.75, dot(o, sunDir)), w = smooth(0.0, 0.14, v - 0.44 + (o[1] - 0.35) * 0.5 + noise([p[0] * 0.5, p[1] * 0.45, p[2] * 0.5]) * 0.34);
    return mix(mix(mix(hex('#40577a'), hex('#6d86a6'), l), mix(hex('#7c9ac6'), hex('#e4edf8'), l), w), hex('#a9c1dc'), smooth(5, -1.5, p[1]) * 0.6);
  }, [0, 0, 1]);
  ridge(-22, 3.6, hex('#3d5271'), hex('#a7bddb'), 1.3, 0, 0.62); ridge(-31, 7.2, hex('#4d6689'), hex('#b9cde6'), 0.75, 1, 0.5); ridge(-46.5, 13, hex('#6683a8'), hex('#c4d6ec'), 0.5, 2, 0.42);
  const sky = empty(), Rs = 54;
  for (let i = 0; i < 40; i++) for (let k = 0; k < 16; k++) {
    const q = (a: number, b: number): V3 => { const t = (a / 40) * 6.2832, u = -0.12 + (b / 16) * 1.69; return [Math.cos(u) * Math.sin(t) * Rs, Math.sin(u) * Rs, Math.cos(u) * Math.cos(t) * Rs]; };
    const c = (v: V3): V3 => {
      const e = v[1] / Rs, glow = smooth(0.7, 0, Math.hypot(v[0] - 26, v[1] - 13, v[2] + 46) / Rs), cloud = smooth(0.12, 0.5, noise([v[0] * 0.045, v[1] * 0.17, v[2] * 0.045]) + noise([v[0] * 0.13, v[1] * 0.4, v[2] * 0.13]) * 0.4);
      return mix(mix(mix(hex('#a9c1dc'), hex('#5f8bbd'), smooth(0.0, 0.32, e)), hex('#28497f'), smooth(0.22, 0.8, e)), hex('#dbe8f4'), clamp(glow * 0.75 + cloud * 0.4 * smooth(0.02, 0.15, e)));
    };
    const p = [q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)];
    face(sky, p, p.map(c));
  }
  out.push({ name: 'backdrop', mesh: merge([far, sky]), material: 'sky' }, ...markers());
  return out;
}
