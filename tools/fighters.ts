/** Desain original petarung: proporsi, warna, dan kostum sebagai primitif SDF bertulang. */
import { add, blob, clamp, cone, cross, dot, hex, len, merge, mirror, mix, mul, noise, norm, sculpt, smooth, sub, union, type MeshData, type Paint, type Prim, type V3 } from './sculpt.ts';

export const REST: Record<string, V3> = {
  hips: [0, 1.0, 0], spine: [0, 1.13, 0], chest: [0, 1.31, 0], neck: [0, 1.57, 0], head: [0, 1.68, 0.03], jaw: [0, 1.725, 0.06],
  upperArmL: [0.215, 1.5, 0], lowerArmL: [0.5, 1.5, 0], handL: [0.77, 1.5, 0],
  upperArmR: [-0.215, 1.5, 0], lowerArmR: [-0.5, 1.5, 0], handR: [-0.77, 1.5, 0],
  thighL: [0.115, 0.95, 0], shinL: [0.13, 0.53, 0.015], footL: [0.14, 0.1, -0.02],
  thighR: [-0.115, 0.95, 0], shinR: [-0.13, 0.53, 0.015], footR: [-0.14, 0.1, -0.02],
  tail1: [0, 1.0, -0.11], tail2: [0, 0.93, -0.3], tail3: [0, 0.9, -0.5], tail4: [0, 0.95, -0.69],
};
/** Proporsi khusus. Tulang dasar selalu sama, jadi klip bersama tetap bisa dipakai; tulang tambahan (sayap) hanya di akhir daftar. */
export const RESTS: Record<string, Record<string, V3>> = {
  // Gorila: kaki pendek, lengan panjang, kepala rendah dan maju. Tanpa ekor: tulang ekor disembunyikan di pinggul.
  brutus: {
    ...REST, hips: [0, 0.9, 0], spine: [0, 1.04, 0], chest: [0, 1.24, 0], neck: [0, 1.55, 0.04], head: [0, 1.64, 0.1], jaw: [0, 1.665, 0.15],
    upperArmL: [0.28, 1.48, 0], lowerArmL: [0.6, 1.48, 0], handL: [0.92, 1.48, 0], upperArmR: [-0.28, 1.48, 0], lowerArmR: [-0.6, 1.48, 0], handR: [-0.92, 1.48, 0],
    thighL: [0.135, 0.85, 0], shinL: [0.155, 0.48, 0.02], footL: [0.165, 0.1, -0.02], thighR: [-0.135, 0.85, 0], shinR: [-0.155, 0.48, 0.02], footR: [-0.165, 0.1, -0.02],
    tail1: [0, 0.9, -0.1], tail2: [0, 0.88, -0.13], tail3: [0, 0.86, -0.16], tail4: [0, 0.84, -0.19],
  },
  // Macan kumbang: ekor panjang dan ramping.
  nox: { ...REST, tail2: [0, 0.89, -0.34], tail3: [0, 0.83, -0.57], tail4: [0, 0.88, -0.8] },
  // Elang: ekor kipas pendek dan sepasang sayap di punggung.
  aeris: { ...REST, tail1: [0, 0.985, -0.1], tail2: [0, 0.895, -0.225], tail3: [0, 0.805, -0.35], tail4: [0, 0.715, -0.475],
    wingL: [0.075, 1.46, -0.105], wingTipL: [0.4, 1.7, -0.228], wingR: [-0.075, 1.46, -0.105], wingTipR: [-0.4, 1.7, -0.228] },
  // Buaya: kaki pendek, badan tong, moncong panjang dengan engsel rahang jauh di belakang, ekor tebal dan panjang.
  krok: {
    ...REST, hips: [0, 0.9, 0], spine: [0, 1.04, 0], chest: [0, 1.23, 0], neck: [0, 1.52, 0.03], head: [0, 1.63, 0.07], jaw: [0, 1.7, 0.09],
    upperArmL: [0.265, 1.46, 0], lowerArmL: [0.565, 1.46, 0], handL: [0.86, 1.46, 0], upperArmR: [-0.265, 1.46, 0], lowerArmR: [-0.565, 1.46, 0], handR: [-0.86, 1.46, 0],
    thighL: [0.13, 0.85, 0], shinL: [0.15, 0.48, 0.02], footL: [0.16, 0.1, -0.02], thighR: [-0.13, 0.85, 0], shinR: [-0.15, 0.48, 0.02], footR: [-0.16, 0.1, -0.02],
    tail1: [0, 0.9, -0.1], tail2: [0, 0.82, -0.36], tail3: [0, 0.7, -0.61], tail4: [0, 0.58, -0.86],
  },
  // Red panda: badan 0,9 kali ukuran biasa dengan ekor lebat yang panjang. Dipahat pada ukuran biasa, lalu diperkecil.
  pandu: Object.fromEntries(Object.entries({ ...REST, jaw: [0, 1.74, 0.07], tail2: [0, 0.91, -0.33], tail3: [0, 0.87, -0.58], tail4: [0, 0.9, -0.82] } as Record<string, V3>).map(([k, v]) => [k, mul(v, 0.9)])),
  // Komodo: badan ramping panjang, leher panjang, kepala pipih, ekor kuat yang hampir sepanjang badannya.
  komo: {
    ...REST, hips: [0, 0.95, 0], spine: [0, 1.09, 0], chest: [0, 1.275, 0.005], neck: [0, 1.53, 0.02], head: [0, 1.7, 0.1], jaw: [0, 1.755, 0.125],
    upperArmL: [0.222, 1.465, 0], lowerArmL: [0.51, 1.465, 0], handL: [0.79, 1.465, 0], upperArmR: [-0.222, 1.465, 0], lowerArmR: [-0.51, 1.465, 0], handR: [-0.79, 1.465, 0],
    thighL: [0.118, 0.9, 0], shinL: [0.135, 0.505, 0.018], footL: [0.145, 0.1, -0.02], thighR: [-0.118, 0.9, 0], shinR: [-0.135, 0.505, 0.018], footR: [-0.145, 0.1, -0.02],
    tail1: [0, 0.94, -0.1], tail2: [0, 0.87, -0.36], tail3: [0, 0.77, -0.64], tail4: [0, 0.66, -0.92],
  },
  // Badak jawa: kepala rendah dan maju, badan tong, kaki tebal, ekor pendek yang menggantung.
  badra: {
    ...REST, hips: [0, 0.88, 0], spine: [0, 1.03, 0], chest: [0, 1.24, 0], neck: [0, 1.5, 0.06], head: [0, 1.61, 0.13], jaw: [0, 1.61, 0.2],
    upperArmL: [0.295, 1.44, 0], lowerArmL: [0.58, 1.44, 0], handL: [0.86, 1.44, 0], upperArmR: [-0.295, 1.44, 0], lowerArmR: [-0.58, 1.44, 0], handR: [-0.86, 1.44, 0],
    thighL: [0.15, 0.83, 0], shinL: [0.175, 0.47, 0.02], footL: [0.185, 0.1, -0.02], thighR: [-0.15, 0.83, 0], shinR: [-0.175, 0.47, 0.02], footR: [-0.185, 0.1, -0.02],
    tail1: [0, 0.93, -0.19], tail2: [0, 0.85, -0.255], tail3: [0, 0.76, -0.29], tail4: [0, 0.67, -0.31],
  },
  // Harimau bersurai: proporsi biasa, ekor tipis dan panjang.
  mao: { ...REST, tail2: [0, 0.9, -0.33], tail3: [0, 0.86, -0.56], tail4: [0, 0.93, -0.78] },
  // Kucing: kepala besar, bahu dan lengan tebal, kaki pendek. Tulang gada di akhir: pangkalnya titik genggam pada gagang.
  king: {
    ...REST, hips: [0, 0.8, 0], spine: [0, 0.94, 0], chest: [0, 1.13, 0], neck: [0, 1.4, 0.005], head: [0, 1.47, 0.02], jaw: [0, 1.585, 0.09],
    upperArmL: [0.262, 1.36, 0], lowerArmL: [0.53, 1.36, 0], handL: [0.795, 1.36, 0], upperArmR: [-0.262, 1.36, 0], lowerArmR: [-0.53, 1.36, 0], handR: [-0.795, 1.36, 0],
    thighL: [0.13, 0.74, 0], shinL: [0.155, 0.42, 0.02], footL: [0.165, 0.1, -0.02], thighR: [-0.13, 0.74, 0], shinR: [-0.155, 0.42, 0.02], footR: [-0.165, 0.1, -0.02],
    tail1: [0, 0.84, -0.12], tail2: [0, 0.82, -0.34], tail3: [0, 0.95, -0.52], tail4: [0, 1.16, -0.56],
    hammerL: [0.1, 1.17, -0.225], hammerR: [-0.1, 1.17, -0.225], hammerTipL: [0.475, 1.72, -0.34], hammerTipR: [-0.475, 1.72, -0.34],
  },
  // Trenggiling: kaki pendek, punggung bungkuk, moncong lancip, ekor lebar yang menjuntai berat.
  sisik: {
    ...REST, hips: [0, 0.88, 0], spine: [0, 1.02, 0], chest: [0, 1.21, 0], neck: [0, 1.47, 0.035], head: [0, 1.6, 0.09], jaw: [0, 1.655, 0.13],
    upperArmL: [0.232, 1.42, 0], lowerArmL: [0.515, 1.42, 0], handL: [0.79, 1.42, 0], upperArmR: [-0.232, 1.42, 0], lowerArmR: [-0.515, 1.42, 0], handR: [-0.79, 1.42, 0],
    thighL: [0.125, 0.83, 0], shinL: [0.145, 0.47, 0.02], footL: [0.155, 0.1, -0.02], thighR: [-0.125, 0.83, 0], shinR: [-0.145, 0.47, 0.02], footR: [-0.155, 0.1, -0.02],
    tail1: [0, 0.88, -0.1], tail2: [0, 0.77, -0.35], tail3: [0, 0.63, -0.59], tail4: [0, 0.5, -0.83],
  },
  // Kancil: badan kecil, kaki ramping, ekor pendek. Dipahat pada ukuran biasa, lalu diperkecil.
  cili: Object.fromEntries(Object.entries({ ...REST, jaw: [0, 1.74, 0.07], tail1: [0, 1.03, -0.1], tail2: [0, 1.06, -0.17], tail3: [0, 1.05, -0.23], tail4: [0, 1.01, -0.28] } as Record<string, V3>).map(([k, v]) => [k, mul(v, 0.88)])),
  // Kasuari: tungkai paling panjang, leher jenjang, kepala bermahkota tanduk. Tulang ekornya menggantungkan bulu pinggul.
  kasu: {
    ...REST, hips: [0, 1.1, 0], spine: [0, 1.22, 0], chest: [0, 1.37, 0], neck: [0, 1.6, 0.015], head: [0, 1.84, 0.075], jaw: [0, 1.885, 0.13],
    upperArmL: [0.2, 1.545, 0], lowerArmL: [0.465, 1.545, 0], handL: [0.72, 1.545, 0], upperArmR: [-0.2, 1.545, 0], lowerArmR: [-0.465, 1.545, 0], handR: [-0.72, 1.545, 0],
    thighL: [0.112, 1.05, 0], shinL: [0.128, 0.585, 0.015], footL: [0.138, 0.1, -0.02], thighR: [-0.112, 1.05, 0], shinR: [-0.128, 0.585, 0.015], footR: [-0.138, 0.1, -0.02],
    tail1: [0, 1.08, -0.13], tail2: [0, 1.0, -0.2], tail3: [0, 0.91, -0.255], tail4: [0, 0.82, -0.3],
  },
};
/** Arah gada kiri di punggung, dari titik genggam ke kepalanya; panjangnya = jarak ke pusat kepala gada. */
export const HAMMER: V3 = [0.375, 0.55, -0.115];
export const restOf = (id: string) => RESTS[id] ?? REST;
export const PARENT: Record<string, string | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', jaw: 'head',
  upperArmL: 'chest', lowerArmL: 'upperArmL', handL: 'lowerArmL', upperArmR: 'chest', lowerArmR: 'upperArmR', handR: 'lowerArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
  tail1: 'hips', tail2: 'tail1', tail3: 'tail2', tail4: 'tail3',
  hammerL: 'chest', hammerR: 'chest', hammerTipL: 'hammerL', hammerTipR: 'hammerR',
  wingL: 'chest', wingTipL: 'wingL', wingR: 'chest', wingTipR: 'wingR',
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
// ───────────────────────────── Nox ─────────────────────────────
export function nox(q = 1): Part[] {
  const ink = hex('#1d1d27'), sheen = hex('#3b3b4e'), smoke = hex('#54546a'), crimson = hex('#c2183a'), wine = hex('#5e0f24'), coal = hex('#23252f'), steel = hex('#aeb6c4');
  const R9 = RESTS.nox;
  // Tutul samar yang hanya terlihat saat terkena cahaya, seperti macan kumbang asli.
  const spots = (p: V3) => { const n = noise([p[0] * 24, p[1] * 24, p[2] * 24]); return smooth(0.13, 0.05, Math.abs(n - 0.28)); };
  const fur = (p: V3) => mix(mix(ink, sheen, clamp(0.35 + noise([p[0] * 8, p[1] * 8, p[2] * 8]) * 0.4 + p[2] * 1.6)), hex('#0c0c12'), spots(p) * 0.75);
  const pads = hex('#2b2630');
  const B = [
    ...body({ body: fur, limb: fur, leg: fur, belly: (p) => mix(fur(p), smoke, 0.35), paw: (p) => mix(fur(p), pads, 0.5), tail: fur }, { chest: 0.97, arm: 0.95, leg: 0.95, waist: 0.84, tailR: 1 }).filter((p) => !p.bone.startsWith('tail')),
    cone('tail1', R9.tail1, R9.tail2, 0.04, 0.032, fur, 0.03), cone('tail2', R9.tail2, R9.tail3, 0.032, 0.029, fur, 0.02), cone('tail3', R9.tail3, R9.tail4, 0.029, 0.028, fur, 0.02),
    cone('tail4', R9.tail4, [0, 1.02, -1.0], 0.028, 0.03, fur, 0.02), cone('tail4', [0, 1.02, -1.0], [0, 1.13, -1.07], 0.031, 0.018, (p) => mix(fur(p), hex('#08080c'), 0.6), 0.02),
  ];
  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]);
    const muzzle = smooth(-0.012, -0.05, y) * smooth(0.06, 0.12, p[2]);
    const slash = smooth(0.0085, 0.0045, Math.abs(x - 0.055 - (y + 0.02) * 0.18)) * smooth(-0.075, -0.055, y) * smooth(0.075, 0.055, y) * smooth(0.02, 0.06, p[2]) * smooth(0.125, 0.105, p[2]); // coreng perang
    return mix(mix(fur(p), smoke, muzzle * 0.5), crimson, slash);
  };
  const ear: Paint = (p) => (p[2] > 0.008 && Math.hypot(Math.abs(p[0]) - 0.088, p[1] - 1.918) < 0.022 ? hex('#5a3a46') : ink);
  const headPrims: Prim[] = [
    blob('head', [0, 1.812, 0.012], [0.113, 0.104, 0.12], face, 0.03),
    cone('head', [0, 1.69, 0.01], [0, 1.77, 0.01], 0.072, 0.08, fur, 0.04),
    blob('head', [0, 1.796, 0.118], [0.042, 0.032, 0.066], face, 0.028, [16, 0, 0]),
    blob('jaw', [0, 1.726, 0.105], [0.043, 0.023, 0.056], (p) => mix(ink, smoke, 0.45), 0.018),
    ...mirror([
      blob('head', [0.029, 1.762, 0.146], [0.036, 0.027, 0.04], face, 0.015),
      blob('head', [0.055, 1.86, 0.094], [0.046, 0.0145, 0.034], ink, 0.015, [14, 12, 24]),
      blob('head', [0.088, 1.912, -0.004], [0.036, 0.042, 0.017], ear, 0.018, [0, 14, -18]),
      blob('head', [0.08, 1.776, 0.055], [0.04, 0.044, 0.05], face, 0.03),
    ]),
    blob('head', [0, 1.79, 0.186], [0.02, 0.0135, 0.012], hex('#3c2430'), 0.007),
  ];
  // Syal: lilitan di leher dan dua juntai di punggung.
  const wool = (p: V3) => mix(crimson, wine, clamp(0.45 + Math.sin(p[1] * 130 + p[0] * 40) * 0.28 + noise([p[0] * 30, p[1] * 30, p[2] * 30]) * 0.3));
  const scarf: Prim[] = [];
  for (let i = 0; i < 12; i++) {
    const at = (k: number): V3 => { const a = (k / 12) * Math.PI * 2; return [Math.sin(a) * 0.108, 1.6 + Math.cos(a) * -0.022, Math.cos(a) * 0.1 - 0.006]; };
    scarf.push(cone('chest', at(i), at(i + 1), 0.044 + (i % 3) * 0.004, 0.044 + ((i + 1) % 3) * 0.004, wool, 0.02));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const at = (k: number): V3 => [s * (0.03 + k * 0.026), 1.585 - k * 0.115, -0.125 - Math.sin(k * 0.9 + s) * 0.018 - k * 0.022], c = mix(at(i), at(i + 1), 0.5);
    scarf.push(blob('chest', c, [0.043 + i * 0.004, 0.078, 0.016], wool, 0.03, [12, 0, s * 12]));
  }
  const H = union(headPrims), Bu = union(B), Sc = union(scarf), all = (p: V3) => Math.min(H(p), Bu(p), Sc(p));
  const cut = (p: V3) => (p[2] > -0.02 ? (p[1] - 1.2) * 0.42 - Math.abs(p[0]) : -1);
  const plate = (p: V3) => smooth(0.75, 0.9, Math.abs(Math.sin(p[1] * 46)));
  const vest: Paint = (p) => (cut(p) > -0.016 || p[1] > 1.55 ? crimson : p[1] < 1.1 ? (Math.abs(p[0]) < 0.038 && p[2] > 0 ? steel : wine) : mix(coal, hex('#121319'), plate(p)));
  const trousers: Paint = (p) => (p[1] < 0.47 && p[1] > 0.4 ? crimson : p[1] < 0.4 ? mix(hex('#30323e'), hex('#17181f'), smooth(0.2, 0.7, Math.sin(p[1] * 130 + p[0] * 30))) : Math.abs(p[2]) < 0.013 && Math.abs(p[0]) > 0.14 ? wine : mix(coal, hex('#15161d'), smooth(0.1, 0.9, Math.sin(p[1] * 30 + p[0] * 24)) * 0.7));
  // Cakar baja di punggung pelindung tangan.
  const blades = mirror([-1, 0, 1].flatMap((i) => [
    cone('handL', [0.79, 1.548, i * 0.03], [0.93, 1.55, i * 0.034], 0.0125, 0.0105, steel, 0.006),
    cone('handL', [0.93, 1.55, i * 0.034], [1.055 - Math.abs(i) * 0.02, 1.516, i * 0.036], 0.0105, 0.0022, (p: V3) => mix(steel, crimson, smooth(1.0, 1.04, Math.abs(p[0]))), 0.006),
  ]));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0111 / q, ...rig, ao: all, detail: 0.0016 }),
      sculpt(headPrims, { cell: 0.0062 / q, ...rig, ao: all, detail: 0.001 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin'), (p) => 0.012 + smooth(0.62, 0.48, p[1]) * smooth(0.42, 0.47, p[1]) * 0.02, (p) => Math.max(p[1] - 1.06, 0.135 - p[1]), trousers, 0.0121 / q),
      cloth(B, (p) => ['hips', 'spine', 'chest'].includes(p.bone) || (p.bone.startsWith('upperArm') && Math.abs(p.c[0]) < 0.26), () => 0.014, (p) => Math.max(p[1] - 1.575, 1.0 - p[1], Math.abs(p[0]) - 0.205, cut(p)), vest, 0.0121 / q),
      sculpt(scarf, { cell: 0.0128 / q, ...rig, ao: all, detail: 0.0024 }),
    ]) },
    { material: 'leather', mesh: merge([
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.013 + smooth(1.52, 1.55, p[1]) * 0.006, band(0, 0.6, 0.845), (p) => (Math.abs(p[0]) < 0.62 || Math.abs(Math.abs(p[0]) - 0.71) < 0.008 ? crimson : coal), 0.0086 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.011, band(0, 0.36, 0.385), crimson, 0.0086 / q),
    ]) },
    { material: 'metal', mesh: sculpt(blades, { cell: 0.0062 / q, ...rig }) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#cfd3dc')), { cell: 0.0045 / q, ...rig }),
      sculpt(mirror([cone('head', [0.021, 1.75, 0.168], [0.022, 1.713, 0.173], 0.0078, 0.002, hex('#fffaf0'), 0.004), cone('jaw', [0.017, 1.735, 0.148], [0.017, 1.755, 0.152], 0.006, 0.002, hex('#fffaf0'), 0.004)]), { cell: 0.0034 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.047, 1.824, 0.1, 0.0215, hex('#e4ff3a')), { cell: 0.0032, ...rig }) },
  ];
}
// ───────────────────────────── Aeris ─────────────────────────────
/** Bulu dari a ke b sebagai lembar dua sisi yang cekung, dengan tulang bulu di tengah. side -1 = cermin ke kanan. */
function plume(m: MeshData, bones: string[], boneAt: (c: number) => [string, string, number], a: V3, b: V3, w: number, n0: V3, paint: Paint, seg: number, side = 1) {
  const ab = sub(b, a), L = len(ab), d = mul(ab, 1 / L), n = norm(sub(n0, mul(d, dot(n0, d)))), s = cross(d, n), base = m.pos.length / 3;
  for (let k = 0; k <= seg; k++) {
    const c = k / seg, wide = w * (0.5 + 0.5 * smooth(0, 0.3, c)) * Math.sqrt(Math.max(0, 1 - (Math.max(0, c - 0.68) / 0.32) ** 2)), at = add(a, mul(ab, c)), [b0, b1, t] = boneAt(c), w1 = Math.round(t * 255);
    for (const f of [1, -1]) for (const e of [-1, 0, 1]) {
      const p = add(add(at, mul(s, e * wide)), mul(n, f * (e ? 0.0012 : 0.007 * (1 - 0.6 * c)) - e * e * wide * 0.2)), q = norm(add(mul(n, f), mul(s, e * 0.5))), col = mul(typeof paint === 'function' ? paint(p) : paint, e ? 0.74 : 1);
      m.pos.push(p[0] * side, p[1], p[2]); m.nor.push(q[0] * side, q[1], q[2]); m.col.push(...col);
      m.joints!.push(bones.indexOf(b0), bones.indexOf(b1), 0, 0); m.weights!.push(255 - w1, w1, 0, 0);
    }
  }
  for (let k = 0; k < seg; k++) for (let f = 0; f < 2; f++) for (let e = 0; e < 2; e++) {
    const A = base + k * 6 + f * 3 + e, B = A + 1, C = B + 6, D = A + 6;
    if ((f === 0) === (side > 0)) m.idx.push(A, B, C, A, C, D); else m.idx.push(A, C, B, A, D, C);
  }
}
export function aeris(q = 1): Part[] {
  const umber = hex('#5a3517'), amber = hex('#a3682c'), dusk = hex('#2f1b0e'), snow = hex('#fbf7ec'), pearl = hex('#d9cdb6'), beak = hex('#f2b21f'), scale = hex('#dd9d1e'), horn = hex('#2a2018');
  const teal = hex('#0f8f88'), deep = hex('#0a4f58'), gold = hex('#e9b547'), foam = hex('#d9fff4');
  const R0 = RESTS.aeris, wingRig = { bones: Object.keys(R0), parents: PARENT };
  // Barisan bulu pendek yang saling menumpuk.
  const scales = (p: V3, f = 62) => { const a = Math.atan2(p[0], p[2] + 0.001) * 7, v = p[1] * f + Math.abs(Math.sin(a)) * 1.5; return v - Math.floor(v); };
  const fur = (p: V3) => mix(mix(umber, amber, clamp(0.3 + noise([p[0] * 9, p[1] * 9, p[2] * 9]) * 0.4 + p[2] * 1.4)), dusk, smooth(0.3, 0.02, scales(p)) * 0.6);
  const breast = (p: V3) => mix(mix(amber, pearl, 0.55), umber, smooth(0.3, 0.02, scales(p, 54)) * 0.6);
  const armP: Paint = (p) => mix(mix(umber, amber, clamp(0.4 + noise([p[0] * 14, p[1] * 9, p[2] * 9]) * 0.5)), dusk, smooth(0.35, 0.05, (Math.abs(p[0]) * 34 + Math.abs(Math.sin(p[1] * 60)) * 0.8) % 1) * 0.45);
  const shank = (p: V3) => mix(scale, hex('#9a6410'), smooth(0.72, 0.95, Math.abs(Math.sin(p[1] * 105))) * 0.7);
  const leg: Paint = (p) => (p[1] < 0.4 ? shank(p) : fur(p));
  const talon: Paint = (p) => mix(scale, hex('#9a6410'), smooth(0.6, 0.9, Math.abs(Math.sin((Math.abs(p[0]) + p[2]) * 95))) * 0.45);
  const B = [
    ...body({ body: fur, limb: armP, leg, belly: breast, paw: talon, tail: fur }, { chest: 0.95, arm: 0.86, leg: 0.88, waist: 0.82, tailR: 1 }).filter((p) => !p.bone.startsWith('tail') && !(p.bone.startsWith('foot') && p.r < 0.05)),
    ...mirror([
      // Kaki pemangsa: tiga jari depan, satu jari belakang.
      ...[-1, 0, 1].map((i) => cone('footL', [0.142 + i * 0.02, 0.045, 0.07], [0.142 + i * 0.072, 0.03, 0.205 - Math.abs(i) * 0.022], 0.03, 0.021, talon, 0.02)),
      cone('footL', [0.14, 0.05, -0.05], [0.14, 0.03, -0.13], 0.03, 0.02, talon, 0.02),
      // Celana bulu di atas betis.
      ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return cone('shinL', [0.133 + Math.sin(a) * 0.045, 0.5, 0.008 + Math.cos(a) * 0.045], [0.135 + Math.sin(a) * 0.075, 0.335 - (i % 2) * 0.03, -0.004 + Math.cos(a) * 0.075], 0.034, 0.005, fur, 0.014); }),
    ]),
    // Rumbai bulu putih di leher.
    ...Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); return cone('chest', [s * 0.07, 1.615, c * 0.066 - 0.01], [s * 0.15, 1.5 - (i % 2) * 0.024, c * 0.135 - 0.014], 0.044, 0.005, (p: V3) => mix(snow, pearl, smooth(1.6, 1.5, p[1]) * 0.7), 0.018); }),
  ];
  // Bulu sayap dan ekor adalah lembar tersendiri: tepinya tajam di semua kualitas dan jauh lebih ringan daripada dipahat.
  const quills: MeshData = { pos: [], nor: [], col: [], idx: [], joints: [], weights: [] }, seg = q < 1 ? 9 : 16;
  for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
    const at = (s: number): V3 => [i * 0.055 * s + i * 0.008, 0.985 - s * 0.38 + Math.abs(i) * 0.012 * s - Math.abs(i) * 0.004, -0.09 - s * 0.53];
    plume(quills, wingRig.bones, (c) => { const u = Math.min(2.999, c * 3), k = Math.floor(u); return [`tail${k + 1}`, `tail${k + 2}`, u - k]; }, at(0), at(1), 0.062, [0, 0.8, -0.6], (p) => (p[2] < -0.5 ? snow : mix(umber, dusk, smooth(0.35, 0.7, Math.sin(p[2] * 60)))), seg);
  }
  // Sayap terbentang di pose dasar; klip yang melipatnya ke punggung.
  const wings = mirror((() => {
    const W0 = R0.wingL, W1 = R0.wingTipL, u = norm([0.9, 0, -0.34]) as V3, n = cross(u, [0, 1, 0]), out: Prim[] = [];
    const dir = (deg: number): V3 => { const a = (deg * Math.PI) / 180; return add(mul(u, Math.cos(a)), [0, Math.sin(a), 0]); };
    const E = add(W1, mul(dir(-6), 0.2));
    const cover: Paint = (p) => mix(fur([p[0] * 0.7, p[1], p[2]]), amber, 0.25);
    out.push(cone('wingL', W0, W1, 0.044, 0.036, cover, 0.03), cone('wingTipL', W1, E, 0.036, 0.022, cover, 0.03));
    const quill = (bone: string, from: V3, deg: number, L: number, w: number, off: number, tone: number) => {
      const o = mul(n, off), a = add(from, o), b = add(a, mul(dir(deg), L));
      for (const side of [1, -1]) plume(quills, wingRig.bones, () => { const id = side > 0 ? bone : bone.replace(/L$/, 'R'); return [id, id, 0]; }, a, b, w, n, (p) => {
        const s = clamp(len(sub(p, a)) / L), vein = smooth(0.006, 0.002, Math.abs(dot(sub(p, a), cross(dir(deg), n))));
        return mix(mix(mix(umber, amber, tone), s > 0.8 ? snow : dusk, smooth(0.55, 0.72, s) * (s > 0.8 ? 0.92 : 0.75)), pearl, vein * 0.4);
      }, seg, side);
    };
    for (let i = 0; i < 6; i++) quill('wingL', mix(W0, W1, 0.12 + i * 0.165), -99 + i * 5.5, 0.5 + i * 0.035, 0.056, (i % 2 ? 1 : -1) * 0.006, 0.35 + (i % 2) * 0.2);
    for (let i = 0; i < 8; i++) quill('wingTipL', mix(W1, E, i / 7), -66 + i * 9.4, 0.7 + Math.sin((i / 7) * 2.6) * 0.14, 0.05, (i % 2 ? 1 : -1) * 0.006, 0.3 + (i % 2) * 0.2);
    // Penutup: dua lapis bulu pendek di pangkal.
    for (let i = 0; i < 6; i++) quill('wingL', add(mix(W0, W1, 0.1 + i * 0.17), [0, 0.012, 0]), -97 + i * 5, 0.24, 0.05, 0.017, 0.95);
    for (let i = 0; i < 5; i++) quill('wingTipL', add(mix(W1, E, i / 4), [0, 0.01, 0]), -62 + i * 14, 0.3, 0.046, 0.017, 0.95);
    return out;
  })());
  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]);
    const kohl = smooth(0.036, 0.024, Math.hypot((x - 0.05) * 0.75, (y - 0.022) * 1.7)) * smooth(0.03, 0.07, p[2]);
    const streak = smooth(0.011, 0.005, Math.abs(y - 0.012 + (0.07 - p[2]) * 0.18)) * smooth(0.085, 0.06, p[2]) * smooth(-0.06, 0.0, p[2]) * smooth(0.04, 0.07, x);
    return mix(mix(snow, pearl, clamp(0.25 + noise([p[0] * 26, p[1] * 13, p[2] * 26]) * 0.6)), hex('#3a2a1c'), Math.max(kohl, streak * 0.8));
  };
  const cere: Paint = (p) => mix(beak, hex('#c9780c'), smooth(1.775, 1.735, p[1]) * 0.6);
  const headPrims: Prim[] = [
    blob('head', [0, 1.815, 0.0], [0.1, 0.1, 0.118], face, 0.03),
    cone('head', [0, 1.69, 0.005], [0, 1.78, 0.005], 0.07, 0.08, face, 0.04),
    // Paruh atas melengkung menjadi kait.
    cone('head', [0, 1.8, 0.085], [0, 1.79, 0.165], 0.044, 0.032, cere, 0.012), cone('head', [0, 1.79, 0.165], [0, 1.762, 0.215], 0.031, 0.019, cere, 0.012), cone('head', [0, 1.762, 0.215], [0, 1.712, 0.226], 0.018, 0.0035, (p) => mix(beak, horn, smooth(1.745, 1.72, p[1])), 0.008),
    cone('jaw', [0, 1.75, 0.08], [0, 1.744, 0.178], 0.028, 0.012, cere, 0.01),
    ...mirror([
      cone('head', [0.026, 1.856, 0.112], [0.084, 1.878, 0.03], 0.017, 0.012, (p) => mix(pearl, hex('#6b5138'), 0.35), 0.012), // tulang alis tajam
      blob('head', [0.021, 1.803, 0.128], [0.011, 0.007, 0.012], horn, 0.004),
    ]),
    // Jambul tersapu ke belakang.
    ...[-2, -1, 0, 1, 2].flatMap((i) => [0, 1].map((k) => cone('head', [i * 0.03, 1.885 - k * 0.045 - Math.abs(i) * 0.012, -0.03 - k * 0.035], [i * 0.052, 1.925 - k * 0.085 - Math.abs(i) * 0.02, -0.19 - k * 0.012], 0.032, 0.004, (p: V3) => mix(snow, pearl, smooth(-0.08, -0.19, p[2])), 0.014))),
  ];
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  const wave = (p: V3, a: V3, b: V3) => mix(a, b, smooth(0.1, 0.9, Math.sin(p[1] * 36 + p[0] * 18)) * 0.6);
  const neck = (p: V3) => (p[2] > -0.03 ? (p[1] - 1.34) * 0.6 - Math.abs(p[0]) : -1);
  const top: Paint = (p) => (neck(p) > -0.02 || Math.abs(p[1] - 1.235) < 0.011 ? gold : p[1] < 1.075 ? (Math.abs(p[0]) < 0.032 && p[2] > 0 ? foam : gold) : wave(p, teal, deep));
  // Rok pendek berujung lancip seperti bulu.
  const petal = (p: V3) => 0.705 + 0.05 * Math.abs(Math.sin(Math.atan2(p[0], p[2]) * 5));
  const kilt: Paint = (p) => (p[1] < petal(p) + 0.022 ? gold : wave(p, teal, deep));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0108 / q, ...rig, ao: all, detail: 0.0026 }),
      sculpt(headPrims, { cell: 0.0064 / q, ...rig, ao: all, detail: 0.0014 }),
      quills,
      sculpt(wings, { cell: 0.0128 / q, ...wingRig }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => ['hips', 'spine', 'chest'].includes(p.bone) && p.c[1] < 1.52, () => 0.013, (p) => Math.max(p[1] - 1.5, 1.0 - p[1], Math.abs(p[0]) - 0.2, neck(p)), top, 0.0112 / q),
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh'), (p) => 0.014 + smooth(1.0, 0.72, p[1]) * 0.045, (p) => Math.max(p[1] - 1.045, petal(p) - p[1]), kilt, 0.0116 / q),
    ]) },
    { material: 'leather', mesh: merge([
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), () => 0.012, band(0, 0.62, 0.79), (p) => (Math.abs(p[0]) < 0.645 || Math.abs(p[0]) > 0.768 ? gold : deep), 0.0088 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.012, band(0, 0.35, 0.385), gold, 0.0088 / q),
    ]) },
    { material: 'claw', mesh: sculpt(mirror([
      ...[-1, 0, 1].map((i) => cone('footL', [0.142 + i * 0.074, 0.035, 0.212 - Math.abs(i) * 0.022], [0.142 + i * 0.086, 0.004, 0.258 - Math.abs(i) * 0.022], 0.0165, 0.002, horn, 0.004)),
      cone('footL', [0.14, 0.034, -0.138], [0.14, 0.004, -0.17], 0.015, 0.002, horn, 0.004),
      ...[-1.5, -0.5, 0.5, 1.5].map((i) => cone('handL', [0.9, 1.47, i * 0.0285], [0.912, 1.42, i * 0.03], 0.0125, 0.002, horn, 0.004)),
    ]), { cell: 0.005 / q, ...rig }) },
    { material: 'eye', mesh: sculpt(eye(0.05, 1.824, 0.084, 0.0215, hex('#ffb51e')), { cell: 0.0032, ...rig }) },
  ];
}
// ───────────────────────────── Krok ─────────────────────────────
export function krok(q = 1): Part[] {
  q *= 0.905; // jatah segitiga: sisik, kain, dan aksesorinya banyak
  const moss = hex('#6d8a3c'), pine = hex('#2c4424'), lime = hex('#93a850'), cream = hex('#ead9a0'), sand = hex('#c0a565'), bone = hex('#fbf3dc'), gum = hex('#b04a4c');
  const cobalt = hex('#2350c4'), navy = hex('#122a6e'), chalk = hex('#efe9dc'), hide = hex('#5b3320'), bronze = hex('#d79b3f');
  const K = RESTS.krok, y = 1.46, TIP: V3 = [0, 0.5, -1.1], END: V3 = [0, 0.48, -1.32];
  // Sisik: petak-petak bersudut tumpul. Mengembalikan 0 di alur, 1 di tengah petak.
  const tile = (u: number, v: number) => { const a = Math.abs((u - Math.floor(u)) * 2 - 1), b = Math.abs((v - Math.floor(v)) * 2 - 1); return (1 - a ** 5) * (1 - b ** 5); };
  const scales = (p: V3) => {
    const ax = Math.abs(p[0]);
    if (ax > 0.33 && p[1] > 1.2) return tile(ax * 26, Math.atan2(p[2], p[1] - y) * 1.9 + Math.floor(ax * 26) * 0.5); // lengan
    if (p[1] < 0.84 && p[2] > -0.17) return tile(p[1] * 25, Math.atan2(p[2], ax - 0.145) * 1.9 + Math.floor(p[1] * 25) * 0.5); // kaki
    if (p[2] < -0.17 && p[1] < 1.0) return tile(p[2] * 21, Math.atan2(p[0], p[1] - (1.0 + p[2] * 0.5)) * 1.9 + Math.floor(p[2] * 21) * 0.5); // ekor
    return tile(p[1] * 21, Math.atan2(p[0], p[2]) * 3.2 + Math.floor(p[1] * 21) * 0.5);
  };
  const hideTone = (p: V3) => mix(moss, pine, clamp(0.34 - p[2] * 1.7 + noise([p[0] * 7, p[1] * 7, p[2] * 7]) * 0.45));
  const skin = (p: V3) => mix(mul(hideTone(p), 0.5), mix(hideTone(p), lime, 0.12), smooth(0.05, 0.55, scales(p)));
  const belly = (p: V3) => mix(sand, cream, smooth(0.08, 0.3, Math.abs(Math.sin(p[1] * 72))) * (0.8 + noise([p[0] * 12, p[1] * 12, 1]) * 0.2));
  const arm: Paint = (p) => mix(skin(p), cream, smooth(y - 0.03, y - 0.075, p[1]) * 0.75);
  const leg: Paint = (p) => skin(p);
  const tailP: Paint = (p) => mix(skin([p[0], p[1], p[2]]), cream, smooth(0.02, -0.04, p[1] - (0.95 + p[2] * 0.48)) * 0.7);
  const paw: Paint = (p) => mix(skin(p), sand, 0.35);
  const spike: Paint = (p) => mix(pine, lime, clamp(0.25 + noise([p[0] * 30, p[1] * 30, p[2] * 30]) * 0.4));
  const T: V3[] = [K.tail1, K.tail2, K.tail3, K.tail4, TIP, END], TR = [0.125, 0.112, 0.088, 0.062, 0.036, 0.01];
  const B: Prim[] = [
    blob('hips', [0, 0.9, 0], [0.185, 0.135, 0.155], skin, 0.07),
    blob('spine', [0, 1.08, 0.0], [0.21, 0.19, 0.17], skin, 0.08),
    blob('spine', [0, 1.09, 0.07], [0.175, 0.19, 0.155], belly, 0.03),
    blob('chest', [0, 1.33, -0.01], [0.25, 0.19, 0.172], skin, 0.08),
    blob('chest', [0, 1.34, 0.07], [0.165, 0.17, 0.125], belly, 0.03),
    blob('chest', [0, 1.46, -0.075], [0.195, 0.115, 0.11], skin, 0.08),
    cone('neck', [0, 1.48, -0.02], [0, 1.66, 0.05], 0.135, 0.115, skin, 0.07),
    cone('neck', [0, 1.47, 0.06], [0, 1.62, 0.1], 0.1, 0.085, belly, 0.04),
    ...mirror([
      blob('chest', [0.19, 1.26, -0.045], [0.09, 0.17, 0.1], skin, 0.06),
      cone('chest', [0.06, 1.58, -0.03], [0.235, 1.5, -0.02], 0.09, 0.08, skin, 0.06),
      blob('upperArmL', [0.3, y + 0.01, 0], [0.128, 0.12, 0.118], arm, 0.05),
      cone('upperArmL', [0.29, y, 0], [0.555, y, 0], 0.092, 0.07, arm, 0.05),
      blob('upperArmL', [0.42, y + 0.022, 0.014], [0.115, 0.068, 0.074], arm, 0.035),
      blob('upperArmL', [0.42, y - 0.03, -0.026], [0.1, 0.062, 0.066], arm, 0.035),
      cone('lowerArmL', [0.565, y, 0], [0.84, y, 0], 0.076, 0.061, arm, 0.04),
      blob('lowerArmL', [0.67, y + 0.004, 0], [0.115, 0.086, 0.09], arm, 0.035),
      blob('handL', [0.92, y, 0.002], [0.076, 0.058, 0.077], paw, 0.03),
      ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [0.972, y - 0.015, i * 0.035], [0.04, 0.047, 0.0215], paw, 0.012)),
      cone('handL', [0.9, y - 0.026, 0.068], [0.962, y - 0.056, 0.06], 0.026, 0.021, paw, 0.014),
      cone('thighL', [0.128, 0.84, 0], [0.15, 0.5, 0.012], 0.138, 0.092, leg, 0.06),
      blob('thighL', [0.146, 0.7, 0.035], [0.11, 0.145, 0.108], leg, 0.05),
      blob('shinL', [0.15, 0.485, 0.035], [0.073, 0.068, 0.062], leg, 0.04),
      cone('shinL', [0.15, 0.47, 0.01], [0.16, 0.13, -0.012], 0.082, 0.056, leg, 0.05),
      blob('shinL', [0.157, 0.36, -0.035], [0.074, 0.11, 0.07], leg, 0.04),
      cone('footL', [0.16, 0.068, -0.06], [0.163, 0.05, 0.1], 0.056, 0.06, paw, 0.035),
      ...[-1.2, -0.05, 1.1].map((i) => blob('footL', [0.167 + i * 0.042, 0.036, 0.168 - Math.abs(i) * 0.018], [0.027, 0.032, 0.05], paw, 0.014)),
    ]),
    ...T.slice(0, 5).map((a, i) => cone(`tail${Math.min(4, i + 1)}`, i ? a : [0, 0.9, -0.03], T[i + 1], TR[i], TR[i + 1], tailP, 0.035)),
  ];
  // Sirip tulang: dua baris di punggung, menyatu menjadi satu gerigi di ekor.
  const crest: Prim[] = [];
  const back: [string, number, number][] = [['neck', 1.6, -0.06], ['chest', 1.5, -0.165], ['chest', 1.4, -0.178], ['chest', 1.3, -0.172], ['spine', 1.2, -0.158], ['spine', 1.1, -0.158], ['spine', 1.0, -0.152]];
  back.forEach(([bone, h, z], i) => { for (const s of [-1, 1]) { const a: V3 = [s * (0.052 + (i > 0 ? 0.012 : 0)), h, z]; crest.push(cone(bone, a, add(a, [s * 0.012, 0.045, -0.062]), 0.034, 0.004, spike, 0.014)); if (i > 1 && i < 6) { const c: V3 = [s * 0.13, h - 0.03, z + 0.035]; crest.push(cone(bone, c, add(c, [s * 0.025, 0.022, -0.036]), 0.026, 0.004, spike, 0.014)); } } });
  for (let i = 0; i < 13; i++) {
    const u = (i + 0.6) / 13 * 4.7, k = Math.min(4, Math.floor(u)), t = u - k, c = mix(T[k], T[k + 1], t), R0 = TR[k] + (TR[k + 1] - TR[k]) * t, h = 0.075 - i * 0.0028;
    for (const s of i < 5 ? [-1, 1] : [0]) { const a = add(c, [s * R0 * 0.42, R0 * 0.8, 0]); crest.push(cone(`tail${Math.min(4, k + 1)}`, a, add(a, [s * 0.012, h * 0.85, -h * 0.75]), 0.03 - i * 0.0011, 0.0035, spike, 0.012)); }
  }
  // Kepala: tengkorak pipih, moncong panjang, mata menonjol di atas. Rahang bawah dipahat terpisah supaya mulut benar-benar terbuka.
  const face: Paint = (p) => {
    const n = tile(p[2] * 23 + 0.3, p[0] * 21 + Math.floor(p[2] * 23 + 0.3) * 0.5);
    const top = mix(mul(mix(moss, pine, clamp(0.45 + noise([p[0] * 12, p[1] * 12, p[2] * 9]) * 0.6)), 0.62), mix(moss, pine, clamp(0.25 + noise([p[0] * 12, p[1] * 12, p[2] * 9]) * 0.6)), smooth(0.05, 0.5, n));
    if (p[1] < 1.7 && p[2] > 0.13 && Math.abs(p[0]) < 0.052) return gum;
    return mix(top, cream, smooth(1.735, 1.712, p[1]) * smooth(0.02, 0.1, p[2]) * 0.8);
  };
  const jawP: Paint = (p) => (p[1] > 1.683 && Math.abs(p[0]) < 0.05 ? gum : mix(belly([p[0], p[2] * 0.7, 0]), hideTone(p), smooth(1.672, 1.692, p[1]) * 0.55));
  const H1: Prim[] = [
    blob('head', [0, 1.76, 0.05], [0.122, 0.082, 0.13], face, 0.04),
    cone('head', [0, 1.66, 0.03], [0, 1.74, 0.05], 0.112, 0.1, skin, 0.05),
    blob('head', [0, 1.742, 0.2], [0.09, 0.048, 0.13], face, 0.04),
    blob('head', [0, 1.732, 0.335], [0.067, 0.038, 0.135], face, 0.035),
    blob('head', [0, 1.74, 0.44], [0.058, 0.036, 0.05], face, 0.025),
    ...mirror([
      blob('head', [0.064, 1.833, 0.085], [0.04, 0.036, 0.052], face, 0.02),
      cone('head', [0.04, 1.862, 0.125], [0.098, 1.845, 0.05], 0.017, 0.013, spike, 0.012),
      blob('head', [0.024, 1.774, 0.455], [0.019, 0.015, 0.02], (p) => (Math.hypot(Math.abs(p[0]) - 0.026, p[2] - 0.458) < 0.009 ? hex('#10160c') : mix(moss, pine, 0.6)), 0.01),
      blob('head', [0.098, 1.722, 0.08], [0.036, 0.05, 0.072], face, 0.03),
      blob('head', [0.057, 1.772, 0.22], [0.016, 0.014, 0.07], face, 0.016),
    ]),
  ];
  const J1: Prim[] = [
    blob('jaw', [0, 1.668, 0.2], [0.082, 0.032, 0.14], jawP, 0.03), blob('jaw', [0, 1.668, 0.33], [0.06, 0.027, 0.13], jawP, 0.03),
    ...mirror([blob('jaw', [0.082, 1.682, 0.1], [0.03, 0.036, 0.06], jawP, 0.03)]),
  ];
  const fang = (bone: string, x: number, h: number, z: number, L: number, w = 0.0115) => cone(bone, [x, h, z], [x * 1.04, h - L, z + 0.004], w, 0.002, bone_, 0.004);
  const bone_: Paint = (p) => mix(bone, sand, smooth(1.7, 1.72, p[1]) * 0.4);
  // Dipahat terpisah: gigi atas ikut kepala, gigi bawah ikut rahang.
  const upper = mirror([
    ...[0.15, 0.2, 0.25, 0.3, 0.35, 0.4].map((z, i) => fang('head', 0.082 - i * 0.0075, 1.716, z, i % 2 ? 0.05 : 0.036)), fang('head', 0.03, 1.716, 0.465, 0.042, 0.011)]), lower = mirror([
    ...[0.18, 0.232, 0.284, 0.336, 0.388].map((z, i) => fang('jaw', 0.066 - i * 0.0058, 1.676, z, i % 2 ? -0.034 : -0.046)), fang('jaw', 0.022, 1.676, 0.435, -0.05, 0.011),
  ]);
  const H = union(H1), Bu = union([...B, ...crest]), all = (p: V3) => Math.min(H(p), Bu(p));
  const relief = (f: (p: V3) => number, h: number) => (p: V3) => { const d = f(p); return Math.abs(d) > 0.03 ? d : d - h * scales(p); };
  const gaze = norm([0.62, 0.1, 0.78]);
  const eyes = mirror([blob('head', [0.076, 1.836, 0.106], [0.0265, 0.0265, 0.0265], (p) => {
    const d = norm(sub(p, [0.076, 1.836, 0.106])), side = d[0] * gaze[2] - d[2] * gaze[0], up = d[1] - gaze[1], rr = Math.hypot(side, up);
    if (dot(d, gaze) < 0) return [0.02, 0.02, 0.012];
    return Math.abs(side) < 0.15 * (1 - Math.abs(up) / 0.75) && rr < 0.7 ? [0.004, 0.004, 0.004] : rr < 0.72 ? mix(hex('#ffd23a'), hex('#8a5a08'), smooth(0.35, 0.72, rr)) : [0.02, 0.02, 0.012];
  }, 0.004)]);
  const hem = (p: V3) => 0.62 + 0.018 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.14) * 4);
  const trunks: Paint = (p) => (p[1] < hem(p) + 0.028 ? chalk : Math.abs(p[2]) < 0.034 && Math.abs(p[0]) > 0.2 ? chalk : mix(cobalt, navy, smooth(0.1, 0.8, Math.sin(p[0] * 30 + p[1] * 14)) * 0.6));
  const sash = (p: V3) => p[0] * 0.78 + (p[1] - 1.27) * 0.62; // sabuk melintang dari pinggul kanan ke bahu kiri
  const plate: Paint = (p) => mix(bronze, hex('#7a4a14'), smooth(0.2, 0.75, Math.abs(Math.sin(p[0] * 70)) * smooth(0.075, 0.03, Math.abs(p[1] - 0.965))));
  // Lempeng sabuk juara: cakram perunggu dengan deret gigi, lambang buatan sendiri.
  const buckle: Prim[] = [
    blob('hips', [0, 0.965, 0.205], [0.098, 0.068, 0.024], plate, 0.012), blob('hips', [0, 0.965, 0.222], [0.062, 0.04, 0.018], () => hex('#f2c768'), 0.008),
    ...mirror([blob('hips', [0.128, 0.965, 0.17], [0.034, 0.045, 0.024], plate, 0.01, [0, 34, 0]), cone('hips', [0.018, 0.985, 0.238], [0.018, 0.945, 0.242], 0.013, 0.003, chalk, 0.004), cone('hips', [0.042, 0.982, 0.23], [0.04, 0.952, 0.234], 0.011, 0.003, chalk, 0.004)]),
  ];
  const trunk = (p: Prim) => ['hips', 'spine', 'chest'].includes(p.bone);
  return [
    { material: 'fur', mesh: merge([
      sculpt([...B, ...crest], { cell: 0.0126 / q, ...rig, ao: all, field: relief(Bu, 0.0052) }),
      sculpt(H1, { cell: 0.0074 / q, ...rig, ao: all, detail: 0.0026 }),
      sculpt(J1, { cell: 0.0074 / q, ...rig, detail: 0.0016 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.c[1] === 1.08, (p) => 0.013 + smooth(0.85, 0.6, p[1]) * 0.02, (p) => Math.max(p[1] - 0.95, hem(p) - p[1], p[1] < 0.77 ? 0.014 - Math.abs(p[0]) : -1), trunks, 0.0126 / q),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.011 + 0.003 * Math.sin(Math.abs(p[0]) * 150), band(0, 0.7, 0.9), (p) => (Math.abs(p[0]) > 0.872 || Math.abs(p[0]) < 0.722 ? cobalt : chalk), 0.0096 / q),
      cloth(B, (p) => p.bone.startsWith('shin') || p.bone.startsWith('thigh'), () => 0.019, (p) => Math.max(band(1, 0.42, 0.555)(p), -0.03 - p[2]), (p) => (Math.abs(p[1] - 0.488) < 0.028 ? chalk : cobalt), 0.0104 / q),
    ]) },
    { material: 'leather', mesh: merge([
      cloth(B, trunk, () => 0.018, (p) => Math.max(Math.abs(p[1] - 0.965) - 0.05, -1), hide, 0.0126 / q),
      cloth(B, trunk, () => 0.019, (p) => Math.max(Math.abs(sash(p)) - 0.036, 1.0 - p[1], p[1] - 1.56), (p) => mix(hide, hex('#8a5a34'), smooth(0.014, 0.03, Math.abs(sash(p)))), 0.0112 / q),
      cloth(B, (p) => p.bone === 'upperArmL' && p.c[0] < 0.43, (p) => 0.024 + smooth(0.36, 0.42, p[0]) * 0.008, (p) => Math.max(0.215 - p[0], p[0] - 0.405, 1.425 - p[1]), (p) => (p[0] > 0.385 || Math.abs(p[2]) < 0.012 ? bronze : hide), 0.0112 / q),
    ]) },
    { material: 'metal', mesh: sculpt([...buckle, ...[-1, 0, 1].map((i) => cone('upperArmL', [0.31, 1.592 - Math.abs(i) * 0.02, i * 0.062], [0.32, 1.66 - Math.abs(i) * 0.022, i * 0.08], 0.02, 0.003, bronze, 0.004))], { cell: 0.0082 / q, ...rig }) },
    { material: 'claw', mesh: merge([
      sculpt(mirror([
        ...[-1.2, -0.05, 1.1].map((i) => cone('footL', [0.167 + i * 0.043, 0.036, 0.205 - Math.abs(i) * 0.018], [0.167 + i * 0.047, 0.012, 0.252 - Math.abs(i) * 0.018], 0.0145, 0.002, hex('#2b2a1e'), 0.004)),
        ...[-1.5, -0.5, 0.5, 1.5].map((i) => cone('handL', [1.0, y - 0.03, i * 0.035], [0.998, y - 0.08, i * 0.036], 0.0125, 0.002, hex('#2b2a1e'), 0.004)),
      ]), { cell: 0.0052 / q, ...rig }),
      sculpt(upper, { cell: 0.0046 / q, ...rig }), sculpt(lower, { cell: 0.0046 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eyes, { cell: 0.0034, ...rig }) },
  ];
}

// ───────────────────────────── Pandu ─────────────────────────────
export function pandu(q = 1): Part[] {
  q *= 0.89; // jatah segitiga: sisik, kain, dan aksesorinya banyak
  const russet = hex('#c04d18'), flame = hex('#e07a2c'), umber = hex('#7c2a10'), soot = hex('#2c1a16'), snow = hex('#fdf4e6'), buff = hex('#eec791');
  const ivory = hex('#f1e7d0'), char = hex('#2b2d38'), night = hex('#191a22'), cinnabar = hex('#c22a20'), gold = hex('#ecb542'), straw = hex('#d9b062'), reed = hex('#94682c');
  const TIP: V3 = [0, 1.03, -1.03], T: V3[] = [[0, 1.0, -0.11], [0, 0.91, -0.33], [0, 0.87, -0.58], [0, 0.9, -0.82]];
  const n9 = (p: V3) => noise([p[0] * 14, p[1] * 8, p[2] * 14]);
  const fur = (p: V3) => mix(russet, mix(umber, flame, smooth(-0.35, 0.45, n9(p))), 0.45);
  const dark = (p: V3) => mix(soot, umber, clamp(0.12 + n9(p) * 0.3));
  const arm: Paint = (p) => mix(fur(p), dark(p), smooth(0.36, 0.48, Math.abs(p[0])));
  const leg: Paint = (p) => mix(fur(p), dark(p), smooth(0.92, 0.72, p[1]));
  const ring = (z: number) => smooth(-0.25, 0.25, Math.sin(z * 31 + 0.6));
  const tail: Paint = (p) => (p[2] < -0.94 ? dark(p) : mix(mix(buff, flame, 0.35 + n9(p) * 0.2), fur(p), ring(p[2] + n9(p) * 0.012)));
  const B = [
    ...body({ body: fur, limb: arm, leg, belly: dark, paw: dark, tail: fur }, { chest: 0.96, arm: 0.92, leg: 0.98, waist: 0.96, tailR: 1 }).filter((p) => !p.bone.startsWith('tail')),
    blob('spine', [0, 1.12, 0.045], [0.12, 0.13, 0.095], dark, 0.05),
    cone('tail1', T[0], T[1], 0.05, 0.078, tail, 0.04), cone('tail2', T[1], T[2], 0.078, 0.096, tail, 0.05), cone('tail3', T[2], T[3], 0.096, 0.09, tail, 0.05), cone('tail4', T[3], TIP, 0.09, 0.034, tail, 0.05),
  ];
  // Wajah: topeng putih, alis putih, dan jejak merah tua dari mata ke sudut mulut.
  const face: Paint = (p) => {
    const y = p[1] - 1.82, x = Math.abs(p[0]);
    const brow = smooth(0.03, 0.019, Math.hypot((x - 0.062) * 0.8, (y - 0.066) * 1.35)) * smooth(0.02, 0.06, p[2]);
    const muzzle = smooth(0.075, 0.056, Math.hypot(x * 0.9, y + 0.052)) * smooth(0.03, 0.07, p[2]);
    const cheek = smooth(0.05, 0.035, Math.hypot((x - 0.122) * 0.8, y + 0.022));
    const tear = smooth(0.016, 0.008, Math.abs(x - 0.078 - (0.0 - y) * 0.18)) * smooth(0.012, -0.004, y) * smooth(-0.1, -0.075, y) * smooth(0.02, 0.06, p[2]);
    const mask = Math.max(brow, muzzle, cheek);
    return mix(mix(fur(p), snow, mask), umber, Math.max(tear, smooth(0.034, 0.024, Math.hypot((x - 0.06) * 0.85, (y - 0.018) * 1.2)) * smooth(0.06, 0.09, p[2])));
  };
  // Telinga lebar meruncing: bagian dalam merah tua, tepinya saja yang putih.
  const ear: Paint = (p) => {
    const u = Math.abs(p[0]) - 0.134, v = p[1] - 1.935, d = Math.hypot(u * 0.82, v * 0.72);
    return p[2] < -0.004 ? fur(p) : d < 0.031 ? mix(umber, russet, smooth(0.0, 0.031, d) * 0.6) : mix(russet, snow, smooth(0.031, 0.037, d));
  };
  const headPrims: Prim[] = [
    blob('head', [0, 1.83, 0.012], [0.148, 0.126, 0.134], face, 0.03),
    cone('head', [0, 1.7, 0.01], [0, 1.78, 0.01], 0.078, 0.09, dark, 0.04),
    blob('head', [0, 1.788, 0.13], [0.05, 0.036, 0.056], face, 0.03, [10, 0, 0]),
    blob('jaw', [0, 1.738, 0.112], [0.042, 0.024, 0.05], snow, 0.016),
    ...mirror([
      blob('head', [0.024, 1.772, 0.158], [0.03, 0.023, 0.032], snow, 0.014),
      blob('head', [0.122, 1.925, -0.006], [0.056, 0.058, 0.022], ear, 0.024, [0, 14, -30]),
      cone('head', [0.13, 1.945, -0.006], [0.168, 2.012, -0.01], 0.034, 0.012, ear, 0.022),
      blob('head', [0.105, 1.79, 0.055], [0.055, 0.052, 0.06], face, 0.03),
      ...[0, 1, 2].map((i) => cone('head', [0.118, 1.826 - i * 0.036, 0.02], [0.212 - i * 0.016, 1.79 - i * 0.052, -0.03], 0.036, 0.003, (p: V3) => mix(snow, fur(p), smooth(0.14, 0.19, Math.abs(p[0])) * 0.55), 0.018)),
    ]),
    blob('head', [0, 1.803, 0.188], [0.022, 0.015, 0.013], hex('#17100f'), 0.006),
  ];
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  // Caping anyaman yang tergantung di punggung.
  const hc: V3 = [0, 1.31, -0.165], hn = norm([0, 0.2, -1]), hu = cross(hn, [1, 0, 0]), HR = 0.265, HH = 0.125;
  const hat: Prim = { bone: 'chest', k: 0.004, c: add(hc, mul(hn, HH / 2)), r: HR + 0.02,
    d: (p) => { const v = sub(p, hc), h = dot(v, hn), rho = Math.hypot(v[0], dot(v, hu)); return Math.max(Math.abs(h - HH * Math.max(0, 1 - rho / HR) ** 0.92) * 0.88 - 0.0075, rho - HR); },
    paint: (p) => { const v = sub(p, hc), rho = Math.hypot(v[0], dot(v, hu)), a = Math.atan2(v[0], dot(v, hu)); return rho > HR - 0.02 || Math.abs(rho - 0.13) < 0.008 ? cinnabar : mix(straw, reed, smooth(0.1, 0.8, Math.sin(rho * 230) * Math.sin(a * 26 + Math.floor(rho * 36) * Math.PI)) * 0.8); } };
  const cord: V3[] = [[0.1, 1.47, -0.185], [0.125, 1.605, -0.1], [0.118, 1.64, 0.0], [0.078, 1.56, 0.138], [0.0, 1.475, 0.176]];
  const jacketAt = (p: V3) => p[1] > 1.06 ? 0 : (1.06 - p[1]) * 0.34; // ujung jaket melebar di bawah selempang
  const front = (p: V3) => p[2] > 0 && Math.abs(p[0]) < 0.009;
  const jacket: Paint = (p) => {
    const ax = Math.abs(p[0]);
    if (p[1] < 0.925 || ax > 0.355 || p[1] > 1.585) return cinnabar;
    if (front(p)) return char;
    return mix(ivory, hex('#cdbd9a'), smooth(0.2, 0.9, Math.sin(p[1] * 30 + ax * 26 + n9(p))) * 0.45);
  };
  // Selempang bermotif parang: garis miring berlekuk, digambar sendiri.
  const batik = (p: V3) => { const a = Math.atan2(p[0], p[2]) * 9 + p[1] * 74, w = Math.sin(a + Math.sin(a * 2) * 0.5); return w > 0.62 ? gold : w > 0.35 ? night : cinnabar; };
  const baggy = (p: V3) => 0.014 + 0.036 * smooth(0.95, 0.7, p[1]) * smooth(0.22, 0.42, p[1]) + 0.003 * Math.sin(p[1] * 52 + p[0] * 20);
  const trousers: Paint = (p) => mix(char, night, smooth(0.0, 0.9, Math.sin(p[1] * 26 + p[0] * 22 + n9(p))) * 0.8);
  const knots = [1.16, 1.27, 1.38, 1.49].flatMap((h, i): Prim[] => { const z = [0.158, 0.152, 0.146, 0.128][i]; return [cone('chest', [-0.034, h, z - 0.004], [0.034, h, z - 0.004], 0.0065, 0.0065, char, 0.004), blob('chest', [0, h, z + 0.004], [0.0125, 0.0125, 0.0125], gold, 0.003)]; }).map((k) => ({ ...k, bone: k.c[1] < 1.2 ? 'spine' : 'chest' }));
  const ends = [0, 1].flatMap((i) => [0, 1, 2].map((k): Prim => blob('hips', [0.085 + i * 0.05 + k * 0.007, 0.985 - k * 0.062 - i * 0.012, 0.158 - i * 0.02 + k * 0.012], [0.021 + k * 0.002, 0.044, 0.0085], batik, 0.02, [-8, 18 + i * 14, 5])));
  const parts: Part[] = [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0115 / q, ...rig, ao: all, detail: 0.0032 }),
      sculpt(headPrims, { cell: 0.0066 / q, ...rig, ao: all, detail: 0.0018 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin'), baggy, (p) => Math.max(p[1] - 1.04, 0.2 - p[1], p[1] < 0.87 ? 0.016 - Math.abs(p[0]) : -1), trousers, 0.0118 / q),
      cloth(B, (p) => ['hips', 'spine', 'chest', 'neck'].includes(p.bone) || p.bone.startsWith('upperArm'), (p) => 0.016 + jacketAt(p) + smooth(0.24, 0.38, Math.abs(p[0])) * 0.02, (p) => Math.max(p[1] - 1.605, 0.9 - p[1], Math.abs(p[0]) - 0.375, p[1] < 1.02 ? 0.02 - Math.abs(p[0]) : -1), jacket, 0.0118 / q),
      cloth(B, (p) => ['hips', 'spine'].includes(p.bone), () => 0.028, band(1, 1.0, 1.068), batik, 0.0105 / q),
      sculpt(ends, { cell: 0.0088 / q, ...rig }),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.01 + 0.003 * Math.sin(Math.abs(p[0]) * 170), band(0, 0.6, 0.79), (p) => (Math.abs(p[0]) > 0.765 || Math.abs(p[0]) < 0.622 ? cinnabar : ivory), 0.0088 / q),
      cloth(B, (p) => p.bone.startsWith('shin') || p.bone.startsWith('foot'), (p) => 0.011 + 0.003 * Math.sin(p[1] * 170), band(1, 0.105, 0.225), ivory, 0.0088 / q),
    ]) },
    { material: 'leather', mesh: merge([
      sculpt([hat], { cell: 0.0104 / q, ...rig }),
      sculpt(mirror(cord.slice(0, 4).map((a, i) => cone('chest', a, cord[i + 1], q < 0.8 ? 0.011 : 0.0075, q < 0.8 ? 0.011 : 0.0075, cinnabar, 0.006))), { cell: 0.0072 / q, ...rig }),
    ]) },
    { material: 'metal', mesh: sculpt(knots, { cell: 0.0058 / q, ...rig }) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#efe2c6')), { cell: 0.0045 / q, ...rig }),
      sculpt(mirror([cone('head', [0.018, 1.757, 0.172], [0.019, 1.73, 0.175], 0.0066, 0.002, hex('#ffffff'), 0.004)]), { cell: 0.0033 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eye(0.061, 1.84, 0.118, 0.0295, hex('#d98a24')), { cell: 0.0036, ...rig }) },
  ];
  // Kepala dibesarkan supaya siluetnya terbaca walau badannya kecil, lalu seluruh badan diperkecil.
  for (const { mesh } of parts) for (let i = 0; i < mesh.pos.length; i += 3) {
    const k = 1 + 0.17 * smooth(1.67, 1.77, mesh.pos[i + 1]);
    mesh.pos[i] *= 0.9 * k; mesh.pos[i + 1] = (1.71 + (mesh.pos[i + 1] - 1.71) * k) * 0.9; mesh.pos[i + 2] = (0.02 + (mesh.pos[i + 2] - 0.02) * k) * 0.9;
  }
  return parts;
}
// ───────────────────────────── Komo ─────────────────────────────
/** Petak bersudut tumpul untuk sisik dan kulit bermosaik: 0 di alur, 1 di tengah petak. */
const plate2 = (u: number, v: number) => { const a = Math.abs((u - Math.floor(u)) * 2 - 1), b = Math.abs((v - Math.floor(v)) * 2 - 1); return (1 - a ** 5) * (1 - b ** 5); };
/** Kain bermotif tenun: belah ketupat bertumpuk di antara garis. */
const ikat = (u: number, v: number, ground: V3, line: V3, spot: V3): V3 => {
  const a = Math.abs((u - Math.floor(u)) * 2 - 1), b = Math.abs((v - Math.floor(v)) * 2 - 1), d = a + b;
  return b > 0.9 ? line : d < 0.32 ? spot : d < 0.52 ? ground : d < 0.74 ? line : ground;
};
export function komo(q = 1): Part[] {
  q *= 0.95;
  const olive = hex('#7c8262'), slate = hex('#363d33'), ochre = hex('#d39a42'), belly = hex('#d9c391'), gum = hex('#a8485c'), bone = hex('#f7eed6');
  const night = hex('#211d2b'), plum = hex('#7a1f3d'), gold = hex('#e2b13c'), cream = hex('#f1e6cc'), venom = hex('#b6dc1e'), dark = hex('#24241c');
  const K = RESTS.komo, y = 1.465, TIP: V3 = [0, 0.56, -1.2], END: V3 = [0, 0.51, -1.47];
  const scales = (p: V3) => {
    const ax = Math.abs(p[0]);
    if (ax > 0.3 && p[1] > 1.2) return plate2(ax * 34, Math.atan2(p[2], p[1] - y) * 1.9 + Math.floor(ax * 34) * 0.5);
    if (p[1] < 0.88 && p[2] > -0.17) return plate2(p[1] * 32, Math.atan2(p[2], ax - 0.135) * 1.9 + Math.floor(p[1] * 32) * 0.5);
    if (p[2] < -0.17 && p[1] < 1.05) return plate2(p[2] * 30, Math.atan2(p[0], p[1] - (0.98 + p[2] * 0.35)) * 2.2 + Math.floor(p[2] * 30) * 0.5);
    return plate2(p[1] * 30, Math.atan2(p[0], p[2]) * 4 + Math.floor(p[1] * 30) * 0.5);
  };
  // Zaitun kelabu dengan bercak jingga pucat, seperti kulit komodo muda.
  const tone = (p: V3) => {
    const n = noise([p[0] * 8, p[1] * 8, p[2] * 8]), s = noise([p[0] * 26 + 5, p[1] * 26, p[2] * 26]);
    return mix(mix(olive, slate, clamp(0.36 - p[2] * 1.5 + n * 0.5)), ochre, smooth(0.32, 0.62, s) * 0.75);
  };
  const skin = (p: V3) => mix(mul(tone(p), 0.5), tone(p), smooth(0.05, 0.5, scales(p)));
  const under = (p: V3) => mix(mul(belly, 0.72), belly, smooth(0.06, 0.32, Math.abs(Math.sin(p[1] * 84))) * (0.85 + noise([p[0] * 12, p[1] * 12, 1]) * 0.15));
  const arm: Paint = (p) => mix(skin(p), belly, smooth(y - 0.025, y - 0.062, p[1]) * 0.7);
  const tailP: Paint = (p) => mix(mix(skin(p), slate, smooth(0.35, 0.8, Math.sin(p[2] * 24)) * 0.65), belly, smooth(0.02, -0.035, p[1] - (0.965 + p[2] * 0.34)) * 0.6);
  const paw: Paint = (p) => mix(skin(p), slate, 0.35);
  const T: V3[] = [K.tail1, K.tail2, K.tail3, K.tail4, TIP, END], TR = [0.108, 0.095, 0.076, 0.055, 0.032, 0.009];
  const B: Prim[] = [
    blob('hips', [0, 0.95, 0], [0.156, 0.125, 0.132], skin, 0.06),
    blob('spine', [0, 1.12, 0], [0.152, 0.175, 0.122], skin, 0.07), blob('spine', [0, 1.13, 0.045], [0.115, 0.175, 0.105], under, 0.03),
    blob('chest', [0, 1.36, -0.01], [0.2, 0.17, 0.138], skin, 0.07), blob('chest', [0, 1.37, 0.055], [0.125, 0.155, 0.1], under, 0.03),
    blob('chest', [0, 1.47, -0.06], [0.155, 0.1, 0.09], skin, 0.07),
    cone('neck', [0, 1.5, -0.01], [0, 1.73, 0.075], 0.1, 0.082, skin, 0.06), cone('neck', [0, 1.47, 0.05], [0, 1.68, 0.12], 0.076, 0.06, under, 0.03),
    // Gelambir leher yang longgar.
    ...[0, 1, 2].map((i) => blob('neck', [0, 1.55 + i * 0.045, 0.112 + i * 0.018], [0.068 - i * 0.004, 0.02, 0.042], under, 0.014)),
    ...mirror([
      blob('chest', [0.078, 1.415, 0.07], [0.09, 0.07, 0.056], under, 0.026, [0, 18, -8]),
      blob('chest', [0.15, 1.3, -0.04], [0.072, 0.15, 0.08], skin, 0.05),
      cone('chest', [0.045, 1.57, -0.02], [0.19, 1.49, -0.01], 0.068, 0.06, skin, 0.05),
      blob('upperArmL', [0.248, y + 0.008, 0], [0.102, 0.094, 0.094], arm, 0.045),
      cone('upperArmL', [0.245, y, 0], [0.5, y, 0], 0.07, 0.054, arm, 0.04),
      blob('upperArmL', [0.37, y + 0.018, 0.012], [0.1, 0.052, 0.056], arm, 0.03), blob('upperArmL', [0.37, y - 0.022, -0.02], [0.09, 0.047, 0.052], arm, 0.03),
      cone('lowerArmL', [0.51, y, 0], [0.775, y, 0], 0.058, 0.046, arm, 0.035), blob('lowerArmL', [0.6, y + 0.004, 0], [0.1, 0.062, 0.066], arm, 0.03),
      blob('handL', [0.85, y, 0.002], [0.068, 0.049, 0.067], paw, 0.03),
      ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [0.905, y - 0.013, i * 0.031], [0.046, 0.036, 0.0175], paw, 0.012)),
      cone('handL', [0.832, y - 0.022, 0.058], [0.888, y - 0.05, 0.053], 0.022, 0.018, paw, 0.014),
      cone('thighL', [0.116, 0.89, 0], [0.135, 0.52, 0.012], 0.116, 0.073, skin, 0.05), blob('thighL', [0.13, 0.76, 0.032], [0.093, 0.145, 0.092], skin, 0.04),
      blob('shinL', [0.135, 0.51, 0.032], [0.06, 0.06, 0.053], skin, 0.035), cone('shinL', [0.135, 0.495, 0.01], [0.145, 0.13, -0.012], 0.065, 0.045, skin, 0.04),
      blob('shinL', [0.142, 0.39, -0.032], [0.061, 0.112, 0.06], skin, 0.035),
      cone('footL', [0.145, 0.066, -0.055], [0.147, 0.05, 0.095], 0.05, 0.053, paw, 0.035),
      ...[-1.4, -0.45, 0.5, 1.4].map((i) => blob('footL', [0.149 + i * 0.03, 0.034, 0.155 - Math.abs(i) * 0.016], [0.02, 0.028, 0.05], paw, 0.012)),
    ]),
    ...T.slice(0, 5).map((a, i) => cone(`tail${Math.min(4, i + 1)}`, i ? a : [0, 0.95, -0.03], T[i + 1], TR[i], TR[i + 1], tailP, 0.035)),
    // Punggung ekor meninggi tipis, seperti lunas.
    ...T.slice(1, 5).map((a, i) => cone(`tail${Math.min(4, i + 2)}`, add(a, [0, TR[i + 1] * 0.75, 0]), add(T[i + 2], [0, TR[i + 2] * 0.75, 0]), TR[i + 1] * 0.42, TR[i + 2] * 0.42, tailP, 0.03)),
  ];
  // Kepala: pipih, panjang, ujungnya tumpul; alis tulang dan lipatan rahang.
  const crown: Paint = (p) => {
    const n = plate2(p[2] * 40, p[0] * 38 + Math.floor(p[2] * 40) * 0.5), base = mix(mix(olive, slate, clamp(0.5 + noise([p[0] * 14, p[1] * 14, p[2] * 10]) * 0.6)), ochre, smooth(0.25, 0.6, noise([p[0] * 24, 3, p[2] * 24])) * 0.6);
    if (p[1] < 1.747 && p[2] > 0.17 && Math.abs(p[0]) < 0.048) return gum;
    return mix(mix(mul(base, 0.6), base, smooth(0.05, 0.5, n)), belly, smooth(1.775, 1.752, p[1]) * smooth(0.06, 0.14, p[2]) * 0.75);
  };
  const jawP: Paint = (p) => (p[1] > 1.736 && Math.abs(p[0]) < 0.048 ? gum : mix(under([p[0], p[2], 0]), olive, smooth(1.712, 1.732, p[1]) * 0.45));
  const H1: Prim[] = [
    blob('head', [0, 1.8, 0.12], [0.1, 0.07, 0.115], crown, 0.04), cone('head', [0, 1.71, 0.075], [0, 1.785, 0.11], 0.086, 0.082, skin, 0.05),
    blob('head', [0, 1.792, 0.225], [0.084, 0.056, 0.11], crown, 0.04), blob('head', [0, 1.784, 0.32], [0.072, 0.049, 0.095], crown, 0.035), blob('head', [0, 1.78, 0.385], [0.062, 0.046, 0.052], crown, 0.03),
    ...mirror([
      cone('head', [0.052, 1.848, 0.13], [0.066, 1.838, 0.215], 0.022, 0.017, crown, 0.018),
      blob('head', [0.084, 1.77, 0.12], [0.032, 0.05, 0.075], crown, 0.03),
      blob('head', [0.042, 1.806, 0.398], [0.018, 0.014, 0.022], (p) => (Math.hypot(Math.abs(p[0]) - 0.049, p[2] - 0.404) < 0.012 ? hex('#12140e') : mix(olive, slate, 0.5)), 0.01),
    ]),
  ];
  const J1: Prim[] = [
    blob('jaw', [0, 1.722, 0.22], [0.075, 0.032, 0.12], jawP, 0.03), blob('jaw', [0, 1.722, 0.325], [0.061, 0.029, 0.095], jawP, 0.03),
    ...mirror([blob('jaw', [0.072, 1.73, 0.14], [0.027, 0.034, 0.06], jawP, 0.03)]),
  ];
  const tongueP: Paint = (p) => mix(gum, hex('#ffd66a'), smooth(0.36, 0.46, p[2]));
  const tongue: Prim[] = [cone('jaw', [0, 1.752, 0.22], [0, 1.75, 0.43], 0.013, 0.01, tongueP, 0.006), cone('jaw', [0, 1.75, 0.43], [0, 1.736, 0.505], 0.01, 0.0085, tongueP, 0.006), ...mirror([cone('jaw', [0.002, 1.736, 0.505], [0.034, 1.722, 0.575], 0.0078, 0.003, tongueP, 0.004)])];
  const tooth = (b: string, x: number, h: number, z: number, L: number) => cone(b, [x, h, z], [x * 1.02, h - L, z - 0.006], 0.008, 0.0018, bone, 0.003);
  const upper = mirror([0.2, 0.24, 0.28, 0.32, 0.36, 0.395].map((z, i) => tooth('head', 0.062 - i * 0.0052, 1.756, z, 0.022))), lower = mirror([0.22, 0.26, 0.3, 0.34, 0.375].map((z, i) => tooth('jaw', 0.053 - i * 0.0045, 1.734, z, -0.022)));
  const H = union(H1), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  const relief = (p: V3) => { const d = Bu(p); return Math.abs(d) > 0.03 ? d : d - 0.0032 * scales(p); };
  const C: V3 = [0.068, 1.822, 0.186], gaze = norm([0.74, 0.1, 0.66]);
  const eyes = mirror([blob('head', C, [0.0225, 0.0225, 0.0225], (p) => {
    const d = norm(sub(p, C)), rr = Math.hypot(d[0] * gaze[2] - d[2] * gaze[0], d[1] - gaze[1]);
    if (dot(d, gaze) < 0) return dark;
    return rr < 0.26 ? [0.004, 0.004, 0.004] : rr < 0.72 ? mix(hex('#f4c13a'), hex('#8a4a08'), smooth(0.35, 0.72, rr)) : dark;
  }, 0.004)]);
  // Celana longgar sampai betis, kain tenun menyilang di pinggul, selendang kuning racun, dan ikat kepala.
  const legs = (p: Prim) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin') || p.c[1] === 1.12;
  const hem = (p: V3) => 0.29 + 0.012 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.14) * 4);
  const pants: Paint = (p) => (p[1] < hem(p) + 0.022 ? gold : p[1] < hem(p) + 0.05 ? plum : p[1] < hem(p) + 0.06 ? gold : mix(night, hex('#3a3350'), smooth(0.2, 0.9, Math.sin(p[0] * 36 + p[1] * 10)) * 0.5));
  const drape = (p: V3) => 0.66 + (p[0] + 0.2) * 0.5; // tepi kain: panjang di kanan, terangkat ke kiri
  const weave: Paint = (p) => (p[1] < drape(p) + 0.018 ? gold : ikat(Math.atan2(p[0], p[2]) * 2.2, p[1] * 8.4 + 0.3, plum, cream, gold));
  const sashP: Paint = (p) => mix(venom, hex('#7f9c10'), smooth(0.2, 0.9, Math.sin(p[1] * 190 + p[0] * 30)) * 0.55);
  const trunk = (p: Prim) => ['hips', 'spine'].includes(p.bone);
  const hang = (x: number, h: number, L: number, tilt: number): Prim[] => [blob('hips', [x, h - L / 2, 0.158 - Math.abs(x) * 0.12], [0.034, L / 2, 0.011], (p) => (p[1] < h - L + 0.035 ? gold : sashP2(p)), 0.012, [4, 0, tilt])];
  const sashP2 = sashP as (p: V3) => V3;
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0117 / q, ...rig, ao: all, field: relief }), sculpt(H1, { cell: 0.0068 / q, ...rig, ao: all, detail: 0.0018 }), sculpt(J1, { cell: 0.0068 / q, ...rig, detail: 0.0012 }), sculpt(tongue, { cell: 0.0046 / q, ...rig }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, legs, (p) => 0.014 + smooth(0.9, 0.55, p[1]) * 0.02 + smooth(0.55, 0.36, p[1]) * 0.018, (p) => Math.max(p[1] - 0.99, hem(p) - p[1], p[1] < 0.8 ? 0.012 - Math.abs(p[0]) : -1), pants, 0.0126 / q),
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.c[1] === 1.12, (p) => 0.03 + smooth(0.85, 0.62, p[1]) * 0.026, (p) => Math.max(p[1] - 0.985, drape(p) - p[1]), weave, 0.0122 / q),
      cloth(B, trunk, (p) => 0.036 + 0.004 * Math.sin(p[1] * 170), (p) => Math.abs(p[1] - 0.985) - 0.04, sashP, 0.0112 / q),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.01 + 0.0025 * Math.sin(Math.abs(p[0]) * 170), band(0, 0.66, 0.805), (p) => (Math.abs(p[0]) > 0.785 || Math.abs(p[0]) < 0.68 ? venom : cream), 0.0092 / q),
      cloth(H1, (p) => p.bone === 'head' && p.c[2] < 0.2 && p.c[1] > 1.74, () => 0.011, (p) => Math.max(Math.abs(p[2] - 0.075 - (p[1] - 1.8) * 0.35) - 0.026, 1.748 - p[1]), (p) => ikat(p[0] * 26, (p[2] - (p[1] - 1.8) * 0.35) * 19 + 0.08, plum, gold, cream), 0.0076 / q),
      sculpt([...hang(0.075, 0.965, 0.27, -5), ...hang(0.128, 0.965, 0.2, -11), blob('hips', [0.092, 0.982, 0.168], [0.042, 0.034, 0.026], sashP, 0.02), blob('head', [0, 1.79, 0.0], [0.03, 0.024, 0.024], plum, 0.014), cone('head', [0.01, 1.785, -0.008], [0.055, 1.7, -0.07], 0.012, 0.018, plum, 0.012), cone('head', [-0.01, 1.785, -0.008], [-0.04, 1.68, -0.06], 0.012, 0.017, plum, 0.012)], { cell: 0.0088 / q, ...rig }),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(mirror([
        ...[-1.4, -0.45, 0.5, 1.4].map((i) => cone('footL', [0.149 + i * 0.031, 0.034, 0.196 - Math.abs(i) * 0.016], [0.149 + i * 0.034, 0.01, 0.252 - Math.abs(i) * 0.016], 0.0115, 0.0018, dark, 0.004)),
        ...[-1.5, -0.5, 0.5, 1.5].map((i) => cone('handL', [0.94, y - 0.024, i * 0.031], [0.95, y - 0.082, i * 0.033], 0.0105, 0.0018, dark, 0.004)),
      ]), { cell: 0.005 / q, ...rig }),
      sculpt(upper, { cell: 0.0042 / q, ...rig }), sculpt(lower, { cell: 0.0042 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eyes, { cell: 0.0033, ...rig }) },
  ];
}

// ───────────────────────────── Badra ─────────────────────────────
export function badra(q = 1): Part[] {
  q *= 0.93;
  const ash = hex('#8d8790'), iron = hex('#4a4650'), rose = hex('#b98c84'), dust = hex('#b3a9a4'), nail = hex('#d9cbb2'), hornC = hex('#cdbb9c'), hornD = hex('#4d4238');
  const maroon = hex('#8a1c2c'), wine = hex('#4c0f1c'), gold = hex('#e8b544'), cream = hex('#f3e7cd'), teal = hex('#1f6f74');
  const K = RESTS.badra, y = 1.44;
  /** Lipatan kulit: alur dalam di antara pelat. Mengembalikan 0..1 (1 = dasar alur). */
  const groove = (d: number, w: number) => Math.exp(-((d / w) ** 2));
  const folds = (p: V3) => {
    const ax = Math.abs(p[0]), back = smooth(0.09, -0.02, p[2]);
    let g = 0;
    g = Math.max(g, groove(ax - 0.43 - (p[1] - y) * 0.25, 0.012) * (p[1] > 1.2 ? 1 : 0)); // ujung pelat bahu
    if (ax < 0.34) {
      g = Math.max(g, groove(p[1] - (1.5 + p[2] * 0.35), 0.013) * smooth(1.0, 1.3, p[1])); // kalung leher
      g = Math.max(g, groove(p[1] - (1.2 + ax * 0.32), 0.014) * back, groove(p[1] - (1.0 - ax * 0.2), 0.014) * back); // pelat punggung
    }
    if (p[1] < 0.72 && ax > 0.03) g = Math.max(g, groove(p[1] - 0.565 - p[2] * 0.2, 0.012), groove(p[1] - 0.2, 0.01));
    if (ax > 0.5) g = Math.max(g, groove(ax - 0.595, 0.01));
    return g;
  };
  const mosaic = (p: V3) => { const n = noise([p[0] * 9, p[1] * 9, p[2] * 9]) * 0.7, ax = Math.abs(p[0]); return ax > 0.3 && p[1] > 1.15 ? plate2(ax * 24 + n, Math.atan2(p[2], p[1] - y) * 2.6 + Math.floor(ax * 24 + n) * 0.5) : plate2(p[1] * 22 + n, Math.atan2(p[0], p[2]) * 5 + Math.floor(p[1] * 22 + n) * 0.5); };
  const tone = (p: V3) => mix(mix(ash, iron, clamp(0.3 - p[2] * 1.1 + noise([p[0] * 6, p[1] * 6, p[2] * 6]) * 0.45)), dust, smooth(0.5, 0.15, p[1]) * 0.5);
  const hideP = (p: V3) => mix(mix(mul(tone(p), 0.66), tone(p), smooth(0.05, 0.5, mosaic(p))), mul(rose, 0.7), folds(p) * 0.85);
  const soft = (p: V3) => mix(rose, dust, clamp(0.35 + noise([p[0] * 10, p[1] * 10, 4]) * 0.4));
  const B: Prim[] = [
    blob('hips', [0, 0.89, 0.005], [0.225, 0.15, 0.19], hideP, 0.07),
    blob('spine', [0, 1.07, 0.045], [0.255, 0.2, 0.225], hideP, 0.08), blob('spine', [0, 1.09, 0.135], [0.175, 0.17, 0.15], soft, 0.04),
    blob('chest', [0, 1.31, 0], [0.285, 0.2, 0.2], hideP, 0.08), blob('chest', [0, 1.44, -0.08], [0.245, 0.14, 0.14], hideP, 0.08),
    cone('neck', [0, 1.46, 0], [0, 1.62, 0.11], 0.168, 0.135, hideP, 0.07),
    ...mirror([
      blob('chest', [0.122, 1.355, 0.125], [0.145, 0.1, 0.088], soft, 0.03, [0, 20, -8]),
      blob('chest', [0.22, 1.24, -0.04], [0.095, 0.17, 0.11], hideP, 0.06),
      cone('chest', [0.07, 1.57, -0.02], [0.26, 1.49, -0.02], 0.1, 0.09, hideP, 0.06),
      // Pelat bahu: menonjol di atas lengan, tepinya terputus oleh lipatan.
      blob('upperArmL', [0.33, y + 0.02, 0], [0.142, 0.15, 0.15], hideP, 0.04), cone('upperArmL', [0.32, y, 0], [0.575, y, 0], 0.105, 0.086, hideP, 0.05),
      blob('upperArmL', [0.47, y + 0.012, 0.012], [0.105, 0.09, 0.092], hideP, 0.035),
      cone('lowerArmL', [0.58, y, 0], [0.835, y, 0], 0.09, 0.077, hideP, 0.04), blob('lowerArmL', [0.69, y + 0.004, 0], [0.12, 0.1, 0.103], hideP, 0.035),
      blob('handL', [0.925, y, 0.002], [0.086, 0.07, 0.088], hideP, 0.03),
      ...[-1, 0, 1].map((i) => blob('handL', [0.985, y - 0.016, i * 0.053], [0.044, 0.055, 0.031], hideP, 0.014)), cone('handL', [0.905, y - 0.03, 0.078], [0.97, y - 0.066, 0.068], 0.031, 0.026, hideP, 0.014),
      cone('thighL', [0.148, 0.83, 0], [0.175, 0.5, 0.012], 0.156, 0.112, hideP, 0.06), blob('thighL', [0.17, 0.69, 0.035], [0.126, 0.15, 0.122], hideP, 0.05),
      blob('shinL', [0.175, 0.48, 0.035], [0.088, 0.07, 0.074], hideP, 0.04), cone('shinL', [0.175, 0.47, 0.01], [0.185, 0.13, -0.012], 0.099, 0.08, hideP, 0.05),
      cone('footL', [0.185, 0.078, -0.055], [0.19, 0.062, 0.095], 0.078, 0.08, hideP, 0.035),
      ...[-1, 0, 1].map((i) => blob('footL', [0.192 + i * 0.056, 0.046, 0.165 - Math.abs(i) * 0.03], [0.034, 0.042, 0.042], hideP, 0.014)),
    ]),
    cone('tail1', [0, 0.95, -0.15], K.tail2, 0.034, 0.025, hideP, 0.03), cone('tail2', K.tail2, K.tail3, 0.025, 0.019, hideP, 0.02), cone('tail3', K.tail3, K.tail4, 0.019, 0.015, hideP, 0.02),
    blob('tail4', [0, 0.61, -0.318], [0.022, 0.06, 0.022], iron, 0.015),
  ];
  // Kepala: dahi landai, moncong berat, bibir atas runcing, telinga corong.
  const hx = (p: V3) => groove(p[2] - 0.17 - Math.abs(p[0]) * 0.25, 0.01) * smooth(1.7, 1.66, p[1]);
  const face: Paint = (p) => mix(mix(hideP(p), ash, 0.35), mul(rose, 0.75), hx(p) * 0.7);
  const lip: Paint = (p) => mix(face2(p), rose, 0.5), face2 = face as (p: V3) => V3;
  const H1: Prim[] = [
    blob('head', [0, 1.72, 0.12], [0.122, 0.112, 0.125], face, 0.05), cone('head', [0, 1.63, 0.1], [0, 1.7, 0.14], 0.13, 0.115, hideP, 0.06),
    cone('head', [0, 1.72, 0.2], [0, 1.665, 0.36], 0.102, 0.083, face, 0.05), blob('head', [0, 1.672, 0.395], [0.077, 0.068, 0.062], face, 0.035),
    blob('head', [0, 1.735, 0.385], [0.055, 0.03, 0.055], face, 0.03), cone('head', [0, 1.65, 0.42], [0, 1.6, 0.448], 0.038, 0.02, lip, 0.03),
    ...mirror([
      cone('head', [0.078, 1.786, 0.236], [0.11, 1.782, 0.165], 0.021, 0.02, face, 0.016), blob('head', [0.088, 1.665, 0.18], [0.045, 0.06, 0.08], face, 0.035),
      blob('head', [0.05, 1.665, 0.435], [0.022, 0.018, 0.018], (p) => (Math.hypot(Math.abs(p[0]) - 0.055, p[1] - 1.664) < 0.012 ? hex('#171214') : face2(p)), 0.012),
      cone('head', [0.085, 1.8, 0.07], [0.118, 1.87, 0.05], 0.028, 0.034, face, 0.02),
      cone('head', [0.118, 1.87, 0.05], [0.135, 1.935, 0.045], 0.036, 0.012, (p) => (p[2] > 0.058 ? mul(rose, 0.7) : face2(p)), 0.016),
    ]),
  ];
  const J1: Prim[] = [blob('jaw', [0, 1.582, 0.26], [0.08, 0.036, 0.11], (p) => (p[1] > 1.6 ? mul(rose, 0.6) : soft(p)), 0.03), blob('jaw', [0, 1.576, 0.35], [0.058, 0.03, 0.075], (p) => (p[1] > 1.592 ? mul(rose, 0.6) : soft(p)), 0.03)];
  const hornP: Paint = (p) => mix(hornD, hornC, smooth(1.72, 1.92, p[1]) * 0.9 + 0.12 * Math.sin(p[1] * 220));
  const horn: Prim[] = [cone('head', [0, 1.735, 0.392], [0, 1.835, 0.452], 0.054, 0.037, hornP, 0.02), cone('head', [0, 1.835, 0.452], [0, 1.93, 0.476], 0.037, 0.021, hornP, 0.02), cone('head', [0, 1.93, 0.476], [0, 2.005, 0.468], 0.021, 0.004, hornP, 0.02)];
  const H = union(H1), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  const field = (p: V3) => { const d = Bu(p); return Math.abs(d) > 0.05 ? d : d + 0.017 * folds(p) - 0.0032 * mosaic(p); };
  const fieldH = (p: V3) => { const d = H(p); return Math.abs(d) > 0.04 ? d : d + 0.01 * hx(p) - 0.0018 * mosaic([p[0] * 1.6, p[1] * 1.6, p[2] * 1.6]); };
  const C: V3 = [0.103, 1.752, 0.2], gaze = norm([0.74, 0.06, 0.67]);
  const eyes = mirror([blob('head', C, [0.0245, 0.0245, 0.0245], (p) => {
    const d = norm(sub(p, C)), rr = Math.hypot(d[0] * gaze[2] - d[2] * gaze[0], d[1] - gaze[1]);
    if (dot(d, gaze) < 0) return [0.02, 0.015, 0.012];
    return rr < 0.3 ? [0.004, 0.004, 0.004] : rr < 0.76 ? mix(hex('#e0872c'), hex('#5a2408'), smooth(0.38, 0.76, rr)) : [0.02, 0.015, 0.012];
  }, 0.004)]);
  // Mawashi: ikat pinggang tebal, jalur ke bawah, dan celemek depan bermotif kawung.
  const kawung = (u: number, v: number): V3 => {
    const a = u - Math.floor(u) - 0.5, b = v - Math.floor(v) - 0.5, petal = Math.min(...[[1, 1], [1, -1]].map(([s, t]) => { const m = (a * s + b * t) * 0.7071, n = (a * s - b * t) * 0.7071; return Math.min(...[-1, 1].map((k) => Math.hypot((m - k * 0.27) / 0.21, n / 0.1))); }));
    return petal < 0.72 ? cream : petal < 1 ? gold : Math.hypot(a, b) < 0.07 ? gold : maroon;
  };
  const beltP: Paint = (p) => (Math.abs(p[1] - 0.94) > 0.064 ? gold : mix(maroon, wine, smooth(0.1, 0.9, Math.sin(p[1] * 150)) * 0.6));
  const apron: Paint = (p) => (p[1] < 0.6 ? gold : p[1] < 0.63 ? cream : Math.abs(p[0]) > 0.108 ? gold : Math.abs(p[0]) > 0.096 ? cream : mix(maroon, wine, smooth(0.3, 0.9, Math.sin(p[1] * 60)) * 0.5));
  const trunk = (p: Prim) => p.bone === 'hips' || p.bone === 'spine' || p.bone.startsWith('thigh'), skirt = (p: V3) => 0.665 + 0.012 * Math.sin(Math.atan2(p[0], p[2]) * 6);
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0131 / q, ...rig, ao: all, field }), sculpt(H1, { cell: 0.0076 / q, ...rig, ao: all, field: fieldH }), sculpt(J1, { cell: 0.0076 / q, ...rig, detail: 0.0014 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, trunk, (p) => 0.05 + 0.005 * Math.sin(p[1] * 130), (p) => Math.abs(p[1] - 0.94) - 0.08, beltP, 0.0122 / q),
      // Kain pinggul pendek di bawah ikat pinggang.
      cloth(B, trunk, (p) => 0.02 + smooth(0.92, 0.66, p[1]) * 0.03 + 0.005 * Math.sin(Math.atan2(p[0], p[2]) * 22), (p) => Math.max(p[1] - 0.93, skirt(p) - p[1]), (p) => (p[1] < skirt(p) + 0.022 ? gold : p[1] < skirt(p) + 0.05 ? teal : kawung(Math.atan2(p[0], p[2]) * 2.55, p[1] * 11)), 0.0122 / q),
      sculpt([blob('hips', [0, 0.75, 0.25], [0.137, 0.19, 0.03], apron, 0.01, [-4, 0, 0])], { cell: 0.0094 / q, ...rig, field: (p) => Math.max(Math.abs(p[0]) - 0.12 - (0.9 - p[1]) * 0.04, 0.575 - p[1], p[1] - 0.92, Math.abs(p[2] - 0.25 - (0.9 - p[1]) * 0.04 - 0.004 * Math.sin(p[0] * 60)) - 0.012) }),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.012 + 0.003 * Math.sin(Math.abs(p[0]) * 150), band(0, 0.715, 0.885), (p) => (Math.abs(p[0]) > 0.862 || Math.abs(p[0]) < 0.738 ? maroon : cream), 0.0104 / q),
      cloth(B, (p) => p.bone.startsWith('shin') || p.bone.startsWith('foot'), (p) => 0.012 + 0.003 * Math.sin(p[1] * 150), band(1, 0.215, 0.335), (p) => (p[1] > 0.315 || p[1] < 0.235 ? maroon : cream), 0.0108 / q),
    ]) },
    { material: 'metal', mesh: sculpt([blob('hips', [0, 0.945, 0.258], [0.088, 0.07, 0.026], gold, 0.012), blob('hips', [0, 0.945, 0.279], [0.054, 0.043, 0.016], teal, 0.006), cone('hips', [0, 0.922, 0.294], [0.004, 0.978, 0.3], 0.014, 0.004, gold, 0.004), ...mirror([0.165, 0.215].map((x, i) => cone('hips', [x, 0.87, 0.244 - i * 0.032], [x * 1.05, 0.72, 0.272 - i * 0.03], 0.009, 0.008, i ? gold : cream, 0.004)))], { cell: 0.008 / q, ...rig }) },
    { material: 'claw', mesh: merge([
      sculpt(horn, { cell: 0.0062 / q, ...rig }),
      sculpt(mirror([
        ...[-1, 0, 1].map((i) => blob('footL', [0.192 + i * 0.058, 0.042, 0.196 - Math.abs(i) * 0.034], [0.029, 0.034, 0.024], nail, 0.004)),
        ...[-1, 0, 1].map((i) => blob('handL', [1.012, y - 0.036, i * 0.054], [0.02, 0.04, 0.025], nail, 0.004)),
      ]), { cell: 0.0062 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eyes, { cell: 0.0033, ...rig }) },
  ];
}

/** Garis tipis (kumis, jahitan luka, mulut): tabung bersisi lima mengikuti titik-titiknya. */
function tube(bone: string, pts: V3[], r0: number, r1: number, col: V3): MeshData {
  const m: MeshData = { pos: [], nor: [], col: [], idx: [], joints: [], weights: [] }, j = BONES.indexOf(bone), N = 5;
  pts.forEach((p, i) => {
    const t = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])), u = norm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(t, u), r = r0 + ((r1 - r0) * i) / (pts.length - 1);
    for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2, n = add(mul(u, Math.cos(a)), mul(v, Math.sin(a))); m.pos.push(...add(p, mul(n, r))); m.nor.push(...n); m.col.push(...col); m.joints!.push(j, 0, 0, 0); m.weights!.push(255, 0, 0, 0); }
    if (i) for (let k = 0; k < N; k++) { const a = (i - 1) * N + k, b = (i - 1) * N + ((k + 1) % N); m.idx.push(a, b, a + N, b, b + N, a + N); }
  });
  for (const [s, flip] of [[0, true], [(pts.length - 1) * N, false]] as const) for (let k = 1; k < N - 1; k++) m.idx.push(...(flip ? [s, s + k + 1, s + k] : [s, s + k, s + k + 1]));
  return m;
}
/** Benda bubutan: [jarak sepanjang poros, jari-jari, warna]. Warna berganti tajam bila dua titik berjarak sama. */
function lathe(bones: string[], bone: string, base: V3, axis: V3, prof: [number, number, V3][], seg: number, tone: (c: V3, s: number, a: number) => V3 = (c) => c): MeshData {
  const m: MeshData = { pos: [], nor: [], col: [], idx: [], joints: [], weights: [] }, j = bones.indexOf(bone), u = norm(cross(axis, Math.abs(axis[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), v = cross(axis, u), W = seg + 1;
  prof.forEach(([s, r, c], i) => {
    const near = (d: number) => { let k = i; while (prof[k + d] && prof[k][0] === s && prof[k][1] === r) k += d; return prof[k]; }, a0 = near(-1), a1 = near(1), ds = a1[0] - a0[0], dr = a1[1] - a0[1], l = Math.hypot(ds, dr) || 1;
    for (let k = 0; k < W; k++) {
      const a = (k / seg) * Math.PI * 2, o = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
      m.pos.push(...add(add(base, mul(axis, s)), mul(o, r))); m.nor.push(...norm(add(mul(o, ds / l), mul(axis, -dr / l)))); m.col.push(...tone(c, s, a)); m.joints!.push(j, 0, 0, 0); m.weights!.push(255, 0, 0, 0);
      if (i && k < seg && (prof[i - 1][0] !== s || prof[i - 1][1] !== r)) { const p = (i - 1) * W + k, q = i * W + k; m.idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
  });
  return m;
}
/** Pita kain pipih dari a ke b. */
const ribbon = (bone: string, a: V3, b: V3, w0: number, w1: number, thick: number, paint: Paint): Prim => {
  const ab = sub(b, a), L = len(ab), t = norm(ab), side = norm(cross(t, [0, 0, 1])), n = cross(side, t);
  return { bone, paint, k: 0.006, c: mix(a, b, 0.5), r: L / 2 + w1, d: (p) => { const q = sub(p, a), s = dot(q, t), w = w0 + (w1 - w0) * clamp(s / L), e: V3 = [Math.abs(s - L / 2) - L / 2, Math.abs(dot(q, side)) - w, Math.abs(dot(q, n)) - thick]; return len([Math.max(e[0], 0), Math.max(e[1], 0), Math.max(e[2], 0)]) + Math.min(0, Math.max(...e)) - 0.003; } };
};
/** Titik di permukaan depan sebuah bentuk pada (x, y). */
const front = (f: (p: V3) => number, x: number, y: number, lift = 0): V3 => { let z = 0.5; while (z > -0.3 && f([x, y, z]) > 0) z -= 0.0015; return [x, y, z + lift]; };

// ───────────────────────────── Mao ─────────────────────────────
export function mao(q = 1): Part[] {
  q *= q > 0.8 ? 0.92 : 0.93;
  const orange = hex('#e98a30'), deep = hex('#bd5a16'), light = hex('#f7bd76'), stripe = hex('#7a3514'), curl = hex('#74402c'), dark = hex('#331710'), glow = hex('#a8694a');
  const yellow = hex('#f4d91c'), amber = hex('#c79a08'), grey = hex('#918b9c'), mauve = hex('#6d5a80'), ink = hex('#1d1310'), cream = hex('#fff6df');
  const R = RESTS.mao, C: V3 = [0, 1.8, 0.0];
  const fur = (p: V3) => mix(orange, deep, clamp(0.42 - p[2] * 2 + noise([p[0] * 9, p[1] * 9, p[2] * 9]) * 0.3));
  // Loreng cokelat tipis: hanya di luar lengan, punggung, dan rusuk.
  const lines = (u: number, v: number) => smooth(0.72, 0.9, Math.sin(u + 1.6 * noise([v * 6, u * 0.2, 7]) + Math.abs(v) * 3));
  const torso: Paint = (p) => mix(fur(p), stripe, lines(p[1] * 46, p[0] * 6) * smooth(0.06, -0.03, p[2]) * 0.85);
  const arm: Paint = (p) => mix(mix(fur(p), light, smooth(1.475, 1.45, p[1]) * 0.6), stripe, lines(p[0] * 40, p[2] * 7) * smooth(1.46, 1.51, p[1]) * 0.85);
  const tail: Paint = (p) => mix(fur(p), stripe, smooth(0.35, 0.7, Math.sin(p[2] * 40)) * 0.8);
  const B = [
    ...body({ body: torso, limb: arm, leg: fur, belly: (p) => mix(light, orange, 0.45 + 0.2 * noise([p[0] * 12, p[1] * 12, 2])), paw: fur, tail }, { chest: 1.05, arm: 1.08, leg: 1.04, waist: 1, tailR: 1 }).filter((p) => !p.bone.startsWith('tail')),
    cone('tail1', [0, 0.99, -0.09], R.tail2, 0.034, 0.028, tail, 0.03), cone('tail2', R.tail2, R.tail3, 0.028, 0.025, tail, 0.03), cone('tail3', R.tail3, R.tail4, 0.025, 0.023, tail, 0.03), cone('tail4', R.tail4, [0, 1.02, -0.86], 0.023, 0.02, tail, 0.02),
  ];
  // Surai: gulungan rambut bertumpuk mengelilingi wajah, makin ke belakang makin tebal, lalu menutup tengkuk dan dagu.
  const swirl = (p: V3) => Math.sin(noise([p[0] * 19, p[1] * 19, p[2] * 19]) * 8.5 + noise([p[0] * 41, p[1] * 41, p[2] * 41]) * 2.4);
  const hair: Paint = (p) => mix(mix(dark, curl, smooth(-0.75, 0.1, swirl(p))), glow, smooth(0.45, 1, swirl(p)) * 0.55);
  const wob = (i: number, s: number) => noise([i * 1.7 + s, s * 3.1, i * 0.6]);
  const mane: Prim[] = [
    blob('head', [0, 1.815, -0.055], [0.165, 0.165, 0.115], hair, 0.03), blob('head', [0, 1.68, -0.04], [0.13, 0.09, 0.1], hair, 0.03),
    ...([[0.158, 0.052, 17, 0.04, 0], [0.202, 0.004, 18, 0.052, 0.17], [0.19, -0.068, 16, 0.054, 0.05], [0.125, -0.132, 11, 0.052, 0.2], [0.045, -0.165, 5, 0.05, 0]] as const).flatMap(([rr, z, n, s, off], k) => Array.from({ length: n }, (_, i) => {
      const a = ((i + off * 3) / n) * Math.PI * 2, w = 1 + wob(i, k) * 0.09, low = Math.max(0, -Math.sin(a));
      return blob('head', add(C, [Math.cos(a) * rr * w * 1.02, Math.sin(a) * rr * w * 1.03 - low * 0.012, z + wob(i, k + 9) * 0.016 + low * 0.018]), [s * (1 + wob(i, k + 4) * 0.2), s, s], hair, 0.016);
    })),
    // Ujung janggut yang meruncing di bawah dagu.
    ...[-2, -1, 0, 1, 2].map((i) => cone('head', [i * 0.043, 1.665 + Math.abs(i) * 0.012, 0.075 - Math.abs(i) * 0.012], [i * 0.05, 1.59 + Math.abs(i) * 0.017, 0.098 - Math.abs(i) * 0.014], 0.034, 0.008, hair, 0.014)),
  ];
  const face: Paint = (p) => {
    const x = Math.abs(p[0]), y = p[1] - 1.8, brow = y > 0.045 ? smooth(0.35, 0.75, Math.sin(y * 165 + x * x * 260)) * smooth(0.085, 0.05, x) : 0, side = smooth(0.45, 0.8, Math.sin(y * 120 + x * 40)) * smooth(0.072, 0.09, x) * smooth(0.03, -0.01, y);
    return mix(mix(fur(p), light, smooth(-0.005, -0.045, y) * smooth(0.085, 0.05, x) * 0.8), stripe, Math.max(brow, side) * 0.8);
  };
  const headPrims: Prim[] = [
    blob('head', [0, 1.8, 0.025], [0.133, 0.13, 0.12], face, 0.03), cone('head', [0, 1.68, 0.0], [0, 1.76, 0.01], 0.085, 0.09, face, 0.04),
    blob('head', [0, 1.783, 0.128], [0.043, 0.036, 0.05], face, 0.03), ...mirror([blob('head', [0.032, 1.76, 0.148], [0.04, 0.027, 0.036], (p) => mix(light, cream, 0.35), 0.014), blob('head', [0.082, 1.765, 0.085], [0.042, 0.045, 0.045], face, 0.03)]),
    blob('head', [0, 1.79, 0.18], [0.024, 0.016, 0.014], hex('#5a2a22'), 0.008), blob('head', [0, 1.738, 0.115], [0.046, 0.026, 0.05], hex('#5c1414'), 0.008),
  ];
  const jawPrims: Prim[] = [blob('jaw', [0, 1.71, 0.112], [0.05, 0.022, 0.056], (p) => (p[1] > 1.72 ? hex('#7a1e1c') : light), 0.016)];
  const ears = mirror([blob('head', [0.118, 1.972, -0.012], [0.042, 0.044, 0.02], (p) => (p[2] > -0.004 && Math.hypot(Math.abs(p[0]) - 0.118, p[1] - 1.968) < 0.024 ? hex('#c9826a') : p[1] > 1.996 ? stripe : orange), 0.012, [0, 10, -16])]);
  // Alis tebal menukik ke pangkal hidung: sorot mata galak seperti di gambar.
  const brows = mirror([cone('head', [0.026, 1.833, 0.146], [0.066, 1.852, 0.13], 0.0115, 0.0125, dark, 0.008), cone('head', [0.066, 1.852, 0.13], [0.108, 1.872, 0.088], 0.0125, 0.006, dark, 0.008)]);
  const tuft: Prim[] = [blob('tail4', [0, 1.06, -0.9], [0.052, 0.06, 0.06], hair, 0.02), ...[-1, 0, 1].map((i) => cone('tail4', [i * 0.02, 1.075, -0.91], [i * 0.044, 1.2 - Math.abs(i) * 0.03, -1.0 - Math.abs(i) * 0.01], 0.043, 0.005, hair, 0.016))];
  const H = union(headPrims), Bu = union(B), Mu = union(mane), all = (p: V3) => Math.min(H(p), Bu(p), Mu(p));
  const curls = (p: V3) => { const d = Mu(p); return Math.abs(d) > 0.03 ? d : d - 0.0055 * swirl(p); };
  const EY: V3 = [0.054, 1.817, 0.116], gaze = norm([0.16, 0.0, 1]);
  const eyes = mirror([blob('head', EY, [0.031, 0.0215, 0.026], (p) => {
    const d = sub(p, EY), rr = Math.hypot(d[0] - gaze[0] * 0.026, d[1] + 0.001);
    return rr < 0.0058 ? [0.004, 0.004, 0.004] : rr < 0.0135 ? mix(hex('#8d7a5a'), hex('#4b3a28'), smooth(0.006, 0.0135, rr)) : rr < 0.0155 ? ink : hex('#f6f1e6');
  }, 0.004, [0, 20, 20])]);
  // Selempang satu bahu, sabuk kuning berujung dua, dan celana longgar sampai mata kaki.
  const s2 = Math.SQRT1_2, across = (p: V3) => (p[1] - 1.415 - (p[0] + 0.01) * 0.92) * s2 * 1.04, along = (p: V3) => p[0] + p[1] * 0.92;
  const wrap: Paint = (p) => (Math.abs(across(p)) > 0.062 ? dark : mix(hex('#94492c'), hex('#4c2114'), smooth(0.25, 0.6, Math.sin(along(p) * 74 + Math.sign(p[2]) * 0.8))));
  const belt: Paint = (p) => mix(yellow, amber, smooth(0.3, 0.95, Math.sin(p[1] * 260)) * 0.6);
  const loose = (p: V3) => 0.016 + 0.034 * smooth(0.95, 0.68, p[1]) + 0.012 * smooth(0.42, 0.2, p[1]) + 0.0035 * Math.sin(p[1] * 44 + p[0] * 26);
  const hem = (p: V3) => 0.135 + 0.006 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.14) * 3);
  const pants: Paint = (p) => (p[1] < hem(p) + 0.018 ? mauve : mix(grey, mauve, smooth(0.15, 0.95, Math.sin(p[0] * 52 + p[1] * 5 + noise([p[0] * 10, p[1] * 5, p[2] * 10]) * 3)) * 0.75));
  const fold: Paint = (p) => mix(yellow, amber, smooth(0.2, 0.95, Math.sin(p[1] * 60 + p[0] * 160)) * 0.5);
  const tails2 = ([[-1, 0.22], [1, 0.255]] as const).map(([s, L]) => ribbon('hips', [s * 0.014, 1.02, 0.16], [s * 0.088, 1.02 - L, 0.186], 0.019, 0.027, 0.0055, fold));
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: 0.0112 / q, ...rig, ao: all, detail: 0.0024 }), sculpt(headPrims, { cell: 0.0064 / q, ...rig, ao: all, detail: 0.0012 }), sculpt(jawPrims, { cell: 0.0064 / q, ...rig }), sculpt(ears, { cell: 0.0064 / q, ...rig }),
      sculpt(mane, { cell: 0.0098 / q, ...rig, field: curls, ao: all }), sculpt(brows, { cell: 0.0052 / q, ...rig }), sculpt(tuft, { cell: 0.0088 / q, ...rig, detail: 0.004 }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin'), loose, (p) => Math.max(p[1] - 1.05, hem(p) - p[1], p[1] < 0.78 ? 0.012 - Math.abs(p[0]) : -1), pants, 0.0118 / q),
      cloth(B, (p) => ['spine', 'chest'].includes(p.bone) || (p.bone === 'upperArmL' && p.c[0] > 0 && p.c[0] < 0.3), () => 0.0145, (p) => Math.max(Math.abs(across(p)) - 0.07, Math.abs(p[0]) - 0.235, p[1] - 1.62), wrap, 0.0094 / q),
      cloth(B, (p) => ['hips', 'spine'].includes(p.bone), (p) => 0.031 + 0.002 * Math.sin(p[1] * 260), band(1, 1.0, 1.062), belt, 0.0098 / q),
      sculpt([...tails2, blob('hips', [0, 1.028, 0.156], [0.034, 0.028, 0.026], belt, 0.01), cone('hips', [-0.05, 1.012, 0.15], [0.046, 1.045, 0.152], 0.017, 0.015, belt, 0.006)], { cell: 0.0076 / q, ...rig }),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(claws(hex('#2a2320')), { cell: 0.0048 / q, ...rig }),
      sculpt(mirror([cone('head', [0.026, 1.752, 0.166], [0.029, 1.702, 0.17], 0.0105, 0.0022, cream, 0.004), cone('jaw', [0.021, 1.722, 0.152], [0.022, 1.748, 0.156], 0.007, 0.002, cream, 0.004)]), { cell: 0.0036 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eyes, { cell: q > 0.8 ? 0.0034 : 0.0044, ...rig }) },
  ];
}

// ───────────────────────────── King ─────────────────────────────
export function king(q = 1): Part[] {
  q *= 0.95;
  const R = RESTS.king, armed = { bones: Object.keys(R), parents: PARENT };
  const peach = hex('#fbcbb2'), shade = hex('#dc9a78'), pale = hex('#fcdcc4'), pink = hex('#ee7f8a'), blush = hex('#f08d84'), brown = hex('#4a2c28'), white = hex('#fffaf2'), patch = hex('#b98a68');
  const navy = hex('#3a4670'), night = hex('#262e4f'), sky = hex('#e4e6f2'), y = 1.36, TIP: V3 = [0, 1.34, -0.66];
  const fur = (p: V3) => mix(peach, shade, clamp(0.26 - p[2] * 1.5 + noise([p[0] * 7, p[1] * 7, p[2] * 7]) * 0.22));
  const chestP: Paint = (p) => mix(fur(p), pale, smooth(0.06, 0.16, p[2]) * 0.55);
  const pad = (d: number) => smooth(1.05, 0.9, d);
  // Telapak: bantalan merah muda di sisi bawah tangan.
  const paw: Paint = (p) => {
    const ax = Math.abs(p[0]), under = p[1] < 1.335 ? 1 : 0;
    return mix(fur(p), pink, under * Math.max(pad(Math.hypot((ax - 0.855) / 0.034, p[2] / 0.034)), ...[-1.5, -0.5, 0.5, 1.5].map((i) => pad(Math.hypot((ax - 0.918) / 0.017, (p[2] - i * 0.034) / 0.014)))));
  };
  const foot: Paint = (p) => mix(fur(p), blush, smooth(0.135, 0.175, p[2]) * 0.55);
  const tail: Paint = (p) => mix(fur(p), white, smooth(1.24, 1.29, p[1]));
  const B: Prim[] = [
    blob('hips', [0, 0.8, 0], [0.172, 0.125, 0.14], fur, 0.06), blob('spine', [0, 0.98, 0], [0.162, 0.18, 0.12], chestP, 0.07),
    blob('chest', [0, 1.22, -0.015], [0.232, 0.17, 0.15], fur, 0.07), blob('chest', [0, 1.33, -0.05], [0.2, 0.1, 0.11], fur, 0.06),
    cone('neck', [0, 1.37, -0.005], [0, 1.5, 0.01], 0.125, 0.11, fur, 0.05),
    ...mirror([
      blob('chest', [0.112, 1.272, 0.098], [0.126, 0.098, 0.076], chestP, 0.014, [0, 16, -8]), blob('chest', [0.175, 1.17, -0.035], [0.085, 0.17, 0.095], fur, 0.05),
      cone('chest', [0.055, 1.44, -0.03], [0.24, 1.38, -0.015], 0.082, 0.076, fur, 0.05),
      // Perut delapan kotak dan otot rusuk.
      ...[0, 1, 2, 3].map((i) => blob('spine', [0.043, 0.905 + i * 0.07, 0.112 + i * 0.002], [0.044, 0.036, 0.028], chestP, 0.018)), ...[0, 1, 2].map((i) => blob('spine', [0.13, 0.965 + i * 0.066, 0.072], [0.03, 0.022, 0.04], chestP, 0.02, [0, 40, 24])),
      blob('upperArmL', [0.292, y + 0.014, 0], [0.12, 0.112, 0.112], fur, 0.04), cone('upperArmL', [0.29, y, 0], [0.53, y, 0], 0.082, 0.066, fur, 0.04),
      blob('upperArmL', [0.412, y + 0.026, 0.018], [0.098, 0.07, 0.072], fur, 0.024), blob('upperArmL', [0.412, y - 0.03, -0.024], [0.092, 0.062, 0.066], fur, 0.024),
      cone('lowerArmL', [0.53, y, 0], [0.785, y, 0], 0.076, 0.072, fur, 0.04), blob('lowerArmL', [0.65, y, 0.004], [0.128, 0.099, 0.102], fur, 0.035),
      blob('handL', [0.862, y, 0.002], [0.082, 0.069, 0.083], paw, 0.03), ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [0.918, y - 0.014, i * 0.0345], [0.04, 0.05, 0.0225], paw, 0.012)), cone('handL', [0.84, y - 0.026, 0.073], [0.9, y - 0.058, 0.066], 0.029, 0.025, paw, 0.014),
      cone('thighL', [0.128, 0.73, 0], [0.155, 0.43, 0.012], 0.137, 0.102, fur, 0.05), cone('shinL', [0.155, 0.42, 0.01], [0.166, 0.13, -0.008], 0.1, 0.086, fur, 0.05), blob('shinL', [0.16, 0.31, -0.02], [0.098, 0.1, 0.096], fur, 0.04),
      cone('footL', [0.166, 0.082, -0.05], [0.17, 0.066, 0.09], 0.082, 0.084, foot, 0.035), ...[-1, 0, 1].map((i) => blob('footL', [0.172 + i * 0.052, 0.05, 0.155 - Math.abs(i) * 0.02], [0.032, 0.046, 0.046], foot, 0.012)),
    ]),
    cone('tail1', [0, 0.84, -0.09], R.tail2, 0.048, 0.044, tail, 0.03), cone('tail2', R.tail2, R.tail3, 0.044, 0.043, tail, 0.04), cone('tail3', R.tail3, R.tail4, 0.043, 0.044, tail, 0.04), cone('tail4', R.tail4, TIP, 0.044, 0.046, tail, 0.04),
  ];
  // Kepala: hampir bulat, mata sangat besar, telinga segitiga lebar.
  const face: Paint = (p) => {
    const f = smooth(0.03, 0.1, p[2]), cheek = smooth(0.062, 0.02, Math.hypot(Math.abs(p[0]) - 0.158, (p[1] - 1.588) * 1.35)) * f;
    const wound = p[0] > 0 ? smooth(0.046, 0.036, Math.hypot((p[0] - 0.142) * 0.95, p[1] - 1.775) + noise([p[0] * 60, p[1] * 60, 1]) * 0.007) * f : 0;
    if (Math.abs(p[0]) < 0.03 && p[1] > 1.556 && p[1] < 1.59 && p[2] > 0.12) return hex('#8c2f38'); // rongga mulut, tertutup rahang
    return mix(mix(mix(fur(p), pale, smooth(1.66, 1.58, p[1]) * f * 0.7), blush, cheek * 0.85), patch, wound * 0.9);
  };
  const edge = cone('head', [0.168, 1.775, 0], [0.282, 1.985, 0], 0.106, 0.021, peach, 0.02), flat = (p: V3) => edge.d([p[0], p[1], 0]);
  const ear: Prim = { bone: 'head', k: 0.022, c: [0.23, 1.92, -0.012], r: 0.18, d: (p) => edge.d([p[0], p[1], (p[2] + 0.014) * 2.4]) / 1.55 + (p[2] > -0.014 ? 0.012 * smooth(-0.02, -0.045, flat(p)) : 0),
    paint: (p) => mix(fur([p[0], p[1], 0.05]), pink, p[2] > -0.012 ? smooth(-0.02, -0.027, flat(p)) : 0) };
  const headPrims: Prim[] = [
    blob('head', [0, 1.685, 0.015], [0.24, 0.202, 0.202], face, 0.04), cone('head', [0, 1.5, 0.01], [0, 1.58, 0.01], 0.12, 0.14, fur, 0.05),
    ...mirror([blob('head', [0.125, 1.61, 0.062], [0.105, 0.09, 0.118], face, 0.05), blob('head', [0.026, 1.604, 0.193], [0.036, 0.028, 0.028], pale, 0.02), ear]),
    blob('head', [0, 1.628, 0.216], [0.0165, 0.0115, 0.011], hex('#8a4a44'), 0.004),
  ];
  const jaw: Prim[] = [blob('jaw', [0, 1.566, 0.148], [0.043, 0.0225, 0.031], (p) => (p[2] < 0.15 && p[1] > 1.578 ? hex('#8c2f38') : (face as (p: V3) => V3)([0.034, p[1], p[2]])), 0.01)];
  const fluff = mirror([0, 1, 2].map((i) => cone('head', [0.17 + i * 0.012, 1.83 - i * 0.012, 0.02], [0.2 + i * 0.016, 1.9 - i * 0.032, 0.034], 0.017, 0.003, white, 0.01)));
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  // Mata: cokelat gelap dengan dua pantulan putih besar.
  const E: V3 = [0.125, 1.652, 0.186], en = norm([0.44, -0.1, 0.89]), eu = norm(cross([0, 1, 0], en)), ev = cross(en, eu);
  const eyes = mirror([blob('head', E, [0.06, 0.066, 0.022], (p) => {
    const d = sub(p, E), u = dot(d, eu), v = dot(d, ev), rim = Math.hypot(u / 0.06, v / 0.066);
    if (Math.hypot((u - 0.013) / 0.021, (v - 0.027) / 0.0235) < 1 || Math.hypot((u + 0.016) / 0.027, (v + 0.02) / 0.0285) < 1) return [1, 1, 1];
    return rim > 0.86 ? hex('#241214') : mix(hex('#2a1416'), hex('#7d5a55'), smooth(0.15, -0.6, v / 0.066) * 0.8);
  }, 0.004, [6, 26, 0])]);
  // Garis: mulut, kumis, dan jahitan luka persis di tempat yang ada di gambar.
  const on = (f: (p: V3) => number, list: [number, number][], r: number, bone = 'head') => tube(bone, list.map(([a, b]) => front(f, a, b, 0.001)), r, r, brown);
  const arc = (s: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = Math.PI + (i / 6) * Math.PI; return [s * (0.021 + Math.cos(a) * 0.021), 1.604 + Math.sin(a) * 0.015]; });
  const stitch = (f: (p: V3) => number, cx: number, cy: number, s: number, deg: number, n: number, bone = 'head') => {
    const a = (deg * Math.PI) / 180, at = (u: number, v: number): [number, number] => [cx + (u * Math.cos(a) - v * Math.sin(a)) * s, cy + (u * Math.sin(a) + v * Math.cos(a)) * s], run = (u0: number, v0: number, u1: number, v1: number) => Array.from({ length: 6 }, (_, i) => at(u0 + ((u1 - u0) * i) / 5, v0 + ((v1 - v0) * i) / 5));
    return [on(f, run(-1, 0, 1, 0), 0.0042, bone), ...Array.from({ length: n }, (_, i) => { const u = n === 1 ? 0 : -0.45 + (0.9 * i) / (n - 1); return on(f, run(u - 0.12, -0.62, u + 0.12, 0.62), 0.0036, bone); })];
  };
  const strokes = [
    on(H, arc(1), 0.0038), on(H, arc(-1), 0.0038), on(H, [[0, 1.62], [0, 1.612], [0, 1.604]], 0.0036),
    ...[1, -1].flatMap((s) => [0, 1, 2].map((i) => { const a = front(H, s * 0.186, 1.618 - i * 0.026, 0.001); return tube('head', [a, add(a, [s * 0.075, 0.012 - i * 0.012, 0.016]), add(a, [s * 0.165, 0.016 - i * 0.026, 0.006])], 0.0042, 0.0016, brown); })),
    ...stitch(H, 0.142, 1.775, 0.034, 38, 1), ...stitch(H, 0.142, 1.775, 0.02, -38, 1), ...stitch(H, -0.158, 1.56, 0.03, 42, 2),
    ...stitch(Bu, -0.42, y + 0.036, 0.042, 40, 1, 'upperArmR'), ...stitch(Bu, 0.42, y + 0.034, 0.05, 6, 3, 'upperArmL'),
  ];
  // Gada: kepala bundar berpita yang ditembus gagang besi, seperti di gambar.
  const axis = norm(HAMMER), far = len(HAMMER), G = R.hammerL, D: V3 = add(G, HAMMER);
  const violet = hex('#8f86b8'), blue = hex('#4a63ad'), lilac = hex('#cbbfe0'), line = hex('#1f1c36'), steel = hex('#9a97ab'), bolt = hex('#b6b2c6'), grip = hex('#5b5670');
  const round = (s: number) => 0.178 * Math.max(0, 1 - Math.abs((s - 0.012) / 0.168) ** 2.5) ** 0.4, cuts = [-0.052, -0.012, 0.028, 0.068, 0.108], paints = [violet, blue, lilac, blue, violet, lilac];
  const drum: [number, number, V3][] = [[-0.104, 0.02, lilac], [-0.104, round(-0.104) - 0.012, violet], [-0.104, round(-0.104) - 0.012, violet], [-0.097, round(-0.097), violet]];
  cuts.forEach((c, i) => { for (const u of [0.35, 0.8]) { const s = (i ? cuts[i - 1] : -0.097) + (c - (i ? cuts[i - 1] : -0.097)) * u; drum.push([s, round(s), paints[i]]); } const e = 0.0058, r = round(c); drum.push([c - e, r, paints[i]], [c - e, r, line], [c - e * 0.4, r + 0.0042, line], [c + e * 0.4, r + 0.0042, line], [c + e, round(c + e), line], [c + e, round(c + e), paints[i + 1]]); });
  for (const s of [0.128, 0.146, 0.16, 0.171, 0.178, 0.18]) drum.push([s, s === 0.18 ? 0.001 : round(s), lilac]);
  const sheen = (c: V3, s: number, a: number) => (c === line ? c : mix(c, c === lilac ? violet : c === blue ? violet : lilac, smooth(-0.1, 0.6, noise([Math.cos(a) * 2.2, Math.sin(a) * 2.2, s * 14])) * 0.65));
  const bar: [number, number, V3][] = [[-0.158, 0.001, violet], [-0.156, 0.024, violet], [-0.146, 0.031, violet], [-0.128, 0.031, violet], [-0.118, 0.0225, violet], [-0.118, 0.0225, grip]];
  for (let i = 0; i < 7; i++) { const s = -0.11 + i * 0.026; bar.push([s, 0.0225, grip], [s + 0.005, 0.0262, grip], [s + 0.016, 0.0262, grip], [s + 0.021, 0.0225, grip]); }
  bar.push([0.075, 0.0225, grip], [0.075, 0.0225, steel], [far - 0.16, 0.0225, steel], [far - 0.16, 0.0225, bolt], [far - 0.152, 0.035, bolt], [far - 0.126, 0.037, bolt], [far - 0.12, 0.03, bolt], [far - 0.095, 0.033, bolt]);
  const mirrored = (m: MeshData): MeshData => { // sisi kanan: cerminan persis, tulangnya hammerR
    const L = armed.bones.indexOf('hammerL'), Rr = armed.bones.indexOf('hammerR'), idx: number[] = [];
    for (let i = 0; i < m.idx.length; i += 3) idx.push(m.idx[i], m.idx[i + 2], m.idx[i + 1]);
    return { pos: m.pos.map((v, i) => (i % 3 ? v : -v)), nor: m.nor.map((v, i) => (i % 3 ? v : -v)), col: [...m.col], idx, joints: m.joints!.map((j) => (j === L ? Rr : j)), weights: [...m.weights!] };
  };
  const seg = q > 0.8 ? 40 : q > 0.5 ? 26 : 18, weapon = merge([lathe(armed.bones, 'hammerL', D, axis, drum, seg, sheen), lathe(armed.bones, 'hammerL', G, axis, bar, Math.round(seg * 0.45))]);
  // Celana biru tua selutut dan sabuk kotak-kotak.
  const legs = (p: Prim) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin') || p.c[1] === 0.98, hem = (p: V3) => 0.345 + 0.005 * Math.sin(Math.atan2(p[2], Math.abs(p[0]) - 0.155) * 4);
  const shorts: Paint = (p) => (Math.abs(p[1] - hem(p) - 0.03) < 0.005 ? night : mix(navy, night, clamp(smooth(0.2, 0.95, Math.sin(p[0] * 34 + p[1] * 12)) * 0.45 + smooth(0.03, 0.0, Math.abs(p[0])) * 0.3)));
  const check: Paint = (p) => ((Math.floor(Math.atan2(p[0], p[2]) * 7 + 100) + Math.floor((p[1] - 0.855) / 0.0295)) % 2 ? sky : navy);
  return [
    { material: 'fur', mesh: merge([
      sculpt(B, { cell: (q > 0.8 ? 0.0118 : 0.0126) / q, ...rig, ao: all, detail: 0.0012 }), sculpt(headPrims, { cell: 0.0086 / q, ...rig, ao: all, detail: 0.0008 }), sculpt(jaw, { cell: 0.0062 / q, ...rig }), sculpt(fluff, { cell: 0.0062 / q, ...rig }),
    ]) },
    { material: 'cloth', mesh: merge([
      cloth(B, legs, (p) => 0.016 + smooth(0.78, 0.4, p[1]) * 0.03 + 0.003 * Math.sin(p[1] * 40 + p[0] * 24), (p) => Math.max(p[1] - 0.878, hem(p) - p[1], p[1] < 0.58 ? 0.012 - Math.abs(p[0]) : -1), shorts, 0.0118 / q),
      cloth(B, (p) => p.bone === 'hips' || p.c[1] === 0.98, () => 0.027, (p) => Math.abs(p[1] - 0.8845) - 0.029, check, 0.0078 / q),
      sculpt([cone('hips', [-0.032, 0.862, 0.168], [0.032, 0.906, 0.166], 0.0115, 0.0115, sky, 0.004), cone('hips', [-0.032, 0.906, 0.166], [0.032, 0.862, 0.168], 0.0115, 0.0115, navy, 0.004), ...mirror([cone('hips', [0.006, 0.876, 0.17], [0.022, 0.79, 0.182], 0.011, 0.013, navy, 0.006)])], { cell: 0.0058 / q, ...rig }),
    ]) },
    { material: 'metal', mesh: merge([weapon, mirrored(weapon)]) },
    { material: 'claw', mesh: merge([
      ...strokes, sculpt(mirror([
        ...[-1, 0, 1].map((i) => cone('footL', [0.173 + i * 0.054, 0.045, 0.192 - Math.abs(i) * 0.022], [0.173 + i * 0.057, 0.024, 0.218 - Math.abs(i) * 0.024], 0.0105, 0.002, white, 0.004)),
        ...[-1.5, -0.5, 0.5, 1.5].map((i) => cone('handL', [0.946, y - 0.034, i * 0.035], [0.952, y - 0.072, i * 0.036], 0.009, 0.002, white, 0.004)),
      ]), { cell: 0.0052 / q, ...rig }),
      sculpt(mirror([cone('head', [0.017, 1.59, 0.198], [0.018, 1.571, 0.2], 0.0058, 0.0016, white, 0.003)]), { cell: 0.0034 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(eyes, { cell: q > 0.8 ? 0.0044 : q > 0.5 ? 0.0056 : 0.0072, ...rig }) },
  ];
}
/** Sisik tanduk dari `at` searah `flow`: pangkalnya terbenam, ujungnya terangkat dan membulat, punggungnya cembung. `tone(u, c)` = warna dari pangkal (c 0) ke ujung (c 1). */
function scute(m: MeshData, bones: [string, string, number], at: V3, n0: V3, flow: V3, L: number, W: number, lift: number, tone: (u: number, c: number) => V3, seg: number, wide: number) {
  const n = norm(n0), d = norm(sub(flow, mul(n, dot(flow, n)))), s = cross(n, d), J = [BONES.indexOf(bones[0]), BONES.indexOf(bones[1])], w1 = Math.round(bones[2] * 255);
  for (const f of [1, -1]) {
    if (f < 0) { seg = 2; wide = 1; } // sisi bawah hampir tak terlihat, jadi cukup kasar
    const base = m.pos.length / 3, row = wide * 2 + 1;
    for (let k = 0; k <= seg; k++) for (let e = -wide; e <= wide; e++) {
      const c = Math.sin((k / seg) * Math.PI * 0.5), u = e / wide, half = W * (c < 0.45 ? 0.82 + 0.4 * c : Math.sqrt(Math.max(0, 1 - ((c - 0.45) / 0.55) ** 2))), x = u * half;
      const h = -0.006 + lift * c + W * 0.34 * (1 - u * u) * Math.sin(Math.min(1, c * 1.25) * Math.PI * 0.62) - (f < 0 ? 0.007 : 0), q = norm(add(add(mul(n, f), mul(s, u * 0.75 * f)), mul(d, (c - 0.45) * 0.55 * f)));
      m.pos.push(...add(at, add(add(mul(d, c * L), mul(s, x)), mul(n, h)))); m.nor.push(...q); m.col.push(...(f > 0 ? tone(u, c) : mul(tone(u, c), 0.4)));
      m.joints!.push(J[0], w1 ? J[1] : 0, 0, 0); m.weights!.push(255 - w1, w1, 0, 0);
    }
    for (let k = 0; k < seg; k++) for (let e = 0; e < row - 1; e++) { const A = base + k * row + e, B = A + 1, C = B + row, D = A + row; if (f > 0) m.idx.push(A, B, C, A, C, D); else m.idx.push(A, C, B, A, D, C); }
  }
}
/** Titik dan arah permukaan sebuah bentuk, dicari dari luar menuju poros `o` searah kebalikan `dir`. */
const surface = (f: (p: V3) => number, o: V3, dir: V3): [V3, V3] => {
  let r = 0.42; const at = (t: number) => add(o, mul(dir, t)); for (let i = 0; i < 90 && r > 0.02 && f(at(r)) > 0.002; i++) r -= Math.max(0.002, f(at(r)) * 0.8);
  const p = at(r), e = 0.012; return [p, norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])])];
};
/** Mata bulat: iris berwarna, pupil bulat, dan titik cahaya. */
const roundEye = (C: V3, r: number, gaze: V3, iris: V3, rim: V3, wide = 0.8, pupil = 0.42): Prim[] => mirror([blob('head', C, [r, r, r], (p) => {
  const d = norm(sub(p, C)), side = d[0] * gaze[2] - d[2] * gaze[0], up = d[1] - gaze[1], rr = Math.hypot(side, up);
  if (dot(d, gaze) < 0) return rim;
  if (Math.hypot(side + 0.24, up - 0.28) < 0.15) return [1, 1, 1];
  return rr < pupil ? [0.004, 0.004, 0.005] : rr < wide ? mix(iris, mul(iris, 0.35), smooth(pupil, wide, rr)) : rim;
}, 0.004)]);

// ───────────────────────────── Sisik ─────────────────────────────
export function sisik(q = 1): Part[] {
  q *= q > 0.8 ? 0.94 : 0.87;
  const hide = hex('#c79f86'), blush = hex('#e2bda2'), umber = hex('#744a22'), bronze = hex('#c98d48'), amber = hex('#efc173'), wax = hex('#fbe6b4'), horn = hex('#e9d6b0');
  const indigo = hex('#26357a'), night = hex('#141b42'), cream = hex('#f3ead7'), brass = hex('#d9b545'), wine = hex('#8c1f34');
  const K = RESTS.sisik, y = 1.42, TIP: V3 = [0, 0.4, -1.05];
  const skin = (p: V3) => mix(hide, blush, clamp(0.3 + noise([p[0] * 14, p[1] * 14, p[2] * 14]) * 0.5 + p[2] * 1.5));
  const under = (p: V3) => mix(mul(blush, 0.8), blush, smooth(0.05, 0.4, Math.abs(Math.sin(p[1] * 62))));
  // Kulit di bawah sisik dibuat gelap supaya celah antar sisik terbaca sebagai bayangan.
  const deep = (p: V3) => mix(umber, mul(bronze, 0.5), clamp(0.4 + noise([p[0] * 9, p[1] * 9, p[2] * 9]) * 0.5));
  const back: Paint = (p) => mix(skin(p), deep(p), smooth(0.02, -0.02, p[2]));
  const arm: Paint = (p) => mix(skin(p), deep(p), smooth(y - 0.03, y + 0.01, p[1]) * smooth(0.72, 0.68, Math.abs(p[0])));
  const paw: Paint = (p) => mix(hide, umber, 0.25 + 0.15 * noise([p[0] * 20, p[1] * 20, p[2] * 20]));
  const T: V3[] = [K.tail1, K.tail2, K.tail3, K.tail4, TIP], TR = [0.125, 0.122, 0.102, 0.074, 0.03];
  const B: Prim[] = [
    blob('hips', [0, 0.88, 0], [0.17, 0.13, 0.145], back, 0.06), blob('spine', [0, 1.06, -0.005], [0.17, 0.19, 0.145], back, 0.07), blob('spine', [0, 1.06, 0.06], [0.125, 0.18, 0.105], under, 0.03),
    blob('chest', [0, 1.3, -0.015], [0.2, 0.175, 0.15], back, 0.07), blob('chest', [0, 1.31, 0.06], [0.13, 0.15, 0.1], under, 0.03), blob('chest', [0, 1.4, -0.075], [0.165, 0.115, 0.1], back, 0.07),
    cone('neck', [0, 1.45, -0.01], [0, 1.66, 0.07], 0.108, 0.09, back, 0.06),
    ...mirror([
      blob('chest', [0.08, 1.37, 0.075], [0.09, 0.07, 0.056], under, 0.026, [0, 18, -8]), cone('chest', [0.045, 1.52, -0.02], [0.19, 1.45, -0.01], 0.072, 0.064, back, 0.05),
      blob('upperArmL', [0.255, y + 0.006, 0], [0.104, 0.096, 0.096], arm, 0.045), cone('upperArmL', [0.25, y, 0], [0.505, y, 0], 0.074, 0.06, arm, 0.04), blob('upperArmL', [0.38, y - 0.01, 0.01], [0.1, 0.062, 0.062], arm, 0.03),
      cone('lowerArmL', [0.515, y, 0], [0.775, y, 0], 0.064, 0.054, arm, 0.035), blob('lowerArmL', [0.61, y + 0.002, 0], [0.105, 0.069, 0.071], arm, 0.03),
      blob('handL', [0.852, y, 0.002], [0.07, 0.053, 0.072], paw, 0.03), ...[-1, 0, 1].map((i) => blob('handL', [0.905, y - 0.013, i * 0.04], [0.044, 0.038, 0.0225], paw, 0.012)), cone('handL', [0.832, y - 0.022, 0.062], [0.885, y - 0.05, 0.058], 0.023, 0.019, paw, 0.014),
      cone('thighL', [0.123, 0.83, 0], [0.145, 0.49, 0.012], 0.12, 0.08, skin, 0.05), blob('thighL', [0.138, 0.7, 0.03], [0.098, 0.14, 0.098], skin, 0.04),
      blob('shinL', [0.145, 0.475, 0.032], [0.066, 0.06, 0.056], skin, 0.035), cone('shinL', [0.145, 0.465, 0.01], [0.155, 0.13, -0.012], 0.07, 0.056, skin, 0.04), blob('shinL', [0.151, 0.37, -0.03], [0.066, 0.1, 0.064], skin, 0.035),
      cone('footL', [0.155, 0.068, -0.055], [0.157, 0.052, 0.09], 0.054, 0.057, paw, 0.035), ...[-1, 0, 1].map((i) => blob('footL', [0.158 + i * 0.041, 0.036, 0.142 - Math.abs(i) * 0.014], [0.026, 0.031, 0.046], paw, 0.012)),
    ]),
    // Ekor lebar: dua kerucut berdampingan supaya penampangnya pipih.
    ...T.slice(0, 4).flatMap((a, i) => [-1, 1].map((s) => cone(`tail${i + 1}`, i ? add(a, [s * TR[i] * 0.4, 0, 0]) : [s * 0.03, 0.9, -0.03], add(T[i + 1], [s * TR[i + 1] * 0.4, 0, 0]), TR[i] * 0.9, TR[i + 1] * 0.9, deep, 0.04))),
  ];
  const face: Paint = (p) => mix(mix(hide, blush, smooth(1.77, 1.7, p[1])), umber, smooth(0.034, 0.018, Math.hypot((Math.abs(p[0]) - 0.066) * 0.9, p[1] - 1.762)) * 0.55 * smooth(0.08, 0.12, p[2]));
  const H1: Prim[] = [
    blob('head', [0, 1.742, 0.075], [0.108, 0.1, 0.122], face, 0.04), cone('head', [0, 1.62, 0.07], [0, 1.7, 0.075], 0.092, 0.092, face, 0.05),
    // Moncong lancip yang sedikit melengkung turun.
    cone('head', [0, 1.737, 0.155], [0, 1.71, 0.262], 0.07, 0.045, face, 0.035), cone('head', [0, 1.71, 0.262], [0, 1.677, 0.35], 0.045, 0.027, face, 0.02), blob('head', [0, 1.68, 0.37], [0.022, 0.018, 0.014], hex('#5a3226'), 0.008),
    ...mirror([blob('head', [0.086, 1.71, 0.115], [0.036, 0.05, 0.06], face, 0.03), blob('head', [0.106, 1.745, 0.035], [0.02, 0.028, 0.016], hide, 0.012, [0, 24, 0])]),
  ];
  const J1: Prim[] = [cone('jaw', [0, 1.683, 0.12], [0, 1.668, 0.288], 0.038, 0.0135, () => blush, 0.014)];
  const H = union(H1), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));

  // Sisik: berbaris selang-seling, tiap baris menutup pangkal baris berikutnya.
  const S: MeshData = { pos: [], nor: [], col: [], idx: [], joints: [], weights: [] }, seg = q > 0.8 ? 6 : q > 0.5 ? 4 : 2, wide = q > 0.5 ? 2 : 1;
  let no = 0;
  const lay = (bones: [string, string, number], [at, n]: [V3, V3], flow: V3, L: number, W: number, lift = 0.02) => {
    const k = noise([no * 1.3, no * 0.7, 2]) * 0.5 + 0.5, base = mix(bronze, umber, k * 0.5); no++;
    scute(S, bones, at, n, flow, L, W, lift, (u, c) => {
      const ring = smooth(0.35, 0.95, Math.sin(c * 24 + u * u * 5)) * 0.22, tip = smooth(0.5, 0.97, c + Math.abs(u) * 0.16);
      return mul(mix(mix(base, umber, ring), mix(amber, wax, k * 0.6), tip * 0.85 + (1 - Math.abs(u)) * 0.12), 0.46 + 0.54 * smooth(0.02, 0.42, c));
    }, seg, wide);
  };
  const D = Math.PI / 180, fan = (n: number, half: number) => Array.from({ length: n }, (_, i) => (n > 1 ? ((i / (n - 1)) * 2 - 1) * half : 0) * D);
  // Tiap bagian dicari pada bentuknya sendiri: sisik ekor tidak boleh hinggap di betis.
  const only = (f: (b: string) => boolean) => union(B.filter((p) => f(p.bone))), trunk = only((b) => ['hips', 'spine', 'chest', 'neck'].includes(b)), arms = only((b) => /Arm|hand/.test(b)), rear = only((b) => b.startsWith('tail')), skull = (p: V3) => Math.min(H(p), trunk(p));
  // Mahkota: baris melingkar dari dahi, lewat ubun-ubun, sampai tengkuk.
  for (const [t, n, half, L] of [[50, 3, 30, 0.085], [68, 4, 46, 0.09], [87, 5, 58, 0.096], [106, 6, 70, 0.1], [126, 7, 78, 0.104], [147, 7, 80, 0.106], [168, 7, 78, 0.106]] as const) for (const a of fan(n, half)) {
    const m: V3 = [0, Math.sin(t * D), Math.cos(t * D)]; lay(['head', 'head', 0], surface(skull, [0, 1.738, 0.078], [Math.sin(a), Math.cos(a) * m[1], Math.cos(a) * m[2]]), [0, Math.cos(t * D), -Math.sin(t * D)], L, 0.04, 0.012);
  }
  for (const [i, h] of [1.66, 1.6, 1.54].entries()) for (const a of fan(8 + (i % 2), 112)) lay(['neck', 'neck', 0], surface(trunk, [0, h, 0.07 - i * 0.022], [Math.sin(a), 0.2, -Math.cos(a)]), [0, -1, -0.1], 0.115, 0.05, 0.018);
  for (const [i, h] of [1.475, 1.4, 1.325, 1.25, 1.175, 1.1, 1.025].entries()) for (const a of fan(8 + (i % 2), i < 3 ? 104 : 92)) lay([h > 1.21 ? 'chest' : 'spine', 'chest', 0], surface(trunk, [0, h, -0.01], [Math.sin(a), 0, -Math.cos(a)]), [0, -1, 0], 0.135, 0.062, 0.022);
  for (const s of [1, -1]) for (let i = -1; i < 7; i++) { const x = 0.235 + i * 0.064; for (const a of fan(i < 0 ? 4 : 5 - (i % 2), i < 0 ? 78 : 104 - (i % 2) * 16)) lay([`${x < 0.5 ? 'upper' : 'lower'}Arm${s > 0 ? 'L' : 'R'}`, 'chest', 0], surface(arms, [s * x, y, 0], [0, Math.cos(a + 0.2), -Math.sin(a + 0.2)]), [s, 0, 0], 0.106 - i * 0.002, 0.046 - i * 0.0012, 0.017); }
  const long = T.slice(1).map((p, i) => len(sub(p, T[i]))), whole = long.reduce((a, b) => a + b), rows = 15;
  for (let i = 0; i < rows; i++) {
    let d = (0.02 + (i / rows) * 0.93) * whole, k = 0; while (d > long[k] && k < 3) d -= long[k++];
    const t = d / long[k], o = mix(T[k], T[k + 1], t), way = norm(sub(T[k + 1], T[k])), r = TR[k] + (TR[k + 1] - TR[k]) * t, up = norm(cross(way, [-1, 0, 0])), n = i > rows - 3 ? 5 : 9;
    for (let j = 0; j < n; j++) { const a = ((j + (i % 2) / 2) / n) * Math.PI * 2; lay([`tail${k + 1}`, `tail${Math.min(4, k + 2)}`, k < 3 ? t * 0.8 : 0], surface(rear, o, add(mul([1, 0, 0], Math.sin(a)), mul(up, Math.cos(a)))), way, 0.07 + r * 0.58, 0.018 + r * 0.42, 0.018); }
  }

  // Hakama lebar berlipit, kain dada bersilang yang hanya menutup bagian depan, dan sabuk tenun.
  const angle = (p: V3) => Math.atan2(p[2], Math.abs(p[0]) - 0.13);
  const pleat = (p: V3) => Math.abs(Math.sin(angle(p) * 5));
  const hem = (p: V3) => 0.185 + 0.01 * pleat(p);
  const skirt: Paint = (p) => (p[1] < hem(p) + 0.02 ? brass : p[1] < hem(p) + 0.05 ? night : p[1] < hem(p) + 0.068 ? brass : mix(night, indigo, smooth(0.08, 0.5, pleat(p))));
  const lapel = (p: V3) => (p[1] - 1.17) * 0.5 - (p[0] > 0 ? p[0] * 0.8 : -p[0] * 0.8); // kerah bersilang
  const cross2 = (p: V3) => Math.min(Math.abs(p[0] * 0.86 + (p[1] - 1.1) * 0.5 - 0.02), p[1] > 1.12 ? Math.abs(-p[0] * 0.86 + (p[1] - 1.1) * 0.5 - 0.02) : 1);
  const vest: Paint = (p) => (lapel(p) > -0.034 || cross2(p) < 0.013 || p[2] < 0.022 ? indigo : mix(cream, hex('#d5c6a6'), smooth(0.3, 0.95, Math.sin(p[1] * 46 + p[0] * 30)) * 0.45));
  const obi: Paint = (p) => (Math.abs(Math.abs(p[1] - 0.985) - 0.036) < 0.007 ? brass : ikat(Math.atan2(p[0], p[2]) * 3.2, (p[1] - 0.985) * 13 + 0.5, wine, brass, cream));
  const knot = front(Bu, 0, 0.985, 0.03);
  const parts: Part[] = [
    { material: 'fur', mesh: merge([sculpt(B, { cell: 0.0122 / q, ...rig, ao: all, detail: 0.0016 }), sculpt(H1, { cell: 0.0068 / q, ...rig, ao: all, detail: 0.0012 }), sculpt(J1, { cell: 0.0062 / q, ...rig })]) },
    { material: 'leather', mesh: S },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin') || p.c[1] === 1.06, (p) => 0.016 + 0.05 * smooth(0.86, 0.5, p[1]) + 0.036 * smooth(0.45, 0.2, p[1]) + 0.012 * pleat(p) * smooth(0.95, 0.75, p[1]), (p) => Math.max(p[1] - 1.0, hem(p) - p[1], p[1] < 0.7 ? 0.01 - Math.abs(p[0]) : -1), skirt, 0.0128 / q),
      cloth(B, (p) => ['spine', 'chest'].includes(p.bone), () => 0.015, (p) => Math.max(p[1] - 1.5, 0.96 - p[1], Math.abs(p[0]) - 0.19, 0.0 - p[2], lapel(p)), vest, 0.0112 / q),
      cloth(B, (p) => ['hips', 'spine'].includes(p.bone), () => 0.033, band(1, 0.942, 1.028), obi, 0.0108 / q),
      sculpt([blob('hips', knot, [0.046, 0.034, 0.024], wine, 0.012), ribbon('hips', add(knot, [0.012, -0.02, 0.004]), add(knot, [0.075, -0.27, 0.022]), 0.021, 0.03, 0.005, (p) => (p[1] < 0.745 ? brass : wine)), ribbon('hips', add(knot, [-0.012, -0.02, 0.004]), add(knot, [-0.055, -0.21, 0.026]), 0.021, 0.03, 0.005, (p) => (p[1] < 0.805 ? brass : wine))], { cell: 0.0082 / q, ...rig }),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), (p) => 0.011 + 0.003 * Math.sin(Math.abs(p[0]) * 190), band(0, 0.712, 0.795), (p) => (Math.abs(Math.abs(p[0]) - 0.753) < 0.012 ? brass : indigo), 0.0092 / q),
    ]) },
    { material: 'claw', mesh: sculpt(mirror([
      ...[-1, 0, 1].flatMap((i) => [cone('handL', [0.925, y - 0.012, i * 0.041], [0.985, y - 0.042, i * 0.044], 0.018, 0.013, horn, 0.006), cone('handL', [0.985, y - 0.042, i * 0.044], [1.012, y - 0.094, i * 0.045], 0.013, 0.003, horn, 0.006)]),
      ...[-1, 0, 1].map((i) => cone('footL', [0.158 + i * 0.042, 0.036, 0.175 - Math.abs(i) * 0.014], [0.158 + i * 0.047, 0.01, 0.232 - Math.abs(i) * 0.014], 0.0155, 0.0025, horn, 0.004)),
    ]), { cell: 0.0054 / q, ...rig }) },
    { material: 'eye', mesh: sculpt(roundEye([0.071, 1.764, 0.148], 0.0235, norm([0.62, 0.06, 0.78]), hex('#d88a2a'), hex('#1d120c')), { cell: q > 0.8 ? 0.0036 : 0.005, ...rig }) },
  ];
  // Kepala sedikit dibesarkan supaya moncongnya terbaca dari jauh.
  for (const { mesh } of parts) for (let i = 0; i < mesh.pos.length; i += 3) {
    const k = 1 + 0.12 * smooth(1.58, 1.7, mesh.pos[i + 1]);
    mesh.pos[i] *= k; mesh.pos[i + 1] = 1.64 + (mesh.pos[i + 1] - 1.64) * k; mesh.pos[i + 2] = 0.06 + (mesh.pos[i + 2] - 0.06) * k;
  }
  return parts;
}

// ───────────────────────────── Cili ─────────────────────────────
export function cili(q = 1): Part[] {
  q *= q > 0.8 ? 1 : 0.96;
  const russet = hex('#c0702f'), bark = hex('#6f3d1b'), sand = hex('#e8b67c'), milk = hex('#fff6e6'), hoof = hex('#2b1f1c'), blush = hex('#e7a39a');
  const linen = hex('#f8f3e8'), shade = hex('#d5cfe0'), pink = hex('#e8408f'), plum = hex('#7c1d5c'), sun = hex('#ffcf3a'), leafy = hex('#2f9d72');
  const R = RESTS.cili, coat = (p: V3) => mix(russet, bark, clamp(0.3 - p[2] * 3 + noise([p[0] * 16, p[1] * 10, p[2] * 16]) * 0.35));
  // Tenggorokan bergaris putih, ciri kancil: satu garis tengah dan dua garis serong.
  const throat = (p: V3) => { const x = Math.abs(p[0]), v = p[1] - 1.62; return smooth(0.0, 0.05, p[2]) * smooth(1.36, 1.42, p[1]) * Math.max(smooth(0.016, 0.008, x), smooth(0.016, 0.007, Math.abs(x - 0.018 + v * 0.62))); };
  const torso: Paint = (p) => mix(coat(p), milk, throat(p));
  const arm: Paint = (p) => mix(mix(coat([0, 0, 0]), bark, smooth(0.4, 0.8, Math.abs(p[0])) * 0.45), sand, smooth(1.49, 1.455, p[1]) * 0.8);
  const leg: Paint = (p) => mix(mix(coat(p), sand, smooth(0.02, -0.05, p[2]) * 0.3), bark, smooth(0.4, 0.14, p[1]) * 0.7);
  const B: Prim[] = [
    ...body({ body: torso, limb: arm, leg, belly: (p) => mix(milk, sand, 0.25 + 0.2 * noise([p[0] * 12, p[1] * 12, 2])), paw: (p) => mix(bark, russet, 0.35), tail: coat }, { chest: 0.9, arm: 0.84, leg: 0.86, waist: 0.8, tailR: 1 }).filter((p) => !p.bone.startsWith('tail') && !p.bone.startsWith('foot')).map((p) => ({ ...p, paint: p.paint === undefined ? russet : p.paint })),
    // Ekor pendek: cokelat di atas, putih di bawah, selalu berkibar.
    ...[mul(R.tail1, 1 / 0.88), mul(R.tail2, 1 / 0.88), mul(R.tail3, 1 / 0.88), mul(R.tail4, 1 / 0.88), [0, 0.95, -0.32] as V3].flatMap((a, i, l) => (l[i + 1] ? [cone(`tail${i + 1}`, a, l[i + 1], [0.03, 0.036, 0.034, 0.026][i], [0.036, 0.034, 0.026, 0.008][i], (p: V3) => mix(milk, coat(p), smooth(-0.012, 0.008, p[1] - (1.13 + p[2] * 0.46))), 0.02)] : [])),
    ...mirror([cone('footL', [0.14, 0.13, -0.022], [0.141, 0.08, 0.03], 0.042, 0.044, leg, 0.03)]),
  ];
  const face: Paint = (p) => {
    const y = p[1] - 1.8, x = Math.abs(p[0]), blaze = smooth(0.05, 0.02, x) * smooth(0.02, 0.05, y) * 0.75, brow = smooth(0.021, 0.011, Math.hypot((x - 0.052) * 0.6, y - 0.084)) * smooth(0.05, 0.08, p[2]), under = Math.max(smooth(-0.022, -0.05, y), smooth(0.05, 0.03, Math.hypot(x - 0.085, y + 0.045)) * 0.6);
    return mix(mix(mix(coat(p), bark, blaze), milk, Math.max(under, brow)), blush, smooth(0.03, 0.012, Math.hypot(x - 0.082, y + 0.022)) * smooth(0.06, 0.1, p[2]) * 0.55);
  };
  const muzzle: Paint = (p) => mix(milk, mix(russet, bark, 0.45), smooth(1.768, 1.792, p[1]));
  const ear: Paint = (p) => { const u = Math.abs(p[0]) - 0.15, v = p[1] - 1.952, d = Math.hypot(u * 0.81 - v * 0.59, (u * 0.59 + v * 0.81) * 0.42); return p[2] > -0.024 && d < 0.031 ? mix(blush, milk, smooth(0.012, 0.031, d) * 0.6) : mix(russet, bark, smooth(1.95, 2.03, p[1])); };
  const headPrims: Prim[] = [
    blob('head', [0, 1.815, 0.0], [0.114, 0.112, 0.122], face, 0.03), cone('head', [0, 1.69, 0.005], [0, 1.77, 0.005], 0.07, 0.08, (p) => torso2(p), 0.04),
    cone('head', [0, 1.79, 0.085], [0, 1.765, 0.19], 0.062, 0.039, muzzle, 0.03), blob('head', [0, 1.776, 0.224], [0.026, 0.019, 0.017], hex('#2a1716'), 0.008), cone('jaw', [0, 1.724, 0.075], [0, 1.73, 0.18], 0.036, 0.022, milk, 0.014),
    ...mirror([blob('head', [0.083, 1.785, 0.07], [0.042, 0.046, 0.05], face, 0.03), blob('head', [0.15, 1.952, -0.03], [0.05, 0.108, 0.02], ear, 0.016, [6, 16, -36])]),
  ];
  function torso2(p: V3) { return mix(coat(p), milk, throat(p)); }
  const H = union(headPrims), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));
  // Celana putih melebar di bawah, tali pinggang dua warna, dan rompi tenun yang terbuka di depan.
  const round = (p: V3) => Math.atan2(p[2], Math.abs(p[0]) - 0.135), hem = (p: V3) => 0.118 + 0.007 * Math.sin(round(p) * 3);
  const flare = (p: V3) => 0.013 + 0.014 * smooth(0.95, 0.7, p[1]) + 0.052 * smooth(0.5, 0.16, p[1]) + 0.004 * Math.sin(round(p) * 6 + p[1] * 9);
  const pants: Paint = (p) => (p[1] < hem(p) + 0.014 ? pink : p[1] < hem(p) + 0.072 ? ikat(round(p) * 2.2, (p[1] - hem(p) - 0.014) * 17.2, pink, linen, sun) : p[1] < hem(p) + 0.084 ? plum : Math.abs(p[2]) < 0.016 && Math.abs(p[0]) > 0.14 ? pink : mix(linen, shade, smooth(0.2, 0.95, Math.sin(round(p) * 6 + p[1] * 9)) * 0.7));
  const cord: Paint = (p) => (Math.sin(Math.atan2(p[0], p[2]) * 22 + p[1] * 210) > 0 ? sun : leafy);
  const open = (p: V3) => (p[2] > 0 ? 0.045 + Math.max(0, p[1] - 1.33) * 0.32 - Math.abs(p[0]) : -1);
  const vest: Paint = (p) => (open(p) > -0.018 || p[1] < 1.182 || Math.hypot(Math.abs(p[0]) - 0.25, p[1] - 1.5) < 0.0 ? sun : ikat(Math.atan2(p[0], p[2]) * 2.4, p[1] * 9.2, plum, pink, sun));
  const at = front(Bu, 0.03, 1.028, 0.024);
  const strand = (dx: number, L: number): Prim[] => [cone('hips', at, add(at, [dx * 0.6, -L * 0.5, 0.018]), 0.0115, 0.0115, cord, 0.006), cone('hips', add(at, [dx * 0.6, -L * 0.5, 0.018]), add(at, [dx, -L, 0.012]), 0.0115, 0.0115, cord, 0.006), cone('hips', add(at, [dx, -L, 0.012]), add(at, [dx * 1.1, -L - 0.05, 0.012]), 0.0125, 0.021, sun, 0.006)];
  const parts: Part[] = [
    { material: 'fur', mesh: merge([sculpt(B, { cell: 0.0106 / q, ...rig, ao: all, detail: 0.002 }), sculpt(headPrims, { cell: 0.0062 / q, ...rig, ao: all, detail: 0.001 })]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => p.bone === 'hips' || p.bone.startsWith('thigh') || p.bone.startsWith('shin') || p.bone.startsWith('foot'), flare, (p) => Math.max(p[1] - 1.06, hem(p) - p[1], p[1] < 0.8 ? 0.012 - Math.abs(p[0]) : -1), pants, 0.0112 / q),
      cloth(B, (p) => ['spine', 'chest'].includes(p.bone), () => 0.0145, (p) => Math.max(p[1] - 1.565, 1.165 - p[1], Math.abs(p[0]) - 0.195, open(p)), vest, 0.0104 / q),
      cloth(B, (p) => ['hips', 'spine'].includes(p.bone), (p) => 0.018 + 0.0065 * Math.sqrt(Math.max(0, 1 - ((p[1] - 1.035) / 0.022) ** 2)) + 0.002 * Math.sin(Math.atan2(p[0], p[2]) * 44 + p[1] * 210), band(1, 1.013, 1.057), cord, 0.0088 / q),
      sculpt([blob('hips', at, [0.028, 0.024, 0.02], cord, 0.01), ...strand(0.045, 0.27), ...strand(0.1, 0.21)], { cell: 0.0076 / q, ...rig }),
      cloth(B, (p) => p.bone.startsWith('lowerArm') || p.bone.startsWith('hand'), () => 0.011, band(0, 0.695, 0.775), (p) => ikat(Math.atan2(p[2], p[1] - 1.5) * 1.6, (Math.abs(p[0]) - 0.695) * 12.5, plum, pink, sun), 0.0084 / q),
      cloth(B, (p) => p.bone.startsWith('upperArm'), () => 0.011, band(0, 0.385, 0.41), pink, 0.0084 / q),
    ]) },
    { material: 'claw', mesh: merge([
      // Kuku belah di kaki, ujung jari berkuku tumpul, dan taring kecil khas kancil.
      sculpt(mirror([...[-1, 1].flatMap((i) => [cone('footL', [0.141 + i * 0.025, 0.066, 0.012], [0.141 + i * 0.028, 0.03, 0.088], 0.034, 0.028, hoof, 0.006), cone('footL', [0.141 + i * 0.028, 0.03, 0.088], [0.141 + i * 0.02, 0.018, 0.128], 0.027, 0.013, hoof, 0.006)]), ...[-1.5, -0.5, 0.5, 1.5].map((i) => blob('handL', [0.9, 1.476, i * 0.0285], [0.017, 0.029, 0.0165], hoof, 0.006))]), { cell: 0.0064 / q, ...rig }),
      sculpt(mirror([cone('head', [0.031, 1.752, 0.165], [0.036, 1.704, 0.172], 0.0072, 0.002, milk, 0.003)]), { cell: 0.0034 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(roundEye([0.072, 1.828, 0.082], 0.0335, norm([0.5, 0.02, 0.86]), hex('#8a4a1c'), hex('#1a0f0b'), 0.86, 0.5), { cell: q > 0.8 ? 0.004 : 0.0056, ...rig }) },
  ];
  for (const { mesh } of parts) for (let i = 0; i < mesh.pos.length; i += 3) {
    const k = 1 + 0.16 * smooth(1.67, 1.77, mesh.pos[i + 1]);
    mesh.pos[i] *= 0.88 * k; mesh.pos[i + 1] = (1.71 + (mesh.pos[i + 1] - 1.71) * k) * 0.88; mesh.pos[i + 2] = (0.02 + (mesh.pos[i + 2] - 0.02) * k) * 0.88;
  }
  return parts;
}

// ───────────────────────────── Kasu ─────────────────────────────
export function kasu(q = 1): Part[] {
  const jet = hex('#1b1a22'), gloss = hex('#3d3d55'), cobalt = hex('#1668d8'), sky = hex('#46b8f2'), scarlet = hex('#e02a22'), ember = hex('#ff7a3a'), casque = hex('#8d8167'), bone = hex('#d8ccab'), beakC = hex('#23211f');
  const shank = hex('#8f9a78'), slate = hex('#5b634f'), horn = hex('#171412'), white = hex('#f7f4ec'), grey = hex('#c9cad6'), black = hex('#17161c'), red = hex('#c9202a');
  const y = 1.545;
  const down = (p: V3) => mix(jet, gloss, clamp(0.25 + noise([p[0] * 30, p[1] * 9, p[2] * 30]) * 0.7));
  const scaly = (p: V3) => mix(slate, shank, smooth(0.1, 0.55, plate2(p[1] * 30, Math.atan2(p[2], Math.abs(p[0]) - 0.13) * 1.3 + Math.floor(p[1] * 30) * 0.5)));
  const leg: Paint = (p) => (p[1] < 0.66 ? scaly(p) : down(p));
  const toe: Paint = (p) => mix(slate, shank, smooth(0.2, 0.7, Math.abs(Math.sin((Math.abs(p[0]) + p[2]) * 90))));
  const hand: Paint = (p) => mix(slate, shank, 0.4 + 0.3 * noise([p[0] * 30, p[1] * 30, p[2] * 30]));
  const neckP: Paint = (p) => {
    const nape = smooth(0.0, -0.035, p[2] - (p[1] - 1.6) * 0.25), fold = 0.7 + 0.3 * smooth(-0.4, 0.5, Math.sin(p[1] * 130 + p[0] * 30));
    return mix(mix(down(p), mul(mix(cobalt, sky, smooth(1.72, 1.86, p[1])), fold), smooth(1.6, 1.655, p[1] + p[2] * 0.4)), mul(mix(scarlet, ember, 0.3), fold), nape * smooth(1.62, 1.68, p[1]) * smooth(1.86, 1.8, p[1]));
  };
  const B: Prim[] = [
    blob('hips', [0, 1.1, -0.015], [0.158, 0.125, 0.15], down, 0.06), blob('spine', [0, 1.25, -0.005], [0.143, 0.15, 0.12], down, 0.07), blob('chest', [0, 1.45, -0.01], [0.172, 0.155, 0.135], down, 0.07), blob('chest', [0, 1.42, 0.05], [0.12, 0.14, 0.095], down, 0.04),
    cone('chest', [0, 1.52, -0.005], [0, 1.62, 0.012], 0.1, 0.072, down, 0.05), cone('neck', [0, 1.6, 0.01], [0, 1.74, 0.028], 0.066, 0.05, neckP, 0.03), cone('neck', [0, 1.74, 0.028], [0, 1.88, 0.068], 0.05, 0.05, neckP, 0.03),
    ...mirror([
      cone('chest', [0.045, 1.6, -0.02], [0.165, 1.555, -0.01], 0.062, 0.055, down, 0.05),
      blob('upperArmL', [0.215, y + 0.004, 0], [0.086, 0.08, 0.08], down, 0.045), cone('upperArmL', [0.21, y, 0], [0.455, y, 0], 0.058, 0.044, down, 0.04), blob('upperArmL', [0.33, y + 0.012, 0.008], [0.09, 0.044, 0.048], down, 0.03),
      cone('lowerArmL', [0.465, y, 0], [0.705, y, 0], 0.047, 0.036, (p) => mix(down(p), hand2(p), smooth(0.6, 0.66, Math.abs(p[0]))), 0.035), blob('lowerArmL', [0.545, y, 0], [0.09, 0.049, 0.052], down, 0.03),
      blob('handL', [0.78, y, 0.002], [0.062, 0.046, 0.058], hand, 0.03), ...[-1, 0, 1].map((i) => blob('handL', [0.83, y - 0.012, i * 0.034], [0.04, 0.034, 0.019], hand, 0.012)), cone('handL', [0.765, y - 0.02, 0.05], [0.815, y - 0.046, 0.046], 0.02, 0.016, hand, 0.014),
      // Paha tebal berbulu, lalu tungkai bersisik yang panjang.
      cone('thighL', [0.11, 1.03, 0], [0.126, 0.62, 0.012], 0.115, 0.062, leg, 0.05), blob('thighL', [0.122, 0.9, 0.02], [0.098, 0.17, 0.1], leg, 0.04),
      blob('shinL', [0.128, 0.59, 0.022], [0.05, 0.052, 0.046], leg, 0.03), cone('shinL', [0.128, 0.58, 0.01], [0.137, 0.13, -0.012], 0.05, 0.036, leg, 0.035), blob('shinL', [0.133, 0.47, -0.022], [0.045, 0.1, 0.044], leg, 0.03),
      cone('footL', [0.138, 0.1, -0.02], [0.139, 0.05, 0.05], 0.044, 0.042, toe, 0.03), cone('footL', [0.138, 0.06, -0.03], [0.138, 0.034, -0.085], 0.032, 0.024, toe, 0.02),
      ...[-1, 0, 1].map((i) => cone('footL', [0.139 + i * 0.022, 0.046, 0.05], [0.139 + i * 0.07, 0.032, 0.2 - Math.abs(i) * 0.03], 0.033, 0.023, toe, 0.018)),
    ]),
  ];
  function hand2(p: V3) { return (hand as (p: V3) => V3)(p); }
  const face: Paint = (p) => mix(mix(sky, cobalt, smooth(1.86, 1.93, p[1])), hex('#0d2f66'), smooth(0.034, 0.02, Math.hypot(Math.abs(p[0]) - 0.055, p[1] - 1.913)) * 0.8);
  const headPrims: Prim[] = [
    blob('head', [0, 1.905, 0.085], [0.072, 0.066, 0.092], face, 0.03), cone('head', [0, 1.84, 0.07], [0, 1.885, 0.08], 0.05, 0.056, face, 0.03),
    // Paruh lurus yang kokoh.
    cone('head', [0, 1.91, 0.15], [0, 1.9, 0.222], 0.043, 0.027, beakC, 0.014), cone('head', [0, 1.9, 0.222], [0, 1.872, 0.28], 0.027, 0.0085, beakC, 0.012), cone('jaw', [0, 1.868, 0.14], [0, 1.864, 0.242], 0.027, 0.0095, beakC, 0.01),
    ...mirror([cone('head', [0.024, 1.93, 0.166], [0.066, 1.951, 0.092], 0.0145, 0.009, mul(cobalt, 0.42), 0.012), blob('head', [0.02, 1.915, 0.2], [0.009, 0.006, 0.012], horn, 0.004)]),
  ];
  // Gelambir merah yang menggantung di pangkal leher.
  const wattle: Prim[] = [-1, 1].flatMap((s) => [cone('neck', [s * 0.01, 1.75, 0.066], [s * 0.019, 1.655, 0.1], 0.0075, 0.013, scarlet, 0.012), cone('neck', [s * 0.019, 1.655, 0.1], [s * 0.022, 1.6, 0.112], 0.013, 0.0205, (p: V3) => mix(scarlet, ember, smooth(-0.2, 0.8, Math.sin(p[1] * 190)) * 0.4), 0.012)]);
  // Mahkota tanduk: tegak di dahi, pipih, ujungnya condong ke belakang seperti helm.
  const crown: Prim[] = ([[1.965, 0.085, 0.034, 0.062, 0.074, -8], [2.03, 0.06, 0.0245, 0.088, 0.068, -20], [2.085, 0.022, 0.015, 0.062, 0.05, -34]] as const).map(([h, z, a, b, c, tilt]) => blob('head', [0, h, z], [a, b, c], (p) => mix(mix(casque, bone, smooth(1.98, 2.09, p[1])), hex('#5d5340'), smooth(0.35, 0.8, Math.sin((p[2] * 0.6 + p[1]) * 95 + noise([p[0] * 20, p[1] * 20, p[2] * 20]) * 3)) * 0.5), 0.035, [tilt, 0, 0]));
  const H = union([...headPrims, ...crown]), Bu = union(B), all = (p: V3) => Math.min(H(p), Bu(p));

  // Bulu kasuari seperti rambut kasar: lembar tipis panjang yang menjuntai dari pinggul, paha, dan lengan.
  const hairs: MeshData = { pos: [], nor: [], col: [], idx: [], joints: [], weights: [] }, seg = q > 0.8 ? 7 : q > 0.5 ? 4 : 3, many = q > 0.5 ? 1 : 0.6;
  const wisp = (bone: string, from: V3, way: V3, L: number, w: number, n: V3, next = bone) => plume(hairs, BONES, (c) => [bone, next, next === bone ? 0 : c * 0.9], from, add(from, mul(norm(way), L)), w, n, (p) => mix(jet, gloss, clamp(0.3 + noise([p[0] * 50, p[1] * 6, p[2] * 50]) * 0.9)), seg);
  for (const [row, h, n, L] of [[0, 1.14, 19, 0.24], [1, 1.07, 22, 0.27], [2, 1.0, 20, 0.27]] as const) for (let i = 0; i < n * many; i++) {
    const a = ((i + row * 0.5) / Math.ceil(n * many)) * Math.PI * 2, o: V3 = [Math.sin(a), 0, Math.cos(a)], [at] = surface(Bu, [0, h, -0.01], o), rear = Math.max(0, -o[2]);
    wisp('hips', add(at, [0, 0.03, 0]), [o[0] * 0.42, -1, o[2] * 0.42 - rear * 0.35], L * (1 + rear * 0.45 + noise([i * 2.1, row, 1]) * 0.18), 0.034, add(o, [0, 0.3, 0]));
  }
  for (let i = 0; i < 13 * many; i++) { const x = (i / (13 * many - 1) - 0.5) * 0.2, k = i % 3; wisp(`tail${k + 1}`, [x, 1.1 - k * 0.07, -0.15 - k * 0.035], [x * 2.2, -1, -0.62], 0.36 - k * 0.03, 0.036, [x, 0.5, -1], `tail${k + 2}`); }
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R';
    for (let i = 0; i < 14 * many; i++) { const a = (i / (14 * many)) * Math.PI * 2; wisp(`thigh${S}`, [s * (0.122 + Math.sin(a) * 0.066), 0.83 - (i % 2) * 0.07, 0.015 + Math.cos(a) * 0.066], [Math.sin(a) * s * 0.34, -1, Math.cos(a) * 0.34], 0.2, 0.028, [Math.sin(a) * s, 0.2, Math.cos(a)]); }
    for (let i = 0; i < 13 * many; i++) { const x = 0.24 + (i / (13 * many - 1)) * 0.34; wisp(x < 0.46 ? `upperArm${S}` : `lowerArm${S}`, [s * x, y - 0.03, -0.02], [s * 0.3, -0.55, -0.9], 0.23 - (i % 2) * 0.05, 0.03, [0, 0.7, -0.6]); }
  }
  // Seragam putih berkerah hitam tanpa lengan, sabuk hitam, dan tepi bermotif segitiga.
  const collar = (p: V3) => (p[2] > -0.06 ? (p[1] - 1.42) * 0.62 - Math.abs(p[0]) : (p[1] - 1.59) * 2);
  const teeth = (p: V3) => { const u = Math.atan2(p[0], p[2]) * 5.5, a = Math.abs((u - Math.floor(u)) * 2 - 1), v = (p[1] - 0.945) / 0.05; return v < 0.16 ? red : v < 1 ? (a > v ? red : black) : v < 1.16 ? black : null; };
  const suit: Paint = (p) => (collar(p) > -0.032 ? black : p[1] < 1.02 && teeth(p) ? teeth(p)! : Math.abs(p[0]) > 0.176 ? black : mix(white, grey, smooth(0.3, 0.95, Math.sin(p[1] * 40 + p[0] * 34)) * 0.55));
  const beltP: Paint = (p) => mix(black, hex('#34323f'), smooth(0.4, 0.95, Math.sin(p[1] * 330)) * 0.7);
  const slit = (p: V3) => (p[1] < 1.1 ? 0.03 - Math.abs(Math.abs(Math.atan2(p[0], p[2])) - 1.5) * 0.12 : -1);
  const at = front(Bu, 0, 1.165, 0.036);
  return [
    { material: 'fur', mesh: merge([sculpt(B, { cell: 0.0114 / q, ...rig, ao: all, detail: 0.0034 }), sculpt(headPrims, { cell: 0.0058 / q, ...rig, ao: all, detail: 0.0008 }), sculpt(wattle, { cell: 0.0062 / q, ...rig }), hairs]) },
    { material: 'cloth', mesh: merge([
      cloth(B, (p) => ['hips', 'spine', 'chest'].includes(p.bone), (p) => 0.016 + 0.04 * smooth(1.13, 0.95, p[1]), (p) => Math.max(p[1] - 1.63, 0.945 - p[1], Math.abs(p[0]) - 0.192, collar(p), slit(p)), suit, 0.0108 / q),
      cloth(B, (p) => ['hips', 'spine'].includes(p.bone), () => 0.031, band(1, 1.138, 1.192), beltP, 0.0098 / q),
      sculpt([blob('hips', at, [0.032, 0.026, 0.02], beltP, 0.01), ...([[-1, 0.2], [1, 0.235]] as const).map(([s, L]) => ribbon('hips', add(at, [s * 0.012, -0.01, 0.002]), add(at, [s * 0.075, -L, 0.03]), 0.018, 0.02, 0.0055, (p) => (p[1] < at[1] - L + 0.04 && p[1] > at[1] - L + 0.02 ? red : black)))], { cell: 0.0076 / q, ...rig }),
    ]) },
    { material: 'claw', mesh: merge([
      sculpt(crown, { cell: 0.0072 / q, ...rig }),
      // Cakar belati di jari dalam jauh lebih panjang daripada yang lain.
      sculpt(mirror([
        cone('footL', [0.07, 0.036, 0.178], [0.056, 0.042, 0.262], 0.0215, 0.0145, horn, 0.006), cone('footL', [0.056, 0.042, 0.262], [0.05, 0.014, 0.35], 0.0145, 0.002, horn, 0.006),
        ...[0, 1].map((i) => cone('footL', [0.139 + i * 0.072, 0.034, 0.21 - i * 0.03], [0.139 + i * 0.086, 0.006, 0.262 - i * 0.03], 0.0165, 0.002, horn, 0.004)), cone('footL', [0.138, 0.034, -0.09], [0.138, 0.008, -0.12], 0.014, 0.002, horn, 0.004),
        ...[-1, 0, 1].map((i) => cone('handL', [0.855, y - 0.022, i * 0.034], [0.868, y - 0.072, i * 0.036], 0.0105, 0.002, horn, 0.004)),
      ]), { cell: 0.0054 / q, ...rig }),
    ]) },
    { material: 'eye', mesh: sculpt(roundEye([0.057, 1.915, 0.118], 0.0205, norm([0.72, 0.02, 0.69]), hex('#ff9a1f'), hex('#0c1424'), 0.78, 0.34), { cell: 0.0034, ...rig }) },
  ];
}
export const FIGHTERS: Record<string, (q?: number) => Part[]> = { ragnar, fenrir, brutus, kitsune, nox, aeris, krok, pandu, komo, badra, mao, king, sisik, cili, kasu };
