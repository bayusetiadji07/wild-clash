/** Jungle Temple: pelataran kuil di hutan tropis saat matahari rendah. */
import { R, block, empty, face, kit, markers, rr, type ArenaNode } from './arena-kit.ts';
import { add, blob, clamp, cone, hex, merge, mix, mul, noise, norm, sculpt, smooth, sub, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

const stoneA = hex('#8f8c80'), stoneB = hex('#5c6463'), moss = hex('#4c7d2b'), sun = hex('#cdb48c');
export function stoneTint(p: V3, up: number, base: V3): V3 {
  const g = noise([p[0] * 1.1, p[1] * 1.1, p[2] * 1.1]) * 0.5 + noise([p[0] * 5, p[1] * 5, p[2] * 5]) * 0.25;
  return mix(mix(base, stoneB, clamp(0.3 + g)), moss, smooth(0.12, 0.5, g + (up > 0.5 ? 0.12 : -0.12)) * 0.75);
}
const leafA = hex('#2f7d32'), leafB = hex('#8fbf3a'), leafC = hex('#12432a');
/** Bilah daun melengkung, dua sisi. */
function frond(m: MeshData, root: V3, yaw: number, L: number, wid: number, rise: number, droop: number, tone = R(), notch = 0) {
  const N = 9, dir: V3 = [Math.sin(yaw), 0, Math.cos(yaw)], side: V3 = [dir[2], 0, -dir[0]];
  const mid = (t: number): V3 => add(root, add(mul(dir, L * t * (1 - 0.12 * t)), [0, rise * t - droop * t * t, 0]));
  const col = (t: number) => mix(mix(leafC, leafA, smooth(0, 0.5, t)), leafB, clamp(tone * 0.8 * t + 0.1));
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    const w = (t: number, k: number) => wid * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.05)) ** 0.7 * (notch && k ? 1 - notch : 1);
    const a = mid(t0), b = mid(t1);
    for (const s of [-1, 1]) {
      const p = add(a, add(mul(side, s * w(t0, 0)), [0, -w(t0, 0) * 0.35, 0])), q = add(b, add(mul(side, s * w(t1, 1)), [0, -w(t1, 1) * 0.35, 0]));
      const pts = s > 0 ? [a, p, q, b] : [a, b, q, p];
      const c = s > 0 ? [col(t0), mul(col(t0), 0.8), mul(col(t1), 0.8), col(t1)] : [col(t0), col(t1), mul(col(t1), 0.8), mul(col(t0), 0.8)];
      face(m, pts, c); face(m, pts.slice().reverse(), c.slice().reverse().map((k) => mul(k, 0.75)));
    }
  }
}
function palm(at: V3, h: number, lean: number): ArenaNode[] {
  const top: V3 = [lean, h, 0], bark: Paint = (p) => mix(hex('#6a5138'), hex('#3b2c20'), smooth(-0.2, 0.6, Math.sin(p[1] * 14)));
  const tr = sculpt([cone('', [0, -0.2, 0], [lean * 0.3, h * 0.5, 0], 0.19, 0.13, bark, 0.05), cone('', [lean * 0.3, h * 0.5, 0], top, 0.13, 0.1, bark, 0.05)], { cell: 0.07 });
  const m = empty(), n = 13;
  for (let i = 0; i < n; i++) frond(m, [0, 0, 0], (i / n) * 6.283 + rr(-0.15, 0.15), rr(1.7, 2.3), 0.26, rr(0.3, 1.0), rr(1.1, 1.9), R(), 0.35);
  return [{ name: `palmTrunk`, mesh: tr, material: 'bark', at }, { name: 'sway_palm', mesh: m, material: 'leaf', at: add(at, top) }];
}
function fern(at: V3, s: number): ArenaNode {
  const m = empty(), n = 11;
  for (let i = 0; i < n; i++) frond(m, [0, 0, 0], (i / n) * 6.283 + rr(-0.2, 0.2), rr(0.6, 1) * s, 0.13 * s, rr(0.6, 1.1) * s, rr(0.6, 1.0) * s);
  return { name: 'sway_fern', mesh: m, material: 'leaf', at };
}
function tree(at: V3, h: number): ArenaNode[] {
  const bark: Paint = (p) => mix(hex('#5b4632'), hex('#2f2a1c'), clamp(0.5 + noise([p[0] * 5, p[1] * 1.2, p[2] * 5])));
  const pr: Prim[] = [cone('', [0, 0, 0], [0.15, h, 0], 0.42, 0.28, bark, 0.2)];
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + rr(0, 0.5); pr.push(cone('', [0, 0.9, 0], [Math.cos(a) * 1.2, -0.15, Math.sin(a) * 1.1], 0.2, 0.08, bark, 0.25)); }
  const canopy: Prim[] = [];
  const leaf: Paint = (p) => mix(mix(leafC, leafA, smooth(-0.9, 0.5, p[1] + noise([p[0] * 3, p[1] * 3, p[2] * 3]) * 0.6)), leafB, smooth(0.3, 1.2, p[1] + noise([p[0] * 5, p[1] * 5, p[2] * 5]) * 0.7) * 0.7);
  for (let i = 0; i < 9; i++) canopy.push(blob('', [rr(-2, 2), rr(-0.5, 0.9), rr(-1.1, 1.1)], [rr(0.9, 1.3), rr(0.5, 0.8), rr(0.8, 1.1)], leaf, 0.3));
  const base = canopy.map((c) => c.d);
  const mesh = sculpt(canopy, { cell: 0.15, field: (p) => Math.min(...base.map((d) => d(p))) + noise([p[0] * 3.4, p[1] * 3.4, p[2] * 3.4]) * 0.16 });
  return [{ name: 'trunk', mesh: sculpt(pr, { cell: 0.11 }), material: 'bark', at }, { name: 'sway_canopy', mesh, material: 'leaf', at: add(at, [0.15, h + 0.3, 0]) }];
}
/** Kepala penjaga kuil: raut kucing besar bergaya totem. */
export function guardian(cell = 0.04): MeshData {
  const s: Paint = (p) => mul(stoneTint(p, p[1] > 1.6 ? 1 : 0, mix(stoneA, sun, 0.3)), 0.72);
  const dark: Paint = () => hex('#2b2a20');
  const pr: Prim[] = [blob('', [0, 0.9, 0], [0.85, 0.9, 0.7], s, 0.15), blob('', [0, 0.55, 0.55], [0.5, 0.36, 0.42], s, 0.12), blob('', [0, 0.8, 0.95], [0.2, 0.13, 0.12], s, 0.05),
    blob('', [0, 0.36, 0.86], [0.33, 0.07, 0.2], dark, 0.03)];
  for (const x of [-1, 1]) pr.push(blob('', [x * 0.62, 1.72, -0.05], [0.27, 0.33, 0.16], s, 0.08), blob('', [x * 0.35, 1.2, 0.56], [0.33, 0.11, 0.17], s, 0.05, [0, 0, x * 18]), blob('', [x * 0.32, 1.0, 0.62], [0.15, 0.1, 0.08], dark, 0.02),
    cone('', [x * 0.24, 0.42, 0.9], [x * 0.25, 0.12, 0.96], 0.07, 0.015, () => hex('#cfc7a6'), 0.02), ...[0, 1, 2].map((i) => cone('', [x * 0.62, 0.75 - i * 0.18, 0.3], [x * 1.0, 0.62 - i * 0.22, 0.1], 0.09, 0.03, s, 0.05)));
  return sculpt(pr, { cell, detail: 0.012 });
}

export function jungleTemple(): ArenaNode[] {
  Object.assign(kit, { seed: 11, shade: 1, tint: stoneTint, base: () => mix(stoneA, sun, R() * 0.35) });
  const out: ArenaNode[] = [];
  const stone = empty();
  const T = 0.92;
  for (let ix = -11; ix <= 11; ix++) for (let iz = -4; iz <= 3; iz++) {
    const ring = Math.abs(iz) <= 1 && Math.abs(ix) <= 6;
    block(stone, [ix * T + (iz % 2 ? T / 2 : 0), -0.15 + rr(-0.012, 0), iz * T], [T / 2 - 0.012, 0.15, T / 2 - 0.012], 0.02, mix(ring ? sun : stoneA, stoneA, R() * 0.6));
  }
  for (let ix = -12; ix <= 12; ix++) block(stone, [ix * 0.95, -0.55, 3.32], [0.46, 0.28, 0.4], 0.04);
  // Undakan dan kuil di belakang.
  kit.shade = 0.62;
  for (let s = 0; s < 5; s++) for (let ix = -3; ix <= 3; ix++) block(stone, [ix * 0.98 + (s % 2) * 0.2, 0.14 + s * 0.28, -5.6 - s * 0.5], [0.48, 0.14, 0.3], 0.025);
  const tier = (y: number, w: number, z: number, rows: number) => {
    for (let r = 0; r < rows; r++) for (let x = -w; x < w; x += 1.1) {
      const c: V3 = [x + 0.55 + (r % 2) * 0.35, y + 0.3 + r * 0.6, z];
      if (Math.abs(c[0]) < 1.25 && y < 3.4) continue; // pintu
      block(stone, c, [0.54, 0.29, 0.5], 0.045);
    }
    for (let x = -w - 0.2; x < w + 0.2; x += 1.4) block(stone, [x + 0.7, y + rows * 0.6 + 0.13, z + 0.12], [0.69, 0.13, 0.75], 0.04, sun);
  };
  tier(1.4, 4.4, -8.6, 4); tier(4.05, 3.3, -9.3, 2); tier(5.5, 2.2, -9.9, 2);
  for (const [w, y0, y1, z] of [[4.35, 0, 3.75, -8.9], [3.25, 3.75, 5.3, -9.6], [2.15, 5.3, 6.8, -10.2]]) for (const s of y0 ? [0] : [-1, 1]) {
    const a = s ? (s < 0 ? -w : 1.25) : -w, b = s ? (s < 0 ? -1.25 : w) : w, k = hex('#1d2420');
    face(stone, [[a, y0, z + 0.16], [b, y0, z + 0.16], [b, y1, z + 0.16], [a, y1, z + 0.16]], [k, k, k, k]);
  }
  // Pita pigmen tua: merah bata dan toska yang memudar.
  for (let i = 0; i < 14; i++) { const x = -3.9 + i * 0.6; if (Math.abs(x) > 1.7) block(stone, [x, 3.55, -8.0], [0.24, 0.13, 0.06], 0.02, i % 2 ? hex('#b2452c') : hex('#2f8f86')); }
  block(stone, [0, 3.98, -8.1], [1.7, 0.24, 0.5], 0.05, sun);
  for (const x of [-1.42, 1.42]) for (let r = 0; r < 4; r++) block(stone, [x, 1.72 + r * 0.55, -7.95], [0.27, 0.265, 0.3], 0.04, sun);
  for (const x of [-5.1, 5.1, -7.9, 7.9]) { // tiang, sebagian patah
    const n = Math.abs(x) > 6 ? 3 + Math.floor(R() * 2) : 6;
    block(stone, [x, 0.14, -5], [0.55, 0.16, 0.55], 0.04);
    for (let r = 0; r < n; r++) block(stone, [x + rr(-0.02, 0.02), 0.6 + r * 0.6, -5], [0.34, 0.295, 0.34], 0.09, undefined, rr(-0.08, 0.08));
    if (n === 6) block(stone, [x, 4.05, -5], [0.56, 0.15, 0.56], 0.05, sun);
  }
  // Tugu batas arena.
  kit.shade = 0.95;
  for (const x of [-1, 1]) { block(stone, [x * 7.15, 0.35, -1.7], [0.3, 0.42, 0.3], 0.06, sun); block(stone, [x * 7.15, 0.86, -1.7], [0.38, 0.09, 0.38], 0.04, sun); }
  for (let i = 0; i < 26; i++) { const x = rr(-11, 11), z = rr(-6.5, -4.2), s = rr(0.08, 0.28); if (Math.abs(x) > 4.6) block(stone, [x, s * 0.6, z], [s, s * 0.7, s], s * 0.25, undefined, rr(0, 3)); }
  out.push({ name: 'temple', mesh: stone, material: 'stone' });

  const g = guardian();
  out.push({ name: 'guardianL', mesh: g, material: 'stone', at: [-3.35, 0.35, -6.2] }, { name: 'guardianR', mesh: g, material: 'stone', at: [3.35, 0.35, -6.2] });
  for (const s of [-1, 1]) out.push({ name: `torch_${s < 0 ? 'L' : 'R'}`, material: 'glow', at: [s * 7.15, 1.08, -1.7], mesh: sculpt([cone('', [0, 0, 0], [0, 0.34, 0], 0.15, 0.03, hex('#ff9a2e'), 0.05)], { cell: 0.035 }) });
  for (const x of [-2.05, 2.05]) { // panji kain
    const m = empty(), N = 10, red = hex('#b81f26'), gold = hex('#f0b23a');
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      const q = (a: number, b: number): V3 => [-0.34 + a * 0.17, -(b / N) * 2.3 - (b === N ? 0.25 * (1 - Math.abs(a - 2) / 2) : 0), Math.sin(b * 0.9 + a * 1.2) * 0.05];
      const c = i === 0 || i === N - 1 || (i === 4 || i === 6) && k % 3 !== 0 || i === 5 && k % 3 === 0 ? gold : red, pts = [q(k, i + 1), q(k + 1, i + 1), q(k + 1, i), q(k, i)];
      face(m, pts, [c, c, c, c]); face(m, pts.slice().reverse(), [c, c, c, c]);
    }
    out.push({ name: 'sway_banner', mesh: m, material: 'leaf', at: [x, 3.75, -7.55] });
  }
  const door = empty();
  face(door, [[-1.2, 1.4, -8.3], [1.2, 1.4, -8.3], [1.2, 3.8, -8.3], [-1.2, 3.8, -8.3]], [hex('#ffb347'), hex('#ffb347'), hex('#3a1405'), hex('#3a1405')]);
  out.push({ name: 'doorGlow', mesh: door, material: 'glow' });

  for (const [x, z, h] of [[-8.6, -6.5, 5.2], [8.9, -6.2, 5.6], [-11.6, -9, 6.6], [11.8, -9.5, 6.4], [-6.6, -12.5, 7.4], [6.8, -13, 7.8]] as V3[]) out.push(...tree([x, 0, z], h));
  for (const [x, z, h, l] of [[-9.6, -3.6, 4.0, 0.7], [9.8, -3.4, 4.3, -0.8], [-5.7, -7.6, 5.4, -0.5], [5.9, -7.8, 5.2, 0.6]]) out.push(...palm([x, 0, z], h, l));
  for (const [x, z, s] of [[-7.9, -4.4, 1.2], [8.1, -4.3, 1.1], [-5.5, -4.9, 0.8], [5.4, -4.8, 0.85], [-9.8, -1.4, 1.2], [10, -1.2, 1.25], [-2.6, -5.2, 0.55], [2.7, -5.1, 0.6], [-8.9, 1.9, 0.9], [9, 1.8, 0.95]]) out.push(fern([x, 0, z], s));
  // Sulur menggantung dari ambang kuil.
  for (let i = 0; i < 12; i++) {
    const m = empty(), L = rr(0.7, 1.9);
    for (let k = 0; k < L * 9; k++) frond(m, [Math.sin(k * 0.9) * 0.04, -k * 0.11, 0], k * 2.4, 0.17, 0.05, 0.02, 0.1);
    out.push({ name: 'sway_vine', mesh: m, material: 'leaf', at: [rr(-4.2, 4.2), 4.0, -7.8] });
  }
  // Tanah hutan, bukit berlapis, dan kubah langit.
  const ground = empty(), G = 26;
  for (let i = 0; i < G; i++) for (let k = 0; k < 12; k++) {
    const q = (a: number, b: number): V3 => { const x = -26 + (a / G) * 52, z = -30 + (b / 12) * 40; return [x, -0.34 + noise([x * 0.4, 0, z * 0.4]) * 0.1, z]; };
    const p = [q(i, k + 1), q(i + 1, k + 1), q(i + 1, k), q(i, k)];
    face(ground, p, p.map((v) => mix(hex('#2d4a1e'), hex('#5a5a2c'), clamp(0.4 + noise([v[0], 1, v[2]]) * 0.6))));
  }
  out.push({ name: 'ground', mesh: ground, material: 'bark' });
  const hills = empty();
  [[-19, 4.6, '#5f9a62', 1.1], [-26, 7.2, '#92c08c', 0.7], [-34, 10.5, '#cfe0b4', 0.45]].forEach(([z, h, c, f], L) => {
    const top = (x: number) => (h as number) * (0.75 + 0.5 * noise([x * 0.11 * (f as number) * 2, L * 7, 0])) + noise([x * 1.3, L, 2]) * 0.5;
    for (let x = -44; x < 44; x += 0.8) face(hills, [[x, -1, z as number], [x + 0.8, -1, z as number], [x + 0.8, top(x + 0.8), z as number], [x, top(x), z as number]], [mul(hex(c as string), 1.15), mul(hex(c as string), 1.15), hex(c as string), hex(c as string)]);
  });
  const sky = empty(), Rs = 48;
  for (let i = 0; i < 32; i++) for (let k = 0; k < 12; k++) {
    const q = (a: number, b: number): V3 => { const t = (a / 32) * 6.283, u = -0.12 + (b / 12) * 1.69; return [Math.cos(u) * Math.sin(t) * Rs, Math.sin(u) * Rs, Math.cos(u) * Math.cos(t) * Rs]; };
    const c = (v: V3) => { const e = v[1] / Rs, s = norm(sub([-16, 11, -44], v)), d = Math.hypot(v[0] + 16, v[1] - 11, v[2] + 44) / Rs; void s; return mix(mix(hex('#ffe3a6'), hex('#6cc3d6'), smooth(0.02, 0.42, e)), mix(hex('#6cc3d6'), hex('#fff3cf'), smooth(0.75, 0.0, d)), smooth(0.85, 0.1, d)); };
    const p = [q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)];
    face(sky, p, p.map(c));
  }
  out.push({ name: 'backdrop', mesh: merge([hills, sky]), material: 'sky' });
  out.push(...markers());
  return out;
}
