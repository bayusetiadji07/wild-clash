/** Lava Kingdom: balairung basal di atas danau lava, benteng obsidian, dan gunung berapi di kejauhan. */
import { R, block, empty, face, kit, markers, rr, type ArenaNode } from './arena-kit.ts';
import { add, blob, clamp, cone, hex, merge, mix, mul, noise, sculpt, smooth, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

const basalt = hex('#77706f'), dark = hex('#3a3437'), ash = hex('#a89a90'), rust = hex('#7a3a26'), hot = hex('#ff7a1c'), gold = hex('#e0a035');
export function tint(p: V3, up: number, base: V3): V3 {
  const g = noise([p[0] * 1.3, p[1] * 1.3, p[2] * 1.3]) * 0.5 + noise([p[0] * 5, p[1] * 5, p[2] * 5]) * 0.25;
  return mix(mix(base, dark, clamp(0.3 + g)), up > 0.5 ? ash : rust, smooth(0.15, 0.55, g) * 0.45);
}
/** Kolom basal segi enam. glow = seberapa merah kaki kolomnya (tersorot lava). */
export function hexCol(m: MeshData, x: number, z: number, r: number, y0: number, y1: number, o: { base?: V3; glow?: number; lean?: number; bev?: number } = {}) {
  const { base = mix(basalt, dark, R() * 0.6), glow = 0, lean = 0, bev = 0.03 } = o, yaw = rr(-0.03, 0.03);
  const P = (k: number, rad: number, y: number, t: number): V3 => { const a = (k * Math.PI) / 3 + yaw; return [x + Math.cos(a) * rad + lean * t, y, z + Math.sin(a) * rad]; };
  const top = Array.from({ length: 6 }, (_, k) => P(5 - k, r - bev, y1, 1));
  const col = (p: V3, up: number, k: number) => add(mul(tint(p, up, base), kit.shade * k), mul(hot, glow * smooth(y0 + (y1 - y0) * 0.55, y0, p[1]) * 0.5));
  face(m, top, top.map((p) => col(p, 1, 1.05)));
  for (let k = 0; k < 6; k++) {
    const a = P(k, r - bev, y1, 1), b = P(k + 1, r - bev, y1, 1), c = P(k + 1, r, y1 - bev, 1), d = P(k, r, y1 - bev, 1), e = P(k + 1, r, y0, 0), f = P(k, r, y0, 0);
    const s = 0.72 + 0.2 * Math.abs(Math.sin(k * 1.9));
    face(m, [a, b, c, d], [a, b, c, d].map((p) => col(p, 0.4, 1.15)));
    face(m, [d, c, e, f], [col(d, 0, s), col(c, 0, s), col(e, 0, s * 0.6), col(f, 0, s * 0.6)]);
  }
}
/** Lembar lava dengan UV; tekstur mengalir dipasang oleh client. */
function lavaSheet(q: (u: number, v: number) => V3, uv: (u: number, v: number) => [number, number], nu: number, nv: number, col: (p: V3) => V3): MeshData {
  const m = empty();
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const c = [[i, k + 1], [i + 1, k + 1], [i + 1, k], [i, k]].map(([a, b]) => [a / nu, b / nv] as const), p = c.map(([a, b]) => q(a, b));
    face(m, p, p.map(col), c.map(([a, b]) => uv(a, b)));
  }
  return m;
}
/** Kepala naga batu penjaga gerbang; rahangnya memuntahkan lava. */
function dragon(): MeshData {
  const s: Paint = (p) => mul(tint(p, 0, mix(basalt, rust, 0.25)), 0.85), eye: Paint = () => hex('#ffb02e');
  const pr: Prim[] = [
    blob('', [0, 0.9, -0.1], [0.62, 0.6, 0.6], s, 0.15), blob('', [0, 0.88, 0.6], [0.36, 0.26, 0.55], s, 0.12), blob('', [0, 0.28, 0.42], [0.32, 0.13, 0.52], s, 0.08), blob('', [0, 1.05, 0.98], [0.2, 0.1, 0.12], s, 0.06)];
  for (const x of [-1, 1]) pr.push(
    blob('', [x * 0.34, 1.2, 0.36], [0.26, 0.09, 0.28], s, 0.05, [0, 0, x * 22]), blob('', [x * 0.31, 1.06, 0.45], [0.09, 0.06, 0.08], eye, 0.015),
    cone('', [x * 0.4, 1.32, -0.1], [x * 0.95, 1.95, -0.5], 0.17, 0.03, s, 0.06), cone('', [x * 0.55, 0.85, -0.05], [x * 1.05, 0.95, -0.45], 0.13, 0.03, s, 0.06), cone('', [x * 0.5, 0.55, 0], [x * 0.92, 0.42, -0.35], 0.11, 0.03, s, 0.06),
    ...[0, 1, 2].map((i) => cone('', [x * (0.24 - i * 0.03), 0.72, 0.62 + i * 0.18], [x * (0.24 - i * 0.03), 0.5, 0.65 + i * 0.18], 0.055, 0.012, () => hex('#d9cbb0'), 0.02)));
  for (let i = 0; i < 4; i++) pr.push(cone('', [0, 1.38 - i * 0.02, 0.3 - i * 0.26], [0, 1.72 - i * 0.05, 0.12 - i * 0.28], 0.11, 0.02, s, 0.05));
  return sculpt(pr, { cell: 0.043, detail: 0.012 });
}
/** Rantai menggantung: mata rantai tegak dan rebah bergantian. */
function chain(L: number): MeshData {
  const iron: Paint = (p) => mul(mix(hex('#5b5250'), rust, clamp(0.4 + noise([p[0] * 20, p[1] * 9, p[2] * 20]))), 0.9), pr: Prim[] = [];
  for (let y = 0, i = 0; y < L; y += 0.2, i++) for (const s of [-1, 1]) {
    const o: V3 = i % 2 ? [s * 0.055, 0, 0] : [0, 0, s * 0.055];
    pr.push(cone('', [o[0], -y - 0.04, o[2]], [o[0], -y - 0.2, o[2]], 0.026, 0.026, iron, 0.02));
    pr.push(cone('', [o[0], -y - (s > 0 ? 0.02 : 0.22), o[2]], [0, -y - (s > 0 ? 0.02 : 0.22), 0], 0.026, 0.026, iron, 0.02));
  }
  return sculpt(pr, { cell: 0.03 });
}

export function lavaKingdom(): ArenaNode[] {
  Object.assign(kit, { seed: 77, shade: 1, tint, base: () => mix(basalt, ash, R() * 0.4) });
  const out: ArenaNode[] = [], floor = empty();
  // Lantai: ujung kolom basal yang diratakan. Celahnya menyala oleh lava di bawah.
  const r = 0.54, dx = r * 1.5, dz = r * Math.sqrt(3);
  for (let ix = -13; ix <= 13; ix++) for (let iz = -4; iz <= 3; iz++) {
    const x = ix * dx, z = iz * dz + (ix % 2 ? dz / 2 : 0), edge = Math.max((Math.abs(x) - 7.6) / 3, (Math.abs(z + 0.3) - 2.6) / 1.2);
    if (edge > 0.55 + R() * 0.6) continue;
    const ring = Math.abs(x) < 6.3 && Math.abs(z) < 1.2, y = edge > 0 ? rr(-0.22, 0.02) - edge * 0.25 : rr(-0.012, 0);
    hexCol(floor, x, z, r - 0.018, -1.4, y, { base: ring ? mix(ash, basalt, R() * 0.5) : mix(basalt, dark, R() * 0.45), glow: 0.7, bev: 0.022 });
  }
  out.push({ name: 'floor', mesh: floor, material: 'stone' });

  const seams = empty(), ember = hex('#d2400c'), dim = hex('#5a1606'); // bara di celah lantai, meredup ke tepi
  for (let i = -7; i < 7; i++) { const c = (x: number) => mix(ember, dim, smooth(2.5, 7, Math.abs(x))); face(seams, [[i, -0.07, 1.75], [i + 1, -0.07, 1.75], [i + 1, -0.07, -2.7], [i, -0.07, -2.7]], [c(i), c(i + 1), c(i + 1), c(i)]); }
  out.push({ name: 'seams', mesh: seams, material: 'glow' });

  const rock = empty();
  // Gugusan kolom di kiri dan kanan membingkai panggung.
  kit.shade = 0.75;
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) {
    const x = s * rr(7.7, 14.5), z = rr(-7.5, -1.9), h = Math.max(0.1, (Math.abs(x) - 7.2) * 0.42 + (-z - 2) * 0.34 + rr(-0.5, 0.7));
    hexCol(rock, x, z, rr(0.34, 0.5), -1.4, h, { glow: 0.9, lean: rr(-0.05, 0.05) });
  }
  // Benteng: pipa basal bertingkat, gerbang tengah, menara bermahkota.
  kit.shade = 0.62;
  for (let i = 0; i < 90; i++) {
    const x = rr(-6.6, 6.6), a = Math.abs(x);
    if (a < 1.75) continue;
    hexCol(rock, x, rr(-10.6, -8.9), rr(0.3, 0.46), -1.4, 2.2 + (6.6 - a) * 0.42 + rr(-0.5, 0.6), { glow: 0.8 });
  }
  for (const s of [-1, 1]) {
    for (let r1 = 0; r1 < 8; r1++) block(rock, [s * 1.95, 0.2 + r1 * 0.62, -8.35], [0.42, 0.305, 0.45], 0.05);
    const tx = s * 5.4;
    for (let k = 0; k < 7; k++) { const a = (k * Math.PI) / 3; hexCol(rock, tx + (k < 6 ? Math.cos(a) * 0.62 : 0), -8.3 + (k < 6 ? Math.sin(a) * 0.62 : 0), 0.4, -1.4, 5.1 + rr(-0.15, 0.25), { glow: 0.8 }); }
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + 0.5; hexCol(rock, tx + Math.cos(a) * 0.78, -8.3 + Math.sin(a) * 0.78, 0.17, 4.9, 6.5 + rr(-0.1, 0.2), { lean: Math.cos(a) * 0.22, base: mix(dark, rust, 0.35) }); }
  }
  for (let i = -2; i <= 2; i++) block(rock, [i * 0.92, 5.2 + (2 - Math.abs(i)) * 0.14, -8.3], [0.45, 0.36, 0.5], 0.06, mix(basalt, rust, 0.3));
  for (let i = -2; i <= 2; i++) hexCol(rock, i * 0.72, -8.3, 0.2, 5.4, 6.7 + (2 - Math.abs(i)) * 0.55, { base: mix(dark, rust, 0.35) });
  // Undakan menuju gerbang.
  for (let s = 0; s < 6; s++) for (let i = -2; i <= 2; i++) block(rock, [i * 0.72, -0.35 + s * 0.17, -4.6 - s * 0.58], [0.35, 0.16, 0.31], 0.03);
  // Tugu batas arena.
  kit.shade = 0.95;
  for (const x of [-1, 1]) { hexCol(rock, x * 7.15, -1.7, 0.34, -0.6, 0.72, { base: ash, glow: 0.3 }); hexCol(rock, x * 7.15, -1.7, 0.42, 0.72, 0.92, { base: mix(gold, basalt, 0.35) }); }
  out.push({ name: 'fortress', mesh: rock, material: 'stone' });
  for (const s of [-1, 1]) out.push({ name: `torch_${s < 0 ? 'L' : 'R'}`, material: 'glow', at: [s * 7.15, 0.95, -1.7], mesh: sculpt([blob('', [0, 0.04, 0], [0.24, 0.1, 0.24], hex('#ff6a1a'), 0.05), cone('', [0, 0.05, 0], [0, 0.32, 0], 0.13, 0.03, hex('#ffb347'), 0.05)], { cell: 0.035 }) });

  const d = dragon();
  for (const s of [-1, 1]) out.push({ name: `dragon${s < 0 ? 'L' : 'R'}`, mesh: d, material: 'stone', at: [s * 3.65, 2.1, -7.7] });
  // Air terjun lava: dari rahang naga, dari gerbang, dan di tebing samping.
  const falls: MeshData[] = [];
  const fall = (x: number, z: number, w: number, y1: number, out0: number) => falls.push(lavaSheet((u, v) => [x + (u - 0.5) * w * (0.8 + v * 0.45), y1 - v * v * (y1 + 1.15), z + out0 * Math.min(1, v * 2.4) ** 0.6 + Math.sin(u * Math.PI) * 0.1], (u, v) => [u * w * 0.55, v * (y1 + 1.2) * 0.32], 6, 14, () => [1, 1, 1]));
  for (const s of [-1, 1]) { fall(s * 3.65, -7.15, 0.62, 2.62, 0.55); fall(s * 10.4, -6.9, 1.5, 3.3, 0.7); }
  out.push({ name: 'falls', mesh: merge2(falls), material: 'lavafall' });

  const gate = empty(), g0 = hex('#ffcf5a'), g1 = hex('#7a1a04');
  face(gate, [[-1.6, 0.1, -8.75], [1.6, 0.1, -8.75], [1.6, 5, -8.75], [-1.6, 5, -8.75]], [g0, g0, g1, g1]);
  out.push({ name: 'gateGlow', mesh: gate, material: 'glow' });
  // Takhta di dalam gerbang, hanya siluet.
  const throne = empty();
  kit.shade = 0.28;
  block(throne, [0, 0.6, -8.4], [0.95, 0.34, 0.33], 0.05); block(throne, [0, 1.25, -8.45], [0.55, 0.35, 0.3], 0.05); block(throne, [0, 2.3, -8.6], [0.5, 1.1, 0.12], 0.05);
  for (const x of [-0.62, 0.62]) block(throne, [x, 1.65, -8.45], [0.1, 0.5, 0.3], 0.04);
  for (let i = -2; i <= 2; i++) hexCol(throne, i * 0.22, -8.6, 0.085, 3.2, 3.75 + (2 - Math.abs(i)) * 0.22);
  out.push({ name: 'throne', mesh: throne, material: 'stone' });

  for (const [x, L] of [[-2.75, 2.3], [2.75, 2.5], [-4.6, 1.5], [4.6, 1.7]]) out.push({ name: 'sway_chain', mesh: chain(L), material: 'stone', at: [x, 5.0, -7.35] });
  for (const x of [-5.4, 5.4]) { // panji hitam-emas di menara
    const m = empty(), N = 9, black = hex('#2a1518'), red = hex('#8a1a16');
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      const q = (a: number, b: number): V3 => [-0.4 + a * 0.2, -(b / N) * 2.2 - (b === N ? 0.3 * (1 - Math.abs(a - 2) / 2) : 0), Math.sin(b * 0.8 + a) * 0.05];
      const crown = (i === 3 && k % 3 === 0) || i === 4 || i === 5, c = i === 0 || i === N - 1 ? gold : crown && i !== 5 ? gold : k % 3 === 0 ? black : red, p = [q(k, i + 1), q(k + 1, i + 1), q(k + 1, i), q(k, i)];
      face(m, p, [c, c, c, c]); face(m, p.slice().reverse(), [c, c, c, c]);
    }
    out.push({ name: 'sway_banner', mesh: m, material: 'leaf', at: [x, 4.2, -7.15] });
  }

  // Danau lava; makin jauh makin gelap supaya siluet benteng terbaca.
  out.push({ name: 'lake', material: 'lava', mesh: lavaSheet((u, v) => { const x = -38 + u * 76, z = 9 - v * 41; return [x, -1.02 + noise([x * 0.3, 0, z * 0.3]) * 0.07, z]; }, (u, v) => [u * 15, v * 8], 38, 24, (p) => { const k = 1 - smooth(-8, -30, p[2]) * 0.45; return [k, k * (0.92 - smooth(0, -28, p[2]) * 0.25), k]; }) });
  const isles = empty();
  kit.shade = 0.55;
  for (let i = 0; i < 60; i++) { const x = rr(-27, 27), z = rr(-21, -11.5); if (Math.abs(x) > 6) hexCol(isles, x, z, rr(0.4, 0.9), -1.4, rr(-0.8, 1.6) + Math.abs(x) * 0.06, { glow: 1 }); }
  out.push({ name: 'isles', mesh: isles, material: 'stone' });

  // Pegunungan berlapis, gunung berapi dengan aliran lava, dan kubah langit berasap.
  const far = empty();
  const ridge = (z: number, h: number, c: V3, f: number, L: number) => {
    const top = (x: number) => h * (0.7 + 0.5 * noise([x * 0.14 * f, L * 7, 0])) + Math.abs(noise([x * 0.9, L, 2])) * 1.1;
    for (let x = -46; x < 46; x += 0.7) face(far, [[x, -1.3, z], [x + 0.7, -1.3, z], [x + 0.7, top(x + 0.7), z], [x, top(x), z]], [mix(c, hot, 0.38), mix(c, hot, 0.38), c, c]);
  };
  const VX = -21, VZ = -39, VH = 12.5;
  const cone0 = (a: number, t: number): V3 => { const rad = 2 + (1 - t) ** 1.7 * 13 + noise([Math.cos(a) * 3, t * 4, Math.sin(a) * 3]) * 1.1 * (1 - t); return [VX + Math.cos(a) * rad, -1.3 + t * VH + (t > 0.99 ? noise([a * 3, 0, 1]) * 0.7 : 0), VZ + Math.sin(a) * rad * 0.5]; };
  for (let i = 0; i < 72; i++) for (let k = 0; k < 22; k++) {
    const q = (a: number, b: number) => cone0((a / 72) * 6.2832, b / 22), p = [q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)];
    const c = (a: number, b: number): V3 => {
      const th = (a / 72) * 6.2832, t = b / 22, w = th + Math.sin(t * 9) * 0.07;
      const vein = Math.max(...[1.2, 1.62, 2.05].map((v, n) => smooth(0.07, 0.02, Math.abs(w - v)) * smooth(0.15 + n * 0.2, 0.4 + n * 0.2, t)));
      return mix(mix(hex('#4a2226'), hex('#2a171d'), t), mix(hot, hex('#ffd060'), t), Math.max(vein, smooth(0.93, 1, t)));
    };
    face(far, p, [c(i, k), c(i, k + 1), c(i + 1, k + 1), c(i + 1, k)]);
  }
  ridge(-23, 3.4, hex('#2e1a20'), 1.2, 0); ridge(-30, 5.6, hex('#4b2227'), 0.8, 1); ridge(-43, 9, hex('#7a3027'), 0.5, 2);
  const sky = empty(), Rs = 52;
  for (let i = 0; i < 40; i++) for (let k = 0; k < 16; k++) {
    const q = (a: number, b: number): V3 => { const t = (a / 40) * 6.2832, u = -0.12 + (b / 16) * 1.69; return [Math.cos(u) * Math.sin(t) * Rs, Math.sin(u) * Rs, Math.cos(u) * Math.cos(t) * Rs]; };
    const c = (v: V3): V3 => {
      const e = v[1] / Rs, fire = smooth(0.75, 0.05, Math.hypot(v[0] - VX * 1.3, v[1] - VH, v[2] + 48) / Rs), n = noise([v[0] * 0.09, v[1] * 0.2, v[2] * 0.09]) * 0.5 + noise([v[0] * 0.2, v[1] * 0.45, v[2] * 0.2]) * 0.3;
      return mix(mix(mix(hex('#d8562a'), hex('#5a2230'), smooth(0.0, 0.3, e)), hex('#22141f'), smooth(0.25, 0.75, e + n * 0.3)), hex('#ff9a4a'), clamp(fire * (0.75 + n)));
    };
    const p = [q(i, k), q(i, k + 1), q(i + 1, k + 1), q(i + 1, k)];
    face(sky, p, p.map(c));
  }
  out.push({ name: 'backdrop', mesh: merge([far, sky]), material: 'sky' }, ...markers());
  return out;
}
function merge2(list: MeshData[]): MeshData { const m = merge(list); m.uv = list.flatMap((x) => x.uv!); return m; }
