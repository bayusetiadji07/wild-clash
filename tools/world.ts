/**
 * Empat wilayah dunia jelajah. Letak benda datang dari packages/client/src/world/maps.ts; berkas ini membuat bentuknya:
 * tanah, jalan, kolam, langit, dan satu model untuk tiap jenis benda (`prop_<jenis>`) yang digandakan oleh client.
 */
import { RADIUS, gapOf, heightAt, hum, region, toPath, type Region, type Spot } from '../packages/client/src/world/maps.ts';
import { R, block, empty, face, kit, rr, type ArenaNode } from './arena-kit.ts';
import { guardian, stoneTint } from './arena.ts';
import { pine, post, side, tint as frostTint } from './frost.ts';
import { hexCol, tint as lavaTint } from './lava.ts';
import { paw, tint as neonTint, tube } from './neon.ts';
import { add, blob, clamp, cone, hex, mix, mul, noise, norm, sculpt, smooth, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

type Tint = (p: V3, up: number, base: V3) => V3;
interface Style {
  chapter: number; tint: Tint; base: V3; trim: V3; accent: V3; glow: V3;
  /** Warna tanah: [utama, variasi, jalan, tebing]. */
  soil: [V3, V3, V3, V3]; slab: V3 | null;
  /** Langit: [cakrawala, tengah, puncak]. */
  sky: [V3, V3, V3]; props: (s: Style) => ArenaNode[]; far: (m: MeshData, s: Style) => void;
}
const TAU = Math.PI * 2;
const prop = (kind: string, material: ArenaNode['material'], mesh: MeshData): ArenaNode => ({ name: `prop_${kind}`, mesh, material });
/** Benda bubut halus dari profil [jari-jari, tinggi], bawah ke atas. */
function lathe(m: MeshData, prof: [number, number][], n: number, col: (p: V3) => V3, at: V3 = [0, 0, 0]) {
  const b = m.pos.length / 3, W = n + 1, L = prof.length - 1;
  prof.forEach(([r, y], k) => {
    const [r0, y0] = prof[Math.max(0, k - 1)], [r1, y1] = prof[Math.min(L, k + 1)];
    for (let i = 0; i <= n; i++) { const c = Math.cos((i / n) * TAU), s = Math.sin((i / n) * TAU), p: V3 = [at[0] + c * r, at[1] + y, at[2] + s * r]; m.pos.push(...p); m.nor.push(...norm([c * (y1 - y0), -(r1 - r0), s * (y1 - y0)])); m.col.push(...col(p)); }
  });
  for (let k = 0; k < L; k++) for (let i = 0; i < n; i++) { const a = b + k * W + i; m.idx.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); }
}
/** Rumpun bilah tipis; dilihat dari dua sisi (bahan foliage). */
function blades(n: number, L: [number, number], w: number, lean: number, lo: V3, hi: V3): MeshData {
  const m = empty();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rr(-0.4, 0.4), h = rr(...L), l = lean * rr(0.5, 1.2) * h, r = rr(0.02, 0.14), d: V3 = [Math.sin(a), 0, Math.cos(a)], sd: V3 = [d[2], 0, -d[0]], b = m.pos.length / 3, tone = R();
    for (let k = 0; k <= 3; k++) {
      const t = k / 3, c = add(mul(d, r + l * t * t), [0, h * t * (1 - 0.25 * t * lean), 0]), ww = w * (1 - t) ** 0.8, col = mix(lo, hi, clamp(t * 0.85 + tone * 0.25));
      for (const s of k === 3 ? [0] : [-1, 1]) { m.pos.push(...add(c, mul(sd, s * ww))); m.nor.push(...norm([d[0] * 0.35, 1, d[2] * 0.35])); m.col.push(...col); }
    }
    m.idx.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 5, b + 2, b + 5, b + 4, b + 4, b + 5, b + 6);
  }
  return m;
}
/** Daun lebar bertulang tengah, tipis (bahan foliage). */
function leaves(n: number, L: [number, number], w: number, rise: number, droop: number, lo: V3, hi: V3, root: V3 = [0, 0, 0]): MeshData {
  const m = empty(), N = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rr(-0.25, 0.25), l = rr(...L), d: V3 = [Math.sin(a), 0, Math.cos(a)], sd: V3 = [d[2], 0, -d[0]], b = m.pos.length / 3, up = rise * rr(0.7, 1.2), tone = R() * 0.5;
    for (let k = 0; k <= N; k++) {
      const t = k / N, ww = w * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.8, c = add(root, add(mul(d, l * t), [0, (up * t - droop * t * t) * l, 0])), col = mix(lo, hi, clamp(t * 0.7 + tone));
      for (const s of [-1, 0, 1]) { m.pos.push(...add(c, add(mul(sd, s * ww), [0, -Math.abs(s) * ww * 0.35, 0]))); m.nor.push(...norm([sd[0] * s * 0.4, 1, sd[2] * s * 0.4])); m.col.push(...mul(col, s ? 0.86 : 1.06)); }
    }
    for (let k = 0; k < N; k++) for (const s of [0, 1]) { const q = b + k * 3 + s; m.idx.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  }
  return m;
}
/** Bongkah batu berlekuk. */
function boulder(tint: Tint, base: V3, squash = 0.75, top?: V3): MeshData {
  const paint: Paint = (p) => { const c = mul(tint(p, p[1] > 0.45 ? 1 : 0, base), 0.72 + 0.3 * smooth(-0.2, 0.7, p[1])); return top ? mix(c, top, smooth(0.38, 0.55, p[1] + noise([p[0] * 4, 0, p[2] * 4]) * 0.18)) : c; };
  const pr = [blob('', [0, 0.18, 0], [0.78, 0.62 * squash, 0.66], paint, 0.2), blob('', [0.3, 0.12, 0.25], [0.5, 0.42 * squash, 0.45], paint, 0.2), blob('', [-0.34, 0.08, -0.2], [0.45, 0.35 * squash, 0.42], paint, 0.2)], d = pr.map((q) => q.d);
  return sculpt(pr, { cell: 0.15, field: (p) => Math.min(...d.map((f) => f(p))) + noise([p[0] * 2.6, p[1] * 2.6, p[2] * 2.6]) * 0.14 });
}

/* ---------- benda di semua wilayah ---------- */
const bronze = hex('#c58a3a');
const bellPaint = (p: V3): V3 => mix(bronze, hex('#5f7f6c'), smooth(0.1, 0.5, noise([p[0] * 5, p[1] * 5, p[2] * 5]) + 0.15));
function common(s: Style): ArenaNode[] {
  const { glow, accent, base, trim } = s, out: ArenaNode[] = [];
  // Tugu miring yang mengelilingi pecahan, dengan aksara menyala di sisi dalamnya.
  const mono = empty(), rune = empty();
  block(mono, [0, 0.16, 0], [0.5, 0.18, 0.4], 0.05, trim);
  for (let i = 0; i < 4; i++) block(mono, [0, 0.62 + i * 0.6, -i * 0.05], [0.36 - i * 0.045, 0.295, 0.25 - i * 0.03], 0.06, base);
  block(mono, [0, 2.86, -0.18], [0.16, 0.16, 0.13], 0.06, trim);
  for (let i = 0; i < 4; i++) { const z = 0.262 - i * 0.082, y = 0.62 + i * 0.6; tube(rune, [-0.12, y - 0.13, z], [i % 2 ? 0.12 : -0.02, y + 0.13, z], 0.025, glow); tube(rune, [0.1, y - 0.12, z], [i % 2 ? -0.02 : 0.12, y + 0.05, z], 0.025, glow); }
  out.push(prop('monolith', 'stone', mono), prop('monolith', 'glow', rune));
  // Panji tanda tempat duel.
  const pole = empty(), cloth = empty();
  post(pole, [0, 0, 0], [0, 3.3, 0], 0.055, 0.045, 7, () => mul(trim, 0.6)); post(pole, [0, 0, 0], [0, 0.16, 0], 0.24, 0.17, 7, () => mul(base, 0.8));
  block(pole, [0, 3.2, 0], [0.62, 0.035, 0.035], 0.01, mul(trim, 0.6)); post(pole, [0, 3.3, 0], [0, 3.55, 0], 0.09, 0.01, 6, () => mul(bronze, 1.1));
  for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) {
    const q = (a: number, b: number): V3 => [-0.5 + a * 0.25, 3.16 - (b / 7) * 1.9 - (b === 7 ? 0.24 * (1 - Math.abs(a - 2) / 2) : 0), 0.05 + Math.sin(b * 0.9 + a) * 0.04], c = i === 0 || i === 6 || ((i === 3) && (k === 1 || k === 2)) ? bronze : accent;
    face(cloth, [q(k, i + 1), q(k + 1, i + 1), q(k + 1, i), q(k, i)], [c, c, c, c]);
  }
  out.push(prop('banner', 'bark', pole), prop('banner', 'foliage', cloth));
  // Api unggun dan tenda: tempat mulai.
  const camp = empty();
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; block(camp, [Math.sin(a) * 0.52, 0.09, Math.cos(a) * 0.52], [0.14, 0.11, 0.12], 0.05, base, a); }
  const logs = sculpt([0, 1, 2, 3].map((i) => cone('', [Math.sin(i * 1.6) * 0.42, 0.06, Math.cos(i * 1.6) * 0.42], [-Math.sin(i * 1.6) * 0.1, 0.42, -Math.cos(i * 1.6) * 0.1], 0.075, 0.055, () => hex('#4a3322'), 0.02)), { cell: 0.06 });
  out.push(prop('fire', 'stone', camp), prop('fire', 'bark', logs), prop('fire', 'glow', sculpt([cone('', [0, 0.12, 0], [0, 0.72, 0], 0.2, 0.03, hex('#ff9a2e'), 0.05), cone('', [0.1, 0.1, 0.06], [0.16, 0.48, 0.08], 0.12, 0.02, hex('#ffd05a'), 0.05)], { cell: 0.06 })));
  const tent = empty(), poles = empty(), T = accent, dk = mul(accent, 0.55);
  for (const x of [-1, 1]) side(tent, [[0, 1.75, 1.3], [0, 1.6, -1.3], [x * 1.15, 0, -1.4], [x * 1.25, 0, 1.4]], [T, mul(T, 0.8), dk, mul(T, 0.7)], [x, 0.6, 0]);
  side(tent, [[-1.15, 0, -1.4], [1.15, 0, -1.4], [0, 1.6, -1.3]], [dk, dk, mul(T, 0.7)], [0, 0, -1]);
  for (const x of [-1, 1]) { post(poles, [x * 1.1, 0, 1.36], [-x * 0.09, 1.98, 1.3], 0.04, 0.035, 5, () => hex('#5b4632')); }
  block(poles, [0, 0.07, 0.1], [0.42, 0.06, 0.95], 0.03, mix(accent, [1, 1, 1], 0.45)); block(poles, [0, 0.17, -0.65], [0.3, 0.07, 0.15], 0.05, hex('#d9cbb0'));
  out.push(prop('tent', 'foliage', tent), prop('tent', 'bark', poles));

  // Gerbang lonceng.
  const gate = empty();
  for (const x of [-1, 1]) {
    block(gate, [x * 3.75, 0.35, 0], [1.35, 0.4, 1.15], 0.09, trim);
    for (let i = 0; i < 6; i++) block(gate, [x * (3.75 - i * 0.04), 1.2 + i * 0.86, 0], [0.98 - i * 0.05, 0.42, 0.82 - i * 0.03], 0.08, base);
    block(gate, [x * 3.5, 6.2, 0], [1.05, 0.24, 0.95], 0.07, trim);
    for (let i = 0; i < 3; i++) block(gate, [x * (5.3 + i * 1.15), 0.8 - i * 0.18, -0.2], [0.62, 0.85 - i * 0.2, 0.55], 0.1, base);
  }
  block(gate, [0, 6.75, 0], [4.9, 0.34, 0.9], 0.08, base); block(gate, [0, 7.25, 0], [4.3, 0.2, 1.05], 0.06, trim); block(gate, [0, 7.65, 0], [2.4, 0.22, 0.7], 0.08, base); block(gate, [0, 8.05, 0], [0.7, 0.3, 0.5], 0.1, trim);
  for (const x of [-1, 1]) block(gate, [x * 5, 7.35, 0], [0.32, 0.55, 0.32], 0.1, trim);
  for (let i = 0; i < 5; i++) block(gate, [0, 0.03, 1.2 + i * 0.7], [2.3 - i * 0.12, 0.04, 0.32], 0.02, trim);
  const bell = empty();
  lathe(bell, [[0.78, 0], [0.74, 0.08], [0.62, 0.3], [0.55, 0.62], [0.5, 0.92], [0.36, 1.12], [0.12, 1.22], [0.08, 1.4]], 20, bellPaint, [0, 4.95, 0]);
  lathe(bell, [[0.06, 1.3], [0.6, 0.55], [0.66, 0.1], [0.76, 0.01]].map(([r, y]): [number, number] => [r, y]).reverse(), 20, () => hex('#2b2118'), [0, 4.95, 0]);
  lathe(bell, [[0, -0.12], [0.13, -0.05], [0.13, 0.08], [0.03, 0.2], [0.03, 0.9]], 8, () => hex('#4a3a28'), [0, 4.95, 0]);
  out.push(prop('gate', 'stone', gate), prop('gate', 'bark', bell));
  // Segel gerbang (hilang saat terbuka) dan cahaya di baliknya.
  const seal = empty(), light = empty(), marks = empty();
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) block(seal, [x * 1.32, 0.6 + i * 1.05, -0.35], [1.3, 0.52, 0.2], 0.05, mul(base, 0.8));
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = ((i + 1) / 24) * TAU; tube(marks, [Math.cos(a) * 1.5, 2.9 + Math.sin(a) * 1.5, -0.1], [Math.cos(b) * 1.5, 2.9 + Math.sin(b) * 1.5, -0.1], 0.05, glow); }
  for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + (k / 3) * TAU, c: V3 = [Math.cos(a) * 0.72, 2.9 + Math.sin(a) * 0.72, -0.1]; for (let i = 0; i < 4; i++) { const p = (i / 4) * TAU + a, q = ((i + 1) / 4) * TAU + a; tube(marks, [c[0] + Math.cos(p) * 0.3, c[1] + Math.sin(p) * 0.42, c[2]], [c[0] + Math.cos(q) * 0.3, c[1] + Math.sin(q) * 0.42, c[2]], 0.04, glow); } }
  for (let i = 0; i < 8; i++) { const y = i * 0.72, w = 2.75, a = mix(mix(glow, [1, 1, 1], 0.55), mul(glow, 0.7), i / 8), b = mix(mix(glow, [1, 1, 1], 0.55), mul(glow, 0.7), (i + 1) / 8); face(light, [[-w, y, -0.5], [w, y, -0.5], [w, y + 0.72, -0.5], [-w, y + 0.72, -0.5]], [a, a, b, b]); }
  out.push({ name: 'gate_seal', mesh: seal, material: 'stone' }, { name: 'gate_marks', mesh: marks, material: 'glow' }, { name: 'gate_light', mesh: light, material: 'glow' });

  // Pecahan lonceng dan buah.
  const shard = sculpt([blob('', [0, 0, 0], [0.24, 0.42, 0.1], (p) => mix(hex('#ffcf5a'), hex('#fff6cf'), smooth(-0.3, 0.4, p[1])), 0.03, [0, 0, 18]), cone('', [-0.1, -0.2, 0], [-0.3, -0.42, 0], 0.09, 0.01, hex('#ffb52e'), 0.03), cone('', [0.12, 0.2, 0], [0.32, 0.5, 0], 0.1, 0.01, hex('#ffe9a0'), 0.03)], { cell: 0.06 });
  out.push({ name: 'item_shard', mesh: shard, material: 'glow' });
  const fruit = sculpt([blob('', [0, 0.05, 0], [0.2, 0.2, 0.2], (p) => mix(hex('#ff5a2e'), hex('#ffd23f'), smooth(-0.1, 0.2, p[1])), 0.04), blob('', [0.13, -0.05, 0.08], [0.14, 0.14, 0.14], hex('#ff7a2e'), 0.03), cone('', [0, 0.2, 0], [0.05, 0.38, 0], 0.025, 0.02, hex('#6b4a2a'), 0.02), blob('', [0.15, 0.33, 0], [0.13, 0.03, 0.06], hex('#5fbf3a'), 0.02)], { cell: 0.05 });
  out.push({ name: 'item_fruit', mesh: fruit, material: 'glow' });
  return out;
}
function brokenWall(s: Style, cap?: V3): ArenaNode {
  const m = empty();
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
    const x = -1.6 + i * 0.64 + (r % 2) * 0.3;
    if (Math.abs(x) > 1.95 - r * 0.3 * (i > 2 ? 1.5 : 0.6)) continue;
    block(m, [x, 0.24 + r * 0.5, rr(-0.03, 0.03)], [0.31, 0.24, 0.32], 0.05, r === 3 && cap ? cap : s.base, rr(-0.05, 0.05));
  }
  for (let i = 0; i < 4; i++) block(m, [rr(0.6, 2.2), 0.12, rr(0.5, 0.95)], [0.2, 0.14, 0.17], 0.05, s.base, rr(0, 3));
  return prop('wall', 'stone', m);
}
function column(s: Style, n: number): ArenaNode {
  const m = empty();
  block(m, [0, 0.14, 0], [0.55, 0.17, 0.55], 0.05, s.trim);
  for (let i = 0; i < n; i++) post(m, [rr(-0.03, 0.03), 0.3 + i * 0.62, 0], [rr(-0.03, 0.03), 0.3 + (i + 1) * 0.62 - 0.02, 0], 0.36, 0.35, 9, (p, t, k) => mul(s.tint(p, k < 0 ? 1 : 0, s.base), 0.7 + 0.25 * t + (k % 2 ? 0.05 : 0)));
  block(m, [0.75, 0.2, 0.35], [0.33, 0.24, 0.3], 0.1, s.base, 0.7);
  return prop('pillar', 'stone', m);
}

/* ---------- benda khas tiap wilayah ---------- */
const jungle = (s: Style): ArenaNode[] => {
  const lo = hex('#1f5228'), hi = hex('#8fc046'), face3 = guardian(0.085);
  // Pohon besar berakar banir, dan palem. Dibuat ringan karena puluhan terlihat sekaligus.
  const bark = (p: V3): V3 => mix(hex('#6a5138'), hex('#30281c'), clamp(0.45 + noise([p[0] * 4, p[1] * 1.3, p[2] * 4]))), trunk = empty(), pt = empty();
  const limb = (m: MeshData, a: V3, b: V3, r0: number, r1: number) => post(m, a, b, r0, r1, 7, (p, _t, k) => mul(bark(p), 0.8 + (k % 2) * 0.16), false);
  limb(trunk, [0, -0.4, 0], [0.06, 1, 0], 0.62, 0.36); limb(trunk, [0.06, 1, 0], [0.12, 5, 0], 0.36, 0.26);
  for (let i = 0; i < 5; i++) { const a = i * 1.26; limb(trunk, [Math.sin(a) * 1.05, -0.3, Math.cos(a) * 1.05], [Math.sin(a) * 0.18, 1.35, Math.cos(a) * 0.18], 0.2, 0.09); }
  for (let i = 0; i < 3; i++) { const a = 0.7 + i * 2.1; limb(trunk, [0.1, 3.7, 0], [Math.sin(a) * 1.5, 5.1, Math.cos(a) * 1.5], 0.16, 0.08); }
  const leaf: Paint = (p) => mix(mix(hex('#12432a'), hex('#2f7d32'), smooth(-0.9, 0.7, p[1] - 5.4 + noise([p[0] * 2, p[1] * 2, p[2] * 2]) * 0.7)), hex('#8fbf3a'), smooth(0.2, 1.5, p[1] - 5.4 + noise([p[0] * 3, p[1] * 3, p[2] * 3]) * 0.8) * 0.75);
  const crown = [[0, 6.3, 0, 1.7], [1.5, 5.6, 0.5, 1.45], [-1.2, 5.7, 1.1, 1.5], [-0.8, 5.5, -1.4, 1.5], [0.9, 5.8, -1.2, 1.35]].map(([x, y, z, r]) => blob('', [x, y, z], [r, r * 0.62, r], leaf, 0.35)), cd = crown.map((c) => c.d);
  const canopy = sculpt(crown, { cell: 0.42, field: (p) => Math.min(...cd.map((d) => d(p))) + noise([p[0] * 1.9, p[1] * 1.9, p[2] * 1.9]) * 0.3 });
  for (let i = 0; i < 7; i++) { const q = (t: number): V3 => [0.75 * t * t, 3.9 * t - 0.2, 0]; limb(pt, q(i / 7), q((i + 1) / 7), 0.19 - i * 0.012, 0.165 - i * 0.012); }
  return [
    prop('tree', 'bark', trunk), prop('tree', 'leaf', canopy), prop('palm', 'bark', pt), prop('palm', 'foliage', leaves(13, [1.7, 2.3], 0.27, 0.42, 0.95, hex('#1f6a2e'), hex('#a4cc4a'), [0.75, 3.68, 0])), prop('rock', 'stone', boulder(s.tint, s.base)), column(s, 4), brokenWall(s, s.trim),
    prop('fern', 'foliage', leaves(10, [0.6, 0.95], 0.13, 0.95, 0.85, lo, hi)), prop('grass', 'foliage', blades(13, [0.28, 0.62], 0.035, 0.55, hex('#2f6a2c'), hex('#b4cf5a'))),
    prop('face', 'stone', face3),
  ];
};
const neonC = { cyan: hex('#2fe4ff'), pink: hex('#ff3fa8'), amber: hex('#ffb43a'), violet: hex('#9a5bff'), lime: hex('#8dff5a') };
function building(h: number, w: number, tone: V3, win: V3[], sign: V3): ArenaNode[] {
  const m = empty(), g = empty(), n = Math.round(h / 1.25), cell = (w * 2) / 4;
  for (let k = 0; k < 4; k++) { // empat muka
    const c = Math.cos((k * Math.PI) / 2), sn = Math.sin((k * Math.PI) / 2), P = (x: number, y: number, z: number): V3 => [x * c + z * sn, y, -x * sn + z * c];
    for (let r = 0; r < n; r++) { const a = (r / n) * h, b = ((r + 1) / n) * h, col = (y: number, x: number) => mul(neonTint(P(x, y, w), 0, tone), 0.55 + 0.4 * (y / h)); face(m, [P(-w, a, w), P(w, a, w), P(w, b, w), P(-w, b, w)], [col(a, -w), col(a, w), col(b, w), col(b, -w)]); }
    for (let r = 2; r < n; r++) for (let i = 0; i < 4; i++) if (R() < 0.56) { const x = -w + cell * (i + 0.5), y = (r / n) * h, q = mul(win[Math.floor(R() * win.length)], rr(0.45, 1)); face(g, [P(x - cell * 0.3, y + 0.25, w + 0.03), P(x + cell * 0.3, y + 0.25, w + 0.03), P(x + cell * 0.3, y + 0.92, w + 0.03), P(x - cell * 0.3, y + 0.92, w + 0.03)], [mul(q, 0.7), mul(q, 0.7), q, q]); }
    for (const [y, q] of [[2.35, sign], [h - 0.1, mul(sign, 0.8)]] as [number, V3][]) face(g, [P(-w, y, w + 0.05), P(w, y, w + 0.05), P(w, y + 0.09, w + 0.05), P(-w, y + 0.09, w + 0.05)], [q, q, q, q]);
    if (k === 0) { // etalase di sisi jalan
      face(g, [P(-w * 0.8, 0.45, w + 0.03), P(w * 0.25, 0.45, w + 0.03), P(w * 0.25, 2, w + 0.03), P(-w * 0.8, 2, w + 0.03)], [mul(neonC.amber, 0.5), mul(neonC.amber, 0.5), mix(neonC.amber, [1, 1, 1], 0.3), mix(neonC.amber, [1, 1, 1], 0.3)]);
      face(m, [P(w * 0.4, 0, w + 0.03), P(w * 0.8, 0, w + 0.03), P(w * 0.8, 2.05, w + 0.03), P(w * 0.4, 2.05, w + 0.03)], [hex('#10131f'), hex('#10131f'), hex('#1b2136'), hex('#1b2136')]);
    }
  }
  block(m, [0, h + 0.12, 0], [w + 0.1, 0.16, w + 0.1], 0.04, tone); block(m, [w * 0.4, h + 0.6, -w * 0.3], [0.6, 0.45, 0.5], 0.05, tone);
  for (const x of [-1, 1]) block(m, [x * w * 0.5, 2.62, w + 0.32], [w * 0.42, 0.05, 0.34], 0.02, mul(sign, 0.5));
  return [prop('', 'wet', m), prop('', 'glow', g)];
}
const city = (): ArenaNode[] => {
  const steel = hex('#8c95aa'), dark = hex('#30364a'), named = (k: string, l: ArenaNode[]) => l.map((n) => ({ ...n, name: `prop_${k}` }));
  const tower = building(12.5, 2.35, hex('#5a6282'), [neonC.cyan, hex('#cfe4ff'), neonC.violet, hex('#7fa8ff')], neonC.cyan), low = building(8.6, 2.5, hex('#6a5674'), [neonC.pink, hex('#ffd0a0'), neonC.amber, hex('#ff9ad0')], neonC.pink);
  paw(low[1].mesh, 0, 6.2, 2.62, 1.5, neonC.pink, 0.07); paw(tower[1].mesh, 0, 9.8, 2.47, 1.1, neonC.cyan, 0.06);
  // Warung dengan kanopi bergaris.
  const stall = empty(), sg = empty(), awn = empty();
  block(stall, [0, 0.5, 0.35], [1.1, 0.5, 0.32], 0.04, hex('#7a5a5a')); block(stall, [0, 1.02, 0.4], [1.18, 0.04, 0.42], 0.01, steel); block(stall, [0, 1.1, -0.75], [1.1, 1.1, 0.07], 0.02, dark);
  for (const x of [-1, 1]) for (const z of [-0.75, 0.75]) post(stall, [x * 1.12, 0, z], [x * 1.12, 2.25, z], 0.035, 0.035, 5, () => mul(steel, 0.7));
  for (let i = 0; i < 8; i++) { const a = -1.3 + i * 0.325, c = i % 2 ? hex('#f3ead8') : hex('#d8433a'); face(awn, [[a, 1.95, 1.15], [a + 0.325, 1.95, 1.15], [a + 0.325, 2.5, -0.85], [a, 2.5, -0.85]], [c, c, mul(c, 0.7), mul(c, 0.7)]); }
  for (const x of [-0.75, 0, 0.75]) { lathe(sg, [[0.03, 0], [0.13, 0.06], [0.15, 0.17], [0.13, 0.28], [0.03, 0.34]], 8, () => mix(neonC.amber, hex('#ff5a3a'), 0.35), [x, 1.52, 0.95]); block(stall, [x + 0.2, 1.14, 0.35], [0.13, 0.07, 0.13], 0.03, x ? hex('#c96a3a') : hex('#4f8a5a')); }
  face(sg, [[-0.9, 1.25, -0.67], [0.9, 1.25, -0.67], [0.9, 1.75, -0.67], [-0.9, 1.75, -0.67]], [mul(neonC.lime, 0.5), mul(neonC.lime, 0.5), neonC.lime, neonC.lime]);
  // Mobil melayang yang diparkir.
  const body: Paint = (p) => (p[1] > 0.78 && Math.abs(p[0]) < 0.62 ? hex('#141a2c') : mix(hex('#3b4a86'), hex('#8fa0e0'), smooth(0.3, 0.8, p[1]))), car = sculpt([blob('', [0, 0.55, 0], [1.25, 0.3, 0.62], body, 0.15), blob('', [-0.1, 0.85, 0], [0.62, 0.27, 0.48], body, 0.1), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => blob('', [x * 0.8, 0.36, z * 0.52], [0.3, 0.13, 0.2], () => dark, 0.05)))], { cell: 0.13 }), cg = empty();
  for (const z of [-1, 1]) { const c = neonC.pink; side(cg, [[-1, 0.42, z * 0.63], [1, 0.42, z * 0.63], [1, 0.48, z * 0.64], [-1, 0.48, z * 0.64]], [c, c, c, c], [0, 0, z]); for (const [x, c2] of [[1.16, hex('#fff2cf')], [-1.2, hex('#ff3348')]] as [number, V3][]) side(cg, [[x, 0.52, z * 0.2], [x, 0.52, z * 0.42], [x, 0.62, z * 0.4], [x, 0.62, z * 0.2]], [c2, c2, c2, c2], [x, 0, 0]); }
  const lamp = empty(), lg = empty();
  post(lamp, [0, 0, 0], [0, 0.4, 0], 0.13, 0.09, 6, () => mul(dark, 0.9)); post(lamp, [0, 0.3, 0], [0, 3.7, 0], 0.055, 0.045, 6, () => mul(steel, 0.65)); block(lamp, [0, 3.72, 0.42], [0.05, 0.04, 0.5], 0.01, steel); block(lamp, [0, 3.7, 0.8], [0.13, 0.05, 0.24], 0.02, dark);
  side(lg, [[-0.1, 3.64, 0.58], [0.1, 3.64, 0.58], [0.1, 3.64, 1.02], [-0.1, 3.64, 1.02]], Array(4).fill(hex('#d9f8ff')) as V3[], [0, -1, 0]); tube(lg, [0, 1, 0.06], [0, 3.2, 0.06], 0.02, neonC.cyan);
  const crate = empty(); block(crate, [0, 0.42, 0], [0.45, 0.42, 0.42], 0.04, hex('#8a6a4a')); block(crate, [0, 0.42, 0], [0.47, 0.06, 0.44], 0.01, steel); block(crate, [0.12, 1.06, 0.03], [0.3, 0.22, 0.3], 0.03, hex('#4f6a8a'), 0.3);
  const pot = empty(); lathe(pot, [[0.26, 0], [0.34, 0.1], [0.4, 0.42], [0.42, 0.5], [0.36, 0.5], [0.34, 0.42], [0, 0.42]], 10, (p) => mul(hex('#54607a'), 0.7 + p[1]));
  const sp = empty(), sng = empty();
  post(sp, [0, 0, 0], [0, 4.1, 0], 0.07, 0.06, 6, () => mul(steel, 0.6)); block(sp, [0.52, 3.1, 0], [0.4, 0.95, 0.08], 0.03, dark);
  for (const z of [-1, 1]) { const f = empty(); paw(f, 0.52, 3.45, 0.1, 0.55, neonC.amber, 0.035); for (const [y, c] of [[2.75, neonC.cyan], [2.55, neonC.pink], [2.35, neonC.cyan]] as [number, V3][]) tube(f, [0.28, y, 0.1], [0.76, y, 0.1], 0.03, c); if (z < 0) { for (let i = 0; i < f.pos.length; i += 3) { f.pos[i] = 1.04 - f.pos[i]; f.pos[i + 2] *= -1; f.nor[i + 2] *= -1; } } sng.idx.push(...f.idx.map((i) => i + sng.pos.length / 3)); sng.pos.push(...f.pos); sng.nor.push(...f.nor); sng.col.push(...f.col); }
  return [...named('tower', tower), ...named('block', low), prop('stall', 'wet', stall), prop('stall', 'foliage', awn), prop('stall', 'glow', sg), prop('car', 'wet', car), prop('car', 'glow', cg), prop('lamp', 'wet', lamp), prop('lamp', 'glow', lg), prop('crate', 'wet', crate),
    prop('plant', 'wet', pot), prop('plant', 'foliage', leaves(9, [0.6, 0.95], 0.12, 1.5, 0.9, hex('#1d4a4a'), hex('#5fd08a'), [0, 0.42, 0])), prop('sign', 'wet', sp), prop('sign', 'glow', sng)];
};
const frost = (s: Style): ArenaNode[] => {
  const snow = hex('#e2ecfa'), pn = empty(), ice = empty(), lan = empty(), lg = empty(), fl = empty(), fp = empty();
  pine(pn, 0, 0, 0, 1.55);
  for (const [x, z, h, r, l] of [[0, 0, 1.9, 0.26, 0.18], [0.32, 0.12, 1.15, 0.19, 0.4], [-0.28, 0.18, 1.35, 0.2, -0.35], [0.05, -0.3, 0.9, 0.17, 0.05]]) { const b: V3 = [x + l * 0.7, h * 0.76, z], c = (_: V3, t: number, k: number) => mix(hex('#5fa0dc'), hex('#e6f8ff'), clamp(t * 0.8 + (k % 2) * 0.18)); post(ice, [x, -0.1, z], b, r, r * 0.85, 6, c, false); post(ice, b, [x + l, h, z], r * 0.85, 0.02, 6, (p, t, k) => c(p, 0.7 + t * 0.3, k), false); }
  block(lan, [0, 0.12, 0], [0.34, 0.14, 0.34], 0.05, s.base); post(lan, [0, 0.24, 0], [0, 0.95, 0], 0.13, 0.12, 6, (p) => s.tint(p, 0, s.base)); block(lan, [0, 1.02, 0], [0.3, 0.07, 0.3], 0.03, s.trim); for (const x of [-1, 1]) for (const z of [-1, 1]) block(lan, [x * 0.19, 1.28, z * 0.19], [0.045, 0.2, 0.045], 0.01, s.base); post(lan, [0, 1.48, 0], [0, 1.85, 0], 0.5, 0.06, 4, (_, t) => mix(snow, hex('#b9cdea'), 1 - t)); block(lg, [0, 1.28, 0], [0.13, 0.17, 0.13], 0.02, hex('#8fe0ff'));
  const old = kit.tint; kit.tint = (_p, _u, b) => b; block(lg, [0, 1.28, 0], [0.15, 0.17, 0.15], 0.02, hex('#9fe6ff')); kit.tint = old;
  for (const x of [-1, 1]) post(fp, [x * 2.6, 0, 0], [x * 2.6, 3.9, 0], 0.08, 0.06, 6, () => hex('#4a3236'));
  const C = [hex('#d8433a'), hex('#f0c040'), hex('#3f9a5a'), hex('#3a7ad0'), hex('#f3ead8')];
  for (let i = 0; i < 13; i++) { const t = (i + 0.5) / 13, x = -2.6 + t * 5.2, y = 3.75 - Math.sin(t * Math.PI) * 0.75, c = C[i % 5]; face(fl, [[x - 0.15, y - 0.42, 0.03], [x + 0.15, y - 0.42, -0.03], [x + 0.15, y, 0], [x - 0.15, y, 0]], [mul(c, 0.85), mul(c, 0.85), c, c]); }
  for (let i = 0; i < 12; i++) { const P = (t: number): V3 => [-2.6 + t * 5.2, 3.76 - Math.sin(t * Math.PI) * 0.75, 0], a = P(i / 12), b = P((i + 1) / 12), k = hex('#3a2a2e'); face(fl, [[a[0], a[1] - 0.012, 0], [b[0], b[1] - 0.012, 0], [b[0], b[1] + 0.012, 0], [a[0], a[1] + 0.012, 0]], [k, k, k, k]); }
  return [prop('pine', 'snow', pn), prop('rock', 'stone', boulder(s.tint, s.base, 0.85, snow)), prop('crystal', 'ice', ice), prop('lantern', 'stone', lan), prop('lantern', 'glow', lg), column(s, 3), prop('tuft', 'foliage', blades(9, [0.2, 0.46], 0.03, 0.6, hex('#7f94a8'), hex('#eef6ff'))), prop('flags', 'bark', fp), prop('flags', 'foliage', fl), brokenWall(s, snow)];
};
const lava = (s: Style): ArenaNode[] => {
  const bas = empty(), spike = empty(), peb = empty(), pg = empty(), bz = empty(), char: Paint = (p) => mix(hex('#3a2c28'), hex('#1c1416'), clamp(0.5 + noise([p[0] * 6, p[1] * 2, p[2] * 6]))), bone: Paint = (p) => mix(hex('#cdbfa8'), hex('#7a6456'), clamp(0.35 + noise([p[0] * 3, p[1] * 3, p[2] * 3]) + smooth(0.5, 0, p[1]) * 0.5));
  for (const [x, z, h] of [[0, 0, 2.5], [0.62, 0.1, 1.7], [-0.55, 0.36, 2], [0.1, -0.62, 1.4], [-0.5, -0.42, 1.05], [0.42, 0.68, 0.8]]) hexCol(bas, x, z, 0.36, -0.3, h, { glow: 0.35 });
  for (const [x, z, h, r, l] of [[0, 0, 1.7, 0.26, 0.25], [0.3, 0.15, 1, 0.18, 0.5], [-0.24, 0.12, 1.15, 0.18, -0.4]]) post(spike, [x, -0.1, z], [x + l, h, z * 1.6], r, 0.02, 5, (p, t, k) => mix(mix(hex('#8a2a14'), hex('#241c2a'), smooth(0, 0.35, t)), hex('#8b7f96'), (k % 2) * 0.45 * t), false);
  for (let i = 0; i < 6; i++) { const a = rr(0, 6.3), d = rr(0.05, 0.4), r = rr(0.05, 0.13); block(peb, [Math.sin(a) * d, r * 0.4, Math.cos(a) * d], [r, r * 0.7, r * 0.9], r * 0.3, s.base, a); }
  for (let i = 0; i < 3; i++) { const a = rr(0, 3.14), x = rr(-0.3, 0.3), z = rr(-0.3, 0.3), c = Math.cos(a) * 0.2, q = Math.sin(a) * 0.2; side(pg, [[x - c, 0.02, z - q], [x + q * 0.1, 0.02, z - c * 0.1], [x + c, 0.02, z + q], [x - q * 0.1, 0.02, z + c * 0.1]], Array(4).fill(hex('#ff7a1c')) as V3[], [0, 1, 0]); }
  const dead = sculpt([cone('', [0, -0.1, 0], [0.12, 1.5, 0.05], 0.2, 0.12, char, 0.08), cone('', [0.12, 1.45, 0.05], [0.55, 2.5, 0.1], 0.11, 0.03, char, 0.06), cone('', [0.1, 1.4, 0.05], [-0.5, 2.3, -0.2], 0.1, 0.03, char, 0.06), cone('', [0.3, 1.9, 0.08], [0.75, 2.05, 0.55], 0.06, 0.02, char, 0.04), cone('', [-0.25, 1.9, -0.1], [-0.55, 2.0, -0.65], 0.05, 0.02, char, 0.04), cone('', [0, 0, 0], [0.45, -0.1, 0.25], 0.12, 0.04, char, 0.06), cone('', [0, 0, 0], [-0.4, -0.1, 0.3], 0.12, 0.04, char, 0.06)], { cell: 0.085 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; post(bz, [Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], [Math.sin(a) * 0.14, 0.95, Math.cos(a) * 0.14], 0.04, 0.035, 5, () => hex('#3a3437')); }
  lathe(bz, [[0.12, 0.85], [0.34, 0.95], [0.44, 1.18], [0.47, 1.2], [0.4, 1.16], [0, 1.08]], 10, (p) => mix(hex('#4a4042'), hex('#c0562a'), smooth(1.05, 1.2, p[1])));
  const flame = sculpt([cone('', [0, 1.1, 0], [0, 1.72, 0], 0.24, 0.03, hex('#ff8a24'), 0.05), cone('', [0.13, 1.1, 0.05], [0.19, 1.45, 0.08], 0.13, 0.02, hex('#ffd05a'), 0.05)], { cell: 0.07 });
  const ribs: Prim[] = []; for (const z of [-1.4, 0, 1.4]) for (const x of [-1, 1]) { const h = 2.9 - Math.abs(z) * 0.25; ribs.push(cone('', [x * 1.5, -0.2, z], [x * 1.75, h * 0.55, z], 0.17, 0.15, bone, 0.08), cone('', [x * 1.75, h * 0.55, z], [x * 1.1, h * 0.95, z + 0.1], 0.15, 0.11, bone, 0.08), cone('', [x * 1.1, h * 0.95, z + 0.1], [x * 0.25, h * 1.08, z + 0.15], 0.11, 0.05, bone, 0.08)); }
  return [prop('basalt', 'stone', bas), prop('spike', 'ice', spike), prop('rock', 'stone', boulder(s.tint, s.base, 0.9)), prop('dead', 'bark', dead), prop('brazier', 'bark', bz), prop('brazier', 'glow', flame), prop('shardling', 'stone', peb), prop('shardling', 'glow', pg), prop('ribs', 'bark', sculpt(ribs, { cell: 0.13 })), brokenWall(s)];
};

/* ---------- pemandangan jauh ---------- */
const FAR = 100;
const at3 = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
/** Lapisan siluet melingkar; tingginya dari fungsi sudut. */
function ridge(m: MeshData, r: number, n: number, h: (a: number, i: number) => number, lo: V3, hi: V3, step = false) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, y0 = h(a, i), y1 = step ? y0 : h(b, i + 1);
    face(m, [at3(b, r, -12), at3(a, r, -12), at3(a, r, y0), at3(b, r, y1)], [lo, lo, mix(lo, hi, clamp(y0 / 24)), mix(lo, hi, clamp(y1 / 24))]);
  }
}
const ringNoise = (a: number, f: number, k: number) => hum(Math.sin(a) * f + 40, Math.cos(a) * f + 40, k);
function dome(s: Style): MeshData {
  const m = empty(), rings = [-14, 0, 4, 9, 16, 26, 42, 62, 90], n = 36, [a, b, c] = s.sky, col = (e: number) => (e <= 0 ? a : e < 26 ? mix(a, b, smooth(0, 26, e)) : mix(b, c, smooth(26, 75, e)));
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
    const P = (j: number, e: number): V3 => { const t = (j / n) * TAU, q = (e * Math.PI) / 180; return [Math.sin(t) * Math.cos(q) * (FAR + 8), Math.sin(q) * (FAR + 8), Math.cos(t) * Math.cos(q) * (FAR + 8)]; }, e0 = rings[k], e1 = rings[k + 1];
    face(m, [P(i + 1, e0), P(i, e0), P(i, e1), P(i + 1, e1)], [col(e0), col(e0), col(e1), col(e1)]);
  }
  s.far(m, s);
  return m;
}
const disc = (m: MeshData, a: number, y: number, r: number, inner: V3, outer: V3) => { const c = at3(a, FAR + 4, y), sd: V3 = [Math.cos(a), 0, -Math.sin(a)]; for (let i = 0; i < 24; i++) { const P = (t: number): V3 => add(c, add(mul(sd, Math.cos(t) * r), [0, Math.sin(t) * r, 0])); face(m, [c, P(((i + 1) / 24) * TAU), P((i / 24) * TAU)], [inner, outer, outer]); } };

/* ---------- tanah ---------- */
function terrain(r: Region, s: Style): ArenaNode[] {
  const S = RADIUS + 8, cell = 0.95, N = Math.ceil((2 * S) / cell), H = new Float32Array((N + 1) ** 2), P = (i: number) => -S + i * cell, id = (i: number, j: number) => j * (N + 1) + i;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[id(i, j)] = heightAt(r, P(i), P(j));
  const h = (i: number, j: number) => H[id(Math.max(0, Math.min(N, i)), Math.max(0, Math.min(N, j)))], [soil, vary, way, cliff] = s.soil, hue = [neonC.cyan, neonC.pink, neonC.amber, neonC.violet];
  const lights = s.chapter === 1 ? r.props.filter((p) => ['lamp', 'sign', 'stall'].includes(p.kind)).map((p) => ({ p, c: { lamp: hue[0], sign: hue[1], stall: hue[2] }[p.kind]! })) : [];
  const col = (i: number, j: number): V3 => {
    const x = P(i), z = P(j), p = { x, z }, y = h(i, j), road = toPath(r, p), steep = Math.hypot(h(i + 1, j) - h(i - 1, j), h(i, j + 1) - h(i, j - 1)) / (2 * cell);
    let c = mix(soil, vary, clamp(0.5 + hum(x * 0.17, z * 0.17, 7) * 0.7 + hum(x * 0.7, z * 0.7, 8) * 0.35));
    c = mix(c, way, smooth(2.1, 0.9, road + hum(x * 0.5, z * 0.5, 9) * 0.4) * 0.85);
    for (const q of [r.start, r.hub, r.gate, ...r.shards, ...r.rivals]) c = mix(c, way, smooth(4.6, 3, gapOf(q, p) + hum(x * 0.4, z * 0.4, 10) * 0.5) * 0.85);
    c = mix(c, cliff, smooth(0.5, 1.1, steep + hum(x * 0.5, z * 0.5, 11) * 0.25));
    for (const q of r.pools) { const d = gapOf(q, p); if (q.kind === 'lava') c = add(mix(c, hex('#241a1c'), smooth(q.r + 1.8, q.r, d)), mul(hex('#ff5a14'), smooth(q.r + 2.6, q.r - 0.4, d) * 0.4)); else if (q.kind === 'air') c = mix(c, hex('#5b4a30'), smooth(q.r + 1.1, q.r - 0.2, d) * 0.8); else c = mix(c, hex('#a9c6e8'), smooth(q.r + 1, q.r - 0.5, d)); }
    for (const l of lights) { const d = gapOf(l.p, p); if (d < 4.2) c = add(c, mul(l.c, 0.2 * (1 - d / 4.2) ** 1.4)); }
    // Bayangan lembut di kaki pohon dan batu.
    let shade = 1; for (const o of r.solids) { const d = gapOf(o, p) - o.r; if (d < 1.3) shade = Math.min(shade, 0.62 + 0.38 * smooth(-0.2, 1.3, d)); }
    return mul(c, shade * (0.92 + clamp(y, -0.4, 2.4) * 0.05));
  };
  const cols: V3[] = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) cols.push(col(i, j));
  const out: ArenaNode[] = [], C = 5, step = Math.ceil(N / C);
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const m = empty(), map = new Map<number, number>(); m.uv = [];
    const v = (i: number, j: number) => { const k = id(i, j); let q = map.get(k); if (q === undefined) { q = m.pos.length / 3; map.set(k, q); m.pos.push(P(i), h(i, j), P(j)); m.nor.push(...norm([h(i - 1, j) - h(i + 1, j), 2 * cell, h(i, j - 1) - h(i, j + 1)])); m.col.push(...cols[k]); m.uv!.push(P(i) / 5, P(j) / 5); } return q; };
    for (let j = cj * step; j < Math.min(N, (cj + 1) * step); j++) for (let i = ci * step; i < Math.min(N, (ci + 1) * step); i++) {
      if (Math.hypot(P(i) + cell / 2, P(j) + cell / 2) > S) continue;
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      if ((i + j) % 2) m.idx.push(a, d, b, b, d, c); else m.idx.push(a, d, c, a, c, b);
    }
    if (m.idx.length) out.push({ name: `ground_${cj}${ci}`, mesh: m, material: 'terrain' });
  }
  return out;
}
/** Lempeng batu di jalan setapak dan pelataran bundar di tempat penting. */
function paving(r: Region, s: Style): ArenaNode[] {
  const m = empty(), glow = empty(), put: Spot[] = [], y = (x: number, z: number) => heightAt(r, x, z);
  const slab = (c: Spot, w: number, d: number, yaw: number, base: V3, up = 0.035) => {
    const n = 5 + Math.floor(R() * 2), ring = Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * TAU, q = rr(0.86, 1.08), lx = Math.cos(a) * w * q, lz = Math.sin(a) * d * q, x = c.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z = c.z - lx * Math.sin(yaw) + lz * Math.cos(yaw); return [x, y(x, z) + up, z]; });
    const top = ring.map((p) => s.tint(p, 1, base)); side(m, ring, top, [0, 1, 0]);
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], o: V3 = [(a[0] + b[0]) / 2 - c.x, 0, (a[2] + b[2]) / 2 - c.z], k = mul(base, 0.45); side(m, [a, b, [b[0], b[1] - 0.09, b[2]], [a[0], a[1] - 0.09, a[2]]], [k, k, k, k], o); }
  };
  const holy = [...r.shards, ...r.rivals, r.gate, r.start];
  if (s.slab) for (const l of r.paths) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], L = gapOf(a, b), n = Math.max(1, Math.round(L / 1.05)), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    for (let k = 0; k < n; k++) for (const e of [-0.52, 0.52]) {
      const t = (k + 0.5) / n, off = e + rr(-0.12, 0.12), q = { x: a.x + (b.x - a.x) * t + Math.cos(yaw) * off, z: a.z + (b.z - a.z) * t - Math.sin(yaw) * off };
      if (R() < 0.12 || put.some((o) => gapOf(o, q) < 0.86) || holy.some((o) => gapOf(o, q) < 2.9)) continue;
      put.push(q); slab(q, 0.46, 0.44, yaw + rr(-0.3, 0.3), mix(s.slab, s.base, R() * 0.6));
    }
  } else for (const l of r.paths) for (let i = 1; i < l.length; i++) { // garis lampu di tepi jalan kota
    const a = l[i - 1], b = l[i], n = 6;
    for (const sd of [-1, 1]) for (let k = 0; k < n; k++) {
      const yaw = Math.atan2(b.x - a.x, b.z - a.z), Q = (t: number, o: number): V3 => { const x = a.x + (b.x - a.x) * t + Math.cos(yaw) * o * sd, z = a.z + (b.z - a.z) * t - Math.sin(yaw) * o * sd; return [x, 0.03, z]; }, c = sd > 0 ? neonC.cyan : neonC.pink, mid = Q((k + 0.4) / n, 1.55);
      if (toPath(r, { x: mid[0], z: mid[2] }) < 1.35 || holy.some((o) => gapOf(o, { x: mid[0], z: mid[2] }) < 3.6)) continue;
      side(glow, [Q(k / n, 1.5), Q((k + 0.8) / n, 1.5), Q((k + 0.8) / n, 1.6), Q(k / n, 1.6)], [c, c, c, c], [0, 1, 0]);
    }
  }
  // Pelataran: lingkaran lempeng dan cincin bercahaya di tempat pecahan.
  const base = s.slab ?? hex('#7a84a4');
  for (const c of [...r.shards, ...r.rivals]) {
    for (const [rad, n, w] of [[2.35, 14, 0.5], [1.45, 9, 0.48], [0.62, 4, 0.42]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rad; slab({ x: c.x + Math.sin(a) * rad, z: c.z + Math.cos(a) * rad }, w * 0.92, 0.4, a, mix(base, rad > 2 ? s.trim : s.base, 0.35), 0.045); }
    const g = r.rivals.includes(c) ? mix(s.accent, [1, 1, 1], 0.2) : s.glow;
    for (let i = 0; i < 40; i++) { const P = (k: number, d: number): V3 => { const a = (k / 40) * TAU, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; return [x, y(x, z) + 0.06, z]; }; if (i % 5 === 4) continue; side(glow, [P(i, 1.9), P(i + 1, 1.9), P(i + 1, 1.97), P(i, 1.97)], [g, g, g, g], [0, 1, 0]); }
  }
  for (const [rad, n] of [[3.2, 18], [2.2, 12], [1.2, 7], [0.3, 2]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; slab({ x: r.gate.x + Math.sin(a) * rad, z: r.gate.z + Math.cos(a) * rad }, 0.5, 0.42, a, mix(base, s.trim, R() * 0.4), 0.045); }
  return [{ name: 'paving', mesh: m, material: s.slab ? 'stone' : 'wet' }, { name: 'marks', mesh: glow, material: 'glow' }];
}
function pools(r: Region): ArenaNode[] {
  if (!r.pools.length) return [];
  const m = empty(), kind = r.pools[0].kind, top = { air: -0.13, es: -0.012, lava: -0.12 }[kind]; m.uv = [];
  for (const p of r.pools) {
    const R0 = p.r + (kind === 'es' ? 0 : 0.35), n = 30, b = m.pos.length / 3, c = (d: number): V3 => (kind === 'air' ? mix(hex('#1f6a6a'), hex('#5fb0a0'), d) : kind === 'es' ? mix(hex('#7fb0e0'), hex('#d8ecff'), d ** 2) : [1, 1, 1]);
    for (let k = 0; k <= 4; k++) for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, d = k / 4, x = p.x + Math.sin(a) * R0 * d, z = p.z + Math.cos(a) * R0 * d; m.pos.push(x, top, z); m.nor.push(0, 1, 0); m.col.push(...mul(c(d), kind === 'es' ? 0.9 + hum(x * 1.4, z * 1.4, 3) * 0.14 : 1)); m.uv!.push(x / 5, z / 5); }
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const a = b + k * (n + 1) + i; m.idx.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1); }
  }
  return [{ name: 'pools', mesh: m, material: ({ air: 'water', es: 'ice', lava: 'lava' } as const)[kind] }];
}

/* ---------- empat wilayah ---------- */
const STYLES: Record<string, Style> = {
  'jungle-temple': {
    chapter: 0, tint: stoneTint, base: hex('#8f8c80'), trim: hex('#cdb48c'), accent: hex('#b81f26'), glow: hex('#ffd060'), soil: [hex('#4d7a30'), hex('#86a244'), hex('#93734a'), hex('#77705a')], slab: hex('#a8a08c'),
    sky: [hex('#c9d69b'), hex('#a9d0cf'), hex('#4f9fc4')], props: jungle,
    far: (m) => { disc(m, 2.5, 30, 15, hex('#fffbe0'), hex('#c4d8c0')); disc(m, 2.5, 30, 5.5, hex('#fffdf0'), hex('#fff0b8')); ridge(m, FAR, 90, (a) => 17 + ringNoise(a, 3, 1) * 7 + ringNoise(a, 9, 2) * 2.5, hex('#b9cc96'), hex('#8fb39a')); ridge(m, FAR - 5, 120, (a) => 11 + ringNoise(a, 5, 3) * 5 + ringNoise(a, 22, 4) * 1.8, hex('#b4c98e'), hex('#93b585')); },
  },
  'neon-city': {
    chapter: 1, tint: neonTint, base: hex('#6d7488'), trim: hex('#8c95aa'), accent: hex('#ff3fa8'), glow: hex('#2fe4ff'), soil: [hex('#363d58'), hex('#444c6c'), hex('#5c6586'), hex('#30364a')], slab: null,
    sky: [hex('#7a4a9c'), hex('#3a2a72'), hex('#0f1236')], props: city,
    far: (m) => {
      disc(m, 0.7, 48, 6, hex('#ffe9f6'), hex('#ff9ad4'));
      ridge(m, FAR, 80, (_, i) => 18 + (Math.sin(i * 12.9) * 0.5 + 0.5) * 22, hex('#6a429a'), hex('#4a3486'), true); ridge(m, FAR - 5, 64, (_, i) => 12 + (Math.sin(i * 7.3 + 1) * 0.5 + 0.5) * 17, hex('#4c3080'), hex('#2c2360'), true);
      for (let i = 0; i < 420; i++) { const a = R() * TAU, y = rr(3, 24), w = rr(0.25, 0.5), c = [neonC.cyan, neonC.pink, neonC.amber, hex('#cfe4ff')][i % 4], P = (d: number, e: number) => at3(a + d / FAR, FAR - 6, y + e); face(m, [P(w, 0), P(-w, 0), P(-w, w * 1.5), P(w, w * 1.5)], Array(4).fill(mul(c, rr(0.4, 0.9))) as V3[]); }
    },
  },
  'frozen-mountain': {
    chapter: 2, tint: frostTint, base: hex('#6d7c90'), trim: hex('#9fb0c4'), accent: hex('#8c2f2c'), glow: hex('#6fd4ff'), soil: [hex('#d3e0f2'), hex('#b4c8e4'), hex('#9fb1c8'), hex('#66758c')], slab: hex('#8797ac'),
    sky: [hex('#c0d2e8'), hex('#8fb2dc'), hex('#3f6fb4')], props: frost,
    far: (m) => { disc(m, 4.2, 38, 9, hex('#ffffff'), hex('#b4cde8')); ridge(m, FAR, 64, (a, i) => 24 + ringNoise(a, 3, 5) * 13 + (i % 2) * 5 + ringNoise(a, 12, 6) * 4, hex('#b4c8e0'), hex('#f0f6ff')); ridge(m, FAR - 5, 80, (a, i) => 13 + ringNoise(a, 5, 7) * 8 + (i % 2) * 2.5, hex('#a4bad6'), hex('#dbe8fa')); },
  },
  'lava-kingdom': {
    chapter: 3, tint: lavaTint, base: hex('#77706f'), trim: hex('#a89a90'), accent: hex('#a8321c'), glow: hex('#ff9a2e'), soil: [hex('#584a4a'), hex('#46393c'), hex('#8a7a72'), hex('#4a3a3a')], slab: hex('#978a84'),
    sky: [hex('#a8492c'), hex('#5e2434'), hex('#1e0f20')], props: lava,
    far: (m) => {
      ridge(m, FAR, 72, (a, i) => { const d = Math.abs(Math.atan2(Math.sin(a - 3.5), Math.cos(a - 3.5))); return 12 + ringNoise(a, 4, 8) * 6 + (i % 2) * 2 + 30 * smooth(0.55, 0.06, d) - 4 * smooth(0.09, 0.03, d); }, hex('#8a3a28'), hex('#38192a'));
      for (const [d, w] of [[0, 1.3], [0.06, 0.7], [-0.08, 0.6]]) { let x = 3.5 + d, y = 36; for (let i = 0; i < 9; i++) { const nx = x + Math.sin(i * 2.1 + d * 40) * 0.02 + d * 0.16, ny = y - 3.6, P = (q: number, e: number, k: number) => at3(q + e / FAR, FAR - 1, k), c = mix(hex('#ffd060'), hex('#ff4a14'), i / 9); face(m, [P(nx, w, ny), P(nx, -w, ny), P(x, -w, y), P(x, w, y)], [c, c, c, c]); x = nx; y = ny; } }
      ridge(m, FAR - 5, 90, (a, i) => 8 + ringNoise(a, 7, 9) * 5 + (i % 2) * 1.6, hex('#7a3226'), hex('#2a1420'));
    },
  },
};
export function worldRegion(id: string): ArenaNode[] {
  const s = STYLES[id], r = region(s.chapter);
  Object.assign(kit, { seed: 31 + s.chapter * 7, shade: 1, tint: s.tint, base: () => s.base });
  const list = [...terrain(r, s), ...paving(r, s), ...pools(r), ...s.props(s), ...common(s), { name: 'dome', mesh: dome(s), material: 'sky' as const }];
  const kinds = new Set(list.map((n) => n.name));
  for (const p of r.props) if (!kinds.has(`prop_${p.kind}`)) throw new Error(`Belum ada model untuk ${p.kind}`);
  return list;
}

