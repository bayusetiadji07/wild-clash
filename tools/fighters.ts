/** Desain original petarung: proporsi, warna, dan kostum sebagai primitif SDF bertulang. */
import { blob, clamp, cone, hex, merge, mirror, mix, noise, sculpt, smooth, union, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

export const REST: Record<string, V3> = {
  hips: [0, 1.0, 0], spine: [0, 1.13, 0], chest: [0, 1.31, 0], neck: [0, 1.57, 0], head: [0, 1.68, 0.03], jaw: [0, 1.725, 0.06],
  upperArmL: [0.215, 1.5, 0], lowerArmL: [0.5, 1.5, 0], handL: [0.77, 1.5, 0],
  upperArmR: [-0.215, 1.5, 0], lowerArmR: [-0.5, 1.5, 0], handR: [-0.77, 1.5, 0],
  thighL: [0.115, 0.95, 0], shinL: [0.13, 0.53, 0.015], footL: [0.14, 0.1, -0.02],
  thighR: [-0.115, 0.95, 0], shinR: [-0.13, 0.53, 0.015], footR: [-0.14, 0.1, -0.02],
  tail1: [0, 1.0, -0.11], tail2: [0, 0.93, -0.3], tail3: [0, 0.9, -0.5], tail4: [0, 0.95, -0.69],
};
/** Proporsi khusus. Nama dan susunan tulang selalu sama, jadi semua klip tetap bisa dipakai. */
export const RESTS: Record<string, Record<string, V3>> = {
  // Gorila: kaki pendek, lengan panjang, kepala rendah dan maju. Tanpa ekor: tulang ekor disembunyikan di pinggul.
  brutus: {
    ...REST, hips: [0, 0.9, 0], spine: [0, 1.04, 0], chest: [0, 1.24, 0], neck: [0, 1.55, 0.04], head: [0, 1.64, 0.1], jaw: [0, 1.665, 0.15],
    upperArmL: [0.28, 1.48, 0], lowerArmL: [0.6, 1.48, 0], handL: [0.92, 1.48, 0], upperArmR: [-0.28, 1.48, 0], lowerArmR: [-0.6, 1.48, 0], handR: [-0.92, 1.48, 0],
    thighL: [0.135, 0.85, 0], shinL: [0.155, 0.48, 0.02], footL: [0.165, 0.1, -0.02], thighR: [-0.135, 0.85, 0], shinR: [-0.155, 0.48, 0.02], footR: [-0.165, 0.1, -0.02],
    tail1: [0, 0.9, -0.1], tail2: [0, 0.88, -0.13], tail3: [0, 0.86, -0.16], tail4: [0, 0.84, -0.19],
  },
};
export const restOf = (id: string) => RESTS[id] ?? REST;
export const PARENT: Record<string, string | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', jaw: 'head',
  upperArmL: 'chest', lowerArmL: 'upperArmL', handL: 'lowerArmL', upperArmR: 'chest', lowerArmR: 'upperArmR', handR: 'lowerArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
  tail1: 'hips', tail2: 'tail1', tail3: 'tail2', tail4: 'tail3',
};
export const BONES = Object.keys(REST);

export interface Part { mesh: MeshData; material: 'fur' | 'cloth' | 'leather' | 'claw' | 'eye' | 'metal' }

interface Skin { body: Paint; limb: Paint; leg: Paint; belly: Paint; paw: Paint; tail: Paint }
interface Build { chest: number; arm: number; leg: number; waist: number; tailR: number }

function body(s: Skin, b: Build): Prim[] {
  const A = b.arm, L = b.leg, C = b.chest;
  return [
    blob('hips', [0, 0.99, 0], [0.15 * b.waist, 0.115, 0.118], s.body, 0.06),
    blob('spine', [0, 1.17, 0.005], [0.138 * b.waist, 0.15, 0.1], s.body, 0.07),
    blob('chest', [0, 1.41, -0.01], [0.185 * C, 0.165, 0.128 * C], s.body, 0.07),
    blob('spine', [0, 1.17, 0.045], [0.085, 0.14, 0.072], s.belly, 0.03),
    // Perut berotot: alur tipis terbaca lewat AO.
    ...mirror([0, 1, 2].map((i) => blob('spine', [0.037, 1.1 + i * 0.066, 0.092], [0.035, 0.03, 0.026], s.belly, 0.018))),
    ...mirror([
      blob('chest', [0.082 * C, 1.445, 0.075], [0.096 * C, 0.074, 0.062], s.belly, 0.028, [0, 18, -8]),
      blob('chest', [0.13 * C, 1.36, -0.045], [0.075, 0.13, 0.07], s.body, 0.05),
      cone('chest', [0.05, 1.6, -0.02], [0.18 * C, 1.53, -0.01], 0.06, 0.055, s.body, 0.05),
      blob('upperArmL', [0.238, 1.51, 0], [0.098 * A, 0.088 * A, 0.088 * A], s.limb, 0.045),
      cone('upperArmL', [0.24, 1.5, 0], [0.49, 1.5, 0], 0.066 * A, 0.05 * A, s.limb, 0.04),
      blob('upperArmL', [0.36, 1.518, 0.014], [0.1, 0.05 * A, 0.054 * A], s.limb, 0.03),
      blob('upperArmL', [0.37, 1.482, -0.02], [0.09, 0.045 * A, 0.05 * A], s.limb, 0.03),
      cone('lowerArmL', [0.5, 1.5, 0], [0.755, 1.5, 0], 0.052 * A, 0.041 * A, s.limb, 0.035),
      blob('lowerArmL', [0.585, 1.505, 0], [0.095, 0.054 * A, 0.057 * A], s.limb, 0.03),
      blob('handL', [0.832, 1.5, 0.002], [0.066, 0.05, 0.063], s.paw, 0.03),
      ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [0.876, 1.487, i * 0.0285], [0.033, 0.041, 0.0185], s.paw, 0.012)),
      cone('handL', [0.815, 1.478, 0.055], [0.866, 1.452, 0.05], 0.021, 0.018, s.paw, 0.014),
      cone('thighL', [0.112, 0.93, 0], [0.13, 0.55, 0.012], 0.104 * L, 0.066 * L, s.leg, 0.05),
      blob('thighL', [0.125, 0.8, 0.03], [0.084 * L, 0.15, 0.084 * L], s.leg, 0.04),
      blob('shinL', [0.13, 0.535, 0.03], [0.056 * L, 0.058, 0.05 * L], s.leg, 0.035),
      cone('shinL', [0.13, 0.52, 0.01], [0.14, 0.13, -0.012], 0.06 * L, 0.041 * L, s.leg, 0.04),
      blob('shinL', [0.137, 0.41, -0.03], [0.056 * L, 0.115, 0.055 * L], s.leg, 0.035),
      cone('footL', [0.14, 0.066, -0.05], [0.142, 0.05, 0.095], 0.047, 0.05, s.paw, 0.035),
      ...[-1, 0, 1].map((i) => blob('footL', [0.142 + i * 0.036, 0.036, 0.142 - Math.abs(i) * 0.014], [0.025, 0.031, 0.043], s.paw, 0.014)),
    ]),
    cone('neck', [0, 1.54, -0.015], [0, 1.7, 0.02], 0.083 * C, 0.076, s.body, 0.05),
    cone('tail1', [0, 0.99, -0.09], REST.tail2, 0.042 * b.tailR, 0.038 * b.tailR, s.tail, 0.03),
    cone('tail2', REST.tail2, REST.tail3, 0.038 * b.tailR, 0.04 * b.tailR, s.tail, 0.03),
    cone('tail3', REST.tail3, REST.tail4, 0.04 * b.tailR, 0.038 * b.tailR, s.tail, 0.03),
    cone('tail4', REST.tail4, [0, 1.06, -0.83], 0.038 * b.tailR, 0.02 * b.tailR, s.tail, 0.03),
  ];
}

const claws = (c: Paint) => mirror([
  ...[-1, 0, 1].map((i) => cone('footL', [0.142 + i * 0.037, 0.034, 0.17 - Math.abs(i) * 0.014], [0.142 + i * 0.041, 0.012, 0.207 - Math.abs(i) * 0.014], 0.011, 0.002, c, 0.004)),
  ...[-1.5, -0.5, 0.5, 1.5].map((i) => cone('handL', [0.9, 1.468, i * 0.0285], [0.893, 1.434, i * 0.029], 0.009, 0.002, c, 0.004)),
]);

const eye = (x: number, y: number, z: number, r: number, iris: V3): Prim[] => mirror([
  blob('head', [x, y, z], [r, r, r], (p) => {
    const dx = p[0] - (x + r * 0.05), dy = p[1] - (y + r * 0.02);
    const rr = Math.hypot(dx, dy) / r;
    if (Math.abs(dx) < r * 0.17 * (1 - Math.abs(dy) / (r * 0.75)) && rr < 0.75) return [0.004, 0.004, 0.006];
    return rr < 0.72 ? mix(iris, mul3(iris, 0.45), smooth(0.35, 0.72, rr)) : [0.02, 0.015, 0.012];
  }, 0.005),
]);
const mul3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];

const rig = { bones: BONES, parents: PARENT };
/** Kain: badan yang digembungkan, dipotong oleh daerah. */
function cloth(prims: Prim[], use: (p: Prim) => boolean, thick: (p: V3) => number, region: (p: V3) => number, paint: Paint, cell: number): MeshData {
  const src = prims.filter(use).map((p) => ({ ...p, paint }));
  const u = union(src);
  return sculpt(src.map((p) => ({ ...p, r: p.r + 0.05 })), { cell, ...rig, field: (p) => Math.max(u(p) - thick(p), region(p)) });
}
const band = (axis: 0 | 1, a: number, b: number) => (p: V3) => Math.max(a - Math.abs(p[axis]), Math.abs(p[axis]) - b);

// ───────────────────────────── Ragnar ─────────────────────────────
export function ragnar(q = 1): Part[] {
  const orange = hex('#e8771c'), deep = hex('#b84a0e'), cream = hex('#f6e3c2'), ink = hex('#1c1210');
  const stripes = (u: number, v: number, taper: number) => {
    const s = Math.sin(u + 1.3 * noise([v * 5, u * 0.25, 3]) + Math.abs(v) * 3.2);
    return smooth(0.42 + taper, 0.6 + taper, s);
  };
  const fur = (p: V3) => mix(orange, deep, clamp(0.45 - p[2] * 2.2 + noise([p[0] * 9, p[1] * 9, p[2] * 9]) * 0.25));
  const torso: Paint = (p) => mix(fur(p), ink, stripes(p[1] * 58, p[0] * 6, smooth(-0.02, 0.12, p[2]) * 0.5));
  const arm: Paint = (p) => mix(mix(fur(p), cream, smooth(1.47, 1.44, p[1]) * 0.7), ink, stripes(p[0] * 52, p[2] * 7, smooth(1.5, 1.44, p[1]) * 0.6));
  const leg: Paint = (p) => mix(fur(p), ink, stripes(p[1] * 50, p[0] * 6, smooth(0.02, 0.09, p[2]) * 0.35));
  const tail: Paint = (p) => mix(fur(p), ink, p[2] < -0.74 ? 1 : smooth(0.1, 0.4, Math.sin(p[2] * 46)));
  const B = body({ body: torso, limb: arm, leg, belly: cream, paw: (p) => mix(cream, orange, smooth(1.49, 1.53, p[1]) * 0.8), tail }, { chest: 1.12, arm: 1.16, leg: 1.1, waist: 1.02, tailR: 1 });

  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]);
    const s = Math.sin(y * 105 + x * 34 + 1.4) * smooth(0.035, 0.07, x + Math.max(0, y) * 0.35);
    const mid = y > 0.045 ? smooth(0.55, 0.8, Math.sin(y * 150 - x * 90)) * smooth(0.075, 0.03, x) : 0;
    const white = Math.max(smooth(0.05, 0.02, Math.hypot(x - 0.055, (y - 0.05) * 1.3)), smooth(-0.02, -0.06, y));
    return mix(mix(orange, cream, white), ink, Math.max(smooth(0.45, 0.65, s) * (p[2] < 0.12 ? 1 : 0), mid));
  };
  const ruff = (p: V3) => mix(cream, ink, smooth(0.3, 0.6, Math.sin(p[1] * 80 + 2)) * 0.85);
  const ear: Paint = (p) => (p[2] > 0.012 && Math.hypot(Math.abs(p[0]) - 0.1, p[1] - 1.925) < 0.026 ? hex('#d99a86') : p[1] > 1.945 ? ink : orange);
  const headPrims: Prim[] = [
    blob('head', [0, 1.815, 0.02], [0.128, 0.118, 0.13], face, 0.03),
    cone('head', [0, 1.7, 0.02], [0, 1.77, 0.02], 0.085, 0.09, face, 0.04),
    blob('head', [0, 1.79, 0.13], [0.05, 0.036, 0.07], (p) => mix(orange, cream, smooth(1.79, 1.76, p[1])), 0.03, [14, 0, 0]),
    blob('jaw', [0, 1.722, 0.118], [0.05, 0.026, 0.06], cream, 0.018),
    ...mirror([
      blob('head', [0.034, 1.762, 0.163], [0.043, 0.032, 0.044], cream, 0.016),
      blob('head', [0.06, 1.868, 0.104], [0.05, 0.018, 0.034], (p) => mix(orange, ink, smooth(1.866, 1.878, p[1]) * 0.6), 0.016, [12, 10, 20]),
      blob('head', [0.1, 1.925, 0.0], [0.045, 0.05, 0.02], ear, 0.02, [0, 14, -14]),
      blob('head', [0.092, 1.775, 0.075], [0.044, 0.048, 0.05], face, 0.03),
      ...[0, 1, 2, 3].map((i) => cone('head', [0.098, 1.815 - i * 0.036, 0.03], [0.176 - i * 0.012, 1.775 - i * 0.047, -0.03], 0.03, 0.004, ruff, 0.016)),
    ]),
    blob('head', [0, 1.795, 0.202], [0.023, 0.016, 0.014], hex('#b4574e'), 0.008),
  ];
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));

  const hem = (p: V3) => 0.72 + 0.02 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.12) * 5);
  const red = hex('#a3131c'), gold = hex('#e6a62a');
  const shorts: Paint = (p) => (p[1] > 1.035 || p[1] < hem(p) + 0.03 ? gold : Math.abs(Math.abs(p[0]) - 0.225) < 0.03 && Math.abs(p[2]) < 0.035 ? gold
    : mix(red, hex('#6d0a14'), smooth(0.2, 0.7, Math.sin(p[0] * 40 + p[1] * 9)) * 0.5));
  const rope = (p: V3) => 0.012 + 0.005 * Math.abs(Math.sin(p[0] * 210 + p[2] * 40));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0105 / q, ...rig, ao: all, detail: 0.0022 }),
      sculpt(headPrims, { cell: 0.0062 / q, ...rig, ao: all, detail: 0.0014 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh'), (p) => 0.013 + smooth(0.95, 0.7, p[1]) * 0.034, (p) => Math.max(p[1] - 1.085, hem(p) - p[1]), shorts, 0.011 / q),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), rope, band(0, 0.665, 0.85), (p) => (Math.sin(p[0] * 210 + p[2] * 40) > 0.75 ? hex('#a9946c') : hex('#e9dcbc')), 0.008 / q),
      cloth(B, (p) => p.bone.startsWith('shin') || p.bone.startsWith('foot'), () => 0.011, band(1, 0.1, 0.235), (p) => (p[1] > 0.215 || p[1] < 0.12 ? gold : red), 0.0085 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.013, band(0, 0.375, 0.41), red, 0.0085 / q),
      // Ikat kepala simpul belakang.
      cloth(headPrims, (p) => p.bone === 'head' && p.c[1] > 1.78 && p.c[1] < 1.83 && p.c[2] < 0.05, () => 0.011, (p) => Math.max(1.878 - p[1] - (0.05 - p[2]) * 0.1, p[1] - 1.904 + (0.05 - p[2]) * 0.1), (p) => (Math.sin(Math.atan2(p[0], p[2]) * 22) > 0.55 ? gold : red), 0.0066 / q),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#2a2320')), { cell: 0.0045 / q, ...rig }),
      sculpt(mirror([cone('head', [0.026, 1.752, 0.185], [0.027, 1.716, 0.19], 0.009, 0.002, hex('#fff6df'), 0.004), cone('jaw', [0.02, 1.735, 0.166], [0.02, 1.757, 0.17], 0.007, 0.002, hex('#fff6df'), 0.004)]), { cell: 0.0035 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.052, 1.829, 0.117, 0.0235, hex('#ffc02e')), { cell: 0.0034, ...rig }) },
  ];
}

// ───────────────────────────── Fenrir ─────────────────────────────
export function fenrir(q = 1): Part[] {
  const slate = hex('#5b6b80'), dark = hex('#2a3342'), frost = hex('#e9eff5'), ice = hex('#39c6ee'), navy = hex('#131c30');
  const coat = (p: V3, k = 0) => mix(slate, dark, clamp(0.35 - p[2] * 3.4 + k + noise([p[0] * 13, p[1] * 7, p[2] * 13]) * 0.4));
  const torso: Paint = (p) => coat(p);
  const arm: Paint = (p) => mix(coat([0, 0, 0], (p[1] - 1.5) * 9), frost, smooth(1.475, 1.44, p[1]) * 0.75);
  const tail: Paint = (p) => mix(coat(p, -0.6), frost, smooth(-0.68, -0.78, p[2]));
  const B = [
    ...body({ body: torso, limb: arm, leg: (p) => mix(coat(p), frost, smooth(0.3, 0.12, p[1]) * 0.6), belly: frost, paw: (p) => mix(frost, slate, smooth(1.5, 1.53, p[1]) * 0.6), tail }, { chest: 1.0, arm: 1.0, leg: 0.98, waist: 0.93, tailR: 1.0 }),
    // Ekor lebat dan surai leher.
    blob('tail2', [0, 0.905, -0.4], [0.068, 0.068, 0.13], tail, 0.04, [-8, 0, 0]),
    blob('tail3', [0, 0.925, -0.6], [0.082, 0.08, 0.15], tail, 0.04, [14, 0, 0]),
    ...mirror([0, 1, 2, 3, 4].map((i) => {
      const a = (i / 4) * 2.5 + 0.28, x = Math.sin(a), z = Math.cos(a);
      return cone('chest', [x * 0.085, 1.61, z * 0.075 - 0.01], [x * 0.185, 1.49 - (i < 2 ? 0.03 : 0), z * 0.17 - 0.015], 0.05, 0.007, (p: V3) => (z > 0.2 ? frost : coat(p, 0.2)), 0.022);
    })),
  ];
  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]);
    const mask = Math.max(smooth(-0.005, -0.045, y + x * 0.1), smooth(0.034, 0.016, Math.hypot(x - 0.05, (y - 0.068) * 1.7)), smooth(0.05, 0.085, x) * smooth(0.03, -0.01, y));
    return mix(mix(slate, dark, smooth(0.0, 0.08, y - x * 0.35)), frost, mask);
  };
  const headPrims: Prim[] = [
    blob('head', [0, 1.81, 0.01], [0.108, 0.106, 0.122], face, 0.03),
    cone('head', [0, 1.69, 0.01], [0, 1.77, 0.01], 0.075, 0.08, face, 0.04),
    cone('head', [0, 1.795, 0.09], [0, 1.774, 0.235], 0.054, 0.029, (p) => mix(frost, mix(slate, dark, 0.5), smooth(1.782, 1.802, p[1])), 0.028),
    cone('jaw', [0, 1.727, 0.07], [0, 1.737, 0.212], 0.033, 0.017, frost, 0.014),
    ...mirror([
      blob('head', [0.05, 1.858, 0.096], [0.046, 0.016, 0.032], dark, 0.014, [14, 12, 24]),
      cone('head', [0.066, 1.885, -0.005], [0.098, 2.035, -0.02], 0.042, 0.005, (p) => (p[2] > 0.012 ? hex('#c9a4a0') : dark), 0.018),
      cone('head', [0.052, 1.895, 0.004], [0.094, 2.01, -0.014], 0.026, 0.006, (p) => (p[2] > 0.014 ? hex('#c9a4a0') : dark), 0.016),
      ...[0, 1, 2].map((i) => cone('head', [0.082, 1.808 - i * 0.036, 0.02], [0.165 - i * 0.016, 1.748 - i * 0.046, -0.035], 0.035, 0.004, (p: V3) => mix(frost, slate, smooth(0.09, 0.13, Math.abs(p[0]))), 0.018)),
    ]),
    blob('head', [0, 1.789, 0.26], [0.018, 0.0145, 0.014], hex('#14161c'), 0.006),
  ];
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  const trousers: Paint = (p) => (p[1] > 1.045 ? ice : Math.abs(p[2]) < 0.018 && Math.abs(p[0]) > 0.15 && p[1] < 1.0 ? ice : p[1] < 0.265 ? ice : mix(navy, hex('#22304e'), smooth(0.1, 0.9, Math.sin(p[1] * 34 + p[0] * 14)) * 0.6));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0105 / q, ...rig, ao: all, detail: 0.003 }),
      sculpt(headPrims, { cell: 0.0062 / q, ...rig, ao: all, detail: 0.0018 }),
    ]) },
    { material: 'cloth', mesh: cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin'), (p) => 0.013 + smooth(0.6, 0.27, p[1]) * 0.017 + 0.003 * Math.sin(p[1] * 60), (p) => Math.max(p[1] - 1.085, 0.245 - p[1]), trousers, 0.0105 / q) },
    { material: 'leather', mesh: merge([
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), () => 0.014, band(0, 0.69, 0.868), (p) => (Math.abs(p[0]) < 0.725 ? ice : hex('#10141d')), 0.0082 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.011, band(0, 0.375, 0.395), hex('#10141d'), 0.0082 / q),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#11141b')), { cell: 0.0045 / q, ...rig }),
      sculpt(mirror([cone('head', [0.02, 1.758, 0.222], [0.021, 1.722, 0.228], 0.0075, 0.002, hex('#ffffff'), 0.004)]), { cell: 0.0033 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.046, 1.826, 0.104, 0.021, hex('#46e0ff')), { cell: 0.0032, ...rig }) },
  ];
}

// ───────────────────────────── Brutus ─────────────────────────────
export function brutus(q = 1): Part[] {
  const coal = hex('#34323a'), ash = hex('#58565f'), silver = hex('#b9bcc6'), skin = hex('#6b5a5e'), skinHi = hex('#94807f');
  const green = hex('#2c7a35'), cream = hex('#f0e4c4'), gold = hex('#e6a62a'), hide = hex('#7a4422');
  const n9 = (p: V3) => noise([p[0] * 11, p[1] * 6, p[2] * 11]);
  const fur = (p: V3) => mix(coal, ash, clamp(0.3 + n9(p) * 0.5 + p[2] * 0.8));
  const torso: Paint = (p) => mix(fur(p), silver, smooth(0.0, -0.09, p[2]) * smooth(0.88, 1.0, p[1]) * smooth(1.6, 1.46, p[1]) * (0.85 + n9(p) * 0.3));
  const arm: Paint = (p) => mix(fur(p), ash, smooth(0.55, 0.8, Math.abs(p[0])) * 0.7);
  const bare = (p: V3) => mix(skin, skinHi, clamp(0.35 + noise([p[0] * 16, p[1] * 16, 2]) * 0.5));
  const y = 1.48;
  const B: Prim[] = [
    blob('hips', [0, 0.9, 0], [0.19, 0.135, 0.155], torso, 0.07),
    blob('spine', [0, 1.09, 0.02], [0.215, 0.19, 0.18], torso, 0.08),
    blob('spine', [0, 1.1, 0.13], [0.135, 0.15, 0.085], bare, 0.03),
    ...mirror([0, 1].map((i) => blob('spine', [0.05, 1.05 + i * 0.085, 0.195], [0.047, 0.038, 0.03], bare, 0.02))),
    blob('chest', [0, 1.35, -0.01], [0.27, 0.2, 0.185], torso, 0.08),
    blob('chest', [0, 1.49, -0.09], [0.21, 0.13, 0.12], torso, 0.08),
    cone('neck', [0, 1.5, 0.0], [0, 1.66, 0.08], 0.135, 0.115, fur, 0.07),
    ...mirror([
      blob('chest', [0.115, 1.39, 0.115], [0.135, 0.105, 0.085], bare, 0.03, [0, 20, -8]),
      blob('chest', [0.2, 1.27, -0.05], [0.095, 0.17, 0.105], torso, 0.06),
      cone('chest', [0.06, 1.61, -0.03], [0.25, 1.52, -0.02], 0.09, 0.08, torso, 0.06),
      blob('upperArmL', [0.315, y + 0.01, 0], [0.135, 0.128, 0.125], arm, 0.05),
      cone('upperArmL', [0.31, y, 0], [0.59, y, 0], 0.095, 0.074, arm, 0.05),
      blob('upperArmL', [0.45, y + 0.026, 0.016], [0.12, 0.072, 0.078], arm, 0.035),
      blob('upperArmL', [0.45, y - 0.03, -0.03], [0.11, 0.065, 0.07], arm, 0.035),
      cone('lowerArmL', [0.6, y, 0], [0.9, y, 0], 0.08, 0.064, arm, 0.04),
      blob('lowerArmL', [0.71, y + 0.004, 0], [0.125, 0.092, 0.097], arm, 0.035),
      blob('handL', [0.985, y, 0.002], [0.083, 0.064, 0.082], bare, 0.03),
      ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [1.04, y - 0.016, i * 0.037], [0.042, 0.053, 0.0235], bare, 0.012)),
      cone('handL', [0.965, y - 0.03, 0.072], [1.03, y - 0.062, 0.062], 0.027, 0.022, bare, 0.014),
      cone('thighL', [0.13, 0.84, 0], [0.155, 0.5, 0.012], 0.135, 0.09, fur, 0.06),
      blob('thighL', [0.15, 0.7, 0.035], [0.108, 0.145, 0.108], fur, 0.05),
      blob('shinL', [0.155, 0.485, 0.035], [0.072, 0.068, 0.062], fur, 0.04),
      cone('shinL', [0.155, 0.47, 0.01], [0.165, 0.13, -0.012], 0.08, 0.055, fur, 0.05),
      blob('shinL', [0.162, 0.36, -0.035], [0.073, 0.11, 0.07], fur, 0.04),
      cone('footL', [0.165, 0.068, -0.06], [0.168, 0.052, 0.1], 0.056, 0.06, bare, 0.035),
      ...[-0.6, 0.35, 1.25].map((i) => blob('footL', [0.172 + i * 0.038, 0.037, 0.165 - Math.abs(i) * 0.016], [0.026, 0.033, 0.046], bare, 0.014)),
      cone('footL', [0.13, 0.045, 0.05], [0.088, 0.037, 0.115], 0.036, 0.028, bare, 0.02), // ibu jari kaki mekar ke samping
    ]),
  ];
  const face: Paint = (p) => {
    const x = Math.abs(p[0]), dy = p[1] - 1.765;
    const mask = smooth(0.15, 0.18, p[2]) * smooth(0.112, 0.085, x) * smooth(0.075, 0.05, dy);
    return mix(fur(p), bare(p), mask);
  };
  const H1: Prim[] = [
    blob('head', [0, 1.79, 0.1], [0.125, 0.12, 0.13], face, 0.04),
    cone('head', [0, 1.88, 0.11], [0, 1.9, -0.0], 0.055, 0.07, fur, 0.06), // jambul tulang
    cone('head', [0, 1.7, 0.06], [0, 1.78, 0.08], 0.12, 0.11, fur, 0.05),
    blob('head', [0, 1.728, 0.21], [0.078, 0.06, 0.07], bare, 0.035),
    blob('head', [0, 1.765, 0.262], [0.045, 0.026, 0.022], bare, 0.016),
    blob('jaw', [0, 1.668, 0.2], [0.072, 0.034, 0.072], bare, 0.018),
    ...mirror([
      blob('head', [0.047, 1.834, 0.204], [0.056, 0.02, 0.034], bare, 0.02, [10, 12, 12]),
      blob('head', [0.026, 1.762, 0.276], [0.016, 0.014, 0.012], (p) => (Math.hypot(Math.abs(p[0]) - 0.026, p[1] - 1.76) < 0.009 ? hex('#120c0e') : bare(p)), 0.008),
      blob('head', [0.092, 1.75, 0.14], [0.04, 0.05, 0.05], face, 0.035),
      blob('head', [0.132, 1.79, 0.07], [0.018, 0.034, 0.026], bare, 0.012, [0, 20, 0]),
    ]),
  ];
  const H = union(H1), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  const rest = { bones: BONES, parents: PARENT };
  const hem = (p: V3) => 0.6 + 0.02 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.14) * 4);
  const trunks: Paint = (p) => (p[1] > 0.925 ? (Math.abs(p[0]) < 0.085 && p[2] > 0 ? gold : hide) : p[1] < hem(p) + 0.03 ? cream : Math.abs(p[2]) < 0.03 && Math.abs(p[0]) > 0.2 ? cream
    : mix(green, hex('#1a4d22'), smooth(0.1, 0.8, Math.sin(p[0] * 34 + p[1] * 12)) * 0.6));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0122 / q, ...rest, ao: all, detail: 0.0034 }),
      sculpt(H1, { cell: 0.0068 / q, ...rest, ao: all, detail: 0.0014 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.c[1] === 1.09, (p) => 0.013 + smooth(0.85, 0.6, p[1]) * 0.022, (p) => Math.max(p[1] - 1.0, hem(p) - p[1], p[1] < 0.77 ? 0.014 - Math.abs(p[0]) : -1), trunks, 0.0122 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.013, band(0, 0.5, 0.54), green, 0.0095 / q),
    ]) },
    { material: 'leather', mesh: merge([
      // Sarung tinju terbuka: buku jari tebal, ibu jari dan jari kelihatan.
      cloth(B, (p) => p.bone.startsWith('lowerArm') || (p.bone.startsWith('hand') && p.r > 0.06), (p) => 0.014 + smooth(0.93, 0.98, Math.abs(p[0])) * 0.014, band(0, 0.8, 1.035), (p) => (Math.abs(p[0]) < 0.835 ? cream : Math.abs(p[0]) > 0.955 ? mix(green, hex('#173f1e'), 0.4) : green), 0.0092 / q),
      cloth(B, (p) => p.bone.startsWith('shin') || p.bone.startsWith('foot'), () => 0.012, band(1, 0.13, 0.215), (p) => (p[1] > 0.195 || p[1] < 0.15 ? hide : cream), 0.01 / q),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(mirror([-0.6, 0.35, 1.25].map((i) => blob('footL', [0.172 + i * 0.038, 0.05, 0.198 - Math.abs(i) * 0.016], [0.015, 0.012, 0.014], hex('#221c1e'), 0.003))), { cell: 0.0045 / q, ...rest }),
      sculpt(mirror([cone('head', [0.034, 1.7, 0.255], [0.036, 1.664, 0.262], 0.011, 0.003, cream, 0.004), cone('jaw', [0.05, 1.688, 0.236], [0.052, 1.722, 0.244], 0.011, 0.003, cream, 0.004)]), { cell: 0.0036 / q, ...rest }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.046, 1.803, 0.214, 0.0195, hex('#ff9d2b')), { cell: 0.0032, ...rest }) },
  ];
}

// ───────────────────────────── Kitsune ─────────────────────────────
export function kitsune(q = 1): Part[] {
  const ivory = hex('#f7eee6'), blush = hex('#e6cfc4'), red = hex('#cf2436'), plum = hex('#3a2150'), violet = hex('#6a35a0'), gold = hex('#e6b04a'), sock = hex('#4a2436');
  const n9 = (p: V3) => noise([p[0] * 13, p[1] * 8, p[2] * 13]);
  const fur = (p: V3) => mix(ivory, blush, clamp(0.25 + n9(p) * 0.5 - p[2] * 1.4));
  const arm: Paint = (p) => mix(fur(p), sock, smooth(0.56, 0.68, Math.abs(p[0])));
  const leg: Paint = (p) => mix(fur(p), sock, smooth(0.34, 0.2, p[1]));
  const B = body({ body: fur, limb: arm, leg, belly: ivory, paw: sock, tail: fur }, { chest: 0.88, arm: 0.84, leg: 0.88, waist: 0.84, tailR: 1 }).filter((p) => !p.bone.startsWith('tail'));
  // Sembilan ekor mengipas, semuanya mengikuti rantai tulang ekor yang sama.
  const tails: Prim[] = [];
  for (let i = 0; i < 9; i++) {
    const e = (-22 + i * 11.5) * Math.PI / 180, sx = [0.0, 0.3, -0.3, 0.12, -0.42, 0.42, -0.14, 0.26, -0.2][i], L = 0.8 + 0.1 * Math.sin(i * 1.9);
    const at = (s: number): V3 => { const a = e + s * 0.55 - 0.15; return [sx * s * (1.5 - s * 0.5), 1.0 + Math.sin(a) * s * L, -0.08 - Math.cos(a) * s * L]; };
    const R = [0.02, 0.043, 0.058, 0.05, 0.006], S = [0, 0.22, 0.5, 0.78, 1.02];
    for (let k = 0; k < 4; k++) tails.push(cone(`tail${k + 1}`, at(S[k]), at(S[k + 1]), R[k], R[k + 1], (p) => {
      const s = Math.hypot(p[1] - 1.0, p[2] + 0.08, p[0]) / L;
      return mix(fur(p), red, smooth(0.7, 0.76, s + n9(p) * 0.05));
    }, 0.018));
  }
  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]);
    const cheek = smooth(0.012, 0.004, Math.abs(y + 0.028 + (x - 0.07) * 0.55)) * smooth(0.045, 0.06, x) * smooth(0.02, 0.05, p[2]);
    const brow = smooth(0.012, 0.004, Math.hypot((x - 0.03) * 0.55, y - 0.083)) * smooth(0.03, 0.06, p[2]);
    const mark = smooth(0.013, 0.007, Math.hypot(x * 1.7, (y - 0.062) * 0.75)) * smooth(0.05, 0.08, p[2]);
    const liner = smooth(0.036, 0.026, Math.hypot((x - 0.052) * 0.8, (y - 0.026) * 1.5)) * smooth(0.05, 0.08, p[2]);
    return mix(fur(p), red, Math.max(cheek, brow, mark, liner));
  };
  const headPrims: Prim[] = [
    blob('head', [0, 1.808, 0.008], [0.1, 0.098, 0.112], face, 0.03),
    cone('head', [0, 1.69, 0.01], [0, 1.77, 0.01], 0.062, 0.07, fur, 0.04),
    cone('head', [0, 1.79, 0.085], [0, 1.762, 0.238], 0.046, 0.019, (p) => mix(ivory, face(p), smooth(0.13, 0.08, p[2])), 0.028),
    cone('jaw', [0, 1.727, 0.065], [0, 1.733, 0.205], 0.028, 0.012, ivory, 0.014),
    ...mirror([
      cone('head', [0.064, 1.875, -0.005], [0.118, 2.075, -0.03], 0.05, 0.006, (p) => (p[1] > 2.0 ? red : p[2] > 0.01 ? hex('#e9a5a5') : fur(p)), 0.018),
      cone('head', [0.046, 1.882, 0.004], [0.108, 2.04, -0.022], 0.032, 0.007, (p) => (p[1] > 2.0 ? red : p[2] > 0.012 ? hex('#e9a5a5') : fur(p)), 0.016),
      ...[0, 1].map((i) => cone('head', [0.074, 1.79 - i * 0.038, 0.02], [0.158 - i * 0.02, 1.735 - i * 0.045, -0.03], 0.034, 0.003, fur, 0.018)),
    ]),
    blob('head', [0, 1.772, 0.256], [0.013, 0.011, 0.011], hex('#1a1016'), 0.005),
  ];
  const H = union(headPrims), Bu = union(B), T = union(tails), all = (p: V3) => Math.min(H(p), Bu(p), T(p));
  const weave = (p: V3, a: V3, b: V3) => mix(a, b, smooth(0.1, 0.9, Math.sin(p[1] * 40 + p[0] * 22)) * 0.55);
  const neckline = (p: V3) => (p[2] > -0.03 ? (p[1] - 1.29) * 0.3 - Math.abs(p[0]) : -1);
  const top: Paint = (p) => (neckline(p) > -0.022 ? gold : p[1] < 1.12 && p[1] > 1.02 ? (Math.sin(p[1] * 190) > 0.7 ? hex('#8f1524') : red) : Math.abs(p[0]) > 0.205 ? gold : weave(p, violet, plum));
  const pants: Paint = (p) => (p[1] < 0.3 ? gold : Math.abs(p[2]) < 0.016 && Math.abs(p[0]) > 0.14 ? violet : weave(p, plum, hex('#241433')));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0112 / q, ...rig, ao: all, detail: 0.0022 }),
      sculpt(tails, { cell: 0.0168 / q, ...rig, ao: all, detail: 0.004 }),
      sculpt(headPrims, { cell: 0.0062 / q, ...rig, ao: all, detail: 0.0014 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin'), (p) => 0.012 + smooth(0.7, 0.42, p[1]) * 0.03 * smooth(0.27, 0.36, p[1]), (p) => Math.max(p[1] - 1.05, 0.28 - p[1]), pants, 0.0112 / q),
      cloth(B, (p) => ['hips', 'spine', 'chest'].includes(p.bone) || (p.bone.startsWith('upperArm') && Math.abs(p.c[0]) < 0.26), (p) => 0.013 + smooth(1.02, 0.94, p[1]) * 0.03, (p) => Math.max(p[1] - 1.585, 0.93 - p[1], Math.abs(p[0]) - 0.225, neckline(p)), top, 0.0112 / q),
    ]) },
    { material: 'leather', mesh: merge([
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), () => 0.012, band(0, 0.56, 0.8), (p) => (Math.abs(p[0]) < 0.585 || Math.abs(p[0]) > 0.775 ? gold : plum), 0.0088 / q),
      cloth(B, (p) => p.bone.startsWith('shin'), () => 0.012, band(1, 0.13, 0.285), (p) => (Math.sin(p[1] * 150) > 0.55 ? plum : ivory), 0.009 / q),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#2a141c')), { cell: 0.0045 / q, ...rig }),
      sculpt(mirror([cone('head', [0.015, 1.752, 0.215], [0.016, 1.722, 0.219], 0.0062, 0.002, hex('#ffffff'), 0.004)]), { cell: 0.003 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.044, 1.824, 0.092, 0.0195, hex('#ffd23e')), { cell: 0.0032, ...rig }) },
  ];
}
export const FIGHTERS: Record<string, (q?: number) => Part[]> = { ragnar, fenrir, brutus, kitsune };
