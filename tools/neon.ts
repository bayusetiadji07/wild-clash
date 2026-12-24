/** Neon City: atap gedung pada malam hari, lampu neon, dan cakrawala kota berlapis. Semua papan lampu adalah bentuk buatan sendiri. */
import { R, block, empty, face, kit, markers, rr, type ArenaNode } from './arena-kit.ts';
import { add, blob, clamp, cone, hex, merge, mix, mul, noise, sculpt, smooth, sub, len, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

const slab = hex('#6d7488'), dark = hex('#30364a'), steel = hex('#8c95aa'), soot = hex('#1d2132'), rust = hex('#6b4a4a');
const cyan = hex('#2fe4ff'), pink = hex('#ff3fa8'), amber = hex('#ffb43a'), lime = hex('#8dff5a'), violet = hex('#9a5bff');
type P2 = [number, number];
/** Cahaya neon yang dipanggang ke warna permukaan di sekitarnya: [titik, warna, jangkauan, kuat]. */
const spill: [V3, V3, number, number][] = [];
export function tint(p: V3, up: number, base: V3): V3 {
  const g = noise([p[0] * 1.1, p[1] * 1.1, p[2] * 1.1]) * 0.5 + noise([p[0] * 5, p[1] * 5, p[2] * 5]) * 0.22;
  let c = mix(mix(base, dark, clamp(0.25 + g)), up > 0.5 ? steel : soot, smooth(0.15, 0.6, g) * 0.35);
  for (const [at, col, r, k] of spill) c = add(c, mul(col, k * Math.max(0, 1 - len(sub(p, at)) / r) ** 2));
  return c;
}

// ───────── tabung neon ─────────
/** Garis menyala menghadap kamera: inti hampir putih, tepi berwarna. */
export function tube(m: MeshData, a: V3, b: V3, w: number, c: V3) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, e = w * 0.7;
  const A: V3 = [a[0] - ux * e, a[1] - uy * e, a[2]], B: V3 = [b[0] + ux * e, b[1] + uy * e, b[2]], core = mix(c, [1, 1, 1], 0.5);
  const o = [-w, -w * 0.36, w * 0.36, w], cs = [c, core, core, c], at = (p: V3, k: number): V3 => [p[0] - uy * k, p[1] + ux * k, p[2]];
  for (let i = 0; i < 3; i++) face(m, [at(A, o[i]), at(B, o[i]), at(B, o[i + 1]), at(A, o[i + 1])], [cs[i], cs[i], cs[i + 1], cs[i + 1]]);
}
export const path = (m: MeshData, pts: P2[], at: V3, s: number, w: number, c: V3, close = false) => {
  for (let i = 0; i < pts.length - (close ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; tube(m, [at[0] + a[0] * s, at[1] + a[1] * s, at[2]], [at[0] + b[0] * s, at[1] + b[1] * s, at[2]], w, c); }
};
export const ring = (x: number, y: number, rx: number, ry = rx, n = 12): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * rx, y + Math.sin((i / n) * 6.2832) * ry]);
const GLYPH: Record<string, [number, P2[][]]> = {
  W: [1.1, [[[0, 1.4], [0.26, 0], [0.55, 0.95], [0.84, 0], [1.1, 1.4]]]],
  I: [0.1, [[[0.05, 0], [0.05, 1.4]]]],
  L: [0.75, [[[0, 1.4], [0, 0], [0.75, 0]]]],
  D: [0.9, [[[0, 0], [0, 1.4], [0.5, 1.4], [0.9, 1], [0.9, 0.4], [0.5, 0], [0, 0]]]],
  C: [0.9, [[[0.9, 1.12], [0.62, 1.4], [0.28, 1.4], [0, 1.1], [0, 0.3], [0.28, 0], [0.62, 0], [0.9, 0.28]]]],
  A: [1, [[[0, 0], [0.5, 1.4], [1, 0]], [[0.2, 0.52], [0.8, 0.52]]]],
  S: [0.88, [[[0.86, 1.16], [0.6, 1.4], [0.26, 1.4], [0, 1.14], [0.02, 0.9], [0.24, 0.73], [0.64, 0.67], [0.88, 0.48], [0.88, 0.24], [0.62, 0], [0.24, 0], [0, 0.24]]]],
  H: [0.88, [[[0, 0], [0, 1.4]], [[0.88, 0], [0.88, 1.4]], [[0, 0.7], [0.88, 0.7]]]],
};
function word(m: MeshData, text: string, cx: number, y: number, z: number, s: number, w: number, c: V3) {
  const gap = 0.34, W = [...text].reduce((a, k) => a + GLYPH[k][0] + gap, -gap) * s;
  let x = cx - W / 2;
  for (const k of text) { for (const st of GLYPH[k][1]) path(m, st, [x, y, z], s, w, c); x += (GLYPH[k][0] + gap) * s; }
}
export function paw(m: MeshData, x: number, y: number, z: number, s: number, c: V3, w = 0.035) {
  path(m, [[-0.34, -0.42], [-0.44, -0.18], [-0.22, 0.06], [0, 0.14], [0.22, 0.06], [0.44, -0.18], [0.34, -0.42], [0, -0.32]], [x, y, z], s, w, c, true);
  for (const [a, b] of [[-0.52, 0.2], [-0.2, 0.46], [0.2, 0.46], [0.52, 0.2]]) path(m, ring(a, b, 0.12, 0.17, 9), [x, y, z], s, w, c, true);
}

// ───────── gedung ─────────
/** Muka gedung menghadap kamera plus satu sisi yang menghadap ke tengah, dengan jendela menyala acak. */
function tower(m: MeshData, g: MeshData, x: number, z: number, w: number, d: number, y0: number, y1: number, o: { col: (p: V3, side: boolean) => V3; win: V3[]; lit: number; cell: number; dim: number }) {
  const x0 = x - w / 2, x1 = x + w / 2, s = x > 0 ? x0 : x1, ny = Math.max(2, Math.ceil((y1 - y0) / 1.6));
  for (let k = 0; k < ny; k++) {
    const a = y0 + ((y1 - y0) * k) / ny, b = y0 + ((y1 - y0) * (k + 1)) / ny;
    const f: V3[] = [[x0, a, z], [x1, a, z], [x1, b, z], [x0, b, z]], q: V3[] = x > 0 ? [[s, a, z - d], [s, a, z], [s, b, z], [s, b, z - d]] : [[s, a, z], [s, a, z - d], [s, b, z - d], [s, b, z]];
    face(m, f, f.map((p) => o.col(p, false))); face(m, q, q.map((p) => o.col(p, true)));
  }
  const nx = Math.max(1, Math.floor(w / o.cell)), nh = Math.floor((y1 - y0 - 0.4) / (o.cell * 1.25)), cw = w / nx;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nh; k++) {
    if (R() > o.lit) continue;
    const a = x0 + cw * (i + 0.24), b = x0 + cw * (i + 0.76), t = y1 - 0.45 - k * o.cell * 1.25, h = o.cell * 0.58;
    if (t - h < z * 0.09) continue; // tertutup tembok atap
    const c = mul(o.win[Math.floor(R() * o.win.length)], o.dim * rr(0.45, 1));
    face(g, [[a, t - h, z + 0.06], [b, t - h, z + 0.06], [b, t, z + 0.06], [a, t, z + 0.06]], [mul(c, 0.8), mul(c, 0.8), c, c]);
  }
}
/** Tandon air di atas kaki baja. */
function tank(): MeshData {
  const wood: Paint = (p) => mul(mix(rust, dark, clamp(0.35 + Math.sin(Math.atan2(p[0], p[2]) * 18) * 0.4 + noise([p[0] * 6, p[1] * 2, p[2] * 6]) * 0.4)), 0.95), iron: Paint = () => mul(dark, 0.9);
  const pr: Prim[] = [cone('', [0, 1.6, 0], [0, 3.1, 0], 0.95, 0.95, wood, 0.05), cone('', [0, 3.75, 0], [0, 4.55, 0], 0.98, 0.06, iron, 0.03)];
  for (const y of [1.5, 2.4, 3.2]) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832, b = ((i + 1) / 14) * 6.2832; pr.push(cone('', [Math.sin(a) * 0.97, y, Math.cos(a) * 0.97], [Math.sin(b) * 0.97, y, Math.cos(b) * 0.97], 0.035, 0.035, iron, 0.01)); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) pr.push(cone('', [a * 0.8, 0, b * 0.8], [a * 0.62, 1.2, b * 0.62], 0.06, 0.06, iron, 0.02));
  for (const b of [-1, 1]) pr.push(cone('', [-0.78, 0.15, b * 0.78], [0.66, 1, b * 0.66], 0.03, 0.03, iron, 0.01), cone('', [0.78, 0.15, b * 0.78], [-0.66, 1, b * 0.66], 0.03, 0.03, iron, 0.01));
  return sculpt(pr, { cell: 0.085 });
}
/** Mobil terbang jauh di latar: siluet gelap dengan lampu depan dan belakang. */
function car(c: V3): MeshData {
  const m = empty(), q = (x0: number, x1: number, y0: number, y1: number, z: number, col: V3) => face(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [col, col, col, col]);
  q(-0.7, 0.7, -0.12, 0.1, 0, hex('#171a30')); q(-0.4, 0.3, 0.1, 0.27, 0, hex('#262b4c'));
  q(0.52, 0.76, -0.06, 0.04, 0.03, hex('#fff2cf')); q(-0.76, -0.56, -0.06, 0.04, 0.03, hex('#ff3348')); q(-0.62, 0.62, -0.18, -0.13, 0.03, c);
  return m;
}

export function neonCity(): ArenaNode[] {
  spill.length = 0;
  for (const s of [-1, 1]) {
    const c = s < 0 ? cyan : pink;
    spill.push([[s * 7.15, 1.2, -1.5], c, 4.6, 0.55], [[s * 9.3, 2.4, -4.6], s < 0 ? pink : cyan, 4.2, 0.5], [[s * 10.4, 4, -9], s < 0 ? violet : amber, 5, 0.6]);
  }
  spill.push([[0, 3.4, -7.4], pink, 5.6, 0.4], [[-2.6, 0.2, -3.2], cyan, 3, 0.28], [[2.6, 0.2, -3.2], violet, 3, 0.3]);
  Object.assign(kit, { seed: 2077, shade: 1, tint, base: () => mix(slab, dark, R() * 0.35) });
  const out: ArenaNode[] = [], glow = empty(), floor = empty();

  // Lantai atap: panel beton basah. Garis neon menandai batas gerak yang sama dengan arena lain.
  for (let ix = -7; ix <= 7; ix++) for (let iz = -3; iz <= 5; iz++) {
    const x = ix * 1.12, z = iz * 0.98 - 0.02, mid = Math.abs(x) < 6 && Math.abs(z) < 1.2;
    block(floor, [x, -0.11, z], [0.545, 0.1, 0.475], 0.018, mid ? mix(slab, steel, 0.25 + R() * 0.3) : mix(slab, dark, R() * 0.5));
  }
  for (let ix = -3; ix <= 3; ix++) for (let iz = 0; iz < 3; iz++) block(floor, [ix * 2.4, -0.11, 6.5 + iz * 2.2], [1.18, 0.1, 1.08], 0.02, mix(slab, dark, 0.3 + R() * 0.4)); // hanya terlihat di layar tegak
  out.push({ name: 'floor', mesh: floor, material: 'wet' });
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, a: V3, b: V3) => face(glow, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [a, b, b, a]);
  const at = (x: number) => mix(cyan, pink, smooth(-5, 5, x));
  for (let i = -7; i < 7; i++) flat(i * 1.21, (i + 1) * 1.21, -3.2, 5.4, -0.1, mul(at(i * 1.21), 0.16), mul(at((i + 1) * 1.21), 0.16));
  for (let i = -5; i < 5; i++) for (const z of [-1.5, 1.5]) flat(i * 1.25, (i + 1) * 1.25, z - 0.028, z + 0.028, 0.012, mul(at(i * 1.25), 0.85), mul(at((i + 1) * 1.25), 0.85));
  for (const s of [-1, 1]) flat(s * 6.25 - 0.03, s * 6.25 + 0.03, -1.5, 1.5, 0.012, s < 0 ? cyan : pink, s < 0 ? cyan : pink);

  // Perlengkapan atap: tembok pinggir, pagar, mesin pendingin, pipa, rumah tangga.
  const roof = empty();
  kit.shade = 0.8;
  for (let i = -7; i <= 7; i++) block(roof, [i * 1.12, 0.13, -3.42], [0.55, 0.26, 0.2], 0.03);
  for (let i = -7; i <= 7; i++) block(roof, [i * 1.12, 0.62, -3.42], [0.03, 0.26, 0.03], 0.008, steel);
  block(roof, [0, 0.89, -3.42], [8.4, 0.03, 0.045], 0.01, steel);
  for (let i = -6; i < 6; i++) tube(glow, [i * 1.38, 0.43, -3.2], [(i + 1) * 1.38, 0.43, -3.2], 0.022, mul(at(i * 1.38 + 0.7), 0.8));
  const ac = (x: number, z: number, s: number, y = 0) => {
    block(roof, [x, y + 0.5 * s, z], [0.72 * s, 0.46 * s, 0.42 * s], 0.05, mix(steel, slab, R() * 0.6));
    const zf = z + 0.42 * s + 0.012, hub: V3 = [x - 0.2 * s, y + 0.5 * s, zf], c = ring(hub[0], hub[1], 0.33 * s, undefined, 16);
    for (let i = 0; i < 16; i++) { const a = c[i], b = c[(i + 1) % 16]; face(roof, [hub, [a[0], a[1], zf], [b[0], b[1], zf]], [soot, mul(soot, 0.6), mul(soot, 0.6)]); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047, q = 0.3 * s; face(roof, [[hub[0], hub[1], zf + 0.01], [hub[0] + Math.cos(a) * q, hub[1] + Math.sin(a) * q, zf + 0.01], [hub[0] + Math.cos(a + 0.45) * q, hub[1] + Math.sin(a + 0.45) * q, zf + 0.01]], [steel, mul(steel, 0.6), mul(steel, 0.45)]); }
    for (let i = 0; i < 4; i++) block(roof, [x + 0.45 * s, y + (0.26 + i * 0.16) * s, zf - 0.005], [0.17 * s, 0.03 * s, 0.02], 0.006, dark);
  };
  for (const s of [-1, 1]) { ac(s * 8.6, -2.7, 1); ac(s * 10.1, -2.9, 1.15); block(roof, [s * 9.4, 0.05, -1.3], [1.6, 0.05, 0.9], 0.02, dark); }
  ac(-8.6, -2.7, 0.8, 0.98);
  for (let i = 0; i < 4; i++) { const y = 0.14 + i * 0.16; block(roof, [10.9, y, -1.95], [2.2, 0.05, 0.05], 0.015, i % 2 ? rust : steel); }
  for (let r1 = 0; r1 < 4; r1++) for (let i = 0; i < 3; i++) block(roof, [11.4 + i * 1.02, 0.42 + r1 * 0.8, -4.6], [0.5, 0.39, 1], 0.03);
  block(roof, [12.4, 3.4, -4.6], [1.75, 0.1, 1.2], 0.03, steel);
  face(glow, [[11.15, 0.05, -3.57], [12, 0.05, -3.57], [12, 1.95, -3.57], [11.15, 1.95, -3.57]], [mul(amber, 0.5), mul(amber, 0.5), amber, amber]);
  // Pilar lampu di tepi panggung.
  kit.shade = 0.95;
  for (const x of [-1, 1]) { block(roof, [x * 7.15, 0.22, -1.7], [0.3, 0.24, 0.3], 0.04, steel); block(roof, [x * 7.15, 0.62, -1.7], [0.2, 0.2, 0.2], 0.03, dark); block(roof, [x * 7.15, 2.22, -1.7], [0.21, 0.06, 0.21], 0.02, steel); }
  // Rangka papan nama di seberang tembok.
  kit.shade = 0.55;
  for (const x of [-3.5, -1.2, 1.2, 3.5]) block(roof, [x, 0.6, -7.6], [0.07, 3.6, 0.07], 0.015, steel);
  for (const y of [2.42, 4.12]) block(roof, [0, y, -7.6], [3.7, 0.06, 0.06], 0.015, steel);
  out.push({ name: 'rooftop', mesh: roof, material: 'stone' }, { name: 'tank', mesh: tank(), material: 'stone', at: [-11.6, 0, -4.9] });
  word(glow, 'WILD', -2.16, 2.8, -7.46, 0.66, 0.056, cyan); word(glow, 'CLASH', 1.54, 2.8, -7.46, 0.66, 0.056, pink);
  path(glow, [[-3.72, 2.56], [3.72, 2.56]], [0, 0, -7.46], 1, 0.022, violet); path(glow, [[-3.72, 3.98], [3.72, 3.98]], [0, 0, -7.46], 1, 0.022, violet);

  // Gedung tetangga di kiri dan kanan, sedikit lebih rendah dan lebih tinggi dari atap ini.
  const near = empty();
  kit.shade = 0.6;
  const wall = (base: V3) => (p: V3, side: boolean) => mul(tint(p, 0, base), (side ? 0.4 : 0.62) * (0.55 + 0.45 * smooth(-5, 4, p[1])));
  const W1 = [hex('#ffd9a0'), hex('#ffc27a'), hex('#8fe9ff'), hex('#ff9fd4')];
  for (const [x, z, w, y1, b, lit] of [[-13.4, -9.4, 5.4, 8.2, rust, 0.4], [-7.6, -10.6, 4.4, 5.6, slab, 0.45], [13.6, -9.2, 5.6, 7.2, slab, 0.42], [7.9, -10.8, 4.2, 6.4, dark, 0.5], [-19.5, -8, 5, 10, dark, 0.35], [19.8, -8, 5, 9.4, rust, 0.35]] as [number, number, number, number, V3, number][]) {
    tower(near, glow, x, z, w, 5, -12, y1, { col: wall(b), win: W1, lit, cell: 0.5, dim: 0.72 });
    block(near, [x, y1 + 0.08, z - 1], [w / 2 + 0.14, 0.16, 1.25], 0.04, dark);
    for (let i = 0; i < 3; i++) block(near, [x + rr(-w / 3, w / 3), y1 + 0.55, z - rr(0.6, 1.6)], [rr(0.25, 0.6), rr(0.25, 0.5), 0.35], 0.04);
  }
  out.push({ name: 'neighbours', mesh: near, material: 'stone' });
  // Papan neon vertikal dan lambang di dinding gedung.
  const board = (x: number, y: number, z: number, w: number, h: number, c: V3) => { face(near, [[x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z]], [soot, soot, mul(soot, 1.5), mul(soot, 1.5)]); path(glow, [[-w, -h], [w, -h], [w, h], [-w, h]], [x, y, z + 0.04], 1, 0.04, c, true); };
  board(-8.75, 3.2, -10.3, 0.62, 1.95, pink); paw(glow, -8.75, 4.35, -10.2, 0.78, amber);
  for (let i = 0; i < 3; i++) { const y = 3.2 - i * 0.62; path(glow, [[-0.34, y - 0.2], [0, y + 0.16], [0.34, y - 0.2]], [-8.75, 0, -10.2], 1, 0.045, i % 2 ? pink : cyan); }
  board(9.1, 3.5, -10.5, 0.7, 2.1, cyan);
  for (let i = 0; i < 3; i++) path(glow, [[-0.32 + i * 0.3, 1.0], [-0.42 + i * 0.3, 0.2], [-0.24 + i * 0.3, -0.7]], [9.22, 4.2, -10.4], 1, 0.05 - Math.abs(i - 1) * 0.008, pink);
  path(glow, ring(0, 0, 0.36, 0.36, 14), [9.1, 2.35, -10.4], 1, 0.045, lime, true); path(glow, [[-0.16, -0.18], [0, 0.2], [0.16, -0.18]], [9.1, 2.35, -10.4], 1, 0.04, lime, true);
  for (const [x, y, z, w, c] of [[-13.4, 7.5, -9.25, 2.3, violet], [13.6, 6.5, -9.05, 2.4, amber], [-6.6, 5.0, -10.45, 0.9, lime]] as [number, number, number, number, V3][]) for (let i = 0; i < 3; i++) path(glow, [[-w, -i * 0.2], [w - i * 0.5, -i * 0.2]], [x, y, z], 1, 0.035, c);
  out.push({ name: 'neon', mesh: glow, material: 'glow' });

  for (const s of [-1, 1]) {
    const c = s < 0 ? cyan : pink, hot = mix(c, [1, 1, 1], 0.7);
    out.push({ name: `torch_${s < 0 ? 'L' : 'R'}`, material: 'glow', at: [s * 7.15, 0.82, -1.7], mesh: sculpt([
      cone('', [0, 0.06, 0], [0, 1.28, 0], 0.075, 0.075, hot, 0.02), ...[0.12, 0.42, 0.72, 1.02, 1.24].map((y) => blob('', [0, y, 0], [0.135, 0.032, 0.135], c, 0.02))], { cell: 0.03 }) });
  }
  // Untaian lampu dan panji yang bergoyang.
  for (const s of [-1, 1]) {
    const m = empty(), N = 9, a = s < 0 ? hex('#123c5c') : hex('#5a1240'), b = s < 0 ? cyan : pink;
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      const q = (u: number, v: number): V3 => [-0.34 + u * 0.17, -(v / N) * 1.9, Math.sin(v * 0.8 + u) * 0.05], mark = i === 0 || i === N - 1 || ((i === 4 || i === 3) && Math.abs(k - 1.5) < 1) || (i === 5 && Math.abs(k - 1.5) > 1), c = mark ? mul(b, 0.85) : a, p = [q(k, i + 1), q(k + 1, i + 1), q(k + 1, i), q(k, i)];
      face(m, p, [c, c, c, c]); face(m, p.slice().reverse(), [c, c, c, c]);
    }
    out.push({ name: 'sway_banner', mesh: m, material: 'leaf', at: [s * 5.1, 3.5, -7.4] });
  }
  for (const [x, z] of [[-5.1, -7.4], [5.1, -7.4]]) { const m = empty(); kit.shade = 0.55; block(m, [0, 0, 0], [0.05, 3.75, 0.05], 0.012, steel); block(m, [0, 3.7, 0], [0.45, 0.03, 0.03], 0.008, steel); out.push({ name: 'mast', mesh: m, material: 'stone', at: [x, -0.2, z - 0.28] }); }
  [cyan, pink, amber, lime].forEach((c, i) => out.push({ name: `fly_${i}`, mesh: car(c), material: 'glow', at: [-18 + i * 11, 3.6 + ((i * 1.7) % 3.4), -17 - i * 1.6] }));

  // Cakrawala tiga lapis; makin jauh makin larut dalam kabut ungu supaya siluet petarung menonjol.
  const far = empty(), lights = empty(), haze = hex('#b0529c');
  const layer = (z: number, n: number, lo: number, hi: number, base: V3, fog: number, lit: number, cell: number, dim: number) => {
    const span = 34 - z * 0.42;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = -span / 1.15 + (u * 2 * span) / 1.15 + rr(-0.6, 0.6), w = ((2 * span) / n) * rr(0.62, 1.05), y1 = rr(lo, hi) * (1 - 0.38 * Math.exp(-((x / 7) ** 2)));
      const col = (p: V3, side: boolean) => mul(mix(base, haze, clamp(fog + smooth(4, -5, p[1]) * 0.55)), side ? 0.78 : 1);
      tower(far, lights, x, z + rr(-1.2, 1.2), w, 2.4, -16, y1, { col, win: W1, lit, cell, dim });
      const cap = (hw: number, a: number, b: number) => { const c0 = col([x, a, z], false), zz = z - 0.6; face(far, [[x - hw, a, zz], [x + hw, a, zz], [x + hw, b, zz], [x - hw, b, zz]], [c0, c0, c0, c0]); };
      if (R() > 0.4) cap(w * 0.3, y1 - 0.1, y1 + rr(0.5, 1.4));
      if (R() > 0.55) { cap(0.05, y1, y1 + rr(1.6, 3.2)); }
      if (R() > 0.72) { const c = [cyan, pink, violet, amber][Math.floor(R() * 4)], h = rr(1.2, 3), xx = x + rr(-w / 3, w / 3); tube(lights, [xx, y1 - 0.5 - h, z + 1.6], [xx, y1 - 0.5, z + 1.6], 0.09, mul(c, dim)); }
    }
  };
  layer(-41, 30, 6.5, 15.5, hex('#6d4796'), 0.46, 0.24, 0.8, 0.72);
  layer(-31, 24, 3, 10, hex('#43307a'), 0.22, 0.36, 0.62, 0.8);
  layer(-22, 18, 0.2, 5.6, hex('#29235a'), 0.06, 0.4, 0.46, 0.95);
  // Menara penyiar di tengah-kiri sebagai tengara.
  for (let k = 0; k < 9; k++) { const y = 6 + k * 1.5, h = 1.7 - k * 0.17, c = mix(hex('#6a4694'), haze, 0.25); for (const s of [-1, 1]) face(far, [[-13 + s * h - 0.09, y, -36], [-13 + s * h + 0.09, y, -36], [-13 + s * (h - 0.17) + 0.09, y + 1.5, -36], [-13 + s * (h - 0.17) - 0.09, y + 1.5, -36]], [c, c, c, c]); tube(lights, [-13 - h, y, -35.9], [-13 + h, y, -35.9], 0.07, mul(k % 2 ? pink : cyan, 0.8)); }
  const sky = empty(), Rs = 56, moon: V3 = [13, 17.5, -49];
  for (let i = 0; i < 40; i++) for (let k = 0; k < 16; k++) {
    const q = (a: number, b: number): V3 => { const t = (a / 40) * 6.2832, u = -0.3 + (b / 16) * 1.87; return [Math.cos(u) * Math.sin(t) * Rs, Math.sin(u) * Rs, Math.cos(u) * Math.cos(t) * Rs]; };
    const c = (v: V3): V3 => {
      const e = v[1] / Rs, n = noise([v[0] * 0.08, v[1] * 0.22, v[2] * 0.08]) * 0.5 + noise([v[0] * 0.2, v[1] * 0.5, v[2] * 0.2]) * 0.25, halo = smooth(0.4, 0.02, len(sub(v, moon)) / Rs);
      return add(mix(mix(mix(hex('#d8609e'), hex('#6a3a96'), smooth(-0.02, 0.24, e)), hex('#1c1a48'), smooth(0.16, 0.62, e + n * 0.22)), hex('#a35ab0'), clamp(n * 0.9) * smooth(0.5, 0.1, e)), mul(hex('#7fa6ff'), halo * 0.32));
    };
    const p = [q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)];
    face(sky, p, p.map(c));
  }
  const disc = ring(moon[0], moon[1], 3, 3, 40), mc = (x: number, y: number): V3 => mix(hex('#eef4ff'), hex('#a9b6ea'), clamp(0.3 + noise([x * 0.8, y * 0.8, 3]) * 1.1));
  for (let r1 = 0; r1 < 4; r1++) for (let i = 0; i < 40; i++) {
    const q = (k: number, f: number): V3 => [moon[0] + (disc[k % 40][0] - moon[0]) * f, moon[1] + (disc[k % 40][1] - moon[1]) * f, moon[2]], p = [q(i, r1 / 4), q(i, (r1 + 1) / 4), q(i + 1, (r1 + 1) / 4), q(i + 1, r1 / 4)];
    face(sky, p, p.map((v) => mc(v[0], v[1])));
  }
  for (let i = 0; i < 90; i++) { const x = rr(-46, 46), y = rr(15, 34), s = rr(0.04, 0.1); face(sky, [[x - s, y, -44], [x, y - s, -44], [x + s, y, -44], [x, y + s, -44]], [1, 1, 1, 1].map(() => mul([1, 1, 1], rr(0.4, 0.9)))); }
  out.push({ name: 'backdrop', mesh: merge([far, lights, sky]), material: 'sky' }, ...markers());
  return out;
}
