/**
 * Animasi ditulis sebagai target tangan/kaki + rotasi badan, lalu IK dua tulang dipanggang ke rotasi sendi.
 * Klip serangan memakai satuan penanda: 0 = mulai, 1..2 = window aktif pertama, 3..4 = kedua, dst, angka terakhir = selesai.
 * Client memetakan tick simulasi ke penanda, jadi gambar selalu cocok dengan frame data.
 */
import { add, cross, dot, len, mix, mul, norm, sub, type V3 } from './sculpt.ts';
import { BONES, PARENT, REST as BASE } from './fighters.ts';

type Q = [number, number, number, number];
const D = Math.PI / 180;
/** Proporsi petarung yang sedang dipanggang; diatur bake(). */
let REST = BASE;
const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const axis = (a: V3, d: number): Q => { const s = Math.sin((d * D) / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos((d * D) / 2)]; };
/** [pitch (+ menunduk), yaw (+ ke kiri), roll] derajat */
const euler = (e: V3): Q => qmul(qmul(axis([0, 1, 0], e[1]), axis([1, 0, 0], e[0])), axis([0, 0, 1], e[2]));
const rot = (q: Q, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
function basis(x: V3, y: V3, z: V3): Q {
  const [m00, m10, m20] = x, [m01, m11, m21] = y, [m02, m12, m22] = z, t = m00 + m11 + m22;
  let q: Q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Q;
}
const frame = (d: V3, n: V3): Q => { const n2 = norm(sub(n, mul(d, dot(n, d)))); return basis(d, n2, cross(d, n2)); };

export interface Pose {
  hp: V3; hr: V3; sr: V3; cr: V3; hd: V3; // pinggul posisi/rotasi, tulang belakang, dada, arah kepala (ruang model)
  lh: V3; rh: V3; lf: V3; rf: V3; // target pergelangan
  le: V3; re: V3; lk: V3; rk: V3; // arah siku / lutut
  lfr: V3; rfr: V3; // rotasi telapak kaki
  tl: V3; // ekor [turun, ayun, lengkung]
  jaw: number;
  loc: number; // 1 = target tangan/kaki ikut badan (jatuh, terlempar)
}
type P = Partial<Pose>;
type Ease = 'io' | 'in' | 'out' | 'lin';
type Key = [number, P, Ease?];
export interface Clip { name: string; keys: Key[]; base: Pose; loop?: boolean; rate?: number; sway?: number }

const lerpPose = (a: Pose, b: Pose, t: number): Pose => {
  const o = {} as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Pose)[]) {
    const x = a[k], y = b[k];
    o[k] = typeof x === 'number' ? x + ((y as number) - x) * t : mix(x as V3, y as V3, t);
  }
  return o as unknown as Pose;
};
const EASE: Record<Ease, (t: number) => number> = {
  io: (t) => t * t * (3 - 2 * t), in: (t) => t * t * t, out: (t) => 1 - (1 - t) ** 3, lin: (t) => t,
};

function limb(world: Record<string, Q>, ids: [string, string, string], start: V3, target: V3, pole: V3, restN: V3): Q {
  const [u, l, e] = ids;
  const a = len(sub(REST[l], REST[u])), b = len(sub(REST[e], REST[l]));
  let v = sub(target, start), dist = len(v);
  const dir = norm(v);
  dist = Math.min(a + b - 0.004, Math.max(Math.abs(a - b) + 0.03, dist));
  v = mul(dir, dist);
  let pp = sub(pole, mul(dir, dot(pole, dir)));
  if (len(pp) < 0.05) pp = sub([0, 0, 1], mul(dir, dir[2]));
  pp = norm(pp);
  const along = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - along * along));
  const joint = add(mul(dir, along), mul(pp, h));
  const n = norm(cross(pp, dir));
  world[u] = qmul(frame(norm(joint), n), qinv(frame(norm(sub(REST[l], REST[u])), restN)));
  world[l] = qmul(frame(norm(sub(v, joint)), n), qinv(frame(norm(sub(REST[e], REST[l])), restN)));
  return world[l];
}

/** Pose → rotasi lokal tiap tulang + posisi pinggul. */
export function solve(p: Pose, time = 0, sway = 1): { rot: Record<string, Q>; hips: V3 } {
  const w: Record<string, Q> = {}, at: Record<string, V3> = {};
  const child = (b: string) => { const q = PARENT[b]!; at[b] = add(at[q], rot(w[q], sub(REST[b], REST[q]))); };
  at.hips = add(REST.hips, [p.hp[0], p.hp[1] * REST.hips[1], p.hp[2]]); // pinggul turun sebanding panjang kaki
  w.hips = euler(p.hr);
  child('spine'); w.spine = qmul(w.hips, euler(p.sr));
  child('chest'); w.chest = qmul(w.spine, euler(p.cr));
  const body = (v: V3): V3 => (p.loc > 0 ? mix(v, add(at.hips, rot(w.hips, sub(v, REST.hips))), p.loc) : v);
  const bodyDir = (v: V3): V3 => (p.loc > 0 ? mix(v, rot(w.hips, v), p.loc) : v);
  const headAbs = euler(p.hd), headLoc = qmul(w.chest, euler([p.hd[0], p.hd[1], p.hd[2]]));
  w.head = nlerp(headAbs, headLoc, p.loc);
  child('neck'); w.neck = nlerp(w.chest, w.head, 0.5);
  child('head');
  child('jaw'); w.jaw = qmul(w.head, euler([p.jaw, 0, 0]));
  for (const s of ['L', 'R'] as const) {
    const left = s === 'L';
    child(`upperArm${s}`); child(`thigh${s}`);
    const low = limb(w, [`upperArm${s}`, `lowerArm${s}`, `hand${s}`], at[`upperArm${s}`], body(left ? p.lh : p.rh), bodyDir(left ? p.le : p.re), left ? [0, -1, 0] : [0, 1, 0]);
    w[`hand${s}`] = low;
    limb(w, [`thigh${s}`, `shin${s}`, `foot${s}`], at[`thigh${s}`], body(left ? p.lf : p.rf), bodyDir(left ? p.lk : p.rk), [1, 0, 0]);
    const f = euler(left ? p.lfr : p.rfr);
    w[`foot${s}`] = nlerp(f, qmul(w.hips, f), p.loc);
  }
  let q = w.hips;
  for (let i = 1; i <= 4; i++) {
    const ph = time * Math.PI * 2 - i * 0.75;
    q = qmul(q, euler([-(p.tl[0] / 4) - (i > 2 ? p.tl[2] : 0) + Math.sin(ph * 2) * 1.5 * sway, p.tl[1] / 4 + Math.sin(ph) * 7 * sway, 0]));
    w[`tail${i}`] = q;
  }
  const out: Record<string, Q> = {};
  for (const b of BONES) out[b] = PARENT[b] ? qmul(qinv(w[PARENT[b]!]), w[b]) : w[b];
  return { rot: out, hips: at.hips };
}
function nlerp(a: Q, b: Q, t: number): Q {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => v * (1 - t) + b[i] * s * t) as Q, l = Math.hypot(...q);
  return q.map((v) => v / l) as Q;
}

export interface Baked { name: string; times: number[]; rot: Record<string, number[]>; hips: number[] }
export function bake(c: Clip, rest = BASE): Baked {
  REST = rest;
  const full: { t: number; p: Pose; e: Ease }[] = [];
  let cur = c.base;
  for (const [t, p, e] of c.keys) { cur = { ...cur, ...p }; full.push({ t, p: cur, e: e ?? 'io' }); }
  const end = full.at(-1)!.t, n = Math.max(2, Math.round(end * (c.rate ?? 24)));
  const out: Baked = { name: c.name, times: [], rot: Object.fromEntries(BONES.map((b) => [b, []])), hips: [] };
  const last: Record<string, Q> = {};
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * end;
    let k = full.findIndex((f) => f.t > t) - 1;
    if (k < 0) k = full.length - 2;
    const a = full[k], b = full[k + 1];
    const u = EASE[b.e](Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1))));
    const s = solve(lerpPose(a.p, b.p, u), c.loop ? t / end : t * 0.3, c.sway ?? 1);
    out.times.push(t);
    out.hips.push(...s.hips);
    for (const bn of BONES) {
      let q = s.rot[bn];
      const l = last[bn];
      if (l && l[0] * q[0] + l[1] * q[1] + l[2] * q[2] + l[3] * q[3] < 0) q = q.map((v) => -v) as Q;
      last[bn] = q;
      out.rot[bn].push(...q);
    }
  }
  return out;
}

// ─────────────────────── Klip bersama ───────────────────────
function shared(S: Pose, stride: number, bounce: number): Clip[] {
  const L = S.lf, R = S.rf;
  const step = (t: number): P => {
    // t 0..1; kaki depan melangkah di paruh pertama, kaki belakang di paruh kedua
    const foot = (base: V3, ph: number): V3 => {
      const u = (((t - ph) % 1) + 1) % 1;
      return u < 0.42 ? [base[0], base[1] + Math.sin((u / 0.42) * Math.PI) * 0.1, base[2] - stride / 2 + (stride * u) / 0.42]
        : [base[0], base[1], base[2] + stride / 2 - (stride * (u - 0.42)) / 0.58];
    };
    const b = Math.cos(t * Math.PI * 4) * 0.012;
    return { lf: foot(L, 0), rf: foot(R, 0.5), hp: [S.hp[0], S.hp[1] + b, S.hp[2]], lh: add(S.lh, [0, b * 1.4, Math.sin(t * 6.28) * 0.02]), rh: add(S.rh, [0, b * 1.4, -Math.sin(t * 6.28) * 0.02]) };
  };
  const runStep = (t: number): P => {
    const foot = (x: number, ph: number): [V3, V3] => {
      const a = (t + ph) * Math.PI * 2;
      return [[x, 0.14 + Math.max(0, Math.sin(a)) * 0.34, Math.cos(a) * -0.36 + 0.02], [Math.max(0, Math.sin(a)) * 38 + 6, 0, 0]];
    };
    const [lf, lfr] = foot(0.1, 0), [rf, rfr] = foot(-0.1, 0.5), s = Math.cos(t * Math.PI * 2);
    return { lf, rf, lfr, rfr, hp: [0, -0.09 + Math.abs(Math.sin(t * 6.28)) * 0.05, 0.06], hr: [16, s * 10, 0], sr: [8, -s * 8, 0], cr: [6, -s * 12, 0], hd: [6, 0, 0],
      lh: [0.24, 1.2 + s * 0.08, 0.14 + s * 0.28], rh: [-0.24, 1.2 - s * 0.08, 0.14 - s * 0.28], le: [0.5, -0.4, -1], re: [-0.5, -0.4, -1], tl: [30, 0, 4] };
  };
  const cyc = (f: (t: number) => P, d: number, n = 12): Key[] => Array.from({ length: n + 1 }, (_, i) => [(i / n) * d, f(i / n), 'lin'] as Key);
  const lying: P = { loc: 1, hp: [0, -0.86, -0.1], hr: [-88, -18, 0], sr: [4, 0, 0], cr: [2, 0, 4], hd: [-6, 24, 0], lh: [0.62, 1.32, 0.03], rh: [-0.5, 1.72, -0.02], le: [0, -1, 0], re: [0, -1, -0.2],
    lf: [0.24, 0.16, 0.1], rf: [-0.2, 0.3, 0.3], lk: [0.3, 0, 1], rk: [-0.3, 0, 1], lfr: [20, 10, 0], rfr: [20, -10, 0], tl: [40, 30, 0], jaw: 10 };
  const fly: P = { loc: 1, hp: [0, -0.32, -0.05], hr: [-62, -14, 0], sr: [14, 0, 0], cr: [16, 0, 0], hd: [14, 0, 0], lh: [0.42, 1.5, 0.5], rh: [-0.4, 1.56, 0.48], le: [0.6, -1, 0], re: [-0.6, -1, 0],
    lf: [0.16, 0.34, 0.42], rf: [-0.14, 0.2, 0.3], lk: [0.2, 0, 1], rk: [-0.2, 0, 1], lfr: [30, 0, 0], rfr: [30, 0, 0], tl: [70, 0, 8], jaw: 16 };
  return [
    { name: 'idle', loop: true, base: S, keys: [[0, {}], [0.5, { hp: add(S.hp, [0, -bounce, 0.01]), lh: add(S.lh, [0, -bounce * 1.5, 0.015]), rh: add(S.rh, [0, -bounce * 1.1, 0.01]), cr: add(S.cr, [2.5, 0, 0]) }], [1, { hp: S.hp, lh: S.lh, rh: S.rh, cr: S.cr }]] },
    { name: 'walk', loop: true, base: S, keys: cyc(step, 1) },
    { name: 'run', loop: true, base: S, keys: cyc(runStep, 1, 16) },
    { name: 'backdash', base: S, keys: [[0, {}], [0.35, { hp: [0, 0.03, -0.12], hr: [-10, S.hr[1], 0], lf: [0.12, 0.3, 0.3], rf: [-0.13, 0.22, -0.2], tl: [50, 0, 0] }, 'out'], [0.75, { hp: [0, -0.16, 0], hr: [8, S.hr[1], 0], lf: L, rf: add(R, [0, 0, -0.08]) }], [1, { ...S }]] },
    { name: 'jump', base: S, keys: [ // 0 = lepas landas, 0.5 = puncak, 1 = mendarat
      [0, { hp: [0, -0.1, 0], hr: [10, S.hr[1], 0], lf: [0.12, 0.12, 0.12], rf: [-0.14, 0.12, -0.2], lh: [0.3, 1.2, 0.05], rh: [-0.28, 1.2, 0] }],
      [0.18, { hp: [0, 0.06, 0], lh: [0.28, 1.72, 0.3], rh: [-0.22, 1.68, 0.28], lfr: [40, 0, 0], rfr: [45, -30, 0] }, 'out'],
      [0.5, { hp: [0, 0.04, 0], hr: [18, S.hr[1], 0], lf: [0.14, 0.52, 0.2], rf: [-0.13, 0.44, -0.12], lh: [0.24, 1.42, 0.34], rh: [-0.2, 1.4, 0.26], tl: [60, 0, 6] }],
      [1, { hp: [0, -0.04, 0], hr: [8, S.hr[1], 0], lf: [0.12, 0.14, 0.24], rf: [-0.14, 0.12, -0.18], lfr: [16, 0, 0], rfr: [16, -30, 0], lh: S.lh, rh: S.rh }]] },
    { name: 'block', base: S, keys: [[0, {}], [0.3, { hp: [0, -0.13, -0.05], hr: [6, S.hr[1] + 14, 0], sr: [10, 4, 0], cr: [10, 6, 0], hd: [16, -6, 0], lh: [0.09, 1.62, 0.33], rh: [-0.07, 1.57, 0.29], le: [0.35, -1, 0.35], re: [-0.35, -1, 0.35] }, 'out'], [1, {}]] },
    { name: 'blockhit', base: { ...S, hp: [0, -0.13, -0.05], hr: [6, S.hr[1] + 14, 0], sr: [10, 4, 0], cr: [10, 6, 0], hd: [16, -6, 0], lh: [0.09, 1.62, 0.33], rh: [-0.07, 1.57, 0.29], le: [0.35, -1, 0.35], re: [-0.35, -1, 0.35] },
      keys: [[0, {}], [0.15, { hp: [0, -0.15, -0.15], hr: [-6, S.hr[1] + 8, 0], lh: [0.1, 1.58, 0.2], rh: [-0.08, 1.55, 0.16], hd: [22, -6, 0] }, 'out'], [1, { hp: [0, -0.13, -0.05], hr: [6, S.hr[1] + 14, 0], lh: [0.09, 1.62, 0.33], rh: [-0.07, 1.57, 0.29], hd: [16, -6, 0] }]] },
    { name: 'hit', base: S, keys: [[0, {}], [0.16, { hp: [0, -0.06, -0.09], hr: [-8, S.hr[1] - 14, 0], sr: [-10, -8, 0], cr: [-12, -10, 0], hd: [-26, -34, 8], lh: [0.34, 1.3, 0.2], rh: [-0.3, 1.24, 0.06], jaw: 18 }, 'out'], [0.45, { hd: [4, -26, 4], cr: [2, -8, 0] }], [1, { ...S }]] },
    { name: 'hitHeavy', base: S, keys: [[0, {}], [0.16, { hp: [0, -0.16, -0.18], hr: [26, S.hr[1], 0], sr: [22, 0, 0], cr: [18, 0, 0], hd: [34, -8, 0], lh: [0.2, 1.12, 0.48], rh: [-0.16, 1.02, 0.42], rf: add(R, [0, 0, -0.14]), jaw: 24 }, 'out'], [0.6, { hp: [0, -0.18, -0.16], lh: [0.16, 1.05, 0.3], rh: [-0.12, 1.02, 0.28] }], [1, { ...S }]] },
    { name: 'launched', base: S, keys: [[0, { hr: [-20, S.hr[1], 0], hd: [-20, 0, 0] }], [0.3, fly, 'out'], [1, { ...fly, hr: [-84, -16, 0], hp: [0, -0.62, -0.08], lh: [0.6, 1.62, 0.2], rh: [-0.56, 1.7, 0.18] }]] },
    { name: 'knockdown', base: S, keys: [[0, { ...fly, hr: [-84, -16, 0], hp: [0, -0.7, -0.08] }], [0.12, { ...lying, hp: [0, -0.88, -0.1], lf: [0.26, 0.4, 0.5], rf: [-0.22, 0.45, 0.55] }, 'in'], [0.32, { ...lying, hp: [0, -0.8, -0.12], lf: [0.25, 0.25, 0.25] }, 'out'], [0.55, lying], [1, lying]] },
    { name: 'getup', base: S, keys: [[0, lying], [0.38, { loc: 0.35, hp: [0, -0.6, -0.12], hr: [-8, -40, 0], sr: [24, 0, 0], cr: [18, 0, 0], hd: [10, -8, 0], lh: [0.3, 0.62, 0.35], rh: [-0.34, 0.3, -0.3], re: [-0.4, 0.2, -1], lf: [0.16, 0.12, 0.3], rf: [-0.18, 0.12, -0.05], lfr: [0, 0, 0], rfr: [0, -30, 0], jaw: 0 }], [0.72, { loc: 0, hp: [0, -0.34, -0.02], hr: [22, S.hr[1], 0], lh: [0.18, 1.12, 0.36], rh: [-0.14, 1.1, 0.26], lf: L, rf: R, re: S.re }], [1, { ...S }]] },
    { name: 'grabbed', base: S, keys: [[0, {}], [0.3, { hp: [0, 0.05, -0.04], hr: [-6, S.hr[1] * 0.4, 6], hd: [-22, 0, 10], cr: [-8, 0, 0], lh: [0.2, 1.52, 0.3], rh: [-0.2, 1.52, 0.3], lf: [0.13, 0.2, 0.1], rf: [-0.14, 0.17, -0.12], lfr: [35, 0, 0], rfr: [35, 0, 0], jaw: 20 }, 'out'], [1, { hr: [-10, S.hr[1] * 0.4, -8], hd: [-26, 0, -8], lf: [0.13, 0.24, 0.16] }]] },
    { name: 'defeat', base: S, keys: [[0, {}], [0.5, { hp: [0, -0.5, -0.02], hr: [16, S.hr[1] * 0.6, 0], sr: [18, 0, 0], cr: [16, 0, 0], hd: [40, -10, 0], lh: [0.24, 0.66, 0.36], rh: [-0.2, 0.42, 0.16], le: [1, 0, -0.4], re: [-1, 0, -0.4], lf: [0.13, 0.1, 0.3], rf: [-0.15, 0.12, -0.42], rfr: [60, 0, 0], tl: [-10, 0, -6] }], [1.4, { hp: [0, -0.52, -0.02], hd: [44, -10, 0] }]], rate: 20 },
  ];
}

// ─────────────────────── Ragnar: Muay Thai ───────────────────────
const RAGNAR: Pose = {
  hp: [0, -0.06, 0], hr: [3, -34, 0], sr: [5, -5, 0], cr: [4, -6, 0], hd: [4, -14, 0],
  lh: [0.13, 1.56, 0.38], rh: [-0.16, 1.55, 0.25], le: [0.7, -1, 0.1], re: [-0.8, -1, 0.1],
  lf: [0.09, 0.1, 0.24], rf: [-0.15, 0.1, -0.24], lk: [0.15, 0, 1], rk: [-0.5, 0, 1], lfr: [0, -4, 0], rfr: [8, -46, 0], tl: [24, 10, 9], jaw: 0, loc: 0,
};
const FENRIR: Pose = {
  hp: [0, -0.1, 0.02], hr: [8, -48, 0], sr: [6, -4, 0], cr: [6, -4, 0], hd: [6, -16, 0],
  lh: [0.12, 1.42, 0.44], rh: [-0.12, 1.53, 0.2], le: [0.4, -1, 0], re: [-0.6, -1, 0],
  lf: [0.07, 0.1, 0.3], rf: [-0.13, 0.12, -0.28], lk: [0.1, 0, 1], rk: [-0.5, 0, 1], lfr: [0, -12, 0], rfr: [20, -58, 0], tl: [8, 14, 6], jaw: 0, loc: 0,
};

function ragnarClips(): Clip[] {
  const S = RAGNAR;
  const cross_: P = { hp: [0, -0.07, 0.12], hr: [6, 26, 0], cr: [4, 20, 0], hd: [6, -4, 0], rh: [-0.02, 1.53, 0.84], lh: [0.16, 1.52, 0.2], re: [-1, -0.4, 0], rfr: [30, 6, 0], jaw: 10 };
  return [
    ...shared(S, 0.4, 0.016),
    { name: 'light', base: S, keys: [[0, {}], [0.45, { lh: [0.15, 1.5, 0.26], hr: [3, -40, 0] }], [1, { hp: [0, -0.07, 0.1], hr: [5, -50, 0], cr: [4, -16, 0], lh: [0.02, 1.52, 0.86], le: [1, -0.4, 0] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.5, { hr: [3, -44, 0], rh: [-0.22, 1.46, 0.12], re: [-1, 0.1, -0.3] }], [1, { hp: [0, -0.05, 0.16], hr: [6, 34, 0], cr: [2, 30, 0], hd: [6, 0, 0], rh: [0.08, 1.55, 0.36], re: [-0.55, 0.35, 1], lh: [0.18, 1.48, 0.18], rfr: [34, 10, 0] }, 'in'], [2, { cr: [2, 38, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.5, { hp: [0, -0.09, 0.02], hr: [2, -52, 0], rh: [-0.3, 1.3, 0.1], rf: [-0.2, 0.3, -0.22] }],
      [0.78, { hr: [-8, 20, -10], rf: [-0.34, 0.85, 0.18], rk: [-0.9, 0.5, 0.5], lfr: [10, 50, 0] }, 'in'],
      [1, { hp: [0.02, 0, 0.06], hr: [-20, 62, -22], sr: [-6, 6, 0], hd: [2, 0, 0], rf: [-0.02, 1.32, 0.92], rk: [-0.6, 0.7, 0.3], rfr: [50, 60, -40], lfr: [14, 80, 0], lh: [0.18, 1.5, 0.12], rh: [-0.34, 1.12, -0.18], re: [-1, 0, -0.6], jaw: 14, tl: [30, -40, 6] }, 'out'],
      [2, { hr: [-18, 78, -20], rf: [0.12, 1.3, 0.86] }, 'lin'], [2.45, { hp: [0, -0.06, 0.05], hr: [0, 20, 0], rf: [-0.18, 0.4, 0.14], rfr: [20, 0, 0], lfr: [0, 20, 0], jaw: 0 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.13, 0.4, 0.1], rf: [-0.13, 0.4, -0.1] }], [1, { hp: [0, 0.05, 0.1], hr: [-14, 18, 0], rf: [-0.06, 0.52, 0.06], rk: [0, 0.5, 1], rfr: [60, 0, 0], lf: [0.12, 0.3, -0.34], lfr: [50, 0, 0], lh: [0.2, 1.62, 0.3], rh: [-0.3, 1.2, -0.1], hd: [10, 0, 0], jaw: 12, tl: [60, 0, 5] }, 'out'], [2, { hp: [0, 0.04, 0.12] }], [3, { ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1] }]] },
    { name: 'special', base: S, keys: [[0, {}], [0.62, { hp: [0, -0.36, -0.02], hr: [24, -58, 0], cr: [12, -18, 0], hd: [-6, -4, 0], rh: [-0.3, 0.78, -0.12], re: [-0.6, 0.2, -1], lh: [0.14, 1.3, 0.34], jaw: 8 }],
      [1, { hp: [0, -0.02, 0.16], hr: [-4, 24, 0], cr: [-10, 22, 0], hd: [-18, 0, 0], rh: [-0.04, 1.62, 0.66], re: [-0.6, -1, 0.3], lh: [0.3, 1.16, 0.02], rf: [-0.12, 0.2, -0.08], rfr: [40, 0, 0], jaw: 28 }, 'in'],
      [2, { hp: [0, 0.1, 0.18], hr: [-10, 44, 0], cr: [-16, 26, 0], rh: [-0.02, 2.14, 0.36], hd: [-34, 0, 0], rf: [-0.1, 0.42, 0.14], lf: [0.08, 0.17, 0.16], lfr: [40, 0, 0], tl: [70, 0, 6] }, 'out'], [2.4, { hp: [0, -0.08, 0.08], rh: [-0.16, 1.75, 0.4] }], [3, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.72, { hp: [0, -0.16, -0.05], hr: [-6, -8, 0], sr: [-10, 0, 0], cr: [-14, 0, 0], hd: [-26, 0, 0], lh: [0.55, 1.1, -0.05], rh: [-0.55, 1.1, -0.05], le: [0.4, 0, -1], re: [-0.4, 0, -1], jaw: 42, tl: [60, 0, 10] }],
      [1, { ...cross_, jaw: 30 }, 'in'], [2, {}],
      [3, { hr: [4, -58, 0], cr: [4, -24, 0], lh: [0.0, 1.5, 0.84], le: [1, 0.1, 0], rh: [-0.2, 1.46, 0.14], hp: [0, -0.06, 0.14] }, 'in'], [4, {}],
      [4.5, { hp: [0, -0.3, 0], hr: [18, -30, 0], cr: [-10, 0, 0], hd: [-10, 0, 0], lh: [0.34, 1.7, -0.22], rh: [-0.34, 1.7, -0.22], le: [1, 0.4, 0], re: [-1, 0.4, 0], jaw: 34 }],
      [5, { hp: [0, 0.02, 0.2], hr: [16, 0, 0], cr: [16, 0, 0], hd: [0, 0, 0], lh: [0.13, 1.42, 0.78], rh: [-0.13, 1.42, 0.78], le: [1, 0, 0.2], re: [-1, 0, 0.2], jaw: 45 }, 'in'],
      [6, { lh: [0.2, 0.92, 0.66], rh: [-0.2, 0.92, 0.66], hr: [30, 0, 0], hp: [0, -0.14, 0.2] }, 'out'], [7, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.05, 0.14], hr: [4, -6, 0], cr: [4, 0, 0], lh: [0.12, 1.56, 0.6], rh: [-0.12, 1.56, 0.6], le: [1, -0.5, 0], re: [-1, -0.5, 0] }, 'out'], [2, { lh: [0.1, 1.55, 0.54], rh: [-0.1, 1.55, 0.54] }],
      [2.5, { hp: [0, -0.12, 0.02], hr: [0, -60, 0], cr: [0, -16, 0], lh: [0.1, 1.66, 0.3], rh: [-0.24, 1.6, 0.2] }], [2.72, { hp: [0, -0.1, 0.14], hr: [18, 40, 0], cr: [10, 20, 0], lh: [0.3, 1.1, 0.6], rh: [0.0, 1.2, 0.74], jaw: 20 }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.1, 0], hr: [10, -30, 0], cr: [14, 0, 0], hd: [20, -20, 0], lh: [0.2, 1.3, 0.3], rh: [-0.2, 1.3, 0.24] }], [0.95, { hp: [0, 0, 0], hr: [-6, -40, 0], sr: [-6, 0, 0], cr: [-14, 0, 0], hd: [-28, -30, 0], lh: [0.5, 1.96, 0.02], rh: [-0.46, 1.98, 0.02], le: [1, 0, -0.2], re: [-1, 0, -0.2], jaw: 44, lf: [0.16, 0.1, 0.14], rf: [-0.18, 0.1, -0.12], tl: [50, 0, 10] }, 'out'], [1.7, { cr: [-16, 0, 4], jaw: 38 }], [2.2, { cr: [-4, 0, 0], hd: [-8, -34, 0], lh: [0.36, 1.12, 0.1], rh: [-0.36, 1.12, 0.06], le: [1, 0, -0.6], re: [-1, 0, -0.6], jaw: 0 }]] },
  ];
}

function fenrirClips(): Clip[] {
  const S = FENRIR;
  return [
    ...shared(S, 0.46, 0.028),
    { name: 'light', base: S, keys: [[0, {}], [1, { hp: [0, -0.1, 0.12], hr: [8, -62, 0], cr: [6, -14, 0], lh: [0.0, 1.5, 0.88], le: [1, -0.3, 0] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.4, { hr: [8, -56, 0], rh: [-0.18, 1.48, 0.1] }], [1, { hp: [0, -0.11, 0.16], hr: [10, 24, 0], cr: [6, 24, 0], hd: [6, 0, 0], rh: [0.02, 1.5, 0.92], re: [-1, -0.2, 0], lh: [0.16, 1.5, 0.2], rfr: [36, 6, 0] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.62, { hp: [0.02, -0.02, -0.02], hr: [-6, -84, 8], lf: [0.06, 0.72, 0.2], lk: [0.4, 0.8, 0.8], lfr: [-20, -80, 0], rfr: [6, -110, 0], lh: [0.16, 1.36, 0.24], rh: [-0.14, 1.52, 0.12] }, 'out'],
      [1, { hp: [0.0, 0.0, 0.1], hr: [-4, -92, 36], sr: [0, 0, 6], hd: [0, -18, 14], lf: [0.02, 1.16, 0.94], lfr: [-10, -92, 0], lh: [0.12, 1.2, 0.16], rh: [-0.1, 1.42, -0.24], tl: [20, -30, 0], jaw: 10 }, 'in'], [2, {}], [2.4, { hp: [0, -0.04, 0.06], hr: [2, -70, 10], lf: [0.08, 0.6, 0.34], jaw: 0 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.13, 0.4, 0.1], rf: [-0.13, 0.4, -0.1] }], [1, { hp: [0, 0.04, 0.04], hr: [-20, -30, 0], lf: [0.02, 0.62, 0.8], lfr: [-6, 0, 0], rf: [-0.1, 0.5, 0.02], rfr: [40, 0, 0], lh: [0.26, 1.3, 0.28], rh: [-0.26, 1.4, -0.05], hd: [12, 0, 0], tl: [60, 0, 0] }, 'out'], [2, {}], [3, { ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1] }]] },
    { name: 'special', base: S, keys: [[0, {}], [0.75, { hp: [0, -0.42, -0.08], hr: [38, -46, 0], sr: [10, 0, 0], cr: [6, 0, 0], hd: [6, 0, 0], lh: [0.2, 0.78, 0.24], rh: [-0.34, 0.95, -0.36], re: [-0.6, 0.6, -0.6], lf: [0.1, 0.1, 0.34], rf: [-0.14, 0.14, -0.46], rfr: [50, -20, 0], tl: [-10, 0, 0] }],
      [1, { hp: [0, -0.3, 0.12], hr: [48, 14, 0], cr: [4, 16, 0], hd: [0, 0, 0], rh: [0.06, 1.12, 0.92], re: [-1, 0.3, 0], lh: [0.32, 1.0, -0.2], le: [0.6, 0.6, -0.6], lf: [0.1, 0.2, 0.34], rf: [-0.1, 0.3, -0.5], rfr: [70, 0, 0], jaw: 22, tl: [40, 0, 0] }, 'in'],
      [2, { hr: [44, 44, 0], rh: [0.42, 1.14, 0.46], rf: [-0.1, 0.12, -0.44] }, 'lin'], [2.4, { hp: [0, -0.34, 0.02], hr: [20, 10, 0], rh: [0.2, 1.0, 0.3], jaw: 0 }], [3, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.7, { hp: [0, -0.3, -0.06], hr: [22, -50, 0], hd: [-30, -10, 0], cr: [-6, 0, 0], lh: [0.34, 0.95, 0.05], rh: [-0.36, 0.95, -0.12], le: [0.6, 0.2, -1], re: [-0.6, 0.2, -1], jaw: 40, tl: [40, 0, 6] }],
      [1, { hp: [0, -0.16, 0.16], hr: [14, 30, 0], cr: [6, 24, 0], hd: [4, 0, 0], rh: [0.04, 1.44, 0.9], re: [-1, 0, 0], lh: [0.24, 1.3, 0.06], jaw: 20 }, 'in'], [2, {}],
      [3, { hr: [10, -58, 0], cr: [6, -22, 0], lh: [-0.02, 1.52, 0.9], le: [1, 0, 0], rh: [-0.2, 1.4, 0.1] }, 'in'], [4, {}],
      [5, { hp: [0, 0, 0.1], hr: [-18, 50, -18], rf: [0.0, 1.16, 0.9], rk: [-0.6, 0.6, 0.4], rfr: [40, 50, -30], lh: [0.2, 1.4, 0.1], rh: [-0.3, 1.15, -0.15], lfr: [10, 60, 0] }, 'in'], [6, {}],
      [6.5, { hp: [0, -0.34, 0], hr: [20, -40, 0], cr: [0, 0, 0], rf: S.rf, rfr: S.rfr, lfr: S.lfr, rk: S.rk, rh: [-0.34, 0.8, -0.16], lh: [0.16, 1.3, 0.3], hd: [-10, 0, 0], jaw: 10 }],
      [7, { hp: [0, 0.04, 0.16], hr: [-10, 30, 0], cr: [-14, 24, 0], rh: [-0.02, 1.78, 0.62], re: [-0.8, -0.8, 0], lh: [0.36, 1.1, -0.06], hd: [-22, 0, 0], jaw: 40, tl: [70, 0, 6] }, 'in'], [8, { rh: [0.1, 2.1, 0.2], hr: [-16, 50, 0], lf: [0.08, 0.2, 0.16], lfr: [40, 0, 0] }, 'out'], [9, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.08, 0.14], hr: [6, -12, 0], lh: [0.12, 1.5, 0.6], rh: [-0.12, 1.5, 0.56], le: [1, -0.5, 0], re: [-1, -0.5, 0] }, 'out'], [2, {}],
      [2.45, { hp: [0, -0.12, 0.06], hr: [0, -50, 0], rf: [-0.24, 0.24, 0.3], lh: [0.0, 1.5, 0.4], rh: [-0.2, 1.5, 0.3] }], [2.7, { hp: [0, -0.2, 0.08], hr: [22, 20, 0], cr: [10, 14, 0], rf: [-0.02, 0.2, 0.56], rfr: [0, 60, 0], lh: [0.24, 1.0, 0.5], rh: [0.02, 1.02, 0.66], jaw: 16 }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.6, { hp: [0, -0.05, 0], hr: [-2, -46, 0], sr: [0, 0, 0], cr: [-4, 0, 0], hd: [-10, -40, 0], lh: [0.22, 1.02, 0.12], rh: [-0.24, 1.02, 0.08], lf: [0.12, 0.1, 0.12], rf: [-0.14, 0.1, -0.1], lfr: [0, -20, 0], rfr: [0, -50, 0] }], [1.2, { hd: [-46, -30, 0], sr: [-6, 0, 0], cr: [-10, 0, 0], jaw: 32, lh: [0.3, 1.0, -0.06], rh: [-0.32, 1.0, -0.08], tl: [30, 0, 8] }], [2.1, { hd: [-50, -30, 0], jaw: 26 }], [2.6, { hd: [2, -46, 6], jaw: 0, cr: [0, 0, 0] }]] },
  ];
}

// ─────────────────────── Brutus: Boxing ───────────────────────
const BRUTUS: Pose = {
  hp: [0, -0.08, 0], hr: [12, -30, 0], sr: [8, -4, 0], cr: [8, -4, 0], hd: [2, -12, 0],
  lh: [0.2, 1.4, 0.5], rh: [-0.2, 1.36, 0.36], le: [1, -1, 0], re: [-1, -1, 0],
  lf: [0.16, 0.1, 0.26], rf: [-0.22, 0.1, -0.24], lk: [0.5, 0, 1], rk: [-0.8, 0, 1], lfr: [0, 4, 0], rfr: [6, -42, 0], tl: [0, 0, 0], jaw: 0, loc: 0,
};
function brutusClips(): Clip[] {
  const S = BRUTUS;
  const up: P = { lh: [0.2, 2.1, 0.12], rh: [-0.2, 2.1, 0.12], le: [1, 0.2, 0.3], re: [-1, 0.2, 0.3] };
  const slam: P = { hp: [0, -0.5, 0.16], hr: [44, 0, 0], sr: [12, 0, 0], cr: [8, 0, 0], hd: [18, 0, 0], lh: [0.2, 0.17, 0.92], rh: [-0.2, 0.17, 0.92], le: [1, 0.3, -0.4], re: [-1, 0.3, -0.4], lf: [0.26, 0.1, 0.22], rf: [-0.26, 0.1, -0.16], jaw: 26 };
  const beat = (l: boolean): P => (l ? { lh: [0.05, 1.3, 0.3], rh: [-0.5, 1.4, 0.42] } : { rh: [-0.05, 1.3, 0.3], lh: [0.5, 1.4, 0.42] });
  const chest: P = { hp: [0, -0.02, 0], hr: [-6, -16, 0], sr: [-6, 0, 0], cr: [-10, 0, 0], hd: [-18, -10, 0], le: [1, -0.2, 0.2], re: [-1, -0.2, 0.2], jaw: 34 };
  return [
    ...shared(S, 0.34, 0.02),
    { name: 'light', base: S, keys: [[0, {}], [0.45, { lh: [0.24, 1.36, 0.36], hr: [12, -36, 0] }], [1, { hp: [0, -0.09, 0.12], hr: [12, -52, 0], cr: [8, -16, 0], lh: [0.03, 1.46, 1.02], le: [1, -0.4, 0] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.5, { hr: [10, -56, 0], cr: [6, -14, 0], rh: [-0.66, 1.36, 0.04], re: [-0.6, 0, -1] }], [1, { hp: [0, -0.08, 0.16], hr: [10, 26, 0], cr: [4, 26, 0], hd: [6, 0, 0], rh: [0.02, 1.46, 0.86], re: [-1, 0.25, 0.2], lh: [0.24, 1.36, 0.28], rfr: [32, 8, 0], jaw: 12 }, 'in'], [2, { rh: [0.28, 1.44, 0.7], cr: [4, 36, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.66, { hp: [0, -0.34, 0.02], hr: [26, -58, 0], cr: [12, -16, 0], hd: [-8, -4, 0], rh: [-0.36, 0.62, -0.12], re: [-0.8, 0.3, -1], lh: [0.24, 1.2, 0.42] }],
      [1, { hp: [0, -0.1, 0.16], hr: [2, 18, 0], cr: [-4, 22, 0], hd: [-10, 0, 0], rh: [0.0, 1.3, 0.92], re: [-0.6, -1, 0.2], lh: [0.3, 1.2, 0.12], rfr: [34, 6, 0], jaw: 20 }, 'in'],
      [2, { hp: [0, 0.08, 0.16], hr: [-8, 40, 0], cr: [-12, 26, 0], hd: [-26, 0, 0], rh: [0.02, 2.06, 0.6], rf: [-0.16, 0.26, 0.0] }, 'out'], [2.4, { rh: [-0.12, 1.7, 0.5], hp: [0, -0.04, 0.08] }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.17, 0.4, 0.1], rf: [-0.17, 0.4, -0.1] }], [0.6, { ...up, hr: [-14, 0, 0], cr: [-10, 0, 0], hd: [6, 0, 0] }], [1, { hp: [0, 0.02, 0.08], hr: [26, 0, 0], cr: [16, 0, 0], hd: [12, 0, 0], lh: [0.12, 1.0, 0.78], rh: [-0.12, 1.0, 0.78], lf: [0.17, 0.42, -0.2], rf: [-0.17, 0.42, -0.26], lfr: [50, 0, 0], rfr: [50, 0, 0], jaw: 20 }, 'in'], [2, { lh: [0.12, 0.74, 0.62], rh: [-0.12, 0.74, 0.62] }], [3, { ...S, lf: [0.17, 0.26, 0.15], rf: [-0.18, 0.2, -0.1] }]] },
    { name: 'special', base: S, keys: [[0, {}], [0.6, { ...up, hp: [0, 0.02, -0.04], hr: [-10, 0, 0], sr: [-8, 0, 0], cr: [-14, 0, 0], hd: [-16, 0, 0], rf: [-0.2, 0.1, -0.12], jaw: 34 }, 'out'], [1, slam, 'in'], [2, {}], [2.45, { hp: [0, -0.44, 0.1], lh: [0.24, 0.4, 0.74], rh: [-0.24, 0.4, 0.74], jaw: 8 }], [3, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.2, { ...chest, ...beat(true) }], [0.36, beat(false)], [0.52, beat(true)], [0.68, beat(false)], [0.84, { hp: [0, -0.2, -0.02], hr: [18, -56, 0], hd: [0, -6, 0], rh: [-0.5, 1.2, -0.2], re: [-0.5, 0.2, -1], lh: [0.2, 1.36, 0.46] }],
      [1, { hp: [0, -0.12, 0.2], hr: [16, 30, 0], cr: [6, 24, 0], hd: [6, 0, 0], rh: [0.0, 1.44, 1.06], re: [-1, -0.2, 0], lh: [0.3, 1.2, 0.1], rfr: [36, 8, 0], jaw: 24 }, 'in'], [2, {}],
      [2.6, { ...up, lh: [0.36, 1.2, 0.3], rh: [-0.16, 2.2, 0.0], hp: [0, 0.34, 0.06], hr: [-16, -20, 0], sr: [-8, 0, 0], cr: [-16, -8, 0], hd: [2, 0, 0], lf: [0.18, 0.56, 0.12], rf: [-0.2, 0.5, -0.24], lfr: [40, 0, 0], rfr: [50, 0, 0], jaw: 40 }, 'out'],
      [3, { ...slam, rh: [-0.04, 0.13, 0.94], lh: [0.5, 0.7, 0.1], le: [1, 0.4, -0.6], hr: [46, 26, 0], rfr: S.rfr, lfr: S.lfr }, 'in'], [4, {}], [4.4, { hp: [0, -0.46, 0.12], jaw: 10 }], [5, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.1, 0.16], hr: [14, -4, 0], cr: [6, 0, 0], lh: [0.24, 1.36, 0.72], rh: [-0.24, 1.36, 0.72], le: [1, -0.4, 0], re: [-1, -0.4, 0] }, 'out'], [2, { lh: [0.16, 1.3, 0.6], rh: [-0.16, 1.3, 0.6] }],
      [2.45, { hp: [0, 0, -0.02], hr: [-14, 0, 0], cr: [-10, 0, 0], hd: [-14, 0, 0], lh: [0.24, 1.96, 0.36], rh: [-0.24, 1.96, 0.36], jaw: 26 }], [2.72, { hp: [0, -0.24, 0.12], hr: [34, 0, 0], cr: [12, 0, 0], lh: [0.2, 0.92, 0.94], rh: [-0.2, 0.92, 0.94] }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.4, { ...chest, ...beat(true), lf: [0.24, 0.1, 0.06], rf: [-0.24, 0.1, -0.06], rfr: [0, -20, 0], lfr: [0, 20, 0] }], ...[0.55, 0.7, 0.85, 1.0, 1.15, 1.3].map((t, i): Key => [t, beat(i % 2 === 1)]), [1.75, { hp: [0, 0, 0], cr: [-16, 0, 0], hd: [-30, -10, 0], lh: [0.62, 1.9, 0.1], rh: [-0.62, 1.9, 0.1], le: [1, 0, -0.2], re: [-1, 0, -0.2], jaw: 40 }, 'out'], [2.4, { cr: [-2, 0, 0], hd: [0, -24, 0], lh: [0.42, 0.86, 0.16], rh: [-0.42, 0.86, 0.12], jaw: 0 }]] },
  ];
}

// ─────────────────────── Kitsune: Ninja ───────────────────────
const KITSUNE: Pose = {
  hp: [0, -0.15, 0], hr: [8, -56, 0], sr: [5, -4, 0], cr: [4, 0, 0], hd: [4, -14, 0],
  lh: [0.08, 1.38, 0.48], rh: [-0.02, 1.2, 0.26], le: [0.4, -1, 0], re: [-0.9, -0.5, 0],
  lf: [0.06, 0.1, 0.34], rf: [-0.14, 0.13, -0.32], lk: [0.1, 0, 1], rk: [-0.5, 0, 1], lfr: [0, -14, 0], rfr: [24, -62, 0], tl: [26, 6, 7], jaw: 0, loc: 0,
};
function kitsuneClips(): Clip[] {
  const S = KITSUNE;
  const seal: P = { lh: [0.03, 1.38, 0.3], rh: [-0.03, 1.36, 0.3], le: [1, -0.5, 0], re: [-1, -0.5, 0] }; // segel tangan
  // Berputar penuh: yaw naik terus sampai 304° (= -56°), kaki bertukar sisi di tengah putaran.
  const back: P = { hp: [0, -0.1, 0.16], hr: [14, 176, 0], sr: [6, 8, 0], cr: [0, 10, 0], hd: [2, 110, 0], lh: [-0.3, 1.2, -0.28], rh: [0.32, 1.3, 0.1], le: [-1, -0.4, 0], re: [1, -0.4, 0], lf: [-0.1, 0.1, 0.2], rf: [0.12, 0.12, -0.16], lk: [-0.3, 0, -1], rk: [0.3, 0, -1], lfr: [0, 170, 0], rfr: [10, 150, 0], tl: [0, -16, 0], jaw: 10 };
  const home: P = { ...S, hr: [8, 304, 0], hd: [4, 346, 0], lfr: [0, 346, 0], rfr: [24, 298, 0] };
  const palm: P = { hp: [0, -0.13, 0.16], hr: [8, 28, 0], cr: [4, 24, 0], hd: [6, 0, 0], rh: [0.02, 1.44, 0.9], re: [-1, -0.2, 0], lh: [0.16, 1.3, 0.16], rfr: [36, 6, 0] };
  const jab: P = { hr: [8, -66, 0], cr: [4, -16, 0], lh: [0.0, 1.46, 0.9], le: [1, -0.2, 0], rh: [-0.12, 1.24, 0.12] };
  const kick: P = { hp: [0.02, -0.02, 0.08], hr: [-14, 60, -18], sr: [-4, 6, 0], cr: [0, 0, 0], hd: [2, 0, 0], rf: [-0.02, 1.32, 0.9], rk: [-0.6, 0.7, 0.3], rfr: [50, 60, -40], lfr: [14, 80, 0], lh: [0.16, 1.4, 0.14], rh: [-0.3, 1.12, -0.16], re: [-1, 0, -0.6], tl: [40, -30, 6] };
  return [
    ...shared(S, 0.46, 0.03),
    { name: 'light', base: S, keys: [[0, {}], [1, { hp: [0, -0.15, 0.12], ...jab }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.6, { hr: [-4, 0, -8], rf: [-0.3, 0.72, 0.2], rk: [-0.9, 0.5, 0.5], lfr: [8, 40, 0] }], [1, kick, 'in'], [2, { hr: [-14, 72, -18], rf: [0.1, 1.28, 0.86] }], [2.5, { hr: [0, 14, 0], rf: [-0.16, 0.36, 0.1], rfr: [20, 0, 0], lfr: [0, 10, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.4, { hp: [0, -0.24, 0.02], hr: [16, -84, 0], cr: [6, -14, 0], hd: [6, -20, 0], tl: [10, 20, 0] }], [0.78, { ...back, hr: [16, 96, 0], hd: [4, 40, 0], lf: [0.0, 0.1, 0.24], rf: [-0.02, 0.2, -0.2], lk: [0.6, 0, -0.4], rk: [-0.6, 0, 0.4], lfr: [0, 80, 0], rfr: [10, 40, 0], tl: [10, 24, 0] }, 'in'],
      [1, back, 'lin'], [2, { hr: [12, 214, 0], hd: [2, 200, 0], tl: [0, -30, 0] }, 'lin'], [2.5, { hr: [10, 270, 0], hd: [4, 310, 0], lf: [0.0, 0.1, 0.3], rf: [-0.05, 0.14, -0.3], lk: [0.6, 0, 0.6], rk: [-0.6, 0, 0.4], lfr: [0, 270, 0], rfr: [16, 240, 0], tl: [20, -20, 6], jaw: 0 }, 'lin'], [3, home, 'out']] },
    { name: 'air', base: S, keys: [[0, { lf: [0.13, 0.42, 0.1], rf: [-0.13, 0.42, -0.1] }], [1, { hp: [0, 0.06, 0.02], hr: [-28, 10, 0], cr: [6, 0, 0], hd: [14, 0, 0], rf: [-0.03, 0.42, 0.78], rfr: [10, 0, 0], lf: [0.12, 0.66, 0.12], lfr: [50, 0, 0], lh: [0.34, 1.5, -0.1], rh: [-0.34, 1.46, -0.06], le: [1, 0.3, -0.4], re: [-1, 0.3, -0.4], tl: [16, 0, 6], jaw: 10 }, 'out'], [2, {}], [3, { ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1] }]] },
    { name: 'special', base: S, keys: [[0, {}], [0.16, { ...seal, hp: [0, -0.22, 0] }], [0.5, { hp: [0, -0.02, -0.06], hr: [-8, -40, 0], hd: [6, -8, 0], lf: [0.1, 0.24, 0.26], rf: [-0.13, 0.22, -0.18], lfr: [20, 0, 0], tl: [-6, 0, 8] }, 'out'], [0.76, { hp: [0, -0.38, -0.06], hr: [30, -50, 0], hd: [4, 0, 0], lh: [0.2, 1.0, 0.26], rh: [-0.34, 1.0, -0.3], re: [-0.6, 0.6, -0.6], lf: [0.1, 0.1, 0.32], rf: [-0.14, 0.14, -0.44], rfr: [46, -20, 0], lfr: [0, 0, 0] }],
      [1, { ...palm, hp: [0, -0.2, 0.18], hr: [26, 20, 0], rh: [0.02, 1.2, 0.94], lh: [0.12, 1.36, 0.8], le: [1, 0.2, 0], rf: [-0.12, 0.24, -0.5], jaw: 24, tl: [6, 0, 6] }, 'in'], [2, { rh: [-0.26, 1.36, 0.74], lh: [0.34, 1.06, 0.66], hp: [0, -0.16, 0.2] }], [2.45, { hp: [0, -0.24, 0.04], rh: [-0.1, 1.2, 0.36], lh: [0.12, 1.3, 0.4], jaw: 0 }], [3, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.3, { ...seal, hp: [0, -0.2, 0], hd: [10, -10, 0] }], [0.72, { ...seal, hp: [0, 0.0, -0.02], hr: [-6, -30, 0], hd: [-16, -6, 0], tl: [-34, 0, 10], jaw: 26 }],
      [1, { ...palm, tl: [6, 0, 6] }, 'in'], [2, {}], [3, { hp: [0, -0.14, 0.16], ...jab }, 'in'], [4, {}], [5, palm, 'in'], [6, {}], [7, kick, 'in'], [8, {}],
      [8.45, { hp: [0, -0.3, 0.02], hr: [18, -80, 0], cr: [0, -10, 0], hd: [6, -16, 0], rf: S.rf, rfr: S.rfr, lfr: S.lfr, rk: S.rk, lh: [0.2, 1.1, 0.3], rh: [-0.3, 1.0, -0.1], tl: [20, 20, 0] }],
      [9, { ...back, hp: [0, 0.04, 0.2], hr: [2, 180, 0], tl: [0, 0, 0], jaw: 40 }, 'in'], [10, { hr: [-4, 220, 0], hd: [2, 206, 0], tl: [-24, -10, 0] }, 'out'], [10.5, { hr: [6, 268, 0], hd: [4, 310, 0], lf: [0.0, 0.1, 0.3], rf: [-0.05, 0.14, -0.3], lk: [0.6, 0, 0.6], rk: [-0.6, 0, 0.4], lfr: [0, 270, 0], rfr: [16, 240, 0], jaw: 0 }, 'lin'], [11, home, 'out']] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.1, 0.14], hr: [6, -12, 0], lh: [0.12, 1.5, 0.6], rh: [-0.12, 1.5, 0.58], le: [1, -0.5, 0], re: [-1, -0.5, 0] }, 'out'], [2, {}],
      [2.45, { hp: [0, -0.34, 0.02], hr: [-34, -8, 0], cr: [6, 0, 0], hd: [6, 0, 0], rf: [-0.08, 0.66, 0.46], rk: [-0.3, 0.6, 1], rfr: [-30, 0, 0], lh: [0.12, 1.24, 0.5], rh: [-0.12, 1.24, 0.5], tl: [0, 0, 6] }], [2.75, { hp: [0, -0.26, 0.04], hr: [-24, 0, 0], rf: [-0.04, 1.02, 0.82], lh: [0.3, 1.2, 0.1], rh: [-0.3, 1.2, 0.1], jaw: 16 }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.4, { hp: [0, -0.24, 0], hr: [10, -76, 0], tl: [10, 20, 0] }], [0.95, { hp: [0, -0.03, 0], hr: [0, 324, 0], sr: [0, 0, 0], cr: [-2, 0, 0], hd: [0, 324, 0], lf: [0.1, 0.1, 0.08], rf: [-0.1, 0.1, -0.06], lk: [0.1, 0, 1], rk: [-0.2, 0, 1], lfr: [0, 350, 0], rfr: [0, 310, 0], ...seal, tl: [-10, 0, 6] }, 'io'], [1.6, { hd: [-6, 330, 6], tl: [-34, 0, 9] }], [2.3, { hd: [6, 322, -4], tl: [-26, 0, 8] }]] },
  ];
}
export const CLIPS: Record<string, () => Clip[]> = { ragnar: ragnarClips, fenrir: fenrirClips, brutus: brutusClips, kitsune: kitsuneClips };
