/**
 * Animasi ditulis sebagai target tangan/kaki + rotasi badan, lalu IK dua tulang dipanggang ke rotasi sendi.
 * Klip serangan memakai satuan penanda: 0 = mulai, 1..2 = window aktif pertama, 3..4 = kedua, dst, angka terakhir = selesai.
 * Client memetakan tick simulasi ke penanda, jadi gambar selalu cocok dengan frame data.
 */
import { add, cross, dot, len, mix, mul, norm, sub, type V3 } from './sculpt.ts';
import { HAMMER, PARENT, REST as BASE, RESTS } from './fighters.ts';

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
  spin?: number; // putaran pada poros badan, setelah hr; untuk berguling saat badan mendatar
  gw?: V3; // gada [kiri di tangan, kanan di tangan, digeser ke samping badan]; 0 = tersandang di punggung. Hanya untuk King
  gl?: V3; gr?: V3; // arah gada kiri / kanan dari genggaman ke kepalanya, saat di tangan
  wg?: V3; // sayap [ke belakang, naik, lipatan ujung]; hanya untuk petarung bersayap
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
export function solve(p: Pose, time = 0, sway = 1): { rot: Record<string, Q>; hips: V3; pos: Record<string, V3> } {
  const w: Record<string, Q> = {}, at: Record<string, V3> = {};
  const child = (b: string) => { const q = PARENT[b]!; at[b] = add(at[q], rot(w[q], sub(REST[b], REST[q]))); };
  at.hips = add(REST.hips, [p.hp[0], p.hp[1] * REST.hips[1], p.hp[2]]); // pinggul turun sebanding panjang kaki
  w.hips = p.spin ? qmul(euler(p.hr), axis([0, 1, 0], p.spin)) : euler(p.hr);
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
  if (REST.wingL && p.wg) for (const s of [1, -1]) {
    const [back, up, fold] = p.wg, id = s > 0 ? 'L' : 'R', beat = Math.sin(time * Math.PI * 2) * 2.5 * sway;
    w[`wing${id}`] = qmul(w.chest, euler([0, s * back, s * (up + beat)]));
    w[`wingTip${id}`] = qmul(w[`wing${id}`], euler([0, 0, -s * (fold - beat)]));
  }
  // Gada: menempel di punggung, atau mengikuti telapak tangan dengan arah yang ditulis di pose.
  const pos: Record<string, V3> = {};
  if (REST.hammerL && p.gw) for (const s of ['L', 'R'] as const) {
    const id = `hammer${s}`, x = s === 'L' ? 1 : -1, k = p.gw[s === 'L' ? 0 : 1], side = p.gw[2];
    child(id); child(`lowerArm${s}`); child(`hand${s}`);
    const rest = add(at[id], rot(w.chest, mul([x * 0.2, 0.02, 0.32], side))), palm = add(at[`hand${s}`], rot(w[`hand${s}`], [x * 0.075, -0.014, 0]));
    at[id] = mix(rest, palm, k);
    w[id] = nlerp(qmul(w.chest, axis([0, 0, 1], -x * side * 24)), arc(norm([x * HAMMER[0], HAMMER[1], HAMMER[2]]), norm(s === 'L' ? p.gl! : p.gr!)), k);
    pos[id] = rot(qinv(w.chest), sub(at[id], at.chest));
    w[`hammerTip${s}`] = w[id];
  }
  const out: Record<string, Q> = {};
  for (const b of Object.keys(REST)) out[b] = PARENT[b] ? qmul(qinv(w[PARENT[b]!]), w[b]) : w[b];
  return { rot: out, hips: at.hips, pos };
}
/** Putaran terpendek dari arah a ke arah b. */
const arc = (a: V3, b: V3): Q => { const c = cross(a, b), q: Q = [c[0], c[1], c[2], 1 + dot(a, b) + 1e-5], l = Math.hypot(...q); return q.map((v) => v / l) as Q; };
function nlerp(a: Q, b: Q, t: number): Q {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => v * (1 - t) + b[i] * s * t) as Q, l = Math.hypot(...q);
  return q.map((v) => v / l) as Q;
}

export interface Baked { name: string; times: number[]; rot: Record<string, number[]>; hips: number[]; /** Letak tulang yang berpindah selain pinggul (gada). */ pos: Record<string, number[]> }
export function bake(c: Clip, rest = BASE): Baked {
  REST = rest;
  const BONES = Object.keys(REST);
  const full: { t: number; p: Pose; e: Ease }[] = [];
  let cur = c.base;
  for (const [t, p, e] of c.keys) { cur = { ...cur, ...p }; full.push({ t, p: cur, e: e ?? 'io' }); }
  const end = full.at(-1)!.t, n = Math.max(2, Math.round(end * (c.rate ?? 24)));
  const out: Baked = { name: c.name, times: [], rot: Object.fromEntries(BONES.map((b) => [b, []])), hips: [], pos: {} };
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
    for (const [b, v] of Object.entries(s.pos)) (out.pos[b] ??= []).push(...v);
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
// ─────────────────────── Nox: Assassin ───────────────────────
const NOX: Pose = {
  hp: [0, -0.21, 0], hr: [16, -52, 0], sr: [8, -4, 0], cr: [8, 0, 0], hd: [2, -14, 0],
  lh: [0.16, 1.2, 0.5], rh: [-0.26, 1.02, 0.12], le: [0.9, -0.6, 0], re: [-0.9, -0.1, -0.5],
  lf: [0.08, 0.1, 0.38], rf: [-0.16, 0.13, -0.36], lk: [0.2, 0, 1], rk: [-0.6, 0, 1], lfr: [0, -12, 0], rfr: [26, -60, 0], tl: [4, 10, 10], jaw: 0, loc: 0,
};
function noxClips(): Clip[] {
  const S = NOX;
  const rakeR: P = { hp: [0, -0.16, 0.16], hr: [16, 30, 0], cr: [6, 24, 0], hd: [6, 0, 0], rh: [0.04, 1.42, 0.84], re: [-1, 0, 0], lh: [0.24, 1.14, 0.12], rfr: [38, 6, 0] };
  const rakeL: P = { hp: [0, -0.17, 0.14], hr: [14, -70, 0], cr: [8, -18, 0], hd: [6, -8, 0], lh: [0.0, 1.44, 0.86], le: [1, 0, 0], rh: [-0.26, 1.06, 0.06] };
  const coil: P = { hp: [0, -0.44, -0.04], hr: [40, -48, 0], sr: [10, 0, 0], hd: [-2, -4, 0], lh: [0.24, 0.76, 0.3], rh: [-0.4, 0.98, -0.32], re: [-0.6, 0.6, -0.8], lf: [0.1, 0.1, 0.34], rf: [-0.15, 0.14, -0.46], rfr: [50, -24, 0], tl: [-16, 10, 0] };
  const rush: P = { hp: [0, -0.34, 0.14], hr: [52, 0, 0], sr: [6, 0, 0], cr: [2, 0, 0], hd: [2, 0, 0], lh: [0.3, 1.02, -0.3], rh: [-0.32, 1.0, -0.34], le: [0.7, 0.6, -0.6], re: [-0.7, 0.6, -0.6], lf: [0.1, 0.24, 0.36], rf: [-0.1, 0.34, -0.56], rfr: [74, 0, 0], tl: [44, 0, 0] };
  return [
    ...shared(S, 0.5, 0.014),
    { name: 'light', base: S, keys: [[0, {}], [0.5, { lh: [0.3, 1.5, 0.36], hr: [14, -40, 0] }], [1, rakeL, 'in'], [2, { lh: [-0.14, 1.28, 0.76] }], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.5, { hr: [14, -60, 0], rh: [-0.42, 1.6, 0.16], re: [-1, 0.2, -0.3] }], [1, { ...rakeR, rh: [-0.06, 1.52, 0.82] }, 'in'], [2, { rh: [0.26, 1.18, 0.7], cr: [8, 34, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.62, { ...coil, hp: [0, -0.36, 0] }], [1, { hp: [0, -0.32, 0.24], hr: [30, 24, 0], sr: [6, 0, 0], cr: [4, 22, 0], hd: [-2, 0, 0], rh: [0.03, 1.14, 0.98], re: [-1, 0.1, 0], lh: [0.34, 1.06, -0.18], le: [0.8, 0.4, -0.6], lf: [0.1, 0.1, 0.52], rf: [-0.12, 0.16, -0.5], rfr: [58, 0, 0], jaw: 14, tl: [30, -10, 0] }, 'in'], [2, {}], [2.4, { hp: [0, -0.3, 0.1], rh: [-0.06, 1.1, 0.6], jaw: 0 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.13, 0.42, 0.1], rf: [-0.13, 0.42, -0.1] }], [0.6, { hr: [-10, 0, 0], lh: [0.34, 1.86, 0.1], rh: [-0.34, 1.86, 0.06], le: [1, 0, -0.4], re: [-1, 0, -0.4] }], [1, { hp: [0, 0.04, 0.1], hr: [40, 0, 0], cr: [8, 0, 0], hd: [-6, 0, 0], lh: [0.16, 1.2, 0.8], rh: [-0.16, 1.2, 0.8], le: [1, 0.2, 0], re: [-1, 0.2, 0], lf: [0.12, 0.5, -0.24], rf: [-0.12, 0.44, -0.36], lfr: [60, 0, 0], rfr: [64, 0, 0], jaw: 24, tl: [30, 0, 0] }, 'in'], [2, { lh: [0.08, 0.88, 0.66], rh: [-0.08, 0.88, 0.66] }], [3, { ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1] }]] },
    // 1..2 cakaran kanan, 3..4 cakaran kiri ke atas.
    { name: 'special', base: S, keys: [[0, {}], [0.24, coil, 'out'], [0.8, rush], [1, { ...rakeR, hp: [0, -0.22, 0.18], hr: [24, 22, 0], rh: [-0.1, 1.6, 0.8], jaw: 18 }, 'in'], [2, { rh: [0.3, 1.1, 0.66], cr: [10, 34, 0] }], [2.55, { hp: [0, -0.4, 0.04], hr: [26, 40, 0], cr: [8, 16, 0], lh: [0.2, 0.66, 0.24], le: [0.8, 0.3, -0.8], rh: [0.04, 1.2, 0.44] }],
      [3, { hp: [0, -0.1, 0.18], hr: [2, -46, 0], cr: [-6, -18, 0], hd: [-12, -4, 0], lh: [0.0, 1.36, 0.88], le: [0.8, -0.8, 0], rh: [-0.34, 1.16, -0.1], re: S.re, jaw: 28 }, 'in'], [4, { hp: [0, 0.04, 0.18], hr: [-8, -56, 0], cr: [-12, -20, 0], hd: [-24, -4, 0], lh: [-0.02, 2.04, 0.46], lf: [0.1, 0.18, 0.3], lfr: [40, 0, 0], tl: [60, 0, 6] }, 'out'], [4.45, { lh: [0.12, 1.6, 0.44], hp: [0, -0.12, 0.06], jaw: 0 }], [5, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.45, { ...coil, lh: [0.1, 1.3, 0.34], rh: [-0.1, 1.3, 0.34], le: [1, -0.4, 0], re: [-1, -0.4, 0], hp: [0, -0.3, 0], hr: [20, -30, 0], hd: [18, -6, 0] }], [0.86, rush], [1, { ...rush, rh: [0.02, 1.2, 0.9], re: [-1, 0.2, 0], hr: [40, 24, 0], jaw: 24 }, 'in'], [2, { rh: [0.42, 1.1, 0.3], hr: [36, 44, 0] }], [2.5, coil], [2.9, rush],
      [3, { ...rush, lh: [-0.02, 1.24, 0.9], le: [1, 0.2, 0], hr: [40, -30, 0], jaw: 24 }, 'in'], [4, { lh: [-0.42, 1.1, 0.3], hr: [36, -50, 0] }],
      [4.6, { ...coil, lh: [0.5, 1.7, -0.2], rh: [-0.5, 1.7, -0.2], le: [1, 0.3, -0.4], re: [-1, 0.3, -0.4], hp: [0, -0.3, 0], hr: [10, 0, 0], jaw: 34 }],
      [5, { hp: [0, -0.12, 0.22], hr: [24, 0, 0], cr: [8, 0, 0], hd: [-4, 0, 0], lh: [0.2, 1.5, 0.84], rh: [-0.2, 1.5, 0.84], le: [1, 0.3, 0], re: [-1, 0.3, 0], lf: [0.12, 0.1, 0.4], rf: [-0.14, 0.18, -0.4], rfr: [56, 0, 0], jaw: 44, tl: [40, 0, 0] }, 'in'], [6, { lh: [-0.2, 1.0, 0.66], rh: [0.2, 1.0, 0.66], hr: [34, 0, 0], hp: [0, -0.24, 0.2] }], [6.4, { hp: [0, -0.3, 0.08], jaw: 10 }], [7, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.1, 0.16], hr: [10, -10, 0], lh: [0.12, 1.5, 0.58], rh: [-0.12, 1.52, 0.54], le: [1, -0.5, 0], re: [-1, -0.5, 0] }, 'out'], [2, { hp: [0, -0.06, 0.18], lh: [0.02, 1.54, 0.52], rh: [-0.14, 1.6, 0.4] }],
      [2.45, { hp: [0, -0.02, 0.02], hr: [-14, -40, 0], cr: [-8, -10, 0], hd: [-8, -6, 0], lh: [0.04, 1.6, 0.36], rh: [-0.18, 1.62, 0.3], jaw: 20 }], [2.72, { hp: [0, -0.34, 0.12], hr: [34, 36, 0], cr: [10, 18, 0], lh: [0.2, 0.86, 0.68], rh: [0.0, 0.92, 0.76] }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.45, { ...coil }], [1.0, { hp: [0, -0.04, 0], hr: [2, -30, 0], sr: [0, 0, 0], cr: [-4, 0, 0], hd: [10, -34, 0], lh: [0.12, 1.3, 0.28], rh: [-0.02, 1.36, 0.32], le: [1, -0.4, 0], re: [-1, -0.4, 0], lf: [0.12, 0.1, 0.12], rf: [-0.14, 0.1, -0.1], lfr: [0, 0, 0], rfr: [0, -40, 0], tl: [20, 0, 8] }, 'out'], [1.6, { lh: [0.36, 1.02, 0.2], rh: [-0.36, 1.02, 0.18], le: [1, 0, -0.5], re: [-1, 0, -0.5], hd: [-10, -40, 0], jaw: 24 }, 'in'], [2.4, { hd: [0, -46, 4], jaw: 0, tl: [10, 14, 10] }]] },
  ];
}
// ─────────────────────── Aeris: Aerial ───────────────────────
const AERIS: Pose = {
  hp: [0, -0.07, 0], hr: [4, -44, 0], sr: [4, -4, 0], cr: [2, -2, 0], hd: [6, -14, 0],
  lh: [0.14, 1.42, 0.46], rh: [-0.18, 1.3, 0.24], le: [0.6, -1, 0], re: [-0.8, -0.8, 0],
  lf: [0.07, 0.1, 0.26], rf: [-0.14, 0.12, -0.26], lk: [0.15, 0, 1], rk: [-0.5, 0, 1], lfr: [0, -8, 0], rfr: [16, -52, 0], tl: [0, 6, 0], jaw: 0, loc: 0,
  wg: [58, -4, 62],
};
/** Sayap untuk klip bersama: [klip]: nilai wg tiap key. */
const wingbeat = (clips: Clip[], w: Record<string, V3[]>) => clips.map((c) => (w[c.name] ? { ...c, keys: c.keys.map(([t, p, e], i): Key => [t, { ...p, wg: w[c.name][Math.min(i, w[c.name].length - 1)] }, e]) } : c));
function aerisClips(): Clip[] {
  const S = AERIS, fold = S.wg!, open: V3 = [22, 22, 6], high: V3 = [48, 52, 4], flat: V3 = [-22, -6, 24], sweep: V3 = [-62, 4, 8], down: V3 = [16, -46, 10];
  const poised: P = { lh: [0.4, 1.36, 0.16], rh: [-0.4, 1.32, 0.08], le: [0.8, -0.5, -0.6], re: [-0.8, -0.5, -0.6] };
  const strike: P = { hp: [0, -0.08, 0.14], hr: [8, -62, 0], cr: [4, -16, 0], lh: [0.0, 1.5, 0.92], le: [1, -0.3, 0], rh: [-0.2, 1.3, 0.12] };
  const dive: P = { hr: [-34, -4, 0], cr: [12, 0, 0], hd: [18, 0, 0], lf: [0.09, 0.34, 0.72], rf: [-0.09, 0.42, 0.62], lk: [0.1, 0.6, 1], rk: [-0.1, 0.6, 1], lfr: [-26, 0, 0], rfr: [-22, 0, 0], ...poised, tl: [-20, 0, -6], jaw: 14 };
  return [
    ...wingbeat(shared(S, 0.42, 0.022), {
      idle: [fold, [54, 0, 58], fold], run: [[66, 2, 40]], backdash: [fold, open, [40, 8, 30], fold], jump: [[50, -20, 30], down, [28, 16, 8], [44, 30, 20]],
      block: [fold, [64, 8, 66], [64, 8, 66]], hit: [fold, [30, 10, 34], [40, 4, 44], fold], hitHeavy: [fold, [26, 24, 24], [36, 12, 34], fold],
      launched: [[30, 10, 30], [-8, 24, 10], [-16, 10, 14]], knockdown: [[-16, 10, 14], flat, [-18, 6, 24], flat, flat], getup: [flat, [30, 10, 40], [48, 6, 50], fold], grabbed: [fold, [24, 26, 20], [34, 34, 14]], defeat: [fold, [50, -20, 44], [48, -24, 44]],
    }),
    { name: 'light', base: S, keys: [[0, {}], [0.45, { lh: [0.2, 1.46, 0.3], wg: [66, 4, 56] }], [1, strike, 'in'], [2, {}], [3, { ...S }]] },
    // Badan berputar, sayap kanan menyapu ke depan.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hr: [4, -64, 0], cr: [2, -12, 0], wg: [78, 14, 30], rh: [-0.34, 1.4, -0.06] }], [1, { hp: [0, -0.08, 0.16], hr: [10, 44, 0], cr: [6, 30, 0], hd: [6, 0, 0], rh: [-0.02, 1.46, 0.66], re: [-1, 0.2, 0], lh: [0.24, 1.26, 0.06], rfr: [34, 10, 0], wg: [-34, 2, 4], jaw: 12 }, 'in'], [2, { hr: [10, 58, 0], wg: [-58, -6, 6] }], [2.5, { hr: [6, 10, 0], cr: [2, 6, 0], wg: [20, 0, 36], jaw: 0 }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.02, -0.02], hr: [-8, -20, 0], rf: [-0.1, 0.72, 0.32], rk: [-0.2, 0.6, 1], rfr: [10, 0, 0], lfr: [0, 20, 0], ...poised, wg: high }], [1, { hp: [0, 0.02, 0.1], hr: [-26, 14, 0], sr: [-4, 0, 0], hd: [12, 0, 0], rf: [-0.02, 1.24, 0.98], rk: [-0.2, 0.8, 0.6], rfr: [-50, 10, 0], lfr: [18, 40, 0], wg: down, jaw: 18, tl: [-16, 0, 0] }, 'in'], [2, { wg: [18, -54, 12] }], [2.45, { hp: [0, -0.04, 0.06], hr: [-4, 0, 0], rf: [-0.12, 0.4, 0.3], rfr: [0, 0, 0], lfr: [0, 0, 0], wg: [44, 0, 40], jaw: 0 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.13, 0.42, 0.1], rf: [-0.13, 0.42, -0.1], wg: open }], [1, { ...dive, hp: [0, 0.05, 0.0], wg: high }, 'out'], [2, { wg: [58, 58, 2] }], [3, { ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1], wg: open }]] },
    // 1..2 sayap menyapu, 3..4 gelombang lepas ke depan.
    { name: 'special', base: S, keys: [[0, {}], [0.35, { hp: [0, -0.3, -0.02], hr: [24, -40, 0], hd: [-4, -6, 0], ...poised, wg: [70, 10, 20] }], [0.75, { hp: [0, 0.05, -0.02], hr: [-14, -20, 0], cr: [-12, 0, 0], hd: [2, 0, 0], lf: [0.1, 0.32, 0.16], rf: [-0.12, 0.24, -0.2], lfr: [40, 0, 0], rfr: [50, -20, 0], lh: [0.5, 1.66, -0.12], rh: [-0.5, 1.66, -0.12], le: [1, 0, -0.4], re: [-1, 0, -0.4], wg: [56, 44, 2], jaw: 20 }, 'out'],
      [1, { hr: [18, 0, 0], cr: [14, 0, 0], hd: [2, 0, 0], lh: [0.26, 1.34, 0.74], rh: [-0.26, 1.34, 0.74], le: [1, 0, 0], re: [-1, 0, 0], wg: [-30, 14, 2], jaw: 30 }, 'in'], [2, { wg: sweep, lh: [0.08, 1.24, 0.72], rh: [-0.08, 1.24, 0.72] }, 'out'], [3, { wg: [-70, -10, 8], hr: [24, 0, 0] }], [4, { jaw: 14 }],
      [4.4, { hp: [0, -0.24, 0], hr: [16, -20, 0], cr: [4, 0, 0], lf: S.lf, rf: S.rf, lfr: S.lfr, rfr: S.rfr, ...poised, wg: [14, 12, 24], jaw: 0 }], [5, { ...S }]] },
    { name: 'ultimate', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.24, -0.06], hr: [14, -58, 0], ...poised, hd: [-10, -6, 0], wg: high, jaw: 38 }], [1, { ...strike, hp: [0, -0.1, 0.18], wg: [30, 10, 20], jaw: 20 }, 'in'], [2, {}],
      [2.45, { hp: [0, -0.3, 0], hr: [20, -20, 0], cr: [4, 0, 0], ...poised, wg: [60, 48, 4], jaw: 0 }], [3, { hp: [0, 0.04, 0], hr: [4, 0, 0], cr: [-6, 0, 0], hd: [18, 0, 0], lf: [0.1, 0.24, -0.06], rf: [-0.12, 0.3, -0.16], lfr: [54, 0, 0], rfr: [56, 0, 0], lh: [0.42, 1.2, 0.3], rh: [-0.42, 1.2, 0.3], wg: [-24, -28, 6], jaw: 30 }, 'out'], [4, { wg: [-34, -36, 8] }],
      [4.6, { wg: [40, 50, 2], lh: [0.46, 1.6, 0.0], rh: [-0.46, 1.6, 0.0], jaw: 10 }], [5, { wg: [-28, -24, 6], lh: [0.36, 1.14, 0.34], rh: [-0.36, 1.14, 0.34], jaw: 34 }, 'in'], [6, { wg: [-36, -34, 8] }],
      [6.5, { hp: [0, 0.1, 0], hr: [-10, 0, 0], lf: [0.1, 0.6, 0.3], rf: [-0.1, 0.56, 0.24], lfr: [10, 0, 0], rfr: [10, 0, 0], wg: [52, 56, 2], ...poised }], [7, { ...dive, hp: [0, -0.02, 0.06], lf: [0.12, 0.12, 0.5], rf: [-0.12, 0.12, 0.42], lfr: [-8, 0, 0], rfr: [-8, 0, 0], wg: [44, 60, 2], jaw: 44 }, 'in'], [8, { hp: [0, -0.42, 0.06], hr: [24, 0, 0], cr: [10, 0, 0], hd: [-4, 0, 0], lf: [0.18, 0.1, 0.26], rf: [-0.18, 0.12, -0.16], lfr: [0, 10, 0], rfr: [20, -20, 0], lh: [0.42, 0.9, 0.4], rh: [-0.42, 0.9, 0.36], wg: [10, 8, 6] }, 'out'], [8.5, { hp: [0, -0.3, 0], wg: [34, 6, 30], jaw: 6 }], [9, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.06, 0.14], hr: [6, -8, 0], lh: [0.13, 1.52, 0.62], rh: [-0.13, 1.52, 0.6], le: [1, -0.4, 0], re: [-1, -0.4, 0], wg: open }, 'out'], [2, {}],
      [2.45, { hp: [0, 0.03, 0], hr: [-10, -10, 0], cr: [-10, 0, 0], hd: [-14, 0, 0], lh: [0.2, 1.9, 0.4], rh: [-0.2, 1.9, 0.4], wg: high, jaw: 26 }], [2.72, { hp: [0, -0.2, 0.12], hr: [28, 10, 0], cr: [12, 0, 0], hd: [4, 0, 0], lh: [0.2, 0.96, 0.8], rh: [-0.2, 0.96, 0.8], wg: [-40, -10, 6] }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.22, 0], hr: [22, -24, 0], cr: [14, 0, 0], hd: [24, -14, 0], lh: [0.12, 1.2, 0.34], rh: [-0.12, 1.2, 0.34], le: [1, 0, 0], re: [-1, 0, 0], wg: [70, -10, 50] }], [1.0, { hp: [0, 0, 0], hr: [-4, -30, 0], sr: [-4, 0, 0], cr: [-12, 0, 0], hd: [-24, -30, 0], lh: [0.62, 1.52, 0.02], rh: [-0.62, 1.52, 0.02], le: [0.6, -1, -0.3], re: [-0.6, -1, -0.3], lf: [0.12, 0.1, 0.12], rf: [-0.14, 0.1, -0.1], rfr: [0, -40, 0], wg: [6, 26, 2], jaw: 40 }, 'out'], [1.5, { wg: [18, 40, 0] }], [2.0, { wg: [4, 20, 4], jaw: 30 }], [2.6, { hd: [0, -40, 0], cr: [-2, 0, 0], lh: [0.3, 1.02, 0.12], rh: [-0.3, 1.02, 0.08], le: [1, 0, -0.5], re: [-1, 0, -0.5], wg: [40, 8, 36], jaw: 0 }]] },
  ];
}
// ─────────────────────── Krok: Grappler ───────────────────────
const KROK: Pose = {
  hp: [0, -0.13, 0], hr: [17, -24, 0], sr: [6, -4, 0], cr: [2, -4, 0], hd: [2, -10, 0],
  lh: [0.28, 1.26, 0.54], rh: [-0.3, 1.2, 0.42], le: [1, -0.7, 0], re: [-1, -0.7, 0],
  lf: [0.19, 0.1, 0.26], rf: [-0.25, 0.1, -0.2], lk: [0.6, 0, 1], rk: [-0.9, 0, 1], lfr: [0, 8, 0], rfr: [4, -38, 0], tl: [22, 12, 2], jaw: 5, loc: 0, spin: 0,
};
/** Nilai ekor untuk klip bersama: ekor setebal ini tidak boleh menembus lantai. */
const tailed = (clips: Clip[], w: Record<string, V3[]>) => clips.map((c) => (w[c.name] ? { ...c, keys: c.keys.map(([t, p, e], i): Key => [t, { ...p, tl: w[c.name][Math.min(i, w[c.name].length - 1)] }, e]) } : c));
function krokClips(): Clip[] {
  const S = KROK, T = S.tl;
  const wide: P = { lh: [0.62, 1.34, 0.1], rh: [-0.62, 1.34, 0.06], le: [1, -0.4, -0.6], re: [-1, -0.4, -0.6] };
  // Menerkam: badan condong rata, moncong lurus ke depan.
  const lunge: P = { hp: [0, -0.26, 0.2], hr: [50, 0, 0], sr: [8, 0, 0], cr: [4, 0, 0], hd: [6, 0, 0], lh: [0.5, 1.0, 0.5], rh: [-0.5, 1.0, 0.46], le: [1, 0, -0.3], re: [-1, 0, -0.3], lf: [0.2, 0.1, 0.42], rf: [-0.22, 0.16, -0.46], rfr: [56, -10, 0], tl: [40, 0, 0] };
  const gape: P = { ...wide, hp: [0, -0.3, -0.06], hr: [22, -18, 0], cr: [-8, 0, 0], hd: [-22, -4, 0], jaw: 46, tl: [10, 14, 0] };
  // Berguling: badan mendatar di udara, kaki terjulur, moncong searah badan.
  const roll: P = { loc: 1, hp: [0, -0.16, 0.12], hr: [84, 0, 0], sr: [2, 0, 0], cr: [0, 0, 0], hd: [-74, 0, 0], lh: [0.24, 1.62, 0.46], rh: [-0.24, 1.6, 0.46], le: [1, 0, 0], re: [-1, 0, 0], lf: [0.17, 0.16, -0.12], rf: [-0.17, 0.2, 0.06], lk: [0.2, 0, 1], rk: [-0.2, 0, 1], lfr: [46, 0, 0], rfr: [46, 0, 0], tl: [104, 0, 0], jaw: 4 };
  return [
    ...tailed(shared(S, 0.32, 0.014), {
      jump: [T, [40, 0, 0], [54, 0, 2], [24, 0, 0]], backdash: [T, [44, 0, 0], T, T], launched: [[40, 0, 0], [70, 10, 6], [96, 26, 6]], knockdown: [[96, 26, 6], [92, 34, 4], [100, 34, 4], [92, 34, 4], [92, 34, 4]],
      getup: [[92, 34, 4], [30, 30, 0], [26, 14, 2], T], defeat: [T, [36, 20, -4], [36, 24, -4]], grabbed: [T, [50, 0, 4], [40, 20, 4]],
    }).map((c) => (c.name === 'getup' ? { ...c, keys: c.keys.map(([t, p, e]): Key => [t, t > 0.3 && t < 0.5 ? { ...p, loc: 0, hp: [0, -0.46, -0.08], lf: [0.2, 0.1, 0.28], rf: [-0.24, 0.12, -0.24] } : p, e]) } : c)),
    { name: 'light', base: S, keys: [[0, {}], [0.5, { hr: [15, -6, 0], cr: [2, 8, 0], lh: [0.62, 1.5, 0.3], le: [1, 0, -0.4] }], [1, { hp: [0, -0.13, 0.13], hr: [16, -50, 0], cr: [4, -16, 0], lh: [0.02, 1.4, 0.96], le: [1, 0.1, 0], rh: [-0.34, 1.2, 0.26] }, 'in'], [2, { lh: [-0.22, 1.3, 0.8], cr: [4, -24, 0] }], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.12, -0.06], hr: [2, -10, 0], sr: [-6, 0, 0], cr: [-10, 0, 0], hd: [-34, -4, 0], lh: [0.42, 1.3, 0.34], rh: [-0.42, 1.28, 0.26], jaw: 0 }], [1, { hp: [0, -0.15, 0.22], hr: [36, 0, 0], sr: [10, 0, 0], cr: [10, 0, 0], hd: [30, 0, 0], lh: [0.5, 1.08, 0.12], rh: [-0.5, 1.06, 0.06], le: [1, 0.2, -0.6], re: [-1, 0.2, -0.6], rfr: [34, -10, 0], tl: [46, 0, 0] }, 'in'], [2, { hd: [38, 0, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.16, -0.02], hr: [14, -66, 0], cr: [0, -18, 0], hd: [2, -14, 0], rh: [-0.72, 1.4, -0.3], re: [-0.6, -0.4, -1], lh: [0.24, 1.3, 0.44], jaw: 20 }], [0.88, { hr: [14, -10, 0], cr: [0, -4, 0], rh: [-0.86, 1.46, 0.36], re: [-0.8, -0.6, 0] }, 'in'],
      [1, { hp: [0, -0.1, 0.18], hr: [14, 24, 0], cr: [2, 14, 0], hd: [2, 0, 0], rh: [-0.34, 1.47, 0.92], re: [-1, 0.1, 0], lh: [0.42, 1.12, 0.0], le: [1, 0, -0.6], rf: [-0.2, 0.14, -0.3], rfr: [40, 10, 0], jaw: 30, tl: [30, -20, 0] }, 'lin'], [2, { hr: [14, 62, 0], cr: [4, 26, 0], rh: [0.34, 1.4, 0.78], tl: [30, -40, 0] }, 'lin'], [2.45, { hp: [0, -0.16, 0.08], hr: [18, 30, 0], cr: [2, 8, 0], rh: [0.1, 1.16, 0.6], jaw: 8 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.17, 0.4, 0.1], rf: [-0.17, 0.4, -0.1] }], [0.55, { ...wide, lh: [0.6, 1.8, 0.2], rh: [-0.6, 1.8, 0.16], hr: [-6, 0, 0], cr: [-10, 0, 0], jaw: 30 }], [1, { hp: [0, -0.02, 0.06], hr: [70, 0, 0], sr: [-4, 0, 0], cr: [-8, 0, 0], hd: [10, 0, 0], lh: [0.74, 1.0, 0.72], rh: [-0.74, 1.0, 0.72], le: [1, 0.3, 0], re: [-1, 0.3, 0], lf: [0.26, 0.72, -0.7], rf: [-0.26, 0.76, -0.68], lk: [0.4, -1, 0.4], rk: [-0.4, -1, 0.4], lfr: [80, 0, 0], rfr: [80, 0, 0], jaw: 34, tl: [74, 0, 0] }, 'in'], [2, { hr: [78, 0, 0] }], [3, { ...S, lf: [0.18, 0.24, 0.15], rf: [-0.2, 0.18, -0.1] }]] },
    // 1..2 rahang mengatup, 3..4 kepala menyentak dan melempar.
    { name: 'special', base: S, keys: [[0, {}], [0.62, gape, 'out'], [0.9, { ...lunge, hd: [-6, 0, 0], jaw: 50 }, 'in'], [1, { ...lunge, jaw: 9 }, 'in'], [2, { hd: [10, 0, 0], jaw: 7 }], [2.3, { hd: [4, 26, 16], cr: [4, 10, 0] }, 'lin'], [2.6, { hd: [4, -26, -16], cr: [4, -10, 0], hp: [0, -0.32, 0.1] }, 'lin'],
      [3, { hp: [0, -0.02, 0.14], hr: [2, 10, 0], sr: [-8, 0, 0], cr: [-14, 10, 0], hd: [-46, 12, 0], jaw: 40, ...wide, rfr: [20, -20, 0], tl: [44, 0, 0] }, 'in'], [4, { hd: [-52, 16, 0], hr: [-4, 14, 0] }, 'out'], [4.5, { hp: [0, -0.16, 0.04], hr: [12, -10, 0], sr: [2, 0, 0], cr: [0, 0, 0], hd: [-6, -6, 0], jaw: 12 }], [5, { ...S }]] },
    // 1..2 menerkam, 3..4 dan 5..6 berguling, 7..8 membanting.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.7, gape, 'out'], [0.92, { ...lunge, hd: [-6, 0, 0], jaw: 52 }, 'in'], [1, { ...lunge, jaw: 8 }, 'in'], [2, { hp: [0, -0.2, 0.2], hr: [62, 0, 0], jaw: 6, spin: 0 }],
      [2.5, { ...roll, spin: 170 }, 'lin'], [3, { spin: 300 }, 'lin'], [4, { spin: 392 }, 'lin'], [5, { spin: 660 }, 'lin'], [6, { spin: 752 }, 'lin'], [6.4, { ...roll, hp: [0, 0.02, 0.06], hr: [64, 0, 0], spin: 980 }, 'lin'],
      [6.7, { ...wide, loc: 0, spin: 1080, hp: [0, 0.12, 0.02], hr: [-14, 0, 0], sr: [-8, 0, 0], cr: [-14, 0, 0], hd: [-40, 0, 0], lh: [0.3, 1.9, 0.3], rh: [-0.3, 1.9, 0.26], lf: [0.2, 0.26, 0.2], rf: [-0.22, 0.22, -0.2], lk: S.lk, rk: S.rk, lfr: [30, 0, 0], rfr: [30, -20, 0], jaw: 10, tl: [60, 0, 4] }, 'out'],
      [7, { hp: [0, -0.46, 0.2], hr: [48, 0, 0], sr: [10, 0, 0], cr: [8, 0, 0], hd: [30, 0, 0], lh: [0.26, 0.34, 0.92], rh: [-0.26, 0.34, 0.9], lf: [0.24, 0.1, 0.24], rf: [-0.26, 0.1, -0.2], lfr: [0, 10, 0], rfr: [10, -30, 0], jaw: 36, tl: [46, 0, 0] }, 'in'], [8, { jaw: 44 }], [8.5, { hp: [0, -0.38, 0.12], hr: [36, -8, 0], hd: [10, -4, 0], lh: [0.3, 0.7, 0.7], rh: [-0.3, 0.7, 0.62], jaw: 12 }], [9, { ...S, spin: 1080 }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.12, 0.2], hr: [20, -4, 0], cr: [4, 0, 0], lh: [0.24, 1.28, 0.74], rh: [-0.24, 1.24, 0.72], le: [1, -0.2, 0], re: [-1, -0.2, 0], jaw: 16 }, 'out'], [2, { hp: [0, -0.24, 0.18], hr: [26, 0, 0], lh: [0.14, 1.04, 0.72], rh: [-0.14, 1.0, 0.72] }],
      [2.3, { hp: [0, 0.04, -0.04], hr: [-24, 0, 0], sr: [-6, 0, 0], cr: [-12, 0, 0], hd: [-20, 0, 0], lh: [0.2, 1.74, 0.5], rh: [-0.2, 1.7, 0.5], jaw: 42, tl: [66, 0, 4] }, 'out'], [2.6, { hp: [0, -0.4, 0.24], hr: [52, 0, 0], sr: [8, 0, 0], cr: [8, 0, 0], hd: [10, 0, 0], lh: [0.26, 0.6, 0.96], rh: [-0.26, 0.6, 0.94], rfr: [40, -20, 0], tl: [44, 0, 0] }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.2, 0], hr: [22, -30, 0], cr: [10, 0, 0], hd: [18, -20, 0], lh: [0.3, 1.1, 0.4], rh: [-0.3, 1.1, 0.36], jaw: 0 }], [1.0, { hp: [0, 0, 0], hr: [-4, -36, 0], sr: [-6, 0, 0], cr: [-12, 0, 0], hd: [-30, -30, 0], lh: [0.5, 1.82, 0.04], rh: [-0.5, 1.82, 0.0], le: [1, -0.6, -0.1], re: [-1, -0.6, -0.1], lf: [0.22, 0.1, 0.1], rf: [-0.24, 0.1, -0.1], jaw: 48, tl: [52, 0, 4] }, 'out'], [1.25, { jaw: 2 }, 'in'], [1.45, { jaw: 44 }], [1.65, { jaw: 2 }, 'in'], [2.1, { cr: [-4, 0, 0], hr: [2, -32, 0], hd: [-4, -34, 0], lh: [0.3, 0.98, 0.16], rh: [-0.3, 0.98, 0.12], le: [1, 0, -0.5], re: [-1, 0, -0.5], jaw: 4 }], [2.6, { hd: [2, -40, 4], tl: [30, 20, 4] }]] },
  ];
}
// ─────────────────────── Pandu: Kung Fu ───────────────────────
const PANDU: Pose = {
  hp: [0, -0.16, 0], hr: [4, -52, 0], sr: [4, -4, 0], cr: [2, 0, 0], hd: [2, -12, 0],
  lh: [0.07, 1.36, 0.44], rh: [-0.12, 1.08, 0.24], le: [0.5, -1, 0], re: [-1, -0.4, -0.2],
  lf: [0.06, 0.1, 0.34], rf: [-0.15, 0.1, -0.26], lk: [0.1, 0, 1], rk: [-0.6, 0, 1], lfr: [0, -12, 0], rfr: [6, -64, 0], tl: [-6, 12, -5], jaw: 0, loc: 0, spin: 0,
};
function panduClips(): Clip[] {
  const S = PANDU;
  const palm: P = { hp: [0, -0.2, 0.18], hr: [10, 28, 0], cr: [4, 24, 0], hd: [4, 0, 0], rh: [0.02, 1.28, 0.9], re: [-1, -0.4, 0], lh: [0.2, 1.18, 0.1], le: [0.8, -0.2, -0.8], lf: [0.08, 0.1, 0.44], rf: [-0.14, 0.12, -0.36], rfr: [34, -20, 0] };
  const twin: P = { hp: [0, -0.26, 0.2], hr: [12, 0, 0], sr: [2, 0, 0], cr: [2, 0, 0], hd: [2, 0, 0], lh: [0.09, 1.36, 0.88], rh: [-0.09, 1.1, 0.86], le: [1, -0.2, 0], re: [-1, -0.2, 0], lf: [0.12, 0.1, 0.46], rf: [-0.16, 0.12, -0.42], rfr: [40, -20, 0], jaw: 22, tl: [16, 0, -4] };
  const waist: P = { hp: [0, -0.32, -0.04], hr: [10, -62, 0], cr: [2, -10, 0], hd: [2, -8, 0], lh: [-0.02, 1.02, 0.24], rh: [-0.24, 0.98, 0.02], le: [0.6, -0.6, -0.4], re: [-1, 0, -0.7] };
  // Bangau: satu kaki terangkat, lengan terbuka seperti sayap.
  const crane: P = { lh: [0.52, 1.52, 0.12], rh: [-0.52, 1.5, 0.04], le: [0.6, -1, -0.2], re: [-0.6, -1, -0.2], lf: [0.03, 0.1, 0.02], rf: [-0.1, 0.5, 0.16], lk: [0.2, 0, 1], rk: [-0.3, 0.4, 1], lfr: [0, 0, 0], rfr: [36, 0, 0] };
  const top: P = { ...crane, loc: 1, hp: [0, -0.05, 0.06], hr: [4, 0, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, 0, 0], lh: [0.68, 1.36, 0.06], rh: [-0.68, 1.46, -0.04], le: [0, -1, -0.4], re: [0, -1, -0.4], rk: [-1, 0.3, 0.6], rf: [-0.14, 0.52, 0.06], tl: [-24, 0, 0], jaw: 8 };
  return [
    ...shared(S, 0.42, 0.024),
    { name: 'light', base: S, keys: [[0, {}], [0.4, { lh: [0.1, 1.28, 0.26] }], [1, { hp: [0, -0.16, 0.14], hr: [6, -66, 0], cr: [2, -14, 0], lh: [0.0, 1.36, 0.88], le: [0.6, -1, 0] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hr: [4, -70, 0], cr: [2, -16, 0], rh: [0.12, 1.26, 0.22], re: [-1, 0, 0.5], lh: [0.2, 1.2, 0.2] }], [1, { hp: [0, -0.15, 0.17], hr: [6, 6, 0], cr: [2, 18, 0], hd: [4, 0, 0], rh: [-0.08, 1.42, 0.86], re: [-1, -0.2, 0], lh: [0.18, 1.14, 0.14], rfr: [30, -20, 0] }, 'in'], [2, { rh: [-0.3, 1.38, 0.76], cr: [2, 24, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.62, waist, 'out'], [1, twin, 'in'], [2, { hp: [0, -0.26, 0.22] }], [2.5, { hp: [0, -0.22, 0.08], hr: [8, -26, 0], lh: [0.1, 1.24, 0.5], rh: [-0.12, 1.08, 0.42], jaw: 0 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.12, 0.4, 0.1], rf: [-0.12, 0.4, -0.1] }], [1, { hp: [0, 0.05, 0.02], hr: [-22, 6, 0], cr: [8, 0, 0], hd: [12, 0, 0], rf: [-0.05, 0.56, 0.78], rfr: [-14, 0, 0], lf: [0.12, 0.5, 0.0], lfr: [40, 0, 0], lh: [0.42, 1.38, 0.12], rh: [-0.42, 1.36, 0.06], tl: [30, 0, 4], jaw: 14 }, 'out'], [1.5, { rf: [-0.1, 0.42, 0.3], lf: [0.08, 0.52, 0.42] }, 'lin'], [2, { lf: [0.05, 0.58, 0.8], lfr: [-14, 0, 0], rf: [-0.12, 0.42, -0.14], rfr: [44, 0, 0], hr: [-24, -8, 0] }, 'out'], [3, { ...S, lf: [0.12, 0.24, 0.15], rf: [-0.12, 0.2, -0.1] }]] },
    // 1..2 dan 3..4 dua putaran penuh, 5..6 tapak penutup.
    { name: 'special', base: S, keys: [[0, {}], [0.45, { hp: [0, -0.3, 0], hr: [8, -70, 0], lh: [-0.2, 1.24, 0.3], rh: [0.16, 1.04, 0.28], le: [0.4, 0.2, 1], re: [-0.4, -0.2, 1] }], [0.7, { ...top, spin: 0 }], [1, { spin: 110 }, 'lin'], [2, { spin: 260 }, 'lin'], [3, { spin: 500 }, 'lin'], [4, { spin: 640 }, 'lin'],
      [4.5, { ...S, ...waist, loc: 0, spin: 720, hp: [0, -0.26, 0.04] }, 'lin'], [5, { ...palm, jaw: 26, tl: [10, 0, -4] }, 'in'], [6, { hp: [0, -0.2, 0.2] }], [6.5, { hp: [0, -0.18, 0.06], hr: [6, -20, 0], cr: [2, 6, 0], rh: [-0.06, 1.16, 0.5], lh: [0.14, 1.26, 0.3], jaw: 0 }], [7, { ...S, spin: 720 }]] },
    // 1..2 tapak pembuka, 3..4 roh naga menyapu, 5..6 roh naga menerjang.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.4, { ...crane, hp: [0, 0, 0], hr: [0, -20, 0] }], [0.75, { ...S, ...waist }], [1, { ...palm, jaw: 18 }, 'in'], [2, {}],
      [2.5, { ...crane, hp: [0, -0.02, 0.02], hr: [-4, -10, 0], cr: [-6, 0, 0], hd: [-10, 0, 0], lh: [0.3, 1.86, 0.1], rh: [-0.4, 1.0, 0.2], tl: [-30, 0, -6], jaw: 6 }], [3, { hp: [0, -0.18, 0.14], hr: [6, -40, 0], cr: [0, -14, 0], hd: [-4, 0, 0], lh: [0.06, 1.62, 0.74], le: [0.8, -0.6, 0], rh: [-0.34, 1.0, -0.12], re: S.re, lf: S.lf, rf: S.rf, lk: S.lk, rk: S.rk, lfr: S.lfr, rfr: S.rfr, jaw: 28 }, 'in'], [4, { lh: [0.3, 1.5, 0.66] }],
      [4.4, { ...waist, jaw: 4, tl: [-10, 0, -6] }], [4.8, { hp: [0, -0.36, -0.06], cr: [2, -16, 0] }], [5, { ...twin, jaw: 44 }, 'in'], [6, { hp: [0, -0.28, 0.22] }], [6.6, { hp: [0, -0.24, 0.12], hr: [8, -20, 0], lh: [0.12, 1.22, 0.5], rh: [-0.12, 1.06, 0.42], jaw: 4 }], [7, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.14, 0.16], hr: [6, -20, 0], lh: [0.08, 1.42, 0.66], rh: [-0.08, 1.3, 0.62], le: [0.8, -0.6, 0], re: [-0.8, -0.6, 0] }, 'out'], [2, { lh: [0.04, 1.36, 0.58], rh: [-0.1, 1.38, 0.54] }],
      [2.3, { hp: [0, -0.1, 0.04], hr: [0, 54, 0], cr: [0, 16, 0], hd: [2, 20, 0], lh: [0.1, 1.72, 0.32], rh: [0.0, 1.7, 0.3], rf: [-0.06, 0.12, 0.1], rfr: [0, 20, 0] }], [2.6, { hp: [0, -0.34, 0.1], hr: [26, -40, 0], cr: [8, -12, 0], hd: [6, -4, 0], lh: [0.12, 0.8, 0.74], rh: [-0.1, 0.84, 0.68], rf: S.rf, rfr: S.rfr, jaw: 18 }, 'in'], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, 0, 0], hr: [0, -30, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, -30, 0], lh: [0.02, 1.28, 0.3], rh: [-0.02, 1.26, 0.28], le: [1, -0.2, 0], re: [-1, -0.2, 0], lf: [0.08, 0.1, 0.05], rf: [-0.1, 0.1, -0.05], lfr: [0, -20, 0], rfr: [0, -40, 0], tl: [10, 0, 0] }], [0.95, { hr: [22, -30, 0], sr: [10, 0, 0], hd: [34, -30, 0], lh: [0.02, 1.12, 0.42], rh: [-0.02, 1.1, 0.4] }], [1.35, { hr: [0, -30, 0], sr: [0, 0, 0], hd: [-4, -30, 0], lh: [0.02, 1.28, 0.3], rh: [-0.02, 1.26, 0.28] }], [1.8, { ...crane, hd: [0, -36, 0], hp: [0, 0.01, 0], jaw: 20, tl: [-34, 0, -8] }, 'out'], [2.6, { hd: [-4, -30, 6], lh: [0.52, 1.58, 0.1], rh: [-0.52, 1.56, 0.02], jaw: 10 }]] },
  ];
}
// ─────────────────────── Komo: Pencak Silat ───────────────────────
const KOMO: Pose = {
  hp: [0, -0.2, 0], hr: [14, -46, 0], sr: [6, -6, 0], cr: [4, -2, 0], hd: [2, -14, 0],
  lh: [0.12, 1.18, 0.52], rh: [-0.06, 1.36, 0.27], le: [0.8, -0.7, 0], re: [-0.9, -0.6, 0],
  lf: [0.09, 0.1, 0.38], rf: [-0.18, 0.12, -0.34], lk: [0.3, 0, 1], rk: [-0.8, 0, 1], lfr: [0, -8, 0], rfr: [14, -60, 0], tl: [14, 16, 3], jaw: 3, loc: 0, spin: 0,
};
function komoClips(): Clip[] {
  const S = KOMO, T = S.tl;
  const open: P = { lh: [0.5, 1.12, 0.22], rh: [-0.52, 1.16, 0.12], le: [0.9, -0.2, -0.6], re: [-0.9, -0.2, -0.6] };
  // Merayap: badan hampir mendatar, kepala tegak, satu tangan menyentuh tanah.
  const crawl: P = { hp: [0, -0.46, 0.1], hr: [58, -10, 0], sr: [4, 0, 0], cr: [0, 0, 0], hd: [-4, 0, 0], lh: [0.3, 0.42, 0.62], rh: [-0.34, 0.86, -0.18], le: [1, 0.3, 0], re: [-0.8, 0.6, -0.6], lf: [0.14, 0.1, 0.36], rf: [-0.18, 0.2, -0.56], lk: [0.7, 0, 1], rk: [-0.6, 0, 1], rfr: [60, -10, 0], tl: [52, 0, 0], jaw: 6 };
  const rake = (l: boolean): P => (l ? { hr: [18, -64, 0], cr: [6, -16, 0], lh: [0.0, 1.24, 0.88], le: [1, 0, 0], rh: [-0.2, 1.3, 0.16], re: S.re } : { hr: [22, 28, 0], cr: [6, 22, 0], rh: [0.02, 1.2, 0.88], re: [-1, 0, 0], lh: [0.24, 1.2, 0.14], le: S.le });
  const whip: P = { hp: [0, -0.24, 0.06], hr: [22, 172, 0], sr: [6, 8, 0], cr: [2, 8, 0], hd: [2, 110, 0], lh: [-0.4, 1.12, -0.3], rh: [0.4, 1.16, -0.1], le: [-1, 0, -0.4], re: [1, 0, -0.4], lf: [-0.14, 0.1, 0.24], rf: [0.18, 0.12, -0.2], lk: [-0.6, 0, -1], rk: [0.6, 0, -1], lfr: [0, 170, 0], rfr: [10, 150, 0], tl: [14, -14, 0], jaw: 12 };
  return [
    ...tailed(shared(S, 0.44, 0.02), {
      jump: [T, [34, 0, 0], [48, 0, 2], [20, 0, 0]], backdash: [T, [36, 0, 0], T, T], launched: [[40, 0, 0], [70, 10, 6], [96, 26, 6]], knockdown: [[96, 26, 6], [92, 34, 4], [100, 34, 4], [92, 34, 4], [92, 34, 4]],
      getup: [[92, 34, 4], [30, 30, 0], [22, 16, 2], T], defeat: [T, [34, 20, -4], [34, 24, -4]], grabbed: [T, [50, 0, 4], [40, 20, 4]],
    }).map((c) => (c.name === 'getup' ? { ...c, keys: c.keys.map(([t, p, e]): Key => [t, t > 0.3 && t < 0.5 ? { ...p, loc: 0, hp: [0, -0.46, -0.08], lf: [0.2, 0.1, 0.28], rf: [-0.24, 0.12, -0.24] } : p, e]) } : c)),
    { name: 'light', base: S, keys: [[0, {}], [0.45, { lh: [0.34, 1.34, 0.36], hr: [13, -36, 0] }], [1, { hp: [0, -0.18, 0.13], hr: [14, -66, 0], cr: [6, -16, 0], hd: [2, -8, 0], lh: [0.01, 1.43, 0.9], le: [1, -0.2, 0], rh: [-0.1, 1.28, 0.2] }, 'in'], [2, { lh: [-0.08, 1.36, 0.84] }], [3, { ...S }]] },
    // Siku menusuk dari depan dada, badan ikut masuk.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hr: [12, -58, 0], cr: [4, -12, 0], rh: [-0.2, 1.42, 0.1], re: [-1, 0, -0.3], lh: [0.12, 1.4, 0.42] }], [1, { hp: [0, -0.18, 0.24], hr: [14, 50, 0], cr: [6, 26, 0], hd: [4, 0, 0], rh: [0.16, 1.42, 0.34], re: [-0.5, 0.1, 1], lh: [0.12, 1.32, 0.4], le: [1, -0.2, 0], rf: [-0.12, 0.13, -0.24], rfr: [40, 0, 0], jaw: 12 }, 'in'], [2, { hr: [14, 58, 0] }], [3, { ...S }]] },
    // Tendangan T: badan rebah ke belakang, telapak kaki lurus ke depan.
    { name: 'heavy', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.1, -0.02], hr: [2, -70, 0], sr: [4, -4, 0], lf: [0.06, 0.74, 0.26], lk: [0.3, 0.9, 0.7], lfr: [0, -60, 0], rf: [-0.1, 0.1, -0.06], rk: S.rk, rfr: [8, -90, 0], lh: [0.2, 1.42, 0.24], rh: [-0.2, 1.4, 0.06] }],
      [1, { hp: [0, -0.02, 0.1], hr: [-22, -78, 14], sr: [2, 0, 0], hd: [-2, -10, 0], lf: [0.02, 1.2, 1.0], lk: [0.4, 0.9, 0.2], lfr: [-30, -80, 0], rfr: [16, -104, 0], lh: [0.26, 1.2, 0.18], rh: [-0.24, 1.36, -0.26], jaw: 20, tl: [30, -14, 4] }, 'in'], [2, { lf: [0.02, 1.21, 0.98] }], [2.45, { hp: [0, -0.14, 0.04], hr: [4, -60, 2], lf: [0.08, 0.5, 0.42], lfr: [0, -34, 0], jaw: 4 }], [3, { ...S }]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.14, 0.42, 0.1], rf: [-0.14, 0.42, -0.1] }], [0.5, { hr: [0, -50, 0], rh: [-0.38, 1.66, 0.04], re: [-1, 0.2, -0.3] }], [1, { hp: [0, 0.03, 0.1], hr: [32, 24, 0], cr: [8, 22, 0], hd: [2, 0, 0], rh: [0.0, 1.14, 0.84], re: [-1, 0.1, 0], lh: [0.34, 1.26, 0.04], rf: [-0.13, 0.46, -0.34], rfr: [58, 0, 0], tl: [50, 0, 0], jaw: 16 }, 'in'], [2, { rh: [0.14, 0.94, 0.78], cr: [10, 32, 0] }], [3, { ...S, lf: [0.14, 0.26, 0.15], rf: [-0.14, 0.2, -0.1] }]] },
    // 1..2 semburan keluar dari mulut.
    { name: 'special', base: S, keys: [[0, {}], [0.62, { ...open, hp: [0, -0.14, -0.1], hr: [-4, -20, 0], sr: [-4, 0, 0], cr: [-12, 0, 0], hd: [-30, -8, 0], jaw: 4, tl: [2, 10, 4] }, 'out'], [0.86, { hd: [-34, -6, 0] }],
      [1, { ...open, hp: [0, -0.24, 0.16], hr: [34, -4, 0], sr: [8, 0, 0], cr: [4, 0, 0], hd: [4, 0, 0], lf: [0.12, 0.1, 0.46], rf: [-0.18, 0.14, -0.42], rfr: [44, -20, 0], jaw: 44, tl: [40, 0, 0] }, 'in'], [1.5, { hd: [0, 7, 0] }, 'lin'], [2, { hd: [2, -7, 0], jaw: 38 }, 'lin'], [2.4, { hp: [0, -0.24, 0.06], hr: [22, -20, 0], hd: [6, -8, 0], jaw: 8 }], [3, { ...S }]] },
    // 1..2 dan 3..4 cakaran, 5..6 gigitan, 7..8 sabetan ekor.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.45, { ...open, hp: [0, -0.34, -0.06], hr: [30, -20, 0], hd: [-18, -6, 0], jaw: 34, tl: [36, 0, 4] }, 'out'], [0.86, crawl, 'in'], [1, { hp: [0, -0.26, 0.18], hd: [0, 0, 0], ...rake(false), jaw: 18, rf: S.rf, rfr: [50, -20, 0], tl: [34, 0, 0] }, 'in'], [2, { rh: [0.26, 0.96, 0.74] }], [2.5, { hr: [22, 0, 0], lh: [0.5, 1.4, 0.3], le: [1, 0, -0.3] }],
      [3, { hp: [0, -0.22, 0.18], ...rake(true) }, 'in'], [4, { lh: [-0.24, 1.02, 0.74] }], [4.5, { ...open, lh: [0.44, 1.36, 0.42], rh: [-0.44, 1.36, 0.4], hp: [0, -0.18, 0.04], hr: [10, 0, 0], sr: S.sr, cr: [-4, 0, 0], hd: [-22, 0, 0], jaw: 46 }],
      [5, { hp: [0, -0.2, 0.28], hr: [40, 0, 0], sr: [6, 0, 0], cr: [2, 0, 0], hd: [16, 0, 0], lh: [0.2, 1.36, 0.66], rh: [-0.2, 1.34, 0.66], le: [1, 0, 0], re: [-1, 0, 0], jaw: 6 }, 'in'], [6, { hd: [14, 10, 8] }], [6.2, { hr: [30, -40, 0], hd: [6, -20, 0], cr: [2, -10, 0], lh: S.lh, rh: S.rh, tl: [30, 26, 0] }], [6.75, { ...whip, hr: [22, 84, 0], hd: [2, 40, 0], lf: [0.06, 0.1, 0.24], rf: [-0.08, 0.2, -0.2], lk: [0.6, 0, -0.4], rk: [-0.6, 0, 0.4], lfr: [0, 80, 0], rfr: [10, 40, 0], tl: [16, 32, 0] }, 'in'],
      [7, whip, 'lin'], [8, { hr: [22, 214, 0], hd: [2, 170, 0], tl: [14, -30, 0] }, 'lin'], [8.5, { ...S, hr: [16, 280, 0], hd: [2, 320, 0], lfr: [0, 320, 0], rfr: [16, 280, 0], jaw: 4 }], [9, { ...S, hr: [14, 314, 0], hd: [2, 346, 0], lfr: [0, 352, 0], rfr: [14, 300, 0] }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.18, 0.16], hr: [16, -10, 0], lh: [0.12, 1.4, 0.62], rh: [-0.12, 1.38, 0.58], le: [1, -0.4, 0], re: [-1, -0.4, 0] }, 'out'], [2, { lh: [0.05, 1.36, 0.56], rh: [-0.1, 1.38, 0.52] }], [3, { ...S }]] },
    // Salam: telapak bertemu di depan dada, lalu membuka pasang dan menjulurkan lidah.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.02, 0], hr: [2, -30, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, -30, 0], lh: [0.02, 1.26, 0.32], rh: [-0.02, 1.24, 0.3], le: [1, -0.3, 0], re: [-1, -0.3, 0], lf: [0.1, 0.1, 0.06], rf: [-0.12, 0.1, -0.06], lfr: [0, -18, 0], rfr: [0, -40, 0], lk: [0.2, 0, 1], rk: [-0.4, 0, 1], tl: [6, 10, 2], jaw: 0 }], [0.95, { hr: [24, -30, 0], sr: [8, 0, 0], hd: [30, -30, 0], lh: [0.02, 1.12, 0.44], rh: [-0.02, 1.1, 0.42], tl: [30, 10, 0] }], [1.35, { hr: [2, -30, 0], sr: [0, 0, 0], hd: [-6, -30, 0], lh: [0.02, 1.26, 0.32], rh: [-0.02, 1.24, 0.3], tl: [6, 10, 2] }],
      [1.85, { hp: [0, -0.24, 0], hr: [10, -60, 0], cr: [2, -6, 0], hd: [-8, -34, 0], lh: [0.42, 1.34, 0.4], rh: [-0.34, 1.5, 0.04], le: [0.8, -0.8, 0], re: [-0.8, -0.6, -0.4], lf: S.lf, rf: S.rf, lfr: S.lfr, rfr: S.rfr, lk: S.lk, rk: S.rk, tl: [10, 26, 4], jaw: 30 }, 'out'], [2.2, { jaw: 14 }], [2.6, { hd: [-4, -40, 6], jaw: 26 }]] },
  ];
}
// ─────────────────────── Badra: Sumo ───────────────────────
const BADRA: Pose = {
  hp: [0, -0.2, 0], hr: [18, -14, 0], sr: [6, -2, 0], cr: [2, -2, 0], hd: [2, -6, 0],
  lh: [0.32, 1.12, 0.54], rh: [-0.34, 1.08, 0.46], le: [1, -0.5, 0], re: [-1, -0.5, 0],
  lf: [0.28, 0.1, 0.18], rf: [-0.32, 0.1, -0.16], lk: [0.9, 0, 1], rk: [-1, 0, 1], lfr: [0, 22, 0], rfr: [4, -42, 0], tl: [0, 0, 0], jaw: 0, loc: 0, spin: 0,
};
function badraClips(): Clip[] {
  const S = BADRA;
  const knees: P = { lh: [0.32, 0.66, 0.3], rh: [-0.34, 0.64, 0.24], le: [1, 0.2, -0.3], re: [-1, 0.2, -0.3] };
  // Menyeruduk: badan rebah ke depan, cula di garis dada lawan.
  const ram = (left: boolean): P => ({ hp: [0, -0.24, 0.14], hr: [54, 0, 0], sr: [6, 0, 0], cr: [2, 0, 0], hd: [26, 0, 0], lh: [0.46, 0.92, -0.18], rh: [-0.46, 0.92, -0.18], le: [1, 0.3, -0.6], re: [-1, 0.3, -0.6], lf: [0.18, left ? 0.34 : 0.1, left ? 0.46 : -0.4], rf: [-0.18, left ? 0.1 : 0.34, left ? -0.4 : 0.46], lfr: [left ? 0 : 50, 0, 0], rfr: [left ? 50 : 0, 0, 0], lk: [0.4, 0, 1], rk: [-0.4, 0, 1], jaw: 14 });
  // Shiko: satu kaki diangkat tinggi ke samping, badan miring di atas kaki yang lain.
  const lift = (left: boolean): P => ({ hp: [left ? -0.12 : 0.12, -0.08, 0], hr: [10, 0, left ? 20 : -20], sr: [2, 0, 0], cr: [0, 0, 0], hd: [4, 0, left ? 8 : -8], lh: [0.36, 0.86, 0.3], rh: [-0.36, 0.86, 0.3], le: [1, 0.2, 0], re: [-1, 0.2, 0], lf: left ? [0.66, 0.66, 0.16] : [0.2, 0.1, 0.02], rf: left ? [-0.2, 0.1, 0.02] : [-0.66, 0.66, 0.16], lfr: [0, 24, left ? 34 : 0], rfr: [0, -24, left ? 0 : -34], jaw: 10 });
  const stomp: P = { hp: [0, -0.46, 0.06], hr: [28, 0, 0], sr: [8, 0, 0], cr: [4, 0, 0], hd: [0, 0, 0], ...knees, lf: [0.36, 0.1, 0.14], rf: [-0.36, 0.1, 0.1], lfr: [0, 34, 0], rfr: [0, -34, 0], jaw: 28 };
  return [
    ...shared(S, 0.3, 0.02),
    // Telapak: dorongan lurus dari pinggul.
    { name: 'light', base: S, keys: [[0, {}], [0.45, { lh: [0.32, 1.12, 0.26], hr: [16, 0, 0] }], [1, { hp: [0, -0.2, 0.12], hr: [20, -40, 0], cr: [4, -14, 0], lh: [0.05, 1.42, 0.96], le: [1, -0.4, 0], rh: [-0.36, 1.06, 0.26] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.26, -0.06], hr: [10, 0, 0], cr: [-4, 0, 0], lh: [0.36, 1.06, 0.2], rh: [-0.36, 1.06, 0.18], le: [1, -0.2, -0.7], re: [-1, -0.2, -0.7] }], [1, { hp: [0, -0.2, 0.2], hr: [28, 0, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [2, 0, 0], lh: [0.16, 1.36, 0.94], rh: [-0.16, 1.36, 0.94], le: [1, -0.2, 0], re: [-1, -0.2, 0], rf: [-0.3, 0.14, -0.26], rfr: [36, -20, 0], jaw: 18 }, 'in'], [2, { hp: [0, -0.2, 0.22] }], [3, { ...S }]] },
    // Hantaman bahu: bahu kiri menjadi ujung tombak.
    { name: 'heavy', base: S, keys: [[0, {}], [0.62, { hp: [0, -0.32, -0.08], hr: [20, -46, 0], sr: [6, -6, 0], cr: [4, -8, 0], hd: [2, -10, 0], lh: [0.14, 0.92, 0.34], rh: [-0.42, 0.96, -0.12], le: [1, 0, 0.2], re: [-1, 0, -0.6] }], [1, { hp: [0, -0.26, 0.34], hr: [26, -72, -10], sr: [4, -8, 0], cr: [2, -8, 0], hd: [6, -20, 0], lh: [0.0, 0.98, 0.42], le: [0.6, 0.2, 1], rh: [-0.3, 0.98, -0.06], lf: [0.2, 0.1, 0.5], lfr: [0, 0, 0], rf: [-0.28, 0.14, -0.3], rfr: [36, -40, 0], jaw: 24 }, 'in'], [2, { hp: [0, -0.24, 0.38] }], [2.45, { hp: [0, -0.24, 0.12], hr: [22, -40, 0], jaw: 4 }], [3, { ...S }]] },
    // Perut besi: badan mendatar, jatuh dengan perut.
    { name: 'air', base: S, keys: [[0, { lf: [0.2, 0.4, 0.1], rf: [-0.2, 0.4, -0.1] }], [0.55, { hr: [-14, 0, 0], cr: [-10, 0, 0], hd: [-10, 0, 0], lh: [0.62, 1.64, 0.1], rh: [-0.62, 1.64, 0.06], le: [1, 0, -0.4], re: [-1, 0, -0.4], jaw: 16 }], [1, { hp: [0, -0.06, 0.04], hr: [60, 0, 0], sr: [-6, 0, 0], cr: [-8, 0, 0], hd: [4, 0, 0], lh: [0.76, 1.02, 0.56], rh: [-0.76, 1.02, 0.56], le: [1, 0.3, 0], re: [-1, 0.3, 0], lf: [0.3, 0.7, -0.62], rf: [-0.3, 0.72, -0.6], lk: [0.6, -1, 0.4], rk: [-0.6, -1, 0.4], lfr: [80, 0, 0], rfr: [80, 0, 0], jaw: 30 }, 'in'], [2, { hr: [66, 0, 0] }], [3, { ...S, lf: [0.22, 0.24, 0.15], rf: [-0.24, 0.18, -0.1] }]] },
    // Ancang-ancang 0..1, menyeruduk sampai 2, lalu cula menyungkit.
    { name: 'special', base: S, keys: [[0, {}], [0.2, { hp: [0, -0.3, -0.12], hr: [34, 0, 0], hd: [22, 0, 0], lh: [0.42, 0.8, 0.2], rh: [-0.42, 0.8, 0.16], rf: [-0.24, 0.3, -0.3], rfr: [40, -10, 0], jaw: 10 }], [0.4, { rf: [-0.24, 0.1, -0.44], rfr: [30, -10, 0] }, 'in'], [0.62, ram(true)], [0.82, ram(false)], [1, ram(true), 'lin'], [1.25, ram(false), 'lin'], [1.5, ram(true), 'lin'], [1.75, ram(false), 'lin'], [2, { ...ram(true), hd: [16, 0, 0] }, 'lin'],
      [2.2, { hp: [0, -0.14, 0.14], hr: [22, 0, 0], sr: [-4, 0, 0], cr: [-10, 0, 0], hd: [-40, 0, 0], lh: [0.5, 1.0, 0.1], rh: [-0.5, 1.0, 0.06], lf: S.lf, rf: [-0.28, 0.12, -0.24], lfr: S.lfr, rfr: [24, -30, 0], lk: S.lk, rk: S.rk, jaw: 30 }, 'out'], [2.5, { hp: [0, -0.24, 0.02], hr: [18, -8, 0], hd: [0, -4, 0], cr: S.cr, sr: S.sr, jaw: 8 }], [3, { ...S }]] },
    // 1 dan 3 hentakan kaki, 5 jatuh dari udara dengan kedua kaki.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.3, { ...stomp, hp: [0, -0.36, 0], hd: [6, 0, 0], jaw: 4 }], [0.72, lift(false), 'out'], [0.86, {}], [1, stomp, 'in'], [2, {}], [2.62, lift(true), 'out'], [2.8, {}], [3, stomp, 'in'], [4, {}],
      [4.16, { hp: [0, -0.56, 0], hr: [34, 0, 0], jaw: 6 }], [4.32, { hp: [0, 0.02, 0], hr: [-6, 0, 0], sr: [-4, 0, 0], cr: [-10, 0, 0], hd: [-14, 0, 0], lh: [0.5, 1.86, 0.1], rh: [-0.5, 1.86, 0.1], le: [1, 0, -0.2], re: [-1, 0, -0.2], lf: [0.26, 0.4, 0.1], rf: [-0.26, 0.4, 0.04], lfr: [30, 20, 0], rfr: [30, -20, 0], jaw: 34 }, 'out'], [4.7, { hr: [10, 0, 0], hd: [10, 0, 0], lf: [0.3, 0.5, 0.26], rf: [-0.3, 0.5, 0.22], lfr: [0, 24, 0], rfr: [0, -24, 0] }],
      [5, { ...stomp, hp: [0, -0.56, 0.1], hr: [40, 0, 0], hd: [6, 0, 0], lh: [0.34, 0.2, 0.66], rh: [-0.34, 0.2, 0.64], le: [1, 0.4, 0], re: [-1, 0.4, 0], jaw: 40 }, 'in'], [6, { jaw: 34 }], [6.5, { hp: [0, -0.4, 0.04], hr: [28, 0, 0], ...knees, jaw: 8 }], [7, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.2, 0.18], hr: [22, -4, 0], lh: [0.24, 1.22, 0.7], rh: [-0.24, 1.2, 0.68], le: [1, -0.3, 0], re: [-1, -0.3, 0] }, 'out'], [2, { lh: [0.14, 1.12, 0.66], rh: [-0.14, 1.1, 0.66] }], [3, { ...S }]] },
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { ...lift(false), hp: [0.12, -0.12, 0], rf: [-0.62, 0.6, 0.14] }, 'out'], [0.75, {}], [0.95, { ...stomp, jaw: 6 }, 'in'], [1.3, { hp: [0, -0.4, 0.04] }], [1.85, { hp: [0, 0, 0], hr: [2, -26, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-10, -26, 0], lh: [0.66, 1.46, 0.16], rh: [-0.66, 1.46, 0.12], le: [0.6, -1, -0.2], re: [-0.6, -1, -0.2], lf: [0.24, 0.1, 0.06], rf: [-0.26, 0.1, -0.08], lfr: [0, 10, 0], rfr: [0, -40, 0], jaw: 32 }, 'out'], [2.6, { hd: [0, -34, 0], lh: [0.62, 1.4, 0.18], rh: [-0.62, 1.4, 0.14], jaw: 0 }]] },
  ];
}
// ─────────────────────── Mao: Tapak Suci ───────────────────────
/** Kuda-kuda tengah: lebar dan rendah, dada menghadap samping, kedua kepalan di pinggang. */
const MAO: Pose = {
  hp: [0, -0.25, 0], hr: [6, -60, 0], sr: [2, -4, 0], cr: [0, -4, 0], hd: [2, -20, 0],
  lh: [0.05, 0.93, 0.25], rh: [-0.2, 0.92, -0.08], le: [1, 0.05, 0.25], re: [0.35, 0.05, -1],
  lf: [0.1, 0.1, 0.42], rf: [-0.12, 0.1, -0.42], lk: [0.1, 0, 1], rk: [-1, 0, -0.35], lfr: [0, -20, 0], rfr: [0, -96, 0], tl: [6, 16, 6], jaw: 7, loc: 0, spin: 0,
};
/** Putaran penuh ke kanan: pose akhir sama dengan awalnya, tetapi sudutnya sudah lewat 360 derajat. */
const turned = (S: Pose, by = -360): P => ({ ...S, hr: add(S.hr, [0, by, 0]), hd: add(S.hd, [0, by, 0]), lfr: add(S.lfr, [0, by, 0]), rfr: add(S.rfr, [0, by, 0]) });
/** Tendangan balik: punggung ke arah lawan, tumit kanan lurus ke depan. */
const MULE: P = { hp: [0, -0.06, 0.06], hr: [52, -186, 0], sr: [4, 0, 0], cr: [-6, 0, 0], hd: [18, -286, 0], lh: [-0.26, 1.18, -0.42], rh: [0.24, 1.12, -0.34], le: [-0.6, -0.8, 0.3], re: [0.6, -0.8, 0.3], lf: [0.02, 0.1, -0.02], lk: [0, 0, -1], lfr: [0, -176, 0], rf: [0.0, 1.27, 0.98], rk: [0.5, -0.9, 0.1], rfr: [84, -180, 0], jaw: 22, tl: [-20, 30, 0] };
const COIL: P = { hp: [0, -0.16, 0.02], hr: [22, -150, 0], sr: [4, 0, 0], cr: [2, -6, 0], hd: [4, -230, 0], lh: [-0.3, 1.16, -0.22], rh: [0.04, 1.14, -0.38], le: [-0.4, -1, 0.3], re: [0.6, -0.8, 0.2], lf: [0.05, 0.1, 0.06], lk: [0, 0, -1], lfr: [0, -150, 0], rf: [0.04, 0.62, 0.2], rk: [0.2, 0.4, -1], rfr: [70, -170, 0] };
function maoClips(): Clip[] {
  const S = MAO, hipL: P = { lh: S.lh, le: S.le }, hipR: P = { rh: S.rh, re: S.re };
  const thrust = (left: boolean): P => (left ? { hr: [10, -76, 0], cr: [4, -16, 0], hd: [2, -10, 0], lh: [0.0, 1.42, 0.92], le: [1, -0.4, 0], ...hipR } : { hr: [14, 34, 0], cr: [4, 22, 0], hd: [2, 0, 0], rh: [0.0, 1.38, 0.92], re: [-1, -0.4, 0], lh: [0.24, 0.98, 0.02], le: [0.5, 0, -1] });
  const lunge: P = { lf: [0.1, 0.1, 0.56], rf: [-0.14, 0.13, -0.44], rk: [-0.6, 0, 1], rfr: [44, -40, 0] };
  const twin: P = { hr: [16, -4, 0], sr: [4, 0, 0], cr: [4, 0, 0], hd: [0, 0, 0], lh: [0.12, 1.34, 0.9], rh: [-0.12, 1.32, 0.9], le: [1, -0.4, 0], re: [-1, -0.4, 0] };
  return [
    ...shared(S, 0.46, 0.014),
    // Telapak lurus dari pinggang.
    { name: 'light', base: S, keys: [[0, {}], [0.4, { hr: [6, -46, 0], lh: [0.12, 1.02, 0.16] }], [1, { hp: [0, -0.23, 0.12], ...thrust(true) }, 'in'], [2, { lh: [0.0, 1.42, 0.94] }], [3, { ...S }]] },
    // Tebasan sisi telapak dari atas bahu.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hp: [0, -0.2, 0.02], hr: [2, -76, 0], cr: [-4, -12, 0], rh: [-0.3, 1.78, 0.0], re: [-1, 0.2, -0.3] }], [1, { hp: [0, -0.22, 0.18], hr: [16, 24, 0], cr: [8, 22, 0], hd: [2, 0, 0], rh: [0.06, 1.42, 0.86], re: [-1, 0.2, 0], ...hipL, lh: [0.24, 0.98, 0.02], le: [0.5, 0, -1], rfr: [36, -40, 0], jaw: 16 }, 'in'], [2, { rh: [0.22, 1.2, 0.76] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.6, COIL], [1, MULE, 'in'], [2, { rf: [0.0, 1.28, 0.96] }], [2.4, { ...COIL, hr: [18, -230, 0], hd: [4, -330, 0], lfr: [0, -230, 0], rfr: [50, -240, 0], rf: [-0.1, 0.46, 0.1], jaw: 8 }], [3, turned(S)]] },
    // Terkaman: dua cakar dari atas, badan mendatar seperti harimau melompat.
    { name: 'air', base: S, keys: [[0, { lf: [0.14, 0.42, 0.1], rf: [-0.14, 0.42, -0.1] }], [0.5, { hr: [4, -10, 0], cr: [-8, 0, 0], hd: [-10, 0, 0], lh: [0.3, 1.86, 0.1], rh: [-0.3, 1.86, 0.06], le: [1, 0.2, -0.3], re: [-1, 0.2, -0.3], jaw: 30 }], [1, { hp: [0, 0.02, 0.08], hr: [50, 0, 0], sr: [-4, 0, 0], cr: [0, 0, 0], hd: [6, 0, 0], lh: [0.15, 1.12, 0.86], rh: [-0.15, 1.1, 0.86], le: [1, 0.1, 0], re: [-1, 0.1, 0], lf: [0.18, 0.62, -0.46], rf: [-0.18, 0.56, -0.5], lk: [0.4, -0.6, 1], rk: [-0.4, -0.6, 1], lfr: [70, 0, 0], rfr: [70, 0, 0], jaw: 42, tl: [30, 0, 8] }, 'in'], [2, { lh: [0.18, 0.86, 0.76], rh: [-0.18, 0.84, 0.76] }], [3, { ...S, lf: [0.14, 0.26, 0.15], rf: [-0.14, 0.2, -0.1] }]] },
    // 0..0,75 = kuda-kuda menepis; tick balasannya jatuh di sekitar 0,8.
    { name: 'special', base: S, keys: [[0, {}], [0.12, { hp: [0, -0.31, -0.03], hr: [2, -72, 0], cr: [0, -8, 0], hd: [2, -16, 0], lh: [0.1, 1.46, 0.46], le: [1, -0.5, 0], rh: [-0.24, 1.2, 0.2], re: [-0.7, -0.6, -0.4], jaw: 0 }, 'out'], [0.32, { lh: [-0.2, 1.42, 0.42], rh: [-0.06, 1.04, 0.32] }], [0.52, { lh: [-0.04, 1.08, 0.42], rh: [-0.2, 1.36, 0.36] }], [0.72, { lh: [0.12, 1.4, 0.5], rh: [-0.24, 1.0, 0.02] }],
      [0.8, { hp: [0, -0.32, -0.08], hr: [2, -84, 0], lh: [0.02, 1.42, 0.56], rh: [-0.24, 1.0, -0.22], re: [0.2, 0, -1] }], [1, { hp: [0, -0.28, 0.28], ...thrust(false), ...lunge, jaw: 34, tl: [30, 0, 4] }, 'in'], [2, { rh: [0.0, 1.38, 0.96] }], [2.5, { hp: [0, -0.27, 0.12], hr: [10, -10, 0], rh: [-0.04, 1.3, 0.7], jaw: 10 }], [3, { ...S }]] },
    // 1 tapak, 3 tebasan, 5 tendangan balik, 7 dua tapak sambil mengaum.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.4, { hp: [0, -0.36, -0.06], hr: [10, -50, 0], hd: [-10, -20, 0], jaw: 34 }, 'out'], [0.8, { hr: [18, -40, 0], lh: [0.14, 1.04, 0.1], jaw: 12 }], [1, { hp: [0, -0.24, 0.2], ...thrust(true), ...lunge, jaw: 20 }, 'in'], [2, {}],
      [2.6, { hr: [2, -78, 0], cr: [-4, -12, 0], rh: [-0.3, 1.8, 0.0], re: [-1, 0.2, -0.3], lh: [0.08, 1.3, 0.5] }], [3, { hp: [0, -0.22, 0.2], hr: [16, 24, 0], cr: [8, 22, 0], hd: [2, 0, 0], rh: [0.06, 1.42, 0.86], re: [-1, 0.2, 0], lh: [0.24, 0.98, 0.02], le: [0.5, 0, -1] }, 'in'], [4, { rh: [0.2, 1.24, 0.78] }],
      [4.45, { ...COIL, hr: [18, -120, 0], hd: [4, -190, 0], lfr: [0, -110, 0], rf: [-0.1, 0.4, -0.2] }], [4.72, COIL], [5, MULE, 'in'], [6, {}], [6.25, { ...COIL, hr: [14, -280, 0], hd: [4, -350, 0], lfr: [0, -300, 0], rfr: [40, -300, 0], rf: [-0.12, 0.3, -0.1] }],
      [6.5, { ...turned(S), hp: [0, -0.34, -0.1], hr: [-4, -390, 0], cr: [-12, 0, 0], hd: [-24, -360, 0], lh: [0.28, 1.1, -0.06], rh: [-0.3, 1.08, -0.2], le: [1, 0, -0.4], re: [-1, 0, -0.4], jaw: 50 }, 'out'], [6.82, { jaw: 40 }],
      [7, { hp: [0, -0.27, 0.26], ...twin, hr: [16, -364, 0], hd: [-6, -360, 0], ...lunge, lfr: [0, -368, 0], rfr: [44, -400, 0], jaw: 54, tl: [40, 0, 6] }, 'in'], [8, { hp: [0, -0.27, 0.29], jaw: 50 }], [8.45, { hp: [0, -0.26, 0.14], hr: [10, -380, 0], lh: [0.18, 1.2, 0.56], rh: [-0.16, 1.18, 0.5], jaw: 16 }], [9, turned(S)]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.26, 0.18], hr: [18, -8, 0], hd: [4, 0, 0], lh: [0.14, 1.34, 0.66], rh: [-0.14, 1.32, 0.64], le: [1, -0.4, 0], re: [-1, -0.4, 0], jaw: 14 }, 'out'], [2, { lh: [0.06, 1.3, 0.6], rh: [-0.08, 1.3, 0.58] }], [3, { ...S }]] },
    // Hormat, lalu kuda-kuda seperti semula sambil mengaum.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.01, 0], hr: [0, -40, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, -40, 0], lh: [-0.18, 1.3, 0.26], rh: [-0.22, 1.28, 0.22], le: [1, -0.4, 0.2], re: [-0.6, -0.4, -1], lf: [0.08, 0.1, 0.06], rf: [-0.1, 0.1, -0.06], lk: [0, 0, 1], rk: [-0.4, 0, 1], lfr: [0, -28, 0], rfr: [0, -52, 0], tl: [10, 0, 2], jaw: 0 }], [0.95, { hr: [22, -40, 0], sr: [8, 0, 0], hd: [28, -40, 0], lh: [-0.28, 1.12, 0.36], rh: [-0.32, 1.1, 0.32] }], [1.35, { hr: [0, -40, 0], sr: [0, 0, 0], hd: [-4, -40, 0], lh: [-0.18, 1.3, 0.26], rh: [-0.22, 1.28, 0.22] }],
      [1.75, { ...S, hr: [2, -84, 0], hd: [-16, -70, 0], cr: [-10, 0, 0], jaw: 54, tl: [20, 24, 6] }, 'out'], [2.25, { hd: [-12, -74, 6], jaw: 48 }], [2.6, { hd: [2, -70, 0], cr: [0, 0, 0], jaw: 10 }]] },
  ];
}
// ─────────────────────── King: MMA ───────────────────────
const slungL: V3 = HAMMER, slungR: V3 = [-HAMMER[0], HAMMER[1], HAMMER[2]];
const KING: Pose = {
  hp: [0, -0.07, 0], hr: [8, -34, 0], sr: [4, -4, 0], cr: [4, -2, 0], hd: [0, -22, 0],
  lh: [0.14, 1.33, 0.44], rh: [-0.12, 1.31, 0.34], le: [0.7, -0.9, 0], re: [-0.8, -0.8, 0],
  lf: [0.16, 0.1, 0.24], rf: [-0.2, 0.12, -0.24], lk: [0.4, 0, 1], rk: [-0.7, 0, 1], lfr: [0, -4, 0], rfr: [16, -46, 0], tl: [0, 12, 0], jaw: 0, loc: 0, spin: 0,
  gw: [0, 0, 0], gl: slungL, gr: slungR,
};
/** Kepala besar King tidak boleh menembus lantai dan gadanya digeser ke samping badan selama ia rebah. */
const SPLAY: P = { gw: [0, 0, 1] };
function kingClips(): Clip[] {
  const S = KING, guardL: P = { lh: [0.14, 1.36, 0.3], le: [0.7, -0.9, 0] }, guardR: P = { rh: [-0.14, 1.36, 0.28], re: [-0.8, -0.8, 0] };
  const Y = (a: number, v: V3): V3 => { const c = Math.cos(a * D), s = Math.sin(a * D); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; };
  // Berputar dengan kedua gada terentang; sudut 90 = gada kanan di depan, 270 = gada kiri di depan.
  const whirl = (a: number): P => ({ hp: [0, -0.14, 0.04], hr: [8, a, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [2, a, 0], lh: Y(a, [0.7, 1.16, 0.06]), rh: Y(a, [-0.7, 1.16, 0.06]), le: Y(a, [0, -1, -0.6]), re: Y(a, [0, -1, -0.6]), lf: Y(a, [0.19, 0.1, 0.06]), rf: Y(a, [-0.19, 0.1, -0.02]), lk: Y(a, [0.4, 0, 1]), rk: Y(a, [-0.4, 0, 1]), lfr: [0, a + 10, 0], rfr: [0, a - 10, 0], gw: [1, 1, 0], gl: Y(a, [1, -0.08, 0.05]), gr: Y(a, [-1, -0.08, 0.05]), jaw: 26, tl: [20, 0, 0] });
  const from = (a: number, b: number, t0: number, t1: number, n: number): Key[] => Array.from({ length: n }, (_, i): Key => [t0 + ((t1 - t0) * (i + 1)) / n, whirl(a + ((b - a) * (i + 1)) / n), 'lin']);
  const reach: P = { lh: [0.24, 1.6, -0.1], rh: [-0.24, 1.6, -0.1], le: [1, 0.5, 0], re: [-1, 0.5, 0] };
  const full = turned(S, 360);
  const fallen = (c: Clip): Clip => (['launched', 'knockdown'].includes(c.name) ? { ...c, keys: c.keys.map(([t, p, e]): Key => [t, { ...p, ...SPLAY }, e]) }
    : c.name === 'getup' ? { ...c, keys: c.keys.map(([t, p, e], i): Key => [t, { ...p, gw: [0, 0, i === 0 ? 1 : i === 1 ? 0.7 : 0] }, e]) } : c);
  return [
    ...shared(S, 0.38, 0.03).map(fallen),
    { name: 'light', base: S, keys: [[0, {}], [0.4, { lh: [0.18, 1.32, 0.34], hr: [6, -26, 0] }], [1, { hp: [0, -0.07, 0.12], hr: [10, -58, 0], cr: [4, -16, 0], hd: [2, -14, 0], lh: [0.02, 1.38, 0.9], le: [1, -0.3, 0], ...guardR }, 'in'], [2, {}], [3, { ...S }]] },
    // Hook: siku setinggi bahu, badan ikut berputar.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hp: [0, -0.1, 0], hr: [8, -62, 0], cr: [4, -14, 0], rh: [-0.5, 1.28, 0.06], re: [-1, -0.2, -0.4] }], [1, { hp: [0, -0.08, 0.16], hr: [10, 12, 0], cr: [6, 18, 0], hd: [2, -10, 0], rh: [0.02, 1.4, 0.68], re: [-1, 0.1, 0.35], ...guardL, rfr: [44, 0, 0], rf: [-0.18, 0.15, -0.2] }, 'in'], [2, { rh: [0.26, 1.38, 0.52], hr: [10, 20, 0] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.62, { hp: [0, -0.12, -0.08], hr: [2, -70, 0], sr: [0, -6, 0], cr: [-4, -18, 0], rh: [-0.42, 1.62, -0.24], re: [-1, 0.2, -0.4], lh: [0.12, 1.34, 0.4] }], [1, { hp: [0, -0.2, 0.28], hr: [28, 8, -8], sr: [6, 4, 0], cr: [12, 18, 0], hd: [6, -8, 0], rh: [0.02, 1.2, 0.84], re: [-1, 0.7, 0], lh: [0.24, 1.18, 0.12], le: [0.8, -0.6, -0.4], lf: [0.18, 0.1, 0.44], rf: [-0.18, 0.15, -0.28], rfr: [48, -10, 0], jaw: 18 }, 'in'], [2, { rh: [0.14, 0.98, 0.78] }], [2.5, { hp: [0, -0.12, 0.08], hr: [12, -10, 0], cr: [6, 6, 0], jaw: 0 }], [3, { ...S }]] },
    // Superman punch: tangan kanan lurus, kaki kanan terlempar ke belakang.
    { name: 'air', base: S, keys: [[0, { lf: [0.15, 0.36, 0.1], rf: [-0.15, 0.36, -0.06] }], [0.5, { hr: [0, -52, 0], rh: [-0.36, 1.42, -0.1], re: [-1, 0, -0.5], rf: [-0.14, 0.6, 0.24] }], [1, { hp: [0, 0.03, 0.1], hr: [34, 28, 0], cr: [2, 24, 0], hd: [6, 0, 0], rh: [0.02, 1.2, 0.92], re: [-1, -0.2, 0], ...guardL, lh: [0.24, 1.3, 0.12], lf: [0.15, 0.44, 0.2], rf: [-0.15, 0.6, -0.5], rk: [-0.3, -0.6, 1], rfr: [70, 0, 0], jaw: 16 }, 'in'], [2, {}], [3, { ...S, lf: [0.16, 0.24, 0.14], rf: [-0.16, 0.18, -0.1] }]] },
    // Gada kanan dicabut, diangkat dengan dua tangan, dihantamkan ke tanah, lalu disandang lagi.
    { name: 'special', base: S, keys: [[0, {}], [0.26, { hp: [0, -0.1, 0], hr: [0, -30, 0], cr: [-4, -8, 0], rh: [-0.3, 1.58, -0.12], re: [-1, 0.5, 0], lh: [0.16, 1.3, 0.4] }, 'out'], [0.34, { gw: [0, 1, 0], gr: slungR }], [0.7, { hp: [0, -0.02, -0.1], hr: [-14, -8, 0], sr: [-4, 0, 0], cr: [-12, 0, 0], hd: [-6, 0, 0], rh: [-0.1, 1.9, 0.02], lh: [0.08, 1.84, 0.1], le: [1, 0.2, 0.2], re: [-1, 0.2, 0.2], gr: [0.05, 0.62, -0.78], lf: [0.17, 0.26, 0.3], jaw: 24 }, 'out'],
      [1, { hp: [0, -0.36, 0.2], hr: [40, 0, 0], sr: [8, 0, 0], cr: [14, 0, 0], hd: [16, 0, 0], rh: [-0.07, 0.86, 0.66], lh: [0.09, 0.98, 0.58], le: [1, 0.2, 0], re: [-1, 0.2, 0], gr: [0.02, -0.86, 0.5], lf: [0.2, 0.1, 0.44], rf: [-0.2, 0.14, -0.28], rfr: [44, -20, 0], jaw: 38, tl: [30, 0, 0] }, 'in'], [2, {}], [2.25, { hp: [0, -0.32, 0.16], hr: [34, 0, 0], jaw: 16 }],
      [2.6, { hp: [0, -0.12, 0.02], hr: [4, -24, 0], sr: [0, 0, 0], cr: [-2, -8, 0], hd: [0, -14, 0], rh: [-0.3, 1.62, -0.06], lh: [0.16, 1.28, 0.4], le: S.le, re: [-1, 0.5, 0], gr: slungR, lf: S.lf, rf: S.rf, rfr: S.rfr, jaw: 0, tl: S.tl }], [2.72, { gw: [0, 0, 0] }], [3, { ...S }]] },
    // 1 pukulan pembuka, 3 dan 5 sabetan berputar, 7 kedua gada jatuh bersamaan.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.4, { hp: [0, -0.24, -0.06], hr: [14, -54, 0], hd: [-8, -20, 0], rh: [-0.34, 1.24, -0.16], re: [-1, 0, -0.6], jaw: 26 }, 'out'], [0.8, { jaw: 8 }], [1, { hp: [0, -0.1, 0.24], hr: [22, 34, 0], cr: [4, 24, 0], hd: [4, 0, 0], rh: [0.02, 1.34, 0.92], re: [-1, -0.3, 0], lh: [0.24, 1.26, 0.14], lf: [0.17, 0.1, 0.4], rfr: [50, -10, 0], jaw: 20 }, 'in'], [2, {}],
      [2.3, { hp: [0, -0.08, 0.04], hr: [-4, 0, 0], sr: [0, 0, 0], cr: [-8, 0, 0], hd: [-8, 0, 0], ...reach, lf: S.lf, rf: S.rf, rfr: S.rfr, jaw: 30 }, 'out'], [2.38, { gw: [1, 1, 0] }], [2.62, whirl(-36)], ...from(-36, 72, 2.62, 3, 3), ...from(72, 108, 3, 4, 2), ...from(108, 248, 4, 5, 4), ...from(248, 288, 5, 6, 2), ...from(288, 352, 6, 6.26, 2),
      [6.6, { hp: [0, 0, -0.08], hr: [-16, 360, 0], sr: [-4, 0, 0], cr: [-12, 0, 0], hd: [-10, 360, 0], lh: [0.24, 1.88, 0.0], rh: [-0.24, 1.88, 0.0], le: [1, 0.2, 0.2], re: [-1, 0.2, 0.2], gl: [0.16, 0.62, -0.78], gr: [-0.16, 0.62, -0.78], lf: [0.18, 0.24, 0.24], rf: [-0.18, 0.1, -0.1], lk: S.lk, rk: S.rk, lfr: [10, 360, 0], rfr: [0, 340, 0], jaw: 40 }, 'out'], [6.8, {}],
      [7, { hp: [0, -0.42, 0.22], hr: [44, 360, 0], sr: [8, 0, 0], cr: [14, 0, 0], hd: [10, 360, 0], lh: [0.24, 0.84, 0.62], rh: [-0.24, 0.84, 0.62], le: [1, 0.2, 0], re: [-1, 0.2, 0], gl: [0.02, -0.86, 0.5], gr: [-0.02, -0.86, 0.5], lf: [0.24, 0.1, 0.4], rf: [-0.24, 0.12, -0.12], rfr: [30, 340, 0], jaw: 46, tl: [30, 0, 0] }, 'in'], [8, {}], [8.25, { hp: [0, -0.38, 0.18], jaw: 24 }],
      [8.6, { hp: [0, -0.1, 0], hr: [0, 350, 0], sr: [0, 0, 0], cr: [-4, 0, 0], hd: [-4, 350, 0], ...reach, gl: slungL, gr: slungR, lf: S.lf, rf: S.rf, rfr: [16, 314, 0], jaw: 6, tl: S.tl }], [8.7, { gw: [0, 0, 0] }], [9, full]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.22, 0.2], hr: [30, -4, 0], hd: [-6, 0, 0], lh: [0.2, 1.06, 0.7], rh: [-0.2, 1.04, 0.68], le: [1, -0.3, 0], re: [-1, -0.3, 0] }, 'out'], [2, { lh: [0.12, 1.0, 0.62], rh: [-0.12, 0.98, 0.62] }], [3, { ...S }]] },
    // Pamer otot, lalu memiringkan kepala dengan manis.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.5, { hp: [0, -0.03, 0], hr: [-2, -62, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-2, -62, 0], lh: [0.34, 1.68, 0.44], rh: [-0.28, 1.68, -0.4], le: [0.4, -0.3, 1], re: [-0.5, -0.3, -1], lf: [0.12, 0.1, 0.2], rf: [-0.1, 0.1, -0.2], lfr: [0, -30, 0], rfr: [0, -92, 0], lk: [0, 0, 1], rk: [-1, 0, 0] }, 'out'], [0.85, { hp: [0, -0.08, 0], lh: [0.28, 1.6, 0.4], rh: [-0.24, 1.6, -0.36] }], [1.15, { hp: [0, -0.02, 0], lh: [0.34, 1.7, 0.44], rh: [-0.28, 1.7, -0.4], jaw: 14 }, 'out'], [1.5, {}],
      [1.95, { hp: [0, -0.02, 0], cr: [2, 0, 0], hd: [4, -62, 15], lh: [-0.1, 1.44, 0.3], rh: [-0.3, 1.44, 0.04], le: [0.5, -0.8, 0.8], re: [0.2, -0.8, -1], jaw: 10, tl: [-10, 30, 0] }], [2.3, { hd: [4, -62, -15], tl: [-10, -30, 0] }], [2.6, { hd: [4, -62, 12], tl: [-10, 20, 0] }]] },
  ];
}
// ─────────────────────── Sisik: Aikido ───────────────────────
const SISIK: Pose = {
  hp: [0, -0.13, 0], hr: [10, -40, 0], sr: [6, -4, 0], cr: [4, -4, 0], hd: [4, -14, 0],
  lh: [0.06, 1.2, 0.5], rh: [-0.06, 1.0, 0.3], le: [0.8, -0.8, 0], re: [-0.9, -0.5, -0.2],
  lf: [0.1, 0.1, 0.32], rf: [-0.18, 0.1, -0.28], lk: [0.3, 0, 1], rk: [-0.8, 0, 1], lfr: [0, -6, 0], rfr: [8, -58, 0], tl: [8, 14, 2], jaw: 0, loc: 0, spin: 0,
};
/** Meringkuk seperti trenggiling: dagu, lutut, dan ekor bertemu di depan perut. */
const CURLED: P = { loc: 1, sr: [50, 0, 0], cr: [50, 0, 0], hd: [50, 0, 0], lh: [0.12, 0.98, 0.46], rh: [-0.12, 0.94, 0.44], le: [1, 0, 0.2], re: [-1, 0, 0.2], lf: [0.1, 0.76, 0.34], rf: [-0.1, 0.76, 0.34], lk: [0.4, 1, 0.6], rk: [-0.4, 1, 0.6], lfr: [30, 0, 0], rfr: [30, 0, 0], tl: [252, 0, 16], jaw: 0 };
/** Bola yang berputar `a` derajat pada pusatnya, bukan pada pinggul. h = tinggi pusat dari lantai. */
const ball = (a: number, h = 0.47, z = 0): P => { const c = Math.cos(a * D), s = Math.sin(a * D), H = RESTS.sisik.hips[1]; return { ...CURLED, hr: [a, 0, 0], hp: [0, (h - (0.12 * c - 0.22 * s)) / H - 1, z - (0.12 * s + 0.22 * c)] }; };
const rolling = (t0: number, t1: number, a: number, b: number, h: (u: number) => number = () => 0.47, z = 0): Key[] => { const n = Math.ceil(Math.abs(b - a) / 40); return Array.from({ length: n + 1 }, (_, i): Key => [t0 + ((t1 - t0) * i) / n, ball(a + ((b - a) * i) / n, h(i / n), z), 'lin']); };
/** Punggung ke arah lawan, ekor menyapu ke depan setinggi `lift`. */
const lash = (yaw: number, pitch: number, tail: V3): P => ({ hr: [pitch, yaw, 0], sr: [6, 6, 0], cr: [2, 6, 0], hd: [2, yaw - 62, 0], lh: [-0.4, 1.06, -0.3], rh: [0.4, 1.1, -0.1], le: [-1, 0, -0.4], re: [1, 0, -0.4], lf: [-0.14, 0.1, 0.2], rf: [0.18, 0.12, -0.2], lk: [-0.6, 0, -1], rk: [0.6, 0, -1], lfr: [0, yaw, 0], rfr: [10, yaw - 22, 0], tl: tail });
function sisikClips(): Clip[] {
  const S = SISIK, T = S.tl;
  // Semua sisik terbuka: badan mekar, lengan dan ekor terentang.
  // Badan menghadap samping supaya kedua lengan terentang ke depan dan ke belakang.
  const bloom: P = { loc: 0, hp: [0, -0.06, 0.02], hr: [-8, -66, 0], sr: [-8, 0, 0], cr: [-12, 0, 0], hd: [-16, 10, 0], lh: [0.2, 1.6, 0.72], rh: [-0.3, 1.6, -0.62], le: [0.6, -0.8, 0], re: [-0.6, -0.8, 0], lf: [0.12, 0.1, 0.42], rf: [-0.18, 0.1, -0.36], lk: [0, 0, 1], rk: [-1, 0, 0.1], lfr: [0, -14, 0], rfr: [0, -96, 0], tl: [-44, 50, -6], jaw: 40 };
  const brace: P = { loc: 0, hp: [0, -0.4, 0], hr: [30, -10, 0], sr: [16, 0, 0], cr: [16, 0, 0], hd: [20, 0, 0], lh: [-0.1, 1.02, 0.3], rh: [0.1, 0.98, 0.34], le: [1, 0, 0.4], re: [-1, 0, 0.4], lf: [0.18, 0.1, 0.26], rf: [-0.2, 0.12, -0.24], lk: S.lk, rk: S.rk, lfr: [0, 10, 0], rfr: [24, -40, 0], tl: [60, 0, 8], jaw: 0 };
  const up = (S0: Pose, by: number): P => ({ ...S0, hr: add(S0.hr, [by, 0, 0]) });
  return [
    ...tailed(shared(S, 0.4, 0.014), {
      jump: [T, [30, 0, 0], [70, 0, 8], [14, 0, 0]], backdash: [T, [30, 0, 0], T, T], launched: [[40, 0, 0], [70, 10, 6], [96, 26, 6]], knockdown: [[96, 26, 6], [100, 34, 4], [110, 34, 4], [100, 34, 4], [100, 34, 4]],
      getup: [[100, 34, 4], [24, 30, 0], [16, 16, 2], T], defeat: [T, [18, 24, -6], [18, 28, -6]], grabbed: [T, [44, 0, 4], [34, 20, 4]],
    }).map((c) => (c.name === 'getup' ? { ...c, keys: c.keys.map(([t, p, e]): Key => [t, t > 0.3 && t < 0.5 ? { ...p, loc: 0, hp: [0, -0.44, -0.08], lf: [0.2, 0.1, 0.28], rf: [-0.24, 0.12, -0.24] } : p, e]) } : c)),
    { name: 'light', base: S, keys: [[0, {}], [0.4, { lh: [0.14, 1.18, 0.3], hr: [8, -30, 0] }], [1, { hp: [0, -0.1, 0.13], hr: [12, -64, 0], cr: [4, -16, 0], hd: [2, -8, 0], lh: [0.0, 1.35, 0.84], le: [1, -0.4, 0], rh: [-0.12, 1.02, 0.18] }, 'in'], [2, { lh: [0.0, 1.38, 0.84] }], [3, { ...S }]] },
    // Tebasan lengan dari atas kepala, seperti pedang.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hp: [0, -0.06, 0.02], hr: [2, -56, 0], cr: [-6, -8, 0], rh: [-0.12, 1.86, 0.08], re: [-1, 0, 0.3], lh: [0.1, 1.24, 0.38] }], [1, { hp: [0, -0.12, 0.18], hr: [16, 24, 0], cr: [8, 20, 0], hd: [4, 0, 0], rh: [0.02, 1.38, 0.84], re: [-1, -0.2, 0], lh: [0.18, 1.0, 0.16], rfr: [32, -30, 0], jaw: 10 }, 'in'], [2, { rh: [0.06, 1.12, 0.76], hp: [0, -0.16, 0.18] }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.6, { hp: [0, -0.24, 0], hr: [16, 50, 0], sr: [6, 8, 0], cr: [2, 8, 0], hd: [2, 14, 0], lh: [-0.2, 1.06, 0.3], rh: [-0.34, 1.0, 0.1], lf: [0.02, 0.1, 0.24], rf: [-0.1, 0.18, -0.16], lk: [0.6, 0, 0], rk: [-0.6, 0, 0.2], lfr: [0, 70, 0], rfr: [10, 20, 0], tl: [2, 40, 0] }],
      [1, { hp: [0, -0.2, 0.04], ...lash(166, 40, [-14, -8, -2]), jaw: 14 }, 'in'], [2, { hr: [40, 204, 0], hd: [2, 150, 0], tl: [-14, -34, -2] }, 'lin'], [2.45, { ...S, hp: [0, -0.18, 0.02], hr: [14, 276, 0], hd: [2, 316, 0], lfr: [0, 320, 0], rfr: [16, 280, 0], tl: [8, -10, 2], jaw: 0 }], [3, turned(S, 360)]] },
    { name: 'air', base: S, keys: [[0, { lf: [0.14, 0.42, 0.1], rf: [-0.14, 0.42, -0.1] }], [0.55, { hr: [-2, -20, 0], cr: [-10, 0, 0], hd: [-6, 0, 0], lh: [0.2, 1.84, 0.1], rh: [-0.2, 1.84, 0.08], le: [1, 0.2, 0], re: [-1, 0.2, 0], tl: [0, 0, -4] }], [1, { hp: [0, 0.02, 0.08], hr: [30, 0, 0], sr: [10, 0, 0], cr: [14, 0, 0], hd: [6, 0, 0], lh: [0.1, 1.1, 0.7], rh: [-0.1, 1.1, 0.7], le: [1, 0, 0], re: [-1, 0, 0], lf: [0.15, 0.46, -0.26], rf: [-0.15, 0.42, -0.32], lfr: [50, 0, 0], rfr: [50, 0, 0], tl: [50, 0, 4], jaw: 16 }, 'in'], [2, { lh: [0.12, 0.84, 0.56], rh: [-0.12, 0.84, 0.56] }], [3, { ...S, lf: [0.14, 0.26, 0.15], rf: [-0.14, 0.2, -0.1] }]] },
    // 0..0,5 meringkuk, lalu dua putaran penuh sampai bangkit lagi.
    { name: 'special', base: S, keys: [[0, {}], [0.28, brace, 'out'], ...rolling(0.58, 2.1, 40, 760, (u) => 0.47 + 0.1 * Math.sin(u * Math.PI * 4) ** 2), [2.32, { ...brace, hr: [744, -14, 0] }, 'out'], [2.6, { ...up(S, 720), hp: [0, -0.22, 0.04], hd: [8, -14, 0], tl: [20, 0, 4] }], [3, up(S, 720)]] },
    // 1..2 menggelinding menembus lawan, 3..4 berbalik, 5..6 semua sisik terbuka.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.3, brace, 'out'], [0.55, { hp: [0, -0.46, -0.06], hr: [36, 0, 0] }], ...rolling(0.82, 2.1, 40, 1130, () => 0.46), [2.3, ball(1180, 0.5)], [2.55, ball(1220, 0.8), 'out'], [2.8, ball(1190, 0.46), 'in'], ...rolling(2.95, 4.05, 1190, 0, () => 0.46).slice(1),
      [4.3, { ...brace, hr: [24, 0, 0] }, 'out'], [4.75, { ...brace, hp: [0, -0.5, -0.02], hr: [40, 0, 0], sr: [24, 0, 0], cr: [22, 0, 0], hd: [34, 0, 0] }], [5, bloom, 'out'], [6, { hp: [0, -0.04, 0.02], cr: [-15, 0, 0], tl: [-50, 56, -8], jaw: 46 }], [6.35, { hd: [-4, -4, 0], cr: [-4, 0, 0], lh: [0.16, 1.34, 0.6], rh: [-0.24, 1.2, -0.2], tl: [-10, 30, 0], jaw: 12 }], [7, { ...S }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.14, 0.16], hr: [14, -10, 0], hd: [2, 0, 0], lh: [0.14, 1.26, 0.64], rh: [-0.14, 1.2, 0.62], le: [1, -0.4, 0], re: [-1, -0.4, 0] }, 'out'], [2, { lh: [0.08, 1.24, 0.58], rh: [-0.08, 1.2, 0.56] }], [3, { ...S }]] },
    // Membungkuk hormat, meringkuk sebentar, lalu membuka semua sisiknya.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.45, { hp: [0, -0.02, 0], hr: [2, -30, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, -30, 0], lh: [0.17, 0.84, 0.12], rh: [-0.17, 0.84, 0.1], le: [1, 0, -0.5], re: [-1, 0, -0.5], lf: [0.1, 0.1, 0.05], rf: [-0.12, 0.1, -0.05], lfr: [0, -18, 0], rfr: [0, -40, 0], lk: [0.2, 0, 1], rk: [-0.4, 0, 1], tl: [2, 0, 0] }], [0.9, { hr: [34, -30, 0], sr: [10, 0, 0], hd: [40, -30, 0], tl: [34, 0, 0] }], [1.35, { hr: [2, -30, 0], sr: [0, 0, 0], hd: [-4, -30, 0], tl: [2, 0, 0] }], [1.65, { ...brace, hr: [30, -30, 0], hd: [26, -30, 0] }], [1.95, { ...bloom, hd: [-18, -10, 0] }, 'out'], [2.6, { hd: [-10, -16, 6], cr: [-8, 0, 0], jaw: 26 }]] },
  ];
}
// ─────────────────────── Cili: Capoeira ───────────────────────
const CILI: Pose = {
  hp: [0, -0.19, 0], hr: [16, -46, 0], sr: [8, -4, 0], cr: [4, -2, 0], hd: [0, -16, 0],
  lh: [0.02, 1.26, 0.36], rh: [-0.38, 0.98, -0.1], le: [0.9, -0.4, 0.3], re: [-0.9, 0.1, -0.7],
  lf: [0.12, 0.09, 0.28], rf: [-0.15, 0.12, -0.38], lk: [0.4, 0, 1], rk: [-0.6, 0, 1], lfr: [0, -12, 0], rfr: [30, -50, 0], tl: [-26, 10, -4], jaw: 0, loc: 0, spin: 0,
};
const BUNDLE: P = { loc: 1, sr: [24, 0, 0], cr: [22, 0, 0], hd: [28, 0, 0], lh: [0.16, 0.86, 0.34], rh: [-0.16, 0.84, 0.32], le: [1, 0, 0], re: [-1, 0, 0], lf: [0.09, 0.56, 0.28], rf: [-0.09, 0.54, 0.26], lk: [0.3, 0.5, 1], rk: [-0.3, 0.5, 1], lfr: [40, 0, 0], rfr: [40, 0, 0], tl: [0, 0, 0] };
/** Salto meringkuk pada poros pinggul; `h` = seberapa tinggi pinggul terangkat di puncaknya. */
const salto = (t0: number, t1: number, a: number, b: number, h: number, yaw = 0): Key[] => { const n = Math.ceil(Math.abs(b - a) / 50); return Array.from({ length: n + 1 }, (_, i): Key => { const u = i / n; return [t0 + (t1 - t0) * u, { ...BUNDLE, hr: [a + (b - a) * u, yaw, 0], hp: [0, -0.1 + h * 4 * u * (1 - u), 0] }, 'lin']; }); };
/** Kaki kompas: kedua tangan di tanah, punggung ke lawan, tumit kanan melingkar di atas. */
const COMPASS: P = { hp: [0, -0.04, 0.02], hr: [112, -186, 0], sr: [10, 0, 0], cr: [8, 0, 0], hd: [150, -196, 0], lh: [-0.18, 0.09, -0.42], rh: [0.16, 0.09, -0.4], le: [-1, 0.2, 0.2], re: [1, 0.2, 0.2], lf: [0.0, 0.09, -0.06], lk: [0, 0, -1], lfr: [0, -170, 0], rf: [0.02, 1.12, 0.74], rk: [0.4, -0.6, -0.4], rfr: [110, -180, 0], tl: [-30, 0, 0], jaw: 14 };
const CROUCH_IN: P = { hp: [0, -0.24, 0], hr: [74, -130, 0], sr: [10, -4, 0], cr: [8, -4, 0], hd: [70, -170, 0], lh: [-0.22, 0.12, -0.28], rh: [0.02, 0.3, -0.4], le: [-0.8, 0.2, 0.5], re: [0.8, 0.2, 0.2], lf: [0.05, 0.09, 0.08], lk: [0, 0, -1], lfr: [0, -120, 0], rf: [0.24, 0.2, -0.3], rk: [0.4, 0, -0.8], rfr: [50, -150, 0], tl: [-20, 0, 0] };
function ciliClips(): Clip[] {
  const S = CILI, all = shared(S, 0.42, 0.02).filter((c) => c.name !== 'idle' && c.name !== 'backdash');
  const wide: P = { lh: [0.44, 1.3, 0.0], rh: [-0.46, 1.2, -0.16], le: [0.9, 0, -0.5], re: [-0.9, 0, -0.5] };
  // Tendangan melingkar kaki kanan setinggi kepala.
  const wheel: P = { hp: [0, 0.0, 0.08], hr: [-14, 58, -16], sr: [-4, 6, 0], cr: [0, 4, 0], hd: [2, 6, 0], rf: [0.0, 1.22, 0.76], rk: [-0.6, 0.7, 0.3], rfr: [50, 60, -40], lf: [0.08, 0.09, 0.02], lk: [0.4, 0, 1], lfr: [14, 80, 0], ...wide };
  return [
    ...all,
    // Ginga: badan mengayun ke samping, tangan bergantian menjaga muka.
    { name: 'idle', loop: true, base: S, keys: [[0, {}], [0.25, { hp: [0.04, -0.14, 0.02], rf: [-0.2, 0.2, -0.16], rfr: [30, -40, 0] }], [0.5, { hp: [-0.06, -0.24, 0.02], hr: [18, -14, 0], sr: [8, 0, 0], cr: [4, 4, 0], hd: [0, -8, 0], lh: [0.42, 0.98, -0.02], le: [0.9, 0.1, -0.7], rh: [-0.02, 1.24, 0.38], re: [-0.9, -0.4, 0.3], rf: [-0.3, 0.09, 0.0], rfr: [0, -26, 0] }], [0.75, { hp: [0.02, -0.15, 0.02], hr: [16, -30, 0], lh: [0.2, 1.16, 0.26], rh: [-0.22, 1.14, 0.2], rf: [-0.22, 0.2, -0.18], rfr: [30, -40, 0] }], [1, { ...S }]] },
    { name: 'backdash', base: S, keys: [[0, {}], [0.12, { hp: [0, -0.3, -0.02], hr: [10, -30, 0] }], ...salto(0.2, 0.8, -20, -360, 0.12), [0.9, { ...S, hr: [-338, -40, 0], hp: [0, -0.28, -0.02] }], [1, { ...S, hr: [-344, -46, 0] }]] },
    // Tumit kaki depan mengibas lurus.
    { name: 'light', base: S, keys: [[0, {}], [0.45, { hp: [0, -0.08, 0], hr: [2, -56, 0], lf: [0.08, 0.6, 0.3], lk: [0.3, 0.8, 0.7], lfr: [0, -30, 0] }], [1, { hp: [0, -0.02, 0.06], hr: [-22, -66, 8], hd: [2, -10, 0], lf: [0.0, 1.3, 0.72], lk: [0.4, 0.8, 0.2], lfr: [-50, -50, 0], rf: [-0.1, 0.09, -0.12], rfr: [6, -96, 0], ...wide }, 'in'], [2, { lf: [-0.1, 1.3, 0.68] }], [3, { ...S }]] },
    // Kaki kanan melengkung dari luar ke dalam seperti bulan sabit.
    { name: 'light2', base: S, keys: [[0, {}], [0.55, { hp: [0, -0.06, 0.02], hr: [-4, -20, -8], rf: [-0.46, 0.78, 0.3], rk: [-0.6, 0.6, 0.7], rfr: [0, -20, -20], lfr: [0, 24, 0], ...wide }], [1, { hp: [0, 0, 0.08], hr: [-16, 24, -10], hd: [2, 4, 0], rf: [-0.1, 1.32, 0.74], rk: [-0.4, 0.8, 0.4], rfr: [-30, 20, -30], lf: [0.08, 0.09, 0.04], lfr: [10, 44, 0], jaw: 10 }, 'in'], [2, { hr: [-16, 44, -8], rf: [0.26, 1.26, 0.66] }, 'lin'], [2.5, { hp: [0, -0.1, 0.04], hr: [6, 0, 0], rf: [-0.06, 0.3, 0.2], rfr: [20, -10, 0], lfr: [0, 0, 0], jaw: 0 }], [3, { ...S }]] },
    { name: 'heavy', base: S, keys: [[0, {}], [0.45, CROUCH_IN], [0.72, { ...CROUCH_IN, hr: [96, -156, 0], hd: [120, -180, 0], rf: [0.5, 0.5, -0.1], lh: [-0.2, 0.09, -0.34], rh: [0.12, 0.1, -0.4] }], [1, COMPASS, 'in'], [2, { hr: [112, -220, 0], rf: [-0.42, 1.08, 0.58], rfr: [110, -214, 0], lfr: [0, -206, 0] }, 'lin'], [2.45, { hp: [0, -0.22, 0], hr: [58, -290, 0], hd: [20, -350, 0], lh: [-0.1, 0.6, 0.2], rh: [-0.42, 0.7, -0.2], le: [0.8, -0.2, 0], re: [-0.8, 0, -0.4], lf: [0.12, 0.09, 0.2], lk: S.lk, lfr: [0, -330, 0], rf: [-0.36, 0.3, -0.2], rk: S.rk, rfr: [40, -380, 0], tl: S.tl, jaw: 0 }], [3, turned(S)]] },
    // Dua lutut terangkat bersama.
    { name: 'air', base: S, keys: [[0, { lf: [0.12, 0.38, 0.08], rf: [-0.12, 0.38, -0.08] }], [1, { hp: [0, 0.05, 0.1], hr: [-16, 0, 0], sr: [10, 0, 0], cr: [10, 0, 0], hd: [6, 0, 0], lf: [0.09, 0.5, 0.12], rf: [-0.09, 0.48, 0.1], lk: [0.1, 0.5, 1], rk: [-0.1, 0.5, 1], lfr: [54, 0, 0], rfr: [54, 0, 0], ...wide, lh: [0.36, 1.42, 0.2], rh: [-0.36, 1.4, 0.16], jaw: 14 }, 'out'], [2, { hp: [0, 0.04, 0.12] }], [3, { ...S, lf: [0.13, 0.24, 0.15], rf: [-0.13, 0.18, -0.1] }]] },
    // 0..0,55 salto ke belakang menghindar, lalu melesat dan menendang melingkar.
    { name: 'special', base: S, keys: [[0, { hp: [0, -0.3, 0] }], ...salto(0.08, 0.56, -20, -360, 0.2), [0.7, { ...S, hp: [0, -0.36, -0.04], hr: [-330, -76, 0], cr: [6, -14, 0], lh: [0.1, 0.9, 0.36], rh: [-0.4, 0.9, -0.3] }, 'out'], [0.88, { ...wide, hr: [-350, -6, 0], hp: [0, -0.1, 0.06], rf: [-0.4, 0.5, -0.1], rk: [-0.8, 0.5, 0.5], rfr: [30, -20, 0], lf: [0.1, 0.09, 0.1], lfr: [0, 30, 0] }], [1, { ...wheel, hr: [-374, 58, -16], jaw: 20 }, 'in'], [2, { hr: [-372, 96, -14], rf: [0.36, 1.2, 0.56], rfr: [50, 100, -40], lfr: [14, 120, 0] }, 'lin'], [2.4, { hp: [0, -0.16, 0.04], hr: [-346, 210, 0], hd: [2, 290, 0], rf: [0.24, 0.34, -0.2], rk: [0.4, 0, -0.6], rfr: [30, 210, 0], lfr: [0, 230, 0], lk: [0, 0, 1], jaw: 0 }], [3, { ...turned(S, 360), hr: [-344, 314, 0] }]] },
    // 1 kaki melingkar, 3 tendangan rendah bertumpu tangan, 5 sabit bulan, 7 tumit berputar, 9 salto penutup dengan dua kaki.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.3, { hp: [-0.06, -0.3, 0], hr: [18, -14, 0], lh: [0.42, 0.98, -0.02], rh: [-0.02, 1.24, 0.38], rf: [-0.3, 0.09, 0.0], rfr: [0, -26, 0] }], [0.7, { ...S, hp: [0, -0.26, 0], hr: [36, -56, 0], rf: [-0.3, 0.2, -0.4] }], [1, { ...wheel, jaw: 16 }, 'in'], [2, { hr: [-12, 80, -14], rf: [0.28, 1.2, 0.64] }, 'lin'],
      [2.5, { ...S, hp: [0, -0.4, 0], hr: [10, -20, 10], lh: [0.3, 1.1, 0.2], rh: [-0.34, 0.3, -0.24], lf: [0.1, 0.4, 0.3], lk: [0.3, 1, 0.6] }], [3, { hp: [0, -0.46, 0.04], hr: [-36, -66, 14], sr: [6, 0, 0], cr: [6, 0, 0], hd: [2, -10, 0], lh: [0.4, 1.1, 0.0], le: [1, 0, -0.4], rh: [-0.28, 0.1, -0.42], re: [-0.8, 0.4, -0.6], lf: [0.0, 0.62, 0.8], lk: [0.4, 0.9, 0.2], lfr: [-40, -50, 0], rf: [-0.12, 0.09, 0.02], rk: [-0.8, 0.2, 0.8], rfr: [0, -80, 0], jaw: 18 }, 'in'], [4, { lf: [0.18, 0.6, 0.78] }],
      [4.5, { hp: [0, -0.1, 0.02], hr: [-2, -10, -6], rf: [-0.44, 0.7, 0.2], rk: [-0.6, 0.6, 0.7], rfr: [0, -20, -20], lf: [0.1, 0.09, 0.06], lk: S.lk, lfr: [0, 24, 0], ...wide }], [5, { hp: [0, 0, 0.08], hr: [-16, 24, -10], sr: [0, 0, 0], cr: [0, 0, 0], hd: [2, 4, 0], rf: [-0.06, 1.32, 0.74], rk: [-0.4, 0.8, 0.4], rfr: [-30, 20, -30], lfr: [10, 44, 0], jaw: 14 }, 'in'], [6, { rf: [0.24, 1.28, 0.68] }],
      [6.45, { ...CROUCH_IN, hr: [50, -110, 0], hd: [10, -190, 0], hp: [0, -0.16, 0] }], [7, COMPASS, 'in'], [8, { hr: [112, -214, 0], rf: [-0.36, 1.1, 0.62], rfr: [110, -206, 0] }, 'lin'], [8.35, { ...turned(S), hp: [0, -0.42, 0], hr: [30, -372, 0], hd: [0, -366, 0], lh: [0.3, 0.8, -0.2], rh: [-0.3, 0.8, -0.24] }],
      ...salto(8.45, 8.85, 20, 260, 0.1, -360), [9, { loc: 1, hp: [0, 0.02, 0.02], hr: [308, -360, 0], sr: [4, 0, 0], cr: [6, 0, 0], hd: [10, 0, 0], lh: [0.5, 1.4, 0.2], rh: [-0.5, 1.4, 0.2], lf: [0.12, 0.36, 0.5], rf: [-0.12, 0.34, 0.5], lk: [0.2, 0.6, 1], rk: [-0.2, 0.6, 1], lfr: [-10, 0, 0], rfr: [-10, 0, 0], jaw: 34 }, 'out'], [10, { hr: [338, -360, 0], hp: [0, -0.16, 0.0], lf: [0.13, 0.2, 0.3], rf: [-0.13, 0.18, 0.28] }],
      [10.3, { ...turned(S), hp: [0, -0.44, 0.02], hr: [390, -372, 0], hd: [0, -368, 0], ...wide, lh: [0.4, 0.84, 0.1], rh: [-0.42, 0.8, -0.06], jaw: 6 }, 'out'], [11, { ...turned(S), hr: [376, -406, 0] }]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, -0.12, 0.16], hr: [14, -10, 0], hd: [2, 0, 0], lh: [0.12, 1.32, 0.62], rh: [-0.12, 1.28, 0.6], le: [1, -0.4, 0], re: [-1, -0.4, 0] }, 'out'], [2, { lh: [0.08, 1.3, 0.56], rh: [-0.08, 1.28, 0.54] }], [3, { ...S }]] },
    // Meroda, lalu berdiri dengan satu tangan dan menjulurkan kaki.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.4, { hp: [0, -0.24, 0], hr: [10, -20, 24], lh: [0.4, 1.5, 0.1], rh: [-0.5, 0.6, 0.1], hd: [0, -20, 0] }], [0.75, { loc: 1, hp: [0, -0.08, 0], hr: [0, -30, 104], sr: [0, 0, 0], cr: [0, 0, 0], hd: [-6, 0, 0], lh: [0.42, 1.68, 0.06], rh: [-0.34, 1.74, 0.02], le: [0.6, 0, -0.6], re: [-0.6, 0, -0.6], lf: [0.36, 0.2, 0.06], rf: [-0.42, 0.26, -0.02], lk: [0.4, 0, 1], rk: [-0.4, 0, 1], lfr: [40, 0, 0], rfr: [40, 0, 0] }, 'lin'], [1.05, { hp: [0, 0.03, 0], hr: [0, -30, 184], lh: [0.28, 1.74, 0.04], rh: [-0.28, 1.74, 0.02], lf: [0.34, 0.24, 0.2], rf: [-0.4, 0.36, -0.1] }, 'lin'], [1.75, { hr: [0, -30, 180], rh: [-0.5, 1.3, 0.0], lf: [0.42, 0.34, 0.14], rf: [-0.16, 0.5, 0.2] }], [2.15, { hp: [0, -0.1, 0], hr: [0, -30, 280], lh: [0.36, 1.7, 0.04], rh: [-0.4, 1.62, 0.02], lf: [0.4, 0.2, 0.02], rf: [-0.38, 0.22, 0.0] }, 'lin'], [2.55, { ...S, hp: [0, -0.16, 0], hr: [10, -34, 360], hd: [-8, -30, 0], ...wide, lh: [0.36, 1.56, 0.12], rh: [-0.4, 0.98, -0.06], jaw: 26 }, 'out'], [3, { hd: [-4, -36, 8], jaw: 16 }]] },
  ];
}
// ─────────────────────── Kasu: Taekwondo ───────────────────────
const KASU: Pose = {
  hp: [0, -0.07, 0], hr: [3, -62, 0], sr: [2, -6, 0], cr: [2, -6, 0], hd: [2, -18, 0],
  lh: [0.08, 1.4, 0.36], rh: [-0.12, 1.28, 0.18], le: [0.7, -1, 0], re: [-0.6, -1, -0.2],
  lf: [0.06, 0.1, 0.27], rf: [-0.1, 0.12, -0.3], lk: [0.2, 0, 1], rk: [-0.6, 0, 1], lfr: [4, -28, 0], rfr: [16, -78, 0], tl: [-6, 6, 0], jaw: 0, loc: 0, spin: 0,
};
/** Tendangan samping kaki kiri: badan rebah ke belakang, tungkai lurus menjauh. */
const JAB_KICK = (y: number, z: number, lean: number): P => ({ hp: [0, 0.02, 0.1], hr: [-lean, -84, 12], sr: [2, 0, 0], cr: [2, 0, 0], hd: [2, -8, 0], lf: [0.0, y, z], lk: [0.5, 0.9, 0.2], lfr: [-30, -84, 0], rf: [-0.08, 0.1, -0.06], rk: [-0.6, 0, 0.8], rfr: [10, -112, 0], lh: [0.24, 1.3, 0.3], rh: [-0.24, 1.42, -0.16], le: [0.7, -0.8, 0], re: [-0.8, -0.6, -0.4] });
/** Tendangan melingkar kaki kanan. */
const ROUND = (y: number, z: number, yaw = 60): P => ({ hp: [0, 0.02, 0.08], hr: [-20, yaw, -18], sr: [-4, 6, 0], cr: [0, 4, 0], hd: [2, 4, 0], rf: [0.0, y, z], rk: [-0.6, 0.7, 0.3], rfr: [50, yaw, -40], lf: [0.06, 0.1, 0.02], lk: [0.3, 0, 1], lfr: [14, yaw + 22, 0], lh: [0.2, 1.42, 0.14], rh: [-0.4, 1.12, -0.18], le: [0.7, -0.8, 0], re: [-1, 0, -0.6] });
const CHAMBER_L: P = { hp: [0, 0, 0.02], hr: [-2, -70, 2], lf: [0.05, 0.86, 0.3], lk: [0.3, 0.9, 0.6], lfr: [10, -60, 0], rf: [-0.08, 0.1, -0.08], rfr: [8, -96, 0] };
const CHAMBER_R: P = { hp: [0, 0, 0.02], hr: [-4, 10, -8], rf: [-0.28, 0.86, 0.14], rk: [-0.7, 0.7, 0.6], rfr: [30, 10, 0], lf: [0.07, 0.1, 0.06], lfr: [0, 40, 0], lh: [0.16, 1.44, 0.26], rh: [-0.3, 1.24, 0.02] };
function kasuClips(): Clip[] {
  const S = KASU, T = S.tl;
  const spread: P = { lh: [0.62, 1.66, -0.1], rh: [-0.62, 1.66, -0.14], le: [0.6, 0, -1], re: [-0.6, 0, -1] };
  return [
    ...tailed(shared(S, 0.46, 0.03), {
      jump: [T, [-30, 0, 0], [-40, 0, 0], [-10, 0, 0]], backdash: [T, [-20, 0, 0], T, T], launched: [[10, 0, 0], [20, 0, 0], [30, 10, 0]], knockdown: [[30, 10, 0], [34, 16, 0], [40, 16, 0], [34, 16, 0], [34, 16, 0]], getup: [[34, 16, 0], [10, 10, 0], [0, 6, 0], T], run: [[-30, 0, 0]],
    }),
    // Tendangan depan kaki kiri: lutut naik dulu, lalu cakar menyentak lurus.
    { name: 'light', base: S, keys: [[0, {}], [0.5, { ...CHAMBER_L, hr: [-2, -36, 0] }], [1, { hp: [0, 0.02, 0.1], hr: [-16, -40, 4], hd: [2, -8, 0], lf: [0.02, 1.32, 1.0], lk: [0.2, 0.9, 0.4], lfr: [-40, -20, 0], rf: [-0.08, 0.1, -0.08], rfr: [12, -80, 0], lh: [0.24, 1.36, 0.26] }, 'in'], [2, {}], [3, { ...S }]] },
    { name: 'light2', base: S, keys: [[0, {}], [0.55, CHAMBER_R], [1, { ...ROUND(1.35, 0.98), jaw: 10 }, 'in'], [2, { hr: [-18, 76, -16], rf: [0.14, 1.33, 0.94] }, 'lin'], [2.5, { hp: [0, -0.02, 0.05], hr: [0, 10, 0], rf: [-0.14, 0.5, 0.24], rfr: [20, 0, 0], lfr: [0, 14, 0], lh: S.lh, rh: S.rh, jaw: 0 }], [3, { ...S }]] },
    // Tendangan samping: kaki belakang mengejar, lutut menekuk, lalu didorong penuh.
    { name: 'heavy', base: S, keys: [[0, {}], [0.38, { hp: [0, -0.1, 0.06], rf: [-0.04, 0.12, 0.08], rfr: [10, -90, 0] }], [0.7, { ...CHAMBER_L, hr: [-8, -88, 6], lf: [0.06, 0.98, 0.26] }], [1, { ...JAB_KICK(1.28, 1.08, 34), jaw: 20 }, 'in'], [2, { lf: [0.0, 1.28, 1.1] }], [2.4, { ...CHAMBER_L, jaw: 0 }], [3, { ...S }]] },
    // Lutut terbang.
    { name: 'air', base: S, keys: [[0, { lf: [0.12, 0.44, 0.1], rf: [-0.12, 0.44, -0.1] }], [1, { hp: [0, 0.05, 0.1], hr: [-12, 8, 0], sr: [6, 0, 0], cr: [6, 0, 0], hd: [6, 0, 0], lf: [0.08, 0.62, 0.16], lk: [0.1, 0.5, 1], lfr: [50, 0, 0], rf: [-0.1, 0.4, -0.36], rk: [-0.2, -0.2, 1], rfr: [60, 0, 0], ...spread, tl: [-40, 0, 0], jaw: 20 }, 'out'], [2, { hp: [0, 0.05, 0.12] }], [3, { ...S, lf: [0.12, 0.28, 0.15], rf: [-0.12, 0.22, -0.1] }]] },
    // 1..2 cakar kanan, 3..4 cakar kiri, keduanya selagi melayang.
    { name: 'special', base: S, keys: [[0, {}], [0.32, { hp: [0, -0.3, -0.04], hr: [20, -30, 0], hd: [-4, -10, 0], ...spread, lh: [0.5, 1.1, -0.3], rh: [-0.5, 1.1, -0.34], tl: [10, 0, 0] }, 'out'], [0.68, { hp: [0, 0.06, 0], hr: [-10, 0, 0], sr: [4, 0, 0], cr: [4, 0, 0], ...spread, lf: [0.12, 0.62, 0.0], rf: [-0.08, 0.9, 0.3], lk: [0.2, 0.3, 1], rk: [-0.2, 0.9, 0.8], lfr: [40, 0, 0], rfr: [-10, 0, 0], tl: [-50, 0, 0], jaw: 34 }], [1, { hr: [-26, 10, -4], rf: [-0.06, 1.0, 0.94], rk: [-0.2, 0.9, 0.4], rfr: [-50, 0, 0] }, 'in'], [2, { rf: [-0.08, 0.66, 0.78], lf: [0.08, 0.92, 0.34], lk: [0.2, 0.9, 0.8], lfr: [-10, 0, 0] }],
      [3, { hr: [-24, -14, 4], lf: [0.06, 0.94, 0.98], lk: [0.2, 0.9, 0.4], lfr: [-50, 0, 0], rf: [-0.12, 0.5, 0.0], rfr: [30, 0, 0], rk: [-0.2, 0.2, 1] }, 'in'], [4, { lf: [0.08, 0.5, 0.84], lfr: [-20, 0, 0] }], [4.4, { hp: [0, -0.26, 0.04], hr: [16, -30, 0], lf: [0.1, 0.1, 0.36], lk: S.lk, lfr: [0, -10, 0], rf: [-0.14, 0.14, -0.2], rk: S.rk, rfr: [30, -50, 0], lh: [0.4, 1.1, 0.1], rh: [-0.4, 1.1, 0.0], tl: [0, 0, 0], jaw: 6 }], [5, { ...S }]] },
    // 1 samping, 3 melingkar tinggi, 5 belakang ke perut, 7 kait berputar, 9 melompat tinggi dan menghunjamkan dua cakar.
    { name: 'ultimate', base: S, keys: [[0, {}], [0.45, { hp: [0, -0.2, -0.04], hr: [10, -40, 0], cr: [-6, 0, 0], hd: [-24, -10, 0], ...spread, lh: [0.56, 1.0, -0.2], rh: [-0.56, 1.0, -0.24], jaw: 44 }, 'out'], [0.8, { ...CHAMBER_L, jaw: 10 }], [1, { ...JAB_KICK(1.22, 1.08, 32), jaw: 16 }, 'in'], [2, {}],
      [2.6, { ...CHAMBER_R, jaw: 4 }], [3, ROUND(1.4, 0.98), 'in'], [4, { rf: [0.14, 1.38, 0.94] }], [4.5, { hp: [0, -0.06, 0.02], hr: [12, 120, 0], hd: [2, 40, 0], rf: [0.0, 0.3, 0.1], rk: [0, 0.4, 1], rfr: [20, 120, 0], lf: [0.04, 0.1, 0.0], lfr: [0, 130, 0], lk: [0.6, 0, -0.4] }],
      [5, { hp: [0, -0.06, 0.06], hr: [48, 176, 0], sr: [4, 0, 0], cr: [-6, 0, 0], hd: [14, 80, 0], lh: [-0.3, 1.2, -0.4], rh: [0.26, 1.2, -0.36], le: [-0.6, -0.8, 0.3], re: [0.6, -0.8, 0.3], rf: [0.02, 0.1, -0.02], rk: [0, 0, -1], rfr: [0, 180, 0], lf: [0.0, 0.9, 0.98], lk: [-0.4, -0.9, 0.1], lfr: [84, 180, 0], jaw: 22 }, 'in'], [6, {}],
      [6.5, { hp: [0, 0.0, 0.02], hr: [6, 300, -10], hd: [2, 330, 0], sr: [0, 0, 0], cr: [0, 0, 0], rf: [-0.4, 0.8, 0.0], rk: [-0.7, 0.6, 0.6], rfr: [30, 330, 0], lf: [0.06, 0.1, 0.06], lk: [0.3, 0, 1], lfr: [0, 340, 0], lh: [0.2, 1.42, 0.2], rh: [-0.4, 1.2, -0.1], le: [0.7, -0.8, 0], re: [-1, 0, -0.6], jaw: 6 }], [7, { ...ROUND(1.42, 0.98, 424), hd: [2, 364, 0] }, 'in'], [8, { hr: [-18, 444, -16], rf: [0.18, 1.4, 0.92] }],
      [8.28, { ...turned(S, 360), hp: [0, -0.32, -0.02], hr: [22, 340, 0], hd: [-10, 350, 0], lh: [0.5, 1.0, -0.3], rh: [-0.5, 1.0, -0.34], le: [0.8, 0, -0.8], re: [-0.8, 0, -0.8], lf: [0.12, 0.1, 0.16], rf: [-0.14, 0.12, -0.16], lfr: [0, 350, 0], rfr: [20, 330, 0], tl: [10, 0, 0] }], [8.7, { hp: [0, 0.06, 0], hr: [-6, 360, 0], hd: [10, 360, 0], ...spread, lh: [0.6, 1.86, -0.04], rh: [-0.6, 1.86, -0.08], lf: [0.12, 0.84, 0.26], rf: [-0.12, 0.84, 0.24], lk: [0.3, 0.9, 1], rk: [-0.3, 0.9, 1], lfr: [10, 360, 0], rfr: [10, 360, 0], tl: [-60, 0, 0], jaw: 50 }, 'out'],
      [9, { hp: [0, 0.02, 0.0], hr: [-28, 360, 0], lf: [0.12, 0.72, 0.92], rf: [-0.12, 0.7, 0.9], lk: [0.3, 0.9, 0.4], rk: [-0.3, 0.9, 0.4], lfr: [-40, 360, 0], rfr: [-40, 360, 0], jaw: 44 }, 'in'], [10, { hp: [0, -0.3, 0.06], hr: [14, 360, 0], hd: [6, 360, 0], lf: [0.16, 0.1, 0.4], rf: [-0.16, 0.1, 0.3], lk: S.lk, rk: S.rk, lfr: [0, 364, 0], rfr: [0, 350, 0], lh: [0.56, 1.1, 0.0], rh: [-0.56, 1.1, -0.04], tl: [0, 0, 0] }, 'out'], [10.4, { jaw: 12 }], [11, turned(S, 360)]] },
    { name: 'grab', base: S, keys: [[0, {}], [1, { hp: [0, 0, 0.1], hr: [-12, -30, 2], hd: [2, -6, 0], lf: [0.04, 1.2, 0.72], lk: [0.3, 0.9, 0.7], lfr: [-20, -10, 0], rf: [-0.08, 0.1, -0.06], rfr: [10, -84, 0], lh: [0.34, 1.4, 0.2], rh: [-0.36, 1.34, 0.0] }, 'out'], [2, { lfr: [10, -10, 0] }], [3, { ...S }]] },
    // Membungkuk, lalu mengibaskan bulu dan mendongak.
    { name: 'victory', base: S, rate: 20, keys: [[0, {}], [0.45, { hp: [0, 0, 0], hr: [0, -30, 0], sr: [0, 0, 0], cr: [0, 0, 0], hd: [0, -30, 0], lh: [0.2, 1.02, 0.12], rh: [-0.2, 1.02, 0.1], le: [1, 0, -0.4], re: [-1, 0, -0.4], lf: [0.1, 0.1, 0.04], rf: [-0.1, 0.1, -0.04], lfr: [0, -20, 0], rfr: [0, -40, 0], lk: [0.1, 0, 1], rk: [-0.3, 0, 1] }], [0.9, { hr: [36, -30, 0], sr: [8, 0, 0], hd: [44, -30, 0], tl: [-20, 0, 0] }], [1.35, { hr: [0, -30, 0], sr: [0, 0, 0], hd: [-4, -30, 0], tl: T }], [1.75, { hr: [-6, -34, 0], cr: [-10, 0, 0], hd: [-34, -34, 0], ...spread, rf: [-0.08, 0.62, 0.16], rk: [-0.3, 0.6, 1], rfr: [30, -30, 0], tl: [-50, 0, 0], jaw: 46 }, 'out'], [2.3, { hd: [-28, -40, 8], jaw: 38 }], [2.7, { hd: [-4, -40, 0], cr: [0, 0, 0], lh: [0.4, 1.2, 0.0], rh: [-0.4, 1.2, -0.04], jaw: 8 }]] },
  ];
}

// ─────────────────────── Serangan berarah: bawah, sapuan, naik, dan udara ───────────────────────
/** Jongkok: pinggul turun, badan condong, tangan tetap menjaga. Dasar semua serangan bawah. */
function crouched(S: Pose): Pose {
  return { ...S, hp: [S.hp[0], -0.47, -0.05], hr: [S.hr[0] + 18, S.hr[1], 0], sr: [S.sr[0] + 8, S.sr[1], 0], cr: [S.cr[0] + 8, S.cr[1], 0], hd: [2, S.hd[1], 0],
    lh: add(S.lh, [0.02, -0.5, 0]), rh: add(S.rh, [-0.02, -0.46, 0.06]), lf: add(S.lf, [0.03, 0, 0.04]), rf: add(S.rf, [-0.04, 0.03, -0.04]), rfr: [S.rfr[0] + 26, S.rfr[1], 0] };
}
/** Klip jongkok bersama; ekor dan sayap mengikuti dasar petarungnya. */
function crouchClips(S: Pose, extra: P = {}): Clip[] {
  const C: Pose = { ...crouched(S), ...extra }, hands: P = { lh: [0.1, 1.12, 0.36], rh: [-0.08, 1.08, 0.31], le: [0.4, -1, 0.35], re: [-0.4, -1, 0.35], hd: [14, -6, 0], hr: [C.hr[0] + 4, S.hr[1] + 14, 0] };
  return [
    { name: 'crouch', base: S, keys: [[0, {}], [0.28, C, 'out'], [0.7, { hp: add(C.hp, [0, -0.014, 0]), lh: add(C.lh, [0, -0.012, 0.01]) }], [1, { hp: C.hp, lh: C.lh }]] },
    { name: 'crouchBlock', base: C, keys: [[0, {}], [0.25, hands, 'out'], [0.72, {}], [0.78, { hp: add(C.hp, [0, -0.02, -0.1]), lh: [0.11, 1.08, 0.24], rh: [-0.09, 1.05, 0.2], hd: [20, -6, 0] }, 'out'], [1, { hp: C.hp, ...hands }]] },
  ];
}
const TUCK: P = { lf: [0.13, 0.42, 0.08], rf: [-0.13, 0.43, -0.1] };
const landing = (S: Pose): P => ({ ...S, lf: [0.13, 0.26, 0.15], rf: [-0.13, 0.2, -0.1] });

const DIRECTED: Record<string, () => Clip[]> = {
  ragnar() {
    const S = RAGNAR, C = crouched(S);
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [0.5, { hr: [22, -46, 0], rh: [-0.24, 0.96, 0.08] }], [1, { hp: [0, -0.44, 0.13], hr: [28, 24, 0], cr: [6, 20, 0], hd: [0, 0, 0], rh: [0.0, 0.88, 0.94], re: [-1, -0.2, 0], lh: [0.18, 1.02, 0.16], rfr: [48, 6, 0], jaw: 8 }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.5, 0], hr: [22, -66, 0], rf: [-0.44, 0.13, -0.2], rk: [-0.8, 0.3, 0.6], lfr: [0, 10, 0] }],
        [1, { hp: [0, -0.52, 0.02], hr: [2, 40, -14], sr: [6, 6, 0], hd: [2, 0, 0], rf: [-0.06, 0.15, 1.02], rk: [-0.3, 1, 0.2], rfr: [-20, 40, -40], lf: [0.08, 0.1, 0.06], lfr: [0, 60, 0], lk: [0.6, 0, 0.8], lh: [0.24, 0.98, 0.26], rh: [-0.42, 0.86, -0.2], re: [-1, 0, -0.6], jaw: 14, tl: [34, -30, 6] }, 'in'],
        [2, { hr: [2, 66, -14], rf: [0.36, 0.15, 0.86], rfr: [-20, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.48, 0], hr: [18, 10, 0], rf: [-0.1, 0.2, 0.2], rfr: [20, 0, 0], lfr: [0, 14, 0], jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.55, { ...C, hp: [0, -0.4, 0], hr: [26, -52, 0], rh: [-0.28, 0.98, 0.0], re: [-0.6, 0, -1], jaw: 6 }],
        [1, { hp: [0, -0.04, 0.16], hr: [0, 34, 0], sr: [-2, 6, 0], cr: [-6, 28, 0], hd: [-12, 0, 0], rh: [0.04, 1.6, 0.26], re: [-0.4, 0.5, 1], lh: [0.26, 1.2, 0.08], lf: S.lf, lfr: [10, 20, 0], rf: [-0.12, 0.2, -0.1], rfr: [44, 0, 0], jaw: 24 }, 'in'],
        [2, { hp: [0, 0.08, 0.16], hr: [-10, 48, 0], cr: [-14, 32, 0], hd: [-26, 0, 0], rh: [0.1, 1.92, 0.08], re: [-0.3, 1, 0.7], rf: [-0.1, 0.52, 0.2], lf: [0.09, 0.16, 0.1], lfr: [44, 10, 0], tl: [66, 0, 6] }, 'out'], [2.5, { hp: [0, -0.02, 0.06], hr: [2, 0, 0], cr: [0, 0, 0], rh: [-0.14, 1.66, 0.3], re: S.re, lf: [0.11, 0.18, 0.2], rf: [-0.13, 0.2, -0.1] }], [3, { ...S }]] },
      { name: 'air', base: S, keys: [[0, TUCK], [0.55, { hr: [-4, -40, 0], rh: [-0.24, 1.86, -0.02], re: [-1, 0.4, 0] }], [1, { hp: [0, 0.03, 0.1], hr: [24, 30, 0], cr: [12, 26, 0], hd: [8, 0, 0], rh: [0.06, 1.34, 0.4], re: [-0.5, 0.35, 1], lh: [0.28, 1.2, 0.04], rf: [-0.13, 0.4, -0.3], rfr: [50, 0, 0], jaw: 16, tl: [54, 0, 4] }, 'in'], [2, { rh: [0.1, 1.14, 0.36], re: [-0.5, 0, 1] }], [3, landing(S)]] },
    ];
  },
  fenrir() {
    const S = FENRIR, C = crouched(S);
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [1, { hp: [0, -0.45, 0.14], hr: [24, -62, 0], cr: [6, -16, 0], hd: [0, -8, 0], lh: [0.0, 0.87, 0.96], le: [1, -0.2, 0], rh: [-0.14, 1.0, 0.12] }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.54, 0], hr: [34, -80, 0], rf: [-0.42, 0.13, -0.24], rk: [-0.8, 0.3, 0.6], lh: [0.42, 0.36, 0.2] }],
        [1, { hp: [0.02, -0.58, 0], hr: [18, 34, -26], sr: [4, 4, 0], cr: [4, 6, 0], hd: [0, 0, 0], rf: [-0.04, 0.14, 1.04], rk: [-0.3, 1, 0.2], rfr: [-16, 40, -40], lf: [0.1, 0.12, 0.02], lfr: [20, 50, 0], lk: [0.7, 0, 0.7], lh: [0.5, 0.14, -0.1], le: [1, 0.4, 0], rh: [-0.3, 0.9, 0.1], tl: [30, -40, 0], jaw: 12 }, 'in'],
        [2, { hr: [18, 64, -26], rf: [0.4, 0.14, 0.86], rfr: [-16, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.5, 0], hr: [22, 0, 0], lh: C.lh, le: C.le, rf: [-0.1, 0.2, 0.14], rfr: [24, 0, 0], jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.6, { hp: [0, -0.26, -0.02], hr: [6, -72, 0], lf: [0.08, 0.6, 0.3], lk: [0.3, 1, 0.6], lfr: [0, -50, 0], rfr: [8, -90, 0], rf: [-0.1, 0.1, -0.1] }],
        [1, { hp: [0, 0, 0.06], hr: [-22, -74, 14], sr: [-4, 0, 0], hd: [-10, -14, 0], lf: [0.02, 1.12, 0.84], lk: [0.2, 1, 0.2], lfr: [-40, -70, 0], lh: [0.24, 1.18, 0.1], rh: [-0.16, 1.36, -0.22], rf: [-0.1, 0.12, -0.06], rfr: [20, -100, 0], jaw: 18, tl: [40, -10, 0] }, 'in'],
        [2, { hp: [0, 0.08, 0.06], hr: [-42, -70, 18], hd: [-18, -10, 0], lf: [0.03, 1.74, 0.52], lfr: [-74, -70, 0], rf: [-0.08, 0.2, 0.0], rfr: [50, -90, 0], tl: [70, 0, 6] }, 'out'], [2.5, { hp: [0, -0.02, 0.04], hr: [-4, -60, 4], lf: [0.08, 0.7, 0.4], lfr: [0, -30, 0], rf: [-0.12, 0.18, -0.16], jaw: 0 }], [3, { ...S }]] },
      { name: 'air', base: S, keys: [[0, TUCK], [0.5, { hr: [0, -60, 0], rh: [-0.24, 1.6, 0.0], re: [-1, 0.1, 0] }], [1, { hp: [0, 0.04, 0.1], hr: [26, 26, 0], cr: [8, 24, 0], hd: [6, 0, 0], rh: [0.0, 1.2, 0.92], re: [-1, -0.1, 0], lh: [0.26, 1.34, 0.08], rf: [-0.13, 0.46, -0.34], rfr: [60, 0, 0], jaw: 14, tl: [50, 0, 0] }, 'in'], [2, { rh: [0.04, 1.12, 0.9] }], [3, landing(S)]] },
    ];
  },
  brutus() {
    const S = BRUTUS, C = crouched(S), kick: P = { ...TUCK, lh: [0.56, 1.72, 0.06], rh: [-0.56, 1.7, 0.02], le: [1, 0.2, -0.3], re: [-1, 0.2, -0.3] };
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [0.55, { hr: [30, 4, 0], cr: [8, 14, 0], lh: [0.66, 0.96, 0.14], le: [0.6, 0, -1] }], [1, { hp: [0, -0.46, 0.14], hr: [30, -58, 0], cr: [6, -20, 0], hd: [2, -8, 0], lh: [0.0, 0.9, 1.0], le: [1, 0.2, 0.2], rh: [-0.24, 0.98, 0.26], jaw: 12 }, 'in'], [2, { lh: [-0.2, 0.92, 0.84] }], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.6, { hp: [0, -0.44, 0], hr: [44, -66, 0], cr: [8, -20, 0], hd: [-8, -10, 0], rh: [-0.86, 0.5, 0.0], re: [-0.6, 0.5, -1], jaw: 14 }],
        [1, { hp: [0, -0.5, 0.16], hr: [56, 14, 0], cr: [6, 20, 0], hd: [-14, 0, 0], rh: [-0.06, 0.28, 1.06], re: [-1, 0.5, 0], lh: [0.42, 0.3, 0.1], le: [1, 0.4, -0.4], jaw: 30 }, 'in'], [2, { hr: [54, 44, 0], cr: [6, 30, 0], rh: [0.5, 0.32, 0.86] }, 'lin'], [2.5, { hp: [0, -0.46, 0.06], hr: [36, 0, 0], cr: C.cr, rh: [0.0, 0.62, 0.6], jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.62, { ...C, hp: [0, -0.46, 0], hr: [30, 24, 0], cr: [12, 16, 0], lh: [0.4, 0.6, -0.08], le: [0.8, 0.3, -1], jaw: 8 }],
        [1, { hp: [0, -0.08, 0.18], hr: [2, -46, 0], sr: [0, 0, 0], cr: [-4, -22, 0], hd: [-12, -6, 0], lh: [0.0, 1.36, 0.86], le: [0.6, -1, 0.2], rh: [-0.3, 1.16, 0.1], lf: S.lf, rf: [-0.2, 0.14, -0.16], jaw: 24 }, 'in'],
        [2, { hp: [0, 0.08, 0.18], hr: [-10, -62, 0], cr: [-14, -26, 0], hd: [-30, 0, 0], lh: [0.0, 2.16, 0.5], lf: [0.16, 0.24, 0.16], lfr: [40, 0, 0], rf: [-0.18, 0.2, -0.1], rfr: [44, -30, 0], jaw: 36 }, 'out'], [2.5, { hp: [0, -0.02, 0.06], hr: [4, -30, 0], cr: [0, -6, 0], lh: [0.16, 1.74, 0.46], lf: [0.17, 0.18, 0.2], lfr: [10, 0, 0], jaw: 0 }], [3, { ...S }]] },
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.6, { ...kick, hr: [6, 0, 0], lf: [0.16, 0.66, 0.24], rf: [-0.16, 0.68, 0.18], lk: [0.4, 0.6, 1], rk: [-0.4, 0.6, 1], jaw: 20 }], [1, { ...kick, hp: [0, 0.02, 0.02], hr: [-22, 0, 0], sr: [6, 0, 0], cr: [14, 0, 0], hd: [18, 0, 0], lf: [0.15, 0.26, 0.56], rf: [-0.15, 0.22, 0.5], lk: [0.4, 0.4, 1], rk: [-0.4, 0.4, 1], lfr: [-14, 0, 0], rfr: [-14, 0, 0], jaw: 34 }, 'in'], [2, { lf: [0.15, 0.2, 0.5], rf: [-0.15, 0.17, 0.44] }], [3, { ...S, lf: [0.17, 0.26, 0.15], rf: [-0.18, 0.2, -0.1] }]] },
    ];
  },
  kitsune() {
    const S = KITSUNE, C = crouched(S);
    const back: P = { hp: [0, -0.46, 0.14], hr: [30, 176, 0], sr: [8, 8, 0], cr: [4, 10, 0], hd: [8, 110, 0], lh: [-0.3, 0.3, -0.36], rh: [0.32, 0.86, 0.0], le: [-1, 0.2, 0], re: [1, -0.4, 0], lf: [-0.1, 0.1, 0.24], rf: [0.14, 0.14, -0.14], lk: [-0.4, 0, -1], rk: [0.4, 0, -1], lfr: [0, 170, 0], rfr: [20, 150, 0], tl: [66, -14, 0], jaw: 10 };
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [1, { hp: [0, -0.45, 0.15], hr: [22, -66, 0], cr: [6, -18, 0], hd: [0, -8, 0], lh: [0.0, 0.87, 0.95], le: [1, -0.1, 0], rh: [-0.16, 0.9, 0.1] }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.45, { hp: [0, -0.5, 0.02], hr: [30, -86, 0], tl: [10, 24, 0] }], [0.78, { ...back, hr: [30, 90, 0], hd: [6, 40, 0], lf: [0.0, 0.1, 0.26], rf: [-0.02, 0.2, -0.2], lk: [0.6, 0, -0.4], rk: [-0.6, 0, 0.4], lfr: [0, 80, 0], rfr: [10, 40, 0], tl: [54, 26, 0] }, 'in'],
        [1, back, 'lin'], [2, { hr: [30, 214, 0], hd: [8, 170, 0], tl: [66, -30, 0] }, 'lin'], [2.5, { ...C, hr: [C.hr[0], 284, 0], hd: [2, 320, 0], lfr: [0, 320, 0], rfr: [30, 280, 0], jaw: 0 }], [3, { ...C, hr: [C.hr[0], 304, 0], hd: [2, 346, 0], lfr: [0, 346, 0], rfr: [C.rfr[0], 298, 0] }]] },
      // Salto ke belakang: badan berputar satu lingkaran penuh, kaki lalu ekor mencambuk ke atas.
      { name: 'rise', base: S, keys: [[0, C], [0.55, { ...C, hp: [0, -0.5, -0.02], hr: [30, -30, 0], lh: [0.24, 0.7, -0.2], rh: [-0.24, 0.68, -0.24], le: [0.6, 0.4, -1], re: [-0.6, 0.4, -1] }],
        [1, { loc: 1, hp: [0, 0.04, 0.02], hr: [-58, 0, 0], sr: [-6, 0, 0], cr: [-10, 0, 0], hd: [-60, 0, 0], rf: [-0.05, 0.9, 0.84], rk: [-0.2, 1, 0.3], rfr: [-30, 0, 0], lf: [0.12, 0.46, 0.3], lk: [0.2, 0.3, 1], lfr: [30, 0, 0], lh: [0.42, 1.7, -0.06], rh: [-0.42, 1.7, -0.08], le: [1, 0, -0.3], re: [-1, 0, -0.3], tl: [80, 0, 6], jaw: 16 }, 'in'],
        [2, { hp: [0, 0.16, 0], hr: [-200, 0, 0], hd: [-200, 0, 0], rf: [-0.08, 0.5, 0.5], lf: [0.1, 0.5, 0.42], tl: [30, 0, 0] }, 'lin'], [2.55, { hp: [0, -0.02, 0], hr: [-336, -20, 0], hd: [-350, 0, 0], rf: [-0.14, 0.24, -0.08], lf: [0.1, 0.26, 0.24], rfr: [30, 0, 0], tl: [50, 0, 6], jaw: 0 }, 'lin'], [3, { ...S, hr: [-352, -56, 0], hd: [-356, -14, 0] }, 'out']] },
      { name: 'air', base: S, keys: [[0, TUCK], [0.5, { hr: [0, -76, 0], rh: [-0.36, 1.62, 0.04], re: [-1, 0.2, -0.3] }], [1, { hp: [0, 0.04, 0.1], hr: [22, 26, 0], cr: [6, 24, 0], hd: [6, 0, 0], rh: [-0.06, 1.24, 0.9], re: [-1, 0, 0], lh: [0.28, 1.26, 0.04], rf: [-0.13, 0.48, -0.3], rfr: [56, 0, 0], tl: [44, 10, 4], jaw: 10 }, 'in'], [2, { hr: [22, 40, 0], rh: [0.24, 1.14, 0.78] }], [3, landing(S)]] },
    ];
  },
  nox() {
    const S = NOX, C = crouched(S);
    return [
      ...crouchClips(S, { hp: [0, -0.5, -0.04], lh: [0.18, 0.86, 0.46], rh: [-0.3, 0.72, 0.08] }),
      { name: 'low', base: C, keys: [[0, {}], [1, { hp: [0, -0.46, 0.16], hr: [30, -66, 0], cr: [8, -18, 0], hd: [-4, -8, 0], lh: [0.02, 0.86, 0.88], le: [1, 0.1, 0], rh: [-0.3, 0.78, 0.02] }, 'in'], [2, { lh: [-0.18, 0.72, 0.8] }], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.6, { hp: [0, -0.52, -0.02], hr: [30, -40, 0], lh: [0.26, 0.6, 0.1], rh: [-0.4, 0.6, -0.3] }],
        [1, { hp: [0, -0.72, 0.1], hr: [-34, 16, 0], sr: [16, 0, 0], cr: [16, 0, 0], hd: [6, 0, 0], rf: [-0.05, 0.13, 1.06], rk: [-0.2, 1, 0.2], rfr: [-20, 0, -10], lf: [0.14, 0.12, 0.44], lk: [0.7, 0.8, 0.4], lfr: [0, 30, 0], lh: [0.34, 0.72, 0.2], rh: [-0.4, 0.2, -0.36], re: [-0.6, 0.4, -1], tl: [70, 20, 0], jaw: 16 }, 'in'], [2, { hp: [0, -0.72, 0.16] }], [2.5, { hp: [0, -0.56, 0.06], hr: [6, -20, 0], sr: C.sr, cr: C.cr, rf: [-0.14, 0.14, 0.1], rfr: [30, -20, 0], lf: C.lf, lfr: C.lfr, tl: [20, 10, 6], jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.6, { ...C, hr: [40, -56, 0], rh: [-0.42, 0.62, -0.16], re: [-0.7, 0.5, -0.8] }],
        [1, { hp: [0, -0.1, 0.18], hr: [4, 22, 0], sr: [0, 0, 0], cr: [-4, 24, 0], hd: [-10, 0, 0], rh: [0.0, 1.3, 0.78], re: [-1, -0.4, 0], lh: [0.34, 1.0, -0.12], le: [0.8, 0.2, -0.8], lf: [0.09, 0.12, 0.3], rf: [-0.13, 0.24, -0.16], rfr: [48, 0, 0], jaw: 20 }, 'in'],
        [2, { hp: [0, 0.1, 0.18], hr: [-12, 36, 0], cr: [-14, 28, 0], hd: [-26, 0, 0], rh: [0.04, 2.1, 0.44], lf: [0.09, 0.2, 0.06], lfr: [50, 0, 0], rf: [-0.1, 0.5, 0.14], tl: [64, 0, 4], jaw: 30 }, 'out'], [2.5, { hp: [0, -0.08, 0.06], hr: [8, -20, 0], cr: [4, 0, 0], rh: [-0.16, 1.5, 0.4], lf: [0.1, 0.2, 0.24], lfr: [10, 0, 0], rf: [-0.14, 0.2, -0.14], jaw: 0 }], [3, { ...S }]] },
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.55, { hr: [6, 0, 0], rf: [-0.12, 0.68, 0.3], rk: [-0.2, 0.8, 1], lf: [0.13, 0.5, -0.1] }], [1, { hp: [0, 0.03, 0.1], hr: [-34, 24, -8], sr: [8, 0, 0], cr: [12, 0, 0], hd: [14, 0, 0], rf: [-0.03, 0.6, 0.98], rk: [-0.2, 1, 0.2], rfr: [-10, 10, 0], lf: [0.12, 0.52, 0.02], lk: [0.4, 0.2, 1], lfr: [50, 0, 0], lh: [0.36, 1.24, 0.0], rh: [-0.3, 1.12, -0.24], le: [0.8, 0.2, -0.8], re: [-0.8, 0.2, -0.8], tl: [40, 0, 0], jaw: 14 }, 'in'], [2, { rf: [-0.03, 0.52, 0.98] }], [3, landing(S)]] },
    ];
  },
  aeris() {
    const S = AERIS, C = crouched(S), open: V3 = [40, 24, 20], high: V3 = [30, 78, 0], down: V3 = [14, -50, 10];
    const poised: P = { lh: [0.42, 1.3, 0.14], rh: [-0.42, 1.28, 0.06], le: [0.8, -0.5, -0.6], re: [-0.8, -0.5, -0.6] };
    return [
      ...crouchClips(S, { wg: [60, 10, 50] }),
      { name: 'low', base: C, keys: [[0, { wg: [60, 10, 50] }], [1, { hp: [0, -0.42, 0.16], hr: [24, -62, 0], cr: [6, -18, 0], hd: [2, -8, 0], lh: [0.0, 0.9, 1.0], le: [1, -0.1, 0], rh: [-0.22, 0.92, 0.08], wg: [70, 26, 30], jaw: 8 }, 'in'], [2, {}], [3, { ...C, wg: [60, 10, 50] }]] },
      { name: 'sweep', base: C, keys: [[0, { wg: [60, 10, 50] }], [0.55, { hp: [0, -0.46, 0], hr: [20, -70, 0], rf: [-0.44, 0.16, -0.2], rk: [-0.8, 0.3, 0.6], wg: [40, 40, 14] }],
        [1, { ...poised, hp: [0, -0.48, 0.02], hr: [-2, 36, -12], sr: [6, 4, 0], hd: [4, 0, 0], lh: [0.42, 0.98, 0.1], rh: [-0.44, 0.94, 0.0], rf: [-0.05, 0.16, 1.08], rk: [-0.3, 1, 0.2], rfr: [-30, 30, -30], lf: [0.07, 0.1, 0.06], lfr: [0, 50, 0], lk: [0.6, 0, 0.8], wg: high, jaw: 14 }, 'in'], [2, { hr: [-2, 62, -12], rf: [0.36, 0.16, 0.92], rfr: [-30, 60, -30], wg: [30, 50, 6] }, 'lin'], [2.5, { hp: [0, -0.44, 0], hr: [16, 6, 0], rf: [-0.1, 0.2, 0.2], rfr: [16, 0, 0], lfr: [0, 0, 0], wg: open, jaw: 0 }], [3, { ...C, wg: [60, 10, 50] }]] },
      { name: 'rise', base: S, keys: [[0, { ...C, wg: [60, 10, 50] }], [0.6, { ...C, ...poised, hp: [0, -0.42, 0], lh: [0.42, 0.98, 0.0], rh: [-0.42, 0.96, -0.06], wg: high }],
        [1, { ...poised, hp: [0, 0.04, 0.02], hr: [-46, -6, 0], sr: [6, 0, 0], cr: [14, 0, 0], hd: [6, 0, 0], lf: [0.09, 1.06, 0.76], rf: [-0.09, 0.92, 0.8], lk: [0.1, 1, 0.4], rk: [-0.1, 1, 0.4], lfr: [-44, 0, 0], rfr: [-40, 0, 0], wg: down, tl: [-20, 0, -6], jaw: 18 }, 'in'],
        [2, { hp: [0, 0.14, 0.02], hr: [-62, -6, 0], cr: [18, 0, 0], lf: [0.09, 1.62, 0.6], rf: [-0.09, 1.46, 0.7], lfr: [-70, 0, 0], rfr: [-64, 0, 0], wg: [10, -60, 16] }, 'out'], [2.5, { hp: [0, 0, 0.02], hr: [-8, -30, 0], cr: [4, 0, 0], lf: [0.09, 0.5, 0.36], rf: [-0.12, 0.34, 0.06], lk: S.lk, rk: S.rk, lfr: [10, 0, 0], rfr: [20, -20, 0], wg: high, jaw: 0 }], [3, { ...S, wg: open }]] },
      { name: 'air', base: S, keys: [[0, { ...TUCK, wg: open }], [0.5, { hr: [0, -60, 0], rh: [-0.34, 1.62, 0.0], re: [-1, 0.2, -0.2], wg: high }], [1, { hp: [0, 0.04, 0.1], hr: [26, 28, 0], cr: [6, 24, 0], hd: [4, 0, 0], rh: [0.0, 1.16, 0.94], re: [-1, 0, 0], lh: [0.28, 1.24, 0.02], lf: [0.12, 0.44, -0.16], rf: [-0.12, 0.42, -0.34], lfr: [40, 0, 0], rfr: [50, 0, 0], wg: [60, 40, 6], jaw: 14 }, 'in'], [2, { rh: [0.16, 1.0, 0.84] }], [3, { ...landing(S), wg: open }]] },
    ];
  },
  krok() {
    const S = KROK, C = crouched(S);
    const back: P = { hp: [0, -0.36, 0.1], hr: [26, 172, 0], sr: [6, 8, 0], cr: [2, 8, 0], hd: [4, 110, 0], lh: [-0.44, 0.9, -0.3], rh: [0.44, 0.94, -0.1], le: [-1, 0, -0.4], re: [1, 0, -0.4], lf: [-0.16, 0.1, 0.22], rf: [0.2, 0.12, -0.18], lk: [-0.6, 0, -1], rk: [0.6, 0, -1], lfr: [0, 170, 0], rfr: [10, 150, 0], tl: [30, -12, 0], jaw: 14 };
    return [
      ...crouchClips(S, { hp: [0, -0.44, -0.04], tl: [44, 12, 2] }),
      { name: 'low', base: { ...C, tl: [44, 12, 2] }, keys: [[0, {}], [0.55, { hr: [34, 0, 0], cr: [6, 12, 0], lh: [0.62, 0.96, 0.1], le: [0.7, 0, -1] }], [1, { hp: [0, -0.44, 0.16], hr: [32, -52, 0], cr: [6, -20, 0], hd: [0, -8, 0], lh: [0.0, 0.86, 1.0], le: [1, 0.2, 0], rh: [-0.34, 0.9, 0.24], jaw: 16 }, 'in'], [2, { lh: [-0.18, 0.76, 0.86] }], [3, { ...C, tl: [44, 12, 2] }]] },
      { name: 'sweep', base: { ...C, tl: [44, 12, 2] }, keys: [[0, {}], [0.5, { hp: [0, -0.42, 0.02], hr: [28, -56, 0], tl: [36, 30, 0], jaw: 8 }], [0.8, { ...back, hr: [26, 84, 0], hd: [4, 40, 0], lf: [0.06, 0.1, 0.24], rf: [-0.08, 0.2, -0.2], lk: [0.6, 0, -0.4], rk: [-0.6, 0, 0.4], lfr: [0, 80, 0], rfr: [10, 40, 0], tl: [30, 30, 0] }, 'in'],
        [1, back, 'lin'], [2, { hr: [26, 214, 0], hd: [4, 170, 0], tl: [30, -28, 0] }, 'lin'], [2.55, { ...C, hr: [C.hr[0], 310, 0], hd: [2, 330, 0], lfr: [0, 340, 0], rfr: [30, 310, 0], tl: [44, 6, 2], jaw: 5 }], [3, { ...C, hr: [C.hr[0], 336, 0], hd: [2, 350, 0], lfr: [0, 368, 0], rfr: [C.rfr[0], 322, 0], tl: [44, 12, 2] }]] },
      { name: 'rise', base: S, keys: [[0, { ...C, tl: [44, 12, 2] }], [0.6, { ...C, hp: [0, -0.46, 0.02], hr: [46, 0, 0], cr: [8, 0, 0], hd: [24, 0, 0], lh: [0.46, 0.8, 0.2], rh: [-0.46, 0.78, 0.16], le: [1, 0.2, -0.6], re: [-1, 0.2, -0.6], jaw: 30, tl: [54, 0, 0] }],
        [1, { hp: [0, -0.06, 0.2], hr: [16, 0, 0], sr: [-6, 0, 0], cr: [-12, 0, 0], hd: [-44, 0, 0], lh: [0.5, 1.04, 0.0], rh: [-0.5, 1.02, -0.04], le: [1, 0, -0.8], re: [-1, 0, -0.8], lf: S.lf, rf: [-0.22, 0.16, -0.22], rfr: [44, -20, 0], jaw: 6, tl: [30, 0, 0] }, 'in'],
        [2, { hp: [0, 0.1, 0.34], hr: [16, 0, 0], sr: [-8, 0, 0], cr: [-14, 0, 0], hd: [-66, 0, 0], lf: [0.18, 0.2, 0.1], lfr: [44, 0, 0], rf: [-0.2, 0.22, -0.06], tl: [20, 0, 0], jaw: 0 }, 'out'], [2.5, { hp: [0, -0.06, 0.06], hr: [12, -12, 0], sr: S.sr, cr: S.cr, hd: [-14, -4, 0], lh: [0.36, 1.2, 0.36], rh: [-0.36, 1.16, 0.3], lf: [0.18, 0.18, 0.22], lfr: [10, 0, 0], rf: [-0.24, 0.16, -0.16] }], [3, { ...S }]] },
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.6, { hr: [8, 0, 0], lf: [0.18, 0.64, 0.26], rf: [-0.18, 0.66, 0.2], lk: [0.4, 0.6, 1], rk: [-0.4, 0.6, 1], lh: [0.7, 1.6, 0.1], rh: [-0.7, 1.6, 0.06], le: [1, 0.1, -0.4], re: [-1, 0.1, -0.4], jaw: 26, tl: [50, 0, 0] }], [1, { hp: [0, 0.02, 0.0], hr: [-20, 0, 0], sr: [6, 0, 0], cr: [12, 0, 0], hd: [16, 0, 0], lf: [0.17, 0.24, 0.56], rf: [-0.17, 0.2, 0.5], lk: [0.4, 0.4, 1], rk: [-0.4, 0.4, 1], lfr: [-14, 0, 0], rfr: [-14, 0, 0], lh: [0.74, 1.5, -0.04], rh: [-0.74, 1.5, -0.08], jaw: 36, tl: [66, 0, 0] }, 'in'], [2, { lf: [0.17, 0.18, 0.5], rf: [-0.17, 0.15, 0.44] }], [3, { ...S, lf: [0.18, 0.24, 0.15], rf: [-0.2, 0.18, -0.1] }]] },
    ];
  },
  pandu() {
    const S = PANDU, C = crouched(S);
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [0.5, { rh: [-0.26, 0.78, 0.04], re: [-1, 0, -0.7] }], [1, { hp: [0, -0.46, 0.16], hr: [22, 24, 0], cr: [4, 22, 0], hd: [0, 0, 0], rh: [0.0, 0.86, 0.94], re: [-1, -0.2, 0], lh: [0.16, 0.98, 0.2], rfr: [44, 0, 0], jaw: 8 }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.56, 0], hr: [30, -80, 0], rf: [-0.42, 0.13, -0.24], rk: [-0.8, 0.3, 0.6], rh: [-0.5, 0.3, 0.1], re: [-1, 0.4, 0] }],
        [1, { hp: [0, -0.6, 0], hr: [6, 34, -20], sr: [6, 4, 0], hd: [2, 0, 0], rf: [-0.04, 0.14, 1.02], rk: [-0.3, 1, 0.2], rfr: [-16, 40, -40], lf: [0.1, 0.12, 0.02], lfr: [20, 50, 0], lk: [0.7, 0, 0.7], lh: [0.56, 1.02, 0.08], le: [0.6, -0.6, -0.4], rh: [-0.36, 0.86, -0.24], re: [-0.8, 0.2, -0.8], tl: [24, -20, 0], jaw: 12 }, 'in'],
        [2, { hr: [6, 66, -20], rf: [0.4, 0.14, 0.84], rfr: [-16, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.5, 0], hr: [18, 0, 0], rf: [-0.1, 0.2, 0.14], rfr: [24, 0, 0], jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.6, { ...C, hr: [28, -20, 0], lh: [0.14, 0.78, 0.2], rh: [-0.14, 0.72, 0.14], le: [0.8, 0, -0.8], re: [-0.8, 0, -0.8] }],
        [1, { hp: [0, -0.06, 0.16], hr: [2, 0, 0], sr: [-2, 0, 0], cr: [-6, 0, 0], hd: [-12, 0, 0], lh: [0.09, 1.42, 0.72], rh: [-0.09, 1.34, 0.74], le: [1, -0.5, 0], re: [-1, -0.5, 0], lf: [0.08, 0.12, 0.26], rf: [-0.13, 0.2, -0.12], rfr: [44, -10, 0], jaw: 18 }, 'in'],
        [2, { hp: [0, 0.1, 0.16], hr: [-10, 0, 0], cr: [-14, 0, 0], hd: [-30, 0, 0], lh: [0.12, 2.06, 0.36], rh: [-0.12, 2.06, 0.34], lf: [0.08, 0.22, 0.04], lfr: [48, 0, 0], rf: [-0.1, 0.5, 0.18], tl: [40, 0, -4], jaw: 26 }, 'out'], [2.5, { hp: [0, -0.06, 0.06], hr: [2, -26, 0], cr: [0, 0, 0], lh: [0.12, 1.56, 0.44], rh: [-0.14, 1.36, 0.36], lf: [0.09, 0.2, 0.2], lfr: [10, 0, 0], rf: [-0.13, 0.2, -0.14], jaw: 0 }], [3, { ...S }]] },
      { name: 'air', base: S, keys: [[0, TUCK], [0.5, { hr: [0, -60, 0], rh: [-0.2, 1.66, 0.06], re: [-1, 0.2, -0.2] }], [1, { hp: [0, 0.04, 0.1], hr: [28, 24, 0], cr: [6, 24, 0], hd: [6, 0, 0], rh: [0.0, 1.14, 0.88], re: [-1, 0, 0], lh: [0.4, 1.4, -0.06], le: [0.6, -0.6, -0.6], rf: [-0.12, 0.46, -0.3], rfr: [54, 0, 0], tl: [34, 0, 0], jaw: 12 }, 'in'], [2, { rh: [0.02, 1.04, 0.86] }], [3, landing(S)]] },
    ];
  },
  komo() {
    const S = KOMO, C = crouched(S), low: V3 = [38, 14, 2], B = { ...C, tl: low };
    return [
      ...crouchClips(S, { hp: [0, -0.5, -0.04], lh: [0.2, 0.74, 0.5], rh: [-0.12, 0.98, 0.3], tl: low }),
      { name: 'low', base: B, keys: [[0, {}], [0.5, { rh: [-0.3, 0.86, 0.06], re: [-1, 0.1, -0.6] }], [1, { hp: [0, -0.48, 0.16], hr: [32, 24, 0], cr: [6, 22, 0], hd: [-4, 0, 0], rh: [0.0, 0.8, 0.94], re: [-1, 0, 0], lh: [0.3, 0.72, 0.24], rfr: [50, 0, 0], jaw: 10 }, 'in'], [2, { rh: [0.14, 0.7, 0.88] }], [3, { ...B }]] },
      // Sirkel: satu tangan di tanah, kaki menyapu melingkar.
      { name: 'sweep', base: B, keys: [[0, {}], [0.55, { hp: [0, -0.56, 0], hr: [34, -84, 0], rf: [-0.44, 0.13, -0.24], rk: [-0.8, 0.3, 0.6], lh: [0.42, 0.24, 0.16], le: [1, 0.4, 0] }],
        [1, { hp: [0.02, -0.64, 0], hr: [14, 34, -24], sr: [4, 4, 0], cr: [4, 6, 0], hd: [-2, 0, 0], rf: [-0.04, 0.14, 1.04], rk: [-0.3, 1, 0.2], rfr: [-16, 40, -40], lf: [0.12, 0.12, 0.02], lfr: [20, 50, 0], lk: [0.7, 0, 0.7], lh: [0.48, 0.12, -0.1], rh: [-0.3, 0.92, 0.16], tl: [46, -16, 0], jaw: 14 }, 'in'],
        [2, { hr: [14, 66, -24], rf: [0.42, 0.14, 0.86], rfr: [-16, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.52, 0], hr: [24, 0, 0], lh: C.lh, le: C.le, rf: [-0.1, 0.2, 0.14], rfr: [24, 0, 0], tl: low, jaw: 3 }], [3, { ...B }]] },
      // Colok naik: ujung jari menusuk dari bawah ke atas.
      { name: 'rise', base: S, keys: [[0, B], [0.6, { ...B, hr: [36, -50, 0], rh: [-0.36, 0.62, -0.1], re: [-0.7, 0.5, -0.8] }],
        [1, { hp: [0, -0.1, 0.18], hr: [4, 24, 0], sr: [0, 0, 0], cr: [-2, 22, 0], hd: [-8, 0, 0], rh: [0.0, 1.32, 0.78], re: [-1, -0.4, 0], lh: [0.24, 1.2, 0.2], le: [0.8, -0.4, -0.4], lf: [0.1, 0.12, 0.3], rf: [-0.14, 0.24, -0.16], rfr: [46, 0, 0], tl: [20, 0, 2], jaw: 18 }, 'in'],
        [2, { hp: [0, 0.08, 0.18], hr: [-12, 34, 0], cr: [-12, 26, 0], hd: [-26, 0, 0], rh: [0.05, 1.95, 0.48], lf: [0.1, 0.2, 0.06], lfr: [48, 0, 0], rf: [-0.12, 0.44, 0.12], tl: [30, 0, 2], jaw: 26 }, 'out'], [2.5, { hp: [0, -0.08, 0.06], hr: [8, -20, 0], cr: [4, 0, 0], rh: [-0.14, 1.52, 0.4], lf: [0.1, 0.2, 0.24], lfr: [10, 0, 0], rf: [-0.16, 0.2, -0.14], jaw: 3 }], [3, { ...S }]] },
      // Gejos: tumit menghunjam ke bawah.
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.55, { hr: [4, 0, 0], rf: [-0.12, 0.72, 0.3], rk: [-0.2, 0.9, 1], lf: [0.14, 0.5, -0.1] }], [1, { hp: [0, 0.03, 0.08], hr: [-30, 20, 0], sr: [8, 0, 0], cr: [12, 0, 0], hd: [12, 0, 0], rf: [-0.04, 0.46, 0.92], rk: [-0.2, 1, 0.3], rfr: [-20, 10, 0], lf: [0.13, 0.54, 0.02], lk: [0.4, 0.2, 1], lfr: [50, 0, 0], lh: [0.42, 1.34, 0.04], rh: [-0.38, 1.26, -0.1], le: [0.8, 0.1, -0.7], re: [-0.8, 0.1, -0.7], tl: [30, 0, 0], jaw: 16 }, 'in'], [2, { rf: [-0.04, 0.36, 0.86] }], [3, landing(S)]] },
    ];
  },
  mao() {
    const S = MAO, C: Pose = { ...crouched(S), hp: [0, -0.5, -0.02], hr: [20, -58, 0], lh: [0.12, 0.74, 0.34], rh: [-0.16, 0.76, 0.06], le: [1, 0, 0.2], re: [0, 0, -1], rfr: [10, -90, 0] };
    return [
      ...crouchClips(S, C),
      { name: 'low', base: C, keys: [[0, {}], [0.45, { hr: [22, -66, 0], rh: [-0.2, 0.8, -0.1] }], [1, { hp: [0, -0.47, 0.14], hr: [30, 24, 0], cr: [6, 22, 0], hd: [0, 0, 0], rh: [0.0, 0.84, 0.95], re: [-1, -0.2, 0], lh: [0.26, 0.76, 0.1], le: [0.6, 0, -1], rk: [-0.6, 0, 1], rfr: [48, -20, 0], jaw: 14 }, 'in'], [2, {}], [3, { ...C }]] },
      // Sapuan belakang: berputar di atas kaki kiri, tangan menyentuh tanah, tumit kanan menyapu melingkar.
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.58, 0], hr: [40, -140, 0], sr: [4, 0, 0], cr: [2, 0, 0], hd: [6, -230, 0], lh: [-0.24, 0.18, -0.36], rh: [0.12, 0.2, -0.44], le: [-0.6, 0.6, 0.4], re: [0.6, 0.6, 0.4], lf: [0.04, 0.12, 0.06], lk: [0, 0, -1], lfr: [20, -140, 0], rf: [0.42, 0.16, -0.3], rk: [0.3, 1, 0], rfr: [30, -200, 0] }],
        [1, { hr: [40, -206, 0], hd: [6, -320, 0], lh: [-0.02, 0.18, -0.46], rh: [0.3, 0.22, -0.32], lfr: [20, -200, 0], rf: [0.08, 0.14, 1.02], rk: [0.4, 1, 0], rfr: [30, -250, 0], jaw: 16 }, 'in'], [2, { hr: [40, -240, 0], hd: [6, -340, 0], rf: [-0.4, 0.14, 0.86], rfr: [30, -290, 0], lfr: [20, -236, 0] }, 'lin'],
        [2.5, { hp: [0, -0.52, 0], hr: [28, -330, 0], hd: [2, -360, 0], lh: C.lh, rh: C.rh, le: C.le, re: C.re, rf: [-0.3, 0.2, 0.0], rk: [-0.8, 0.2, 0.4], lf: [0.12, 0.1, 0.3], lk: C.lk, rfr: [20, -400, 0], lfr: [0, -370, 0], jaw: 6 }], [3, turned(C)]] },
      // Tapak naik: telapak kiri mendorong dagu dari bawah, lutut kanan terangkat.
      { name: 'rise', base: S, keys: [[0, C], [0.6, { ...C, hr: [28, -30, 0], lh: [0.22, 0.6, 0.04], le: [0.8, 0.3, -1] }], [1, { hp: [0, -0.1, 0.18], hr: [4, -64, 0], sr: [0, 0, 0], cr: [-4, -20, 0], hd: [-10, -8, 0], lh: [0.0, 1.32, 0.8], le: [1, -0.6, 0], rh: [-0.24, 1.06, 0.0], re: [-0.4, -0.2, -1], lf: [0.1, 0.12, 0.28], rf: [-0.14, 0.24, -0.16], rk: [-0.4, 0, 1], rfr: [46, -20, 0], jaw: 20 }, 'in'],
        [2, { hp: [0, 0.08, 0.18], hr: [-12, -72, 0], cr: [-12, -22, 0], hd: [-26, -4, 0], lh: [0.02, 1.98, 0.46], lf: [0.08, 0.2, 0.04], lfr: [48, -10, 0], rf: [-0.12, 0.56, 0.26], rfr: [30, -10, 0], jaw: 34, tl: [30, 0, 4] }, 'out'], [2.5, { hp: [0, -0.08, 0.06], hr: [6, -50, 0], cr: [0, 0, 0], hd: [0, -10, 0], lh: [0.12, 1.5, 0.5], lf: [0.11, 0.18, 0.24], lfr: [10, 0, 0], rf: [-0.16, 0.2, -0.14], jaw: 7 }], [3, { ...S }]] },
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.55, { hr: [4, -64, 0], lf: [0.08, 0.72, 0.24], lk: [0.4, 0.8, 0.6], rf: [-0.14, 0.44, -0.1], rk: [-0.6, 0.2, 1] }], [1, { hp: [0, 0.03, 0.08], hr: [-18, -82, 12], sr: [2, 0, 0], hd: [0, -12, 0], lf: [0.02, 0.82, 1.02], lk: [0.5, 0.9, 0.2], lfr: [-20, -84, 0], rf: [-0.14, 0.5, 0.06], rk: [-0.8, 0.2, 0.7], rfr: [50, -80, 0], lh: [0.26, 1.22, 0.24], rh: [-0.26, 1.2, -0.24], le: [1, -0.4, 0], re: [-0.6, -0.4, -0.8], jaw: 26, tl: [26, 0, 4] }, 'in'], [2, { lf: [0.02, 0.76, 0.98] }], [3, landing(S)]] },
    ];
  },
  king() {
    const S = KING, C = crouched(S);
    return [
      ...crouchClips(S, { hp: [0, -0.4, -0.04], lh: [0.16, 0.94, 0.4], rh: [-0.14, 0.92, 0.3] }).map((c) => (c.name === 'crouchBlock' ? { ...c, keys: c.keys.map(([t, p, e]): Key => [t, { ...p, ...(p.lh && t > 0 ? { lh: add(p.lh, [0.02, -0.02, 0.08]), rh: add(p.rh!, [-0.02, -0.02, 0.08]) } : {}) }, e]) } : c)),
      { name: 'low', base: C, keys: [[0, {}], [0.5, { hr: [28, -8, 0], cr: [8, 8, 0], lh: [0.44, 0.82, 0.2], le: [1, 0, -0.5] }], [1, { hp: [0, -0.42, 0.14], hr: [28, -56, 0], cr: [8, -20, 0], hd: [2, -10, 0], lh: [0.02, 0.84, 0.86], le: [1, 0.1, 0.2], rh: [-0.16, 1.02, 0.26] }, 'in'], [2, { lh: [-0.12, 0.86, 0.76] }], [3, { ...C }]] },
      // Tendangan betis: rendah dan cepat, badan tetap hampir tegak.
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.2, 0], hr: [10, -58, 0], sr: [2, 0, 0], cr: [2, -6, 0], rf: [-0.36, 0.26, -0.24], rk: [-0.8, 0.2, 0.6], rfr: [30, -40, 0], lfr: [0, 20, 0] }], [1, { hp: [0.02, -0.18, 0.04], hr: [-8, 46, -12], sr: [4, 6, 0], cr: [4, 8, 0], hd: [2, 0, 0], rf: [-0.04, 0.33, 0.8], rk: [-0.7, 0.6, 0.4], rfr: [30, 50, -40], lf: [0.12, 0.1, 0.06], lfr: [0, 58, 0], lh: [0.2, 1.24, 0.3], rh: [-0.42, 1.0, -0.1], re: [-1, 0, -0.5], jaw: 10 }, 'in'], [2, { hr: [-8, 66, -12], rf: [0.24, 0.32, 0.72], rfr: [30, 70, -40] }, 'lin'], [2.5, { hp: [0, -0.3, 0], hr: [16, 0, 0], sr: C.sr, cr: C.cr, rf: [-0.16, 0.24, 0.06], rfr: [20, 0, 0], lfr: [0, 10, 0], rh: C.rh, re: C.re, jaw: 0 }], [3, { ...C }]] },
      { name: 'rise', base: S, keys: [[0, C], [0.6, { ...C, hp: [0, -0.44, 0.02], hr: [26, -52, 0], cr: [10, -10, 0], rh: [-0.3, 0.66, 0.02], re: [-0.6, 0, -1] }], [1, { hp: [0, -0.06, 0.18], hr: [2, 10, 0], sr: [0, 4, 0], cr: [-4, 18, 0], hd: [-8, -10, 0], rh: [0.03, 1.3, 0.6], re: [-0.5, -1, 0.1], lh: [0.14, 1.36, 0.3], le: [0.7, -0.9, 0], lf: S.lf, rf: [-0.18, 0.16, -0.14], rfr: [44, -10, 0], jaw: 18 }, 'in'],
        [2, { hp: [0, 0.1, 0.18], hr: [-12, 16, 0], cr: [-14, 20, 0], hd: [-24, -10, 0], rh: [0.08, 1.94, 0.3], re: [-0.6, -0.6, 0.6], lf: [0.15, 0.22, 0.1], lfr: [44, 0, 0], rf: [-0.17, 0.4, 0.06], jaw: 30 }, 'out'], [2.5, { hp: [0, -0.02, 0.06], hr: [4, -6, 0], cr: [0, 0, 0], hd: [0, -10, 0], rh: [-0.1, 1.56, 0.36], lf: [0.16, 0.18, 0.2], lfr: [10, 0, 0], rf: [-0.19, 0.18, -0.14], jaw: 0 }], [3, { ...S }]] },
      // Tendangan dua kaki: badan merebah, kedua telapak mendorong ke depan.
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.55, { hr: [-16, -10, 0], lf: [0.12, 0.62, 0.3], rf: [-0.12, 0.62, 0.28], lk: [0.3, 0.8, 1], rk: [-0.3, 0.8, 1] }], [1, { hp: [0, 0.04, -0.02], hr: [-56, 0, 0], sr: [10, 0, 0], cr: [12, 0, 0], hd: [-6, 0, 0], lf: [0.12, 0.86, 0.72], rf: [-0.12, 0.84, 0.72], lk: [0.3, 1, 0.2], rk: [-0.3, 1, 0.2], lfr: [-74, 0, 0], rfr: [-74, 0, 0], lh: [0.46, 1.06, -0.1], rh: [-0.46, 1.06, -0.1], le: [0.8, 0, -0.6], re: [-0.8, 0, -0.6], jaw: 24, tl: [30, 0, 0] }, 'in'], [2, {}], [3, { ...S, lf: [0.16, 0.24, 0.14], rf: [-0.16, 0.18, -0.1] }]] },
    ];
  },
  badra() {
    const S = BADRA, C = crouched(S);
    return [
      ...crouchClips(S, { hp: [0, -0.46, -0.02], lh: [0.34, 0.6, 0.42], rh: [-0.34, 0.58, 0.36] }),
      { name: 'low', base: C, keys: [[0, {}], [0.5, { hr: [34, -40, 0], rh: [-0.4, 0.66, 0.0], re: [-1, 0, -0.6] }], [1, { hp: [0, -0.44, 0.14], hr: [38, 18, 0], cr: [4, 14, 0], hd: [0, 0, 0], rh: [0.0, 0.84, 0.98], re: [-1, 0, 0], lh: [0.4, 0.7, 0.3], jaw: 12 }, 'in'], [2, { hp: [0, -0.44, 0.16] }], [3, { ...C }]] },
      // Hentakan kaki: kaki kanan diangkat lalu dihunjamkan ke depan.
      { name: 'sweep', base: C, keys: [[0, {}], [0.6, { hp: [0.06, -0.2, -0.04], hr: [6, 0, -8], sr: [2, 0, 0], cr: [0, 0, 0], hd: [6, 0, 0], rf: [-0.2, 0.62, 0.44], rk: [-0.7, 0.4, 1], rfr: [-10, -8, 0], lh: [0.42, 0.92, 0.2], rh: [-0.46, 0.92, 0.1], jaw: 6 }], [1, { hp: [0, -0.4, 0.16], hr: [26, 6, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [2, 0, 0], rf: [-0.1, 0.1, 0.8], rk: [-0.6, 0.2, 1], rfr: [0, -4, 0], lf: [0.28, 0.12, -0.12], lfr: [20, 24, 0], lh: [0.46, 0.8, 0.2], rh: [-0.34, 0.74, 0.44], jaw: 28 }, 'in'], [2, {}], [2.5, { hp: [0, -0.4, 0.04], rf: [-0.24, 0.24, 0.24], jaw: 4 }], [3, { ...C }]] },
      // Cula naik: menunduk dalam, lalu kepala menyentak ke atas.
      { name: 'rise', base: S, keys: [[0, C], [0.6, { ...C, hp: [0, -0.46, 0.02], hr: [48, 0, 0], cr: [6, 0, 0], hd: [40, 0, 0], lh: [0.5, 0.62, 0.1], rh: [-0.5, 0.6, 0.06], le: [1, 0.2, -0.6], re: [-1, 0.2, -0.6] }],
        [1, { hp: [0, -0.12, 0.22], hr: [26, 0, 0], sr: [-4, 0, 0], cr: [-10, 0, 0], hd: [-8, 0, 0], lh: [0.52, 0.96, 0.0], rh: [-0.52, 0.94, -0.04], le: [1, 0, -0.8], re: [-1, 0, -0.8], lf: S.lf, rf: [-0.28, 0.16, -0.2], rfr: [40, -20, 0], jaw: 14 }, 'in'],
        [2, { hp: [0, 0.08, 0.3], hr: [10, 0, 0], sr: [-8, 0, 0], cr: [-14, 0, 0], hd: [-46, 0, 0], lf: [0.24, 0.2, 0.1], lfr: [40, 10, 0], rf: [-0.26, 0.22, -0.06], jaw: 30 }, 'out'], [2.5, { hp: [0, -0.1, 0.06], hr: [14, -8, 0], sr: S.sr, cr: S.cr, hd: [-8, -4, 0], lh: [0.38, 1.12, 0.36], rh: [-0.38, 1.08, 0.3], lf: [0.26, 0.18, 0.16], lfr: [10, 20, 0], rf: [-0.3, 0.16, -0.14], jaw: 4 }], [3, { ...S }]] },
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.6, { hr: [8, 0, 0], lf: [0.2, 0.66, 0.24], rf: [-0.2, 0.68, 0.2], lk: [0.6, 0.6, 1], rk: [-0.6, 0.6, 1], lh: [0.6, 1.54, 0.1], rh: [-0.6, 1.54, 0.06], le: [1, 0.1, -0.4], re: [-1, 0.1, -0.4], jaw: 16 }], [1, { hp: [0, 0.02, 0.0], hr: [-16, 0, 0], sr: [6, 0, 0], cr: [10, 0, 0], hd: [14, 0, 0], lf: [0.19, 0.22, 0.5], rf: [-0.19, 0.18, 0.46], lk: [0.6, 0.4, 1], rk: [-0.6, 0.4, 1], lfr: [-10, 0, 0], rfr: [-10, 0, 0], jaw: 30 }, 'in'], [2, { lf: [0.19, 0.16, 0.46], rf: [-0.19, 0.13, 0.4] }], [3, { ...S, lf: [0.22, 0.24, 0.15], rf: [-0.24, 0.18, -0.1] }]] },
    ];
  },
  sisik() {
    const S = SISIK, C = crouched(S), low: P = { tl: [-14, 14, -2] };
    return [
      ...crouchClips(S, low),
      { name: 'low', base: { ...C, ...low }, keys: [[0, {}], [1, { hp: [0, -0.44, 0.14], hr: [30, -64, 0], cr: [8, -16, 0], hd: [0, -8, 0], lh: [0.0, 0.8, 0.86], le: [1, -0.2, 0], rh: [-0.12, 0.78, 0.2] }, 'in'], [2, {}], [3, { ...C, ...low }]] },
      { name: 'sweep', base: { ...C, ...low }, keys: [[0, {}], [0.55, { hp: [0, -0.44, 0], hr: [18, 50, 0], hd: [2, 14, 0], lh: [-0.16, 0.74, 0.3], rh: [-0.3, 0.7, 0.1], lf: [0.02, 0.1, 0.22], rf: [-0.1, 0.14, -0.16], lk: [0.6, 0, 0], rk: [-0.6, 0, 0.2], lfr: [0, 70, 0], rfr: [10, 20, 0], tl: [-10, 40, 0] }],
        [1, { hp: [0, -0.44, 0.02], ...lash(166, 22, [8, -8, -5]), lh: [-0.36, 0.72, -0.34], rh: [0.36, 0.76, -0.16], jaw: 12 }, 'in'], [2, { hr: [22, 206, 0], hd: [2, 150, 0], tl: [8, -34, -5] }, 'lin'], [2.5, { ...C, ...low, hr: [26, 276, 0], hd: [2, 316, 0], lfr: [0, 320, 0], rfr: [30, 280, 0], tl: [-14, -8, -2], jaw: 0 }], [3, { ...turned(C, 360), ...low }]] },
      // Kedua telapak mendorong dagu lawan ke atas.
      { name: 'rise', base: S, keys: [[0, { ...C, ...low }], [0.6, { ...C, hr: [32, -20, 0], lh: [0.14, 0.62, 0.3], rh: [-0.14, 0.6, 0.28], le: [1, 0, -0.4], re: [-1, 0, -0.4], tl: [0, 0, 0] }], [1, { hp: [0, -0.08, 0.16], hr: [4, -10, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-10, -4, 0], lh: [0.08, 1.3, 0.62], rh: [-0.08, 1.26, 0.62], le: [1, -0.6, 0], re: [-1, -0.6, 0], lf: [0.1, 0.12, 0.26], rf: [-0.15, 0.2, -0.16], rk: [-0.4, 0, 1], rfr: [46, -20, 0], jaw: 16 }, 'in'],
        [2, { hp: [0, 0.08, 0.16], hr: [-12, -10, 0], cr: [-14, 0, 0], hd: [-26, -4, 0], lh: [0.1, 1.86, 0.4], rh: [-0.1, 1.84, 0.4], lf: [0.12, 0.2, 0.06], lfr: [44, 0, 0], rf: [-0.13, 0.4, 0.1], rfr: [40, 0, 0], tl: [50, 0, 6], jaw: 30 }, 'out'], [2.5, { hp: [0, -0.04, 0.05], hr: [6, -26, 0], cr: [0, 0, 0], hd: [0, -10, 0], lh: [0.14, 1.44, 0.44], rh: [-0.12, 1.3, 0.36], lf: [0.13, 0.18, 0.2], lfr: [10, 0, 0], rf: [-0.16, 0.18, -0.12], jaw: 0 }], [3, { ...S }]] },
      // Meringkuk di udara dan jatuh sebagai bola.
      { name: 'airKick', base: S, keys: [[0, TUCK], ...rolling(0.7, 2.25, 40, 360, () => 0.62, 0.16), [3, { ...landing(S), hr: add(S.hr, [360, 0, 0]) }]] },
    ];
  },
  cili() {
    const S = CILI, C: Pose = { ...crouched(S), hp: [0, -0.44, -0.04] }, wide: P = { lh: [0.42, 1.0, 0.0], rh: [-0.3, 0.12, -0.34], le: [0.9, 0, -0.5], re: [-0.8, 0.4, -0.6] };
    return [
      ...crouchClips(S, { hp: [0, -0.44, -0.04] }),
      // Condong ke belakang bertumpu satu tangan, kuku depan menusuk tulang kering.
      { name: 'low', base: C, keys: [[0, {}], [0.45, { hr: [0, -56, 6], lf: [0.08, 0.36, 0.34], lk: [0.3, 1, 0.6], lfr: [-20, -30, 0], ...wide }], [1, { hp: [0, -0.4, 0.04], hr: [-32, -64, 12], sr: [6, 0, 0], cr: [6, 0, 0], hd: [2, -10, 0], lf: [0.0, 0.7, 0.8], lk: [0.4, 0.9, 0.2], lfr: [-44, -50, 0], rf: [-0.12, 0.09, 0.0], rk: [-0.8, 0.2, 0.8], rfr: [0, -80, 0] }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.5, 0], hr: [34, -80, 0], rf: [-0.42, 0.13, -0.24], rk: [-0.8, 0.3, 0.6], lh: [0.4, 0.3, 0.2] }],
        [1, { hp: [0.02, -0.52, 0], hr: [18, 34, -26], sr: [4, 4, 0], cr: [4, 6, 0], hd: [0, 0, 0], rf: [-0.04, 0.13, 0.86], rk: [-0.3, 1, 0.2], rfr: [-16, 40, -40], lf: [0.1, 0.11, 0.02], lfr: [20, 50, 0], lk: [0.7, 0, 0.7], lh: [0.44, 0.1, -0.1], le: [1, 0.4, 0], rh: [-0.34, 0.86, 0.0], re: [-1, 0, -0.5], jaw: 10 }, 'in'],
        [2, { hr: [18, 64, -26], rf: [0.38, 0.13, 0.72], rfr: [-16, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.46, 0], hr: [22, 0, 0], lh: C.lh, le: C.le, rh: C.rh, re: C.re, rf: [-0.1, 0.2, 0.14], rfr: [24, 0, 0], jaw: 0 }], [3, { ...C }]] },
      // Bertumpu tangan, lalu tumit menjulang lurus ke atas.
      { name: 'rise', base: S, keys: [[0, C], [0.55, { hp: [0, -0.3, 0], hr: [-10, -70, 6], lf: [0.08, 0.5, 0.28], lk: [0.3, 1, 0.6], lfr: [0, -50, 0], rfr: [8, -90, 0], rf: [-0.1, 0.1, -0.1], ...wide }],
        [1, { hp: [0, -0.02, 0.06], hr: [-30, -76, 14], sr: [-4, 0, 0], hd: [-6, -14, 0], lf: [0.02, 1.02, 0.72], lk: [0.2, 1, 0.2], lfr: [-40, -70, 0], lh: [0.3, 1.0, 0.0], rh: [-0.36, 0.8, -0.4], rf: [-0.1, 0.11, -0.06], rfr: [20, -100, 0], jaw: 14 }, 'in'],
        [2, { hp: [0, 0.08, 0.06], hr: [-50, -72, 18], hd: [-14, -10, 0], lf: [0.03, 1.56, 0.36], lfr: [-80, -70, 0], rf: [-0.08, 0.2, 0.0], rfr: [50, -90, 0] }, 'out'], [2.5, { hp: [0, -0.04, 0.04], hr: [0, -56, 4], lf: [0.08, 0.6, 0.36], lfr: [0, -30, 0], rf: [-0.12, 0.18, -0.16], jaw: 0 }], [3, { ...S }]] },
      // Kincir: badan condong, kedua kaki terbuka, berputar satu setengah kali.
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.6, { ...BUNDLE, hp: [0, 0.04, 0.02], hr: [10, 0, 0], spin: 60 }], ...[0, 1, 2, 3, 4, 5, 6].map((i): Key => [1 + i / 6, { loc: 1, hp: [0, 0.04, 0.04], hr: [24, 0, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [-12, 0, 0], lh: [0.5, 1.26, 0.1], rh: [-0.5, 1.26, -0.06], le: [0.4, -1, -0.4], re: [-0.4, -1, -0.4], lf: [0.12, 0.74, 0.7], rf: [-0.12, 0.7, -0.68], lk: [0.3, 1, 0.2], rk: [-0.3, -1, 0.2], lfr: [10, 0, 0], rfr: [70, 0, 0], spin: 180 + i * 75, jaw: 14 }, 'lin']), [3, { ...landing(S), spin: 720 }]] },
    ];
  },
  kasu() {
    const S = KASU, C = crouched(S), spread: P = { lh: [0.52, 1.1, -0.04], rh: [-0.52, 1.1, -0.1], le: [0.6, 0, -1], re: [-0.6, 0, -1] };
    return [
      ...crouchClips(S),
      { name: 'low', base: C, keys: [[0, {}], [0.5, { hp: [0, -0.34, 0], hr: [6, 0, 0], rf: [-0.16, 0.5, 0.2], rk: [-0.4, 0.8, 0.8], rfr: [10, 0, 0], lfr: [0, 20, 0] }], [1, { hp: [0, -0.32, 0.08], hr: [-14, 14, 0], sr: [6, 0, 0], hd: [2, 0, 0], rf: [-0.02, 0.56, 0.98], rk: [-0.3, 0.9, 0.4], rfr: [-40, 10, 0], lf: [0.08, 0.1, 0.06], lfr: [6, 34, 0], lh: [0.24, 1.14, 0.2], rh: [-0.36, 0.94, 0.0], jaw: 8 }, 'in'], [2, {}], [3, { ...C }]] },
      { name: 'sweep', base: C, keys: [[0, {}], [0.55, { hp: [0, -0.5, 0], hr: [24, -76, 0], rf: [-0.46, 0.13, -0.24], rk: [-0.8, 0.3, 0.6], lfr: [0, 10, 0] }],
        [1, { hp: [0, -0.5, 0.02], hr: [4, 38, -16], sr: [6, 6, 0], hd: [2, 0, 0], rf: [-0.06, 0.14, 1.12], rk: [-0.3, 1, 0.2], rfr: [-20, 40, -40], lf: [0.08, 0.1, 0.04], lfr: [10, 60, 0], lk: [0.6, 0, 0.8], lh: [0.3, 1.06, 0.2], rh: [-0.46, 0.9, -0.2], re: [-1, 0, -0.6], tl: [-30, 0, 0], jaw: 12 }, 'in'],
        [2, { hr: [4, 66, -16], rf: [0.4, 0.14, 0.96], rfr: [-20, 66, -40] }, 'lin'], [2.5, { hp: [0, -0.46, 0], hr: [18, 0, 0], rf: [-0.1, 0.2, 0.2], rfr: [20, 0, 0], lfr: [0, 14, 0], tl: S.tl, jaw: 0 }], [3, { ...C }]] },
      // Kaki diayun tinggi melewati kepala, tumitnya jatuh seperti kapak.
      { name: 'rise', base: S, keys: [[0, C], [0.55, { hp: [0, -0.3, -0.02], hr: [6, -40, 0], lf: [0.1, 0.62, 0.36], lk: [0.3, 1, 0.6], lfr: [0, -30, 0], rfr: [8, -90, 0], rf: [-0.1, 0.1, -0.1], ...spread }],
        [1, { hp: [0, 0, 0.08], hr: [-24, -40, 6], sr: [-4, 0, 0], hd: [4, -10, 0], lf: [0.04, 1.34, 0.94], lk: [0.2, 1, 0.3], lfr: [-50, -20, 0], lh: [0.4, 1.4, 0.0], rh: [-0.44, 1.34, -0.14], rf: [-0.1, 0.12, -0.06], rfr: [20, -90, 0], jaw: 18, tl: [-30, 0, 0] }, 'in'],
        [1.6, { hp: [0, 0.07, 0.08], hr: [-38, -40, 8], lf: [0.04, 1.94, 0.6], lfr: [-80, -20, 0], rf: [-0.08, 0.2, 0.0], rfr: [50, -80, 0] }, 'out'], [2, { hr: [-26, -36, 4], lf: [0.03, 1.6, 0.86], lfr: [-40, -20, 0], jaw: 30 }, 'in'], [2.5, { hp: [0, -0.02, 0.05], hr: [0, -44, 0], lf: [0.08, 0.6, 0.5], lfr: [0, -20, 0], rf: [-0.12, 0.18, -0.16], jaw: 0 }], [3, { ...S }]] },
      // Tendangan samping di udara: satu kaki lurus, satu terlipat.
      { name: 'airKick', base: S, keys: [[0, TUCK], [0.55, { hr: [0, -60, 0], lf: [0.06, 0.88, 0.28], lk: [0.4, 0.9, 0.6], rf: [-0.12, 0.52, -0.06], rk: [-0.6, 0.2, 1] }], [1, { hp: [0, 0.04, 0.08], hr: [-22, -84, 12], sr: [2, 0, 0], hd: [2, -10, 0], lf: [0.0, 0.8, 1.06], lk: [0.5, 0.9, 0.2], lfr: [-26, -84, 0], rf: [-0.1, 0.72, 0.2], rk: [-0.6, 0.6, 0.7], rfr: [50, -80, 0], lh: [0.3, 1.34, 0.26], rh: [-0.34, 1.46, -0.3], le: [0.8, -0.6, 0], re: [-0.8, 0, -0.8], tl: [-50, 0, 0], jaw: 30 }, 'in'], [2, { lf: [0.0, 0.74, 1.04] }], [3, landing(S)]] },
    ];
  },
};
// ─────────────────────── Bantingan ───────────────────────
/** Tubuh yang sedang diangkat: 0 = terentang lemas, 1 = meringkuk. Rebah dan putarannya diatur jalur bantingan di game. */
const heldClip = (S: Pose, limp: P = {}, curl: P = {}): Clip => ({ name: 'held', rate: 12, base: { ...S, loc: 1, hp: [0, 0, 0], hr: [0, 0, 0], sr: [-10, 0, 0], cr: [-12, 0, 0], hd: [-26, 12, 0], lh: [0.5, 1.86, -0.12], rh: [-0.46, 1.9, -0.02], le: [0.6, 0, -1], re: [-0.6, 0, -1],
  lf: [0.17, 0.2, -0.16], rf: [-0.15, 0.24, 0.16], lk: [0.2, 0, 1], rk: [-0.2, 0, 1], lfr: [40, 0, 0], rfr: [36, 0, 0], tl: [44, 0, 6], jaw: 22, ...limp },
  keys: [[0, {}], [1, { sr: [20, 0, 0], cr: [22, 0, 0], hd: [26, 0, 0], lh: [0.2, 1.16, 0.4], rh: [-0.2, 1.12, 0.38], le: [1, -0.4, 0], re: [-1, -0.4, 0], lf: [0.13, 0.56, 0.36], rf: [-0.13, 0.52, 0.32], lfr: [30, 0, 0], rfr: [30, 0, 0], tl: [70, 0, 10], jaw: 14, ...curl }, 'lin']] });

/** Grab yang meleset: tangan menutup di udara, badan terbawa ke depan. */
const missed = (c: Clip): Clip => ({ ...c, keys: [...c.keys.filter(([t]) => t <= 2), [2.35, { hp: [0, -0.17, 0.2], hr: [20, -6, 0], cr: [8, 0, 0], hd: [6, 0, 0], lh: [0.07, 1.22, 0.5], rh: [-0.07, 1.2, 0.48] }], [3, { ...c.base }]] });

const HURLS: Record<string, () => Clip> = {
  /** 1 leher ditarik, 2 dan 4 lutut, 5 ancang-ancang memuntir, 6 jatuh. */
  ragnar() {
    const S = RAGNAR, neck: P = { lh: [0.08, 1.5, 0.36], rh: [-0.08, 1.5, 0.36], le: [0.9, -0.7, 0], re: [-0.9, -0.7, 0] };
    const cock: P = { hp: [0, -0.09, -0.04], hr: [6, -6, 0], sr: [6, 0, 0], cr: [8, 0, 0], hd: [12, 0, 0], rf: [-0.15, 0.12, -0.44], rk: S.rk, rfr: [34, -20, 0], lfr: S.lfr, jaw: 0 };
    const knee: P = { hp: [0, 0.03, 0.12], hr: [-18, 10, 0], sr: [6, 0, 0], cr: [6, 0, 0], hd: [18, 0, 0], rf: [-0.05, 0.7, 0.1], rk: [0, 0.5, 1], rfr: [62, 0, 0], lfr: [22, 10, 0], jaw: 18 };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.05, 0.12], hr: [4, -6, 0], lh: [0.12, 1.55, 0.54], rh: [-0.12, 1.55, 0.54], le: [1, -0.5, 0], re: [-1, -0.5, 0] }], [1, { ...neck, ...cock }], [2, { ...neck, ...knee }, 'in'], [3, { ...neck, ...cock }], [4, { ...neck, ...knee, hp: [0, 0.07, 0.12], jaw: 30 }, 'in'],
      [5, { hp: [0, -0.1, 0], hr: [2, -54, 0], sr: [2, -6, 0], cr: [0, -16, 0], hd: [4, -20, 0], lh: [0.1, 1.62, 0.34], rh: [-0.2, 1.56, 0.24], rf: S.rf, rk: S.rk, rfr: S.rfr, lfr: S.lfr, jaw: 6 }],
      [6, { hp: [0, -0.3, 0.14], hr: [30, 40, 0], cr: [14, 22, 0], hd: [18, 0, 0], lh: [0.24, 0.66, 0.74], rh: [0.02, 0.7, 0.84], jaw: 34, tl: [44, -20, 4] }, 'in'], [6.4, { hp: [0, -0.28, 0.13] }], [7, { ...S }]] };
  },
  /** 2 kaki disapu, 3 ancang-ancang, 4 tendangan samping. */
  fenrir() {
    const S = FENRIR;
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.08, 0.12], hr: [6, -12, 0], lh: [0.12, 1.5, 0.54], rh: [-0.12, 1.5, 0.52], le: [1, -0.5, 0], re: [-1, -0.5, 0] }], [1, { hp: [0, -0.12, 0.02], hr: [0, -46, 0], rf: [-0.26, 0.22, 0.2], rfr: [0, -10, 0], lh: [0.02, 1.52, 0.44], rh: [-0.2, 1.5, 0.34] }],
      [2, { hp: [0, -0.24, 0.02], hr: [14, 26, -12], cr: [6, 14, 0], rf: [0.06, 0.18, 0.78], rk: [-0.3, 0.6, 1], rfr: [-10, 60, -20], lh: [0.24, 1.36, 0.5], rh: [0.04, 1.3, 0.6], lfr: [10, 30, 0], jaw: 14 }, 'in'],
      [3, { hp: [0, -0.05, 0], hr: [2, -64, 0], sr: [4, -4, 0], cr: [2, -10, 0], hd: [2, -10, 0], lf: [0.05, 0.62, 0.2], lk: [0.4, 0.7, 0.8], lfr: [10, -60, 0], rf: [-0.1, 0.1, -0.04], rk: S.rk, rfr: [10, -80, 0], lh: [0.16, 1.5, 0.26], rh: [-0.2, 1.46, 0.06], jaw: 0 }],
      [4, { hp: [0, 0, 0.1], hr: [-26, -78, 16], hd: [-4, -8, 0], lf: [0.02, 1.2, 0.96], lk: [0.4, 0.9, 0.2], lfr: [-30, -80, 0], rfr: [18, -104, 0], lh: [0.24, 1.24, 0.14], rh: [-0.22, 1.36, -0.26], jaw: 30, tl: [36, 0, 8] }, 'in'], [4.3, { lf: [0.02, 1.22, 0.94] }], [4.65, { hp: [0, -0.08, 0.04], hr: [2, -60, 4], lf: [0.07, 0.5, 0.4], lfr: [0, -40, 0], jaw: 6 }], [5, { ...S }]] };
  },
  /** 1 menunduk memeluk, 2 terangkat ke dada, 3..4 ditahan di atas kepala, 5 dihantamkan. */
  brutus() {
    const S = BRUTUS;
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.1, 0.14], hr: [14, -4, 0], cr: [6, 0, 0], lh: [0.22, 1.34, 0.64], rh: [-0.22, 1.34, 0.64], le: [1, -0.4, 0], re: [-1, -0.4, 0] }], [1, { hp: [0, -0.28, 0.06], hr: [28, 0, 0], cr: [8, 0, 0], hd: [4, 0, 0], lh: [0.24, 0.98, 0.6], rh: [-0.24, 0.98, 0.6], rf: [-0.24, 0.1, -0.12], lf: [0.22, 0.1, 0.2] }],
      [2, { hp: [0, -0.12, 0], hr: [-2, 0, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-14, 0, 0], lh: [0.32, 1.5, 0.42], rh: [-0.32, 1.46, 0.4], jaw: 16 }, 'in'], [3, { hp: [0, 0.02, -0.02], hr: [-6, 0, 0], cr: [-8, 0, 0], hd: [-20, 0, 0], lh: [0.36, 2.0, 0.18], rh: [-0.36, 2.0, -0.06], le: [1, 0, 0.3], re: [-1, 0, 0.3], jaw: 30 }, 'out'],
      [4, { hp: [0, -0.05, -0.05], hr: [-14, 0, 0], cr: [-10, 0, 0], lh: [0.36, 1.98, 0.04], rh: [-0.36, 1.98, -0.22], jaw: 46 }], [5, { hp: [0, -0.34, 0.16], hr: [46, 0, 0], sr: [10, 0, 0], cr: [14, 0, 0], hd: [14, 0, 0], lh: [0.26, 0.4, 0.84], rh: [-0.26, 0.4, 0.84], jaw: 24 }, 'in'], [5.35, { hp: [0, -0.32, 0.15] }], [6, { ...S }]] };
  },
  /** 1 duduk sambil menarik, 2 telentang dengan kaki di perut lawan, 3 menendang ke belakang, 4..5 berdiri. */
  kitsune() {
    const S = KITSUNE, pull: P = { lh: [0.12, 1.3, 0.44], rh: [-0.12, 1.3, 0.44], le: [1, -0.3, 0], re: [-1, -0.3, 0] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.1, 0.12], hr: [6, -12, 0], lh: [0.12, 1.5, 0.54], rh: [-0.12, 1.5, 0.52], le: [1, -0.5, 0], re: [-1, -0.5, 0] }], [1, { ...pull, hp: [0, -0.46, 0.06], hr: [-22, 0, 0], sr: [12, 0, 0], cr: [12, 0, 0], hd: [8, 0, 0], rf: [-0.08, 0.7, 0.38], rk: [-0.3, 0.6, 1], rfr: [-40, 0, 0], tl: [-40, 0, 2] }],
      [2, { hp: [0, -0.82, -0.04], hr: [-72, 0, 0], sr: [14, 0, 0], cr: [16, 0, 0], hd: [-34, 0, 0], lh: [0.16, 0.86, -0.16], rh: [-0.16, 0.86, -0.16], lf: [0.1, 0.86, 0.3], rf: [-0.1, 0.86, 0.3], lk: [0.5, 0.1, 1], rk: [-0.5, 0.1, 1], lfr: [-80, 0, 0], rfr: [-80, 0, 0], tl: [-74, 0, 0], jaw: 10 }],
      [3, { hp: [0, -0.76, -0.08], hr: [-92, 0, 0], sr: [6, 0, 0], hd: [-60, 0, 0], lf: [0.09, 1.04, -0.12], rf: [-0.09, 1.04, -0.12], lk: [0.3, 0, 1], rk: [-0.3, 0, 1], lfr: [-100, 0, 0], rfr: [-100, 0, 0], lh: [0.26, 0.44, -0.86], rh: [-0.26, 0.44, -0.86], jaw: 28 }, 'in'],
      [4, { hp: [0, -0.7, -0.04], hr: [-80, 0, 0], lf: [0.12, 0.86, 0.3], rf: [-0.12, 0.8, 0.34], lfr: [-40, 0, 0], rfr: [-40, 0, 0], lh: [0.42, 0.14, -0.5], rh: [-0.42, 0.14, -0.5], le: [1, 0, -0.4], re: [-1, 0, -0.4] }], [4.45, { hp: [0, -0.5, 0.02], hr: [-30, -10, 0], sr: [20, 0, 0], cr: [18, 0, 0], hd: [6, 0, 0], lf: S.lf, rf: [-0.14, 0.12, -0.12], lk: S.lk, rk: S.rk, lfr: S.lfr, rfr: [20, -40, 0], tl: [-10, 0, 4], jaw: 0 }, 'out'],
      [5, { hp: [0, -0.24, 0], hr: [14, -40, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [4, -10, 0], lh: S.lh, rh: S.rh, le: S.le, re: S.re }], [6, { ...S }]] };
  },
  /** 1..2 menunduk dan lenyap, 3 muncul di belakang dengan leher terkunci, 4 mengencang, 5 menyeret turun. */
  nox() {
    const S = NOX;
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.1, 0.14], hr: [10, -10, 0], lh: [0.12, 1.5, 0.52], rh: [-0.12, 1.52, 0.5], le: [1, -0.5, 0], re: [-1, -0.5, 0] }], [1, { hp: [0, -0.2, 0.06], hr: [18, -20, 0], lh: [0.1, 1.42, 0.4], rh: [-0.14, 1.44, 0.36] }], [2, { hp: [0, -0.4, 0.1], hr: [34, -20, 0], lh: [0.2, 1.0, 0.36], rh: [-0.2, 1.0, 0.3], jaw: 0 }, 'in'],
      [3, { hp: [0, 0, 0.02], hr: [-2, -6, 0], sr: [2, 0, 0], cr: [6, 0, 0], hd: [8, -20, 8], lh: [-0.1, 1.5, 0.4], rh: [0.02, 1.44, 0.22], le: [1, -0.1, 0.4], re: [-1, -0.2, 0.2], lf: [0.12, 0.1, 0.16], rf: [-0.16, 0.12, -0.24], rfr: [16, -40, 0], jaw: 10 }], [4, { hp: [0, -0.04, -0.06], hr: [-16, -4, 0], sr: [-4, 0, 0], cr: [-6, 0, 0], hd: [6, -14, 12], lh: [-0.1, 1.56, 0.3], rh: [0.02, 1.5, 0.12], jaw: 32, tl: [20, 24, 14] }],
      [5, { hp: [0, -0.48, -0.1], hr: [30, 0, 0], sr: [8, 0, 0], cr: [10, 0, 0], hd: [18, 0, 0], lh: [0.14, 0.42, 0.44], rh: [-0.14, 0.4, 0.42], le: [1, 0, 0], re: [-1, 0, 0], lf: [0.16, 0.1, 0.18], rf: [-0.18, 0.14, -0.52], rfr: [64, -10, 0], jaw: 36 }, 'in'], [5.4, { hp: [0, -0.46, -0.1] }], [6, { ...S }]] };
  },
  /** 1 merendah, 2 hinggap di bahu, 3 puncak, 4 berbalik menukik, 5 mendarat di atas lawan, 6 melompat turun. */
  aeris() {
    const S = AERIS, up: V3 = [44, 54, 4], down: V3 = [14, -48, 10], arms: P = { lh: [0.46, 1.4, 0.1], rh: [-0.46, 1.38, 0.04], le: [0.8, -0.5, -0.6], re: [-0.8, -0.5, -0.6] };
    const grip: P = { lf: [0.17, 0.08, 0.1], rf: [-0.17, 0.08, 0.1], lk: [0.4, 0, 1], rk: [-0.4, 0, 1], lfr: [24, 0, 0], rfr: [24, 0, 0] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.07, 0.12], hr: [6, -8, 0], lh: [0.13, 1.5, 0.56], rh: [-0.13, 1.5, 0.54], le: [1, -0.4, 0], re: [-1, -0.4, 0], wg: [30, 26, 10] }], [1, { hp: [0, -0.38, 0.04], hr: [26, 0, 0], cr: [4, 0, 0], hd: [-10, 0, 0], ...arms, lf: [0.12, 0.1, 0.12], rf: [-0.14, 0.1, -0.1], rfr: [10, -10, 0], wg: up }],
      [2, { hp: [0, -0.12, -0.02], hr: [12, 0, 0], hd: [6, 0, 0], ...grip, wg: down }, 'in'], [2.3, { hp: [0, -0.06, -0.02], wg: up }], [2.5, { wg: down }, 'in'], [2.78, { wg: up }], [3, { hp: [0, -0.04, -0.02], hr: [4, 0, 0], hd: [-4, 0, 0], wg: down, jaw: 10 }, 'in'],
      [4, { hp: [0, -0.2, 0], hr: [40, 0, 0], cr: [6, 0, 0], hd: [18, 0, 0], ...arms, lh: [0.5, 1.5, -0.1], rh: [-0.5, 1.5, -0.14], wg: [70, 30, 30], jaw: 30 }], [5, { hp: [0, -0.42, 0], hr: [30, 0, 0], sr: [6, 0, 0], hd: [20, 0, 0], ...grip, wg: [40, 40, 6], tl: [-20, 0, -4], jaw: 34 }, 'in'],
      [5.4, { hp: [0, -0.16, 0], hr: [6, 0, 0], lf: [0.12, 0.3, 0.16], rf: [-0.12, 0.26, 0.06], wg: down, jaw: 6 }, 'out'], [6, { hp: [0, -0.2, 0], hr: [12, -20, 0], lf: S.lf, rf: S.rf, lk: S.lk, rk: S.rk, lfr: S.lfr, rfr: S.rfr, wg: [30, 24, 10], tl: S.tl }], [7, { ...S }]] };
  },
  /** 1 kedua kaki lawan ditangkap, 2 bersandar, 3..5 berputar, 6 dilepas. Putaran badannya diatur jalur bantingan. */
  krok() {
    const S = KROK, haul: P = { sr: [-2, 0, 0], cr: [-4, 0, 0], lh: [0.12, 0.98, 0.6], rh: [-0.12, 0.98, 0.6], le: [1, -0.4, 0], re: [-1, -0.4, 0], lk: [0.6, 0, 1], rk: [-0.6, 0, 1] };
    const tread = (left: boolean, lean: number, jaw: number): P => ({ ...haul, hp: [0, -0.16, -0.12], hr: [lean, 0, 0], hd: [10, 0, 0], lf: [0.22, left ? 0.24 : 0.1, 0.22], rf: [-0.24, left ? 0.1 : 0.24, 0.04], lfr: [left ? 10 : 0, 20, 0], rfr: [left ? 0 : 14, -20, 0], jaw, tl: [40, 26, 4] });
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.12, 0.16], hr: [20, -4, 0], lh: [0.22, 1.26, 0.68], rh: [-0.22, 1.24, 0.66], le: [1, -0.2, 0], re: [-1, -0.2, 0], jaw: 16 }], [1, { hp: [0, -0.36, 0.14], hr: [42, 0, 0], cr: [6, 0, 0], hd: [2, 0, 0], lh: [0.16, 0.62, 0.72], rh: [-0.16, 0.62, 0.72], jaw: 30 }, 'in'],
      [2, { ...tread(false, -4, 8) }], [2.5, tread(true, -8, 10)], [3, tread(false, -12, 14)], [3.5, tread(true, -15, 18)], [4, tread(false, -18, 22)], [4.33, tread(true, -20, 26)], [4.66, tread(false, -21, 30)], [5, tread(true, -22, 34)], [5.33, tread(false, -22, 36)], [5.66, tread(true, -22, 38)],
      [6, { ...tread(false, -16, 46), lh: [0.24, 1.36, 0.72], rh: [-0.24, 1.36, 0.72] }, 'out'], [6.35, { hp: [0, -0.2, 0.06], hr: [20, 0, 0], lh: [0.44, 1.1, 0.5], rh: [-0.44, 1.1, 0.46], hd: [-6, 0, 0], jaw: 30 }], [7, { ...S }]] };
  },
  /** 1 pergelangan ditangkap, 2 dipuntir, 3 lawan bersalto, 4 tapak terangkat, 5 tapak menghantam. */
  pandu() {
    const S = PANDU;
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.14, 0.14], hr: [6, -20, 0], lh: [0.08, 1.4, 0.58], rh: [-0.08, 1.3, 0.56], le: [0.8, -0.6, 0], re: [-0.8, -0.6, 0] }], [1, { hp: [0, -0.12, 0.08], hr: [2, 20, 0], cr: [0, 8, 0], hd: [2, 6, 0], lh: [0.1, 1.5, 0.44], rh: [0.0, 1.46, 0.42] }],
      [2, { hp: [0, -0.2, 0], hr: [0, 60, 0], cr: [0, 18, 0], hd: [4, 26, 0], lh: [0.12, 1.58, 0.36], rh: [0.02, 1.52, 0.34], rf: [-0.08, 0.12, 0.08], rfr: [0, 20, 0] }], [3, { hp: [0, -0.3, 0.1], hr: [28, -30, 0], cr: [8, -14, 0], hd: [10, -6, 0], lh: [0.12, 0.72, 0.7], rh: [-0.08, 0.76, 0.66], rf: S.rf, rfr: S.rfr, jaw: 18 }, 'in'],
      [4, { hp: [0, -0.06, 0.04], hr: [-6, -50, 0], sr: [-4, 0, 0], cr: [-8, -10, 0], hd: [12, -14, 0], rh: [-0.18, 1.86, 0.1], re: [-1, 0, -0.4], lh: [0.12, 1.14, 0.4], le: [1, -0.4, 0], lf: [0.05, 0.34, 0.34], jaw: 6, tl: [-30, 10, -8] }], [5, { hp: [0, -0.46, 0.16], hr: [44, 10, 0], sr: [8, 0, 0], cr: [12, 12, 0], hd: [14, 0, 0], rh: [-0.02, 0.36, 0.84], re: [-1, 0.3, 0], lh: [0.34, 0.94, 0.0], le: [1, 0, -0.6], lf: [0.08, 0.1, 0.42], rf: [-0.16, 0.12, -0.34], rfr: [40, -40, 0], jaw: 36, tl: [30, 0, 4] }, 'in'],
      [5.4, { hp: [0, -0.44, 0.15] }], [6, { ...S }]] };
  },
  /** 1 lengan ditahan, 2 menjatuhkan diri dengan kedua kaki menggunting pinggang, 3 lawan rebah, 4 duduk mengunci, 5 kuncian mengencang, 6 kepala terangkat, 7 gigitan. */
  komo() {
    const S = KOMO, flat: P = { lk: [0.5, 1, 0.3], rk: [-0.5, 1, 0.3] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.18, 0.14], hr: [16, -10, 0], lh: [0.1, 1.38, 0.56], rh: [-0.12, 1.36, 0.54], le: [1, -0.4, 0], re: [-1, -0.4, 0] }], [1, { hp: [0, -0.22, 0.08], hr: [8, -30, 0], lh: [0.12, 1.3, 0.46], rh: [-0.1, 1.3, 0.44], rf: [-0.26, 0.24, 0.1], rfr: [10, -20, 0] }],
      [2, { hp: [-0.04, -0.62, 0.1], hr: [-26, -40, 58], sr: [2, 0, -6], cr: [2, 0, -8], hd: [-4, -14, 10], lh: [0.3, 0.9, 0.36], rh: [-0.4, 0.12, -0.1], re: [-1, 0.4, -0.3], ...flat, lf: [0.12, 0.98, 0.62], rf: [-0.04, 0.42, 0.72], lfr: [-40, 0, -40], rfr: [-30, 0, -40], tl: [-6, 40, 0], jaw: 14 }, 'in'],
      [3, { hp: [0, -0.8, 0.08], hr: [-34, 0, 20], sr: [8, 0, 0], cr: [6, 0, 0], hd: [4, 0, 0], lh: [0.42, 0.16, -0.2], rh: [-0.42, 0.12, -0.24], le: [1, 0.3, -0.5], lf: [0.16, 0.42, 0.78], rf: [-0.14, 0.36, 0.8], lfr: [-40, 0, 0], rfr: [-40, 0, 0], tl: [-14, 60, 0], jaw: 24 }, 'in'],
      [4, { hp: [0, -0.78, 0.18], hr: [-6, 0, 6], sr: [12, 0, 0], cr: [12, 0, 0], hd: [6, 0, 0], lh: [0.16, 0.5, 0.62], rh: [-0.16, 0.48, 0.62], le: [1, 0, -0.2], re: [-1, 0, -0.2], lf: [0.22, 0.3, 0.86], rf: [-0.2, 0.28, 0.88], jaw: 6 }], [5, { hp: [0, -0.8, 0.12], hr: [-20, 0, 0], lh: [0.12, 0.6, 0.44], rh: [-0.12, 0.58, 0.44], jaw: 26 }, 'in'],
      [6, { hp: [0, -0.5, 0.26], hr: [40, 0, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-22, 0, 0], lh: [0.3, 0.22, 0.86], rh: [-0.3, 0.22, 0.84], le: [1, 0.3, 0], re: [-1, 0.3, 0], lf: [0.24, 0.1, 0.16], rf: [-0.26, 0.14, -0.2], lk: [0.9, 0, 1], rk: [-0.9, 0, 1], lfr: [0, 10, 0], rfr: [44, -20, 0], tl: [40, 0, 0], jaw: 48 }], [7, { hp: [0, -0.6, 0.36], hr: [66, 0, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [44, 0, 0], jaw: 5, tl: [60, 0, 0] }, 'in'], [7.35, { hp: [0, -0.56, 0.3], hr: [58, 0, 0], hd: [34, 8, 8] }], [8, { ...S }]] };
  },
  /** 1 merunduk, 2 masuk ke bawah badan lawan, 3 mengangkat dengan punggung, 4 melontarkan ke belakang, 5 lawan jatuh. */
  mao() {
    const S = MAO, wide: P = { lf: [0.17, 0.1, 0.22], rf: [-0.18, 0.1, -0.16], lk: [0.5, 0, 1], rk: [-0.5, 0, 1], lfr: [0, 14, 0], rfr: [0, -22, 0] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.2, 0.14], hr: [18, -6, 0], hd: [0, 0, 0], lh: [0.13, 1.4, 0.6], rh: [-0.13, 1.4, 0.58], le: [1, -0.4, 0], re: [-1, -0.4, 0] }], [1, { ...wide, hp: [0, -0.34, 0.1], hr: [44, 0, 0], cr: [6, 0, 0], hd: [10, 0, 0], lh: [0.2, 0.92, 0.6], rh: [-0.2, 0.92, 0.58] }], [2, { hp: [0, -0.46, 0.14], hr: [78, 0, 0], sr: [6, 0, 0], cr: [4, 0, 0], hd: [40, 0, 0], lh: [0.24, 0.6, 0.5], rh: [-0.24, 0.6, 0.48], jaw: 10 }],
      [3, { hp: [0, -0.2, 0.04], hr: [48, 0, 0], sr: [0, 0, 0], cr: [-4, 0, 0], hd: [10, 0, 0], lh: [0.32, 1.42, 0.22], rh: [-0.32, 1.42, 0.2], le: [1, 0, 0.2], re: [-1, 0, 0.2], jaw: 30 }, 'in'], [4, { hp: [0, -0.02, 0], hr: [-14, 0, 0], sr: [-4, 0, 0], cr: [-12, 0, 0], hd: [-22, 0, 0], lh: [0.36, 1.82, -0.26], rh: [-0.36, 1.82, -0.3], le: [1, 0.2, 0], re: [-1, 0.2, 0], jaw: 46, tl: [-20, 0, 0] }, 'out'],
      [5, { hp: [0, -0.08, 0.02], hr: [-2, -20, 0], cr: [-4, 0, 0], hd: [-8, -16, 0], lh: [0.42, 1.3, -0.06], rh: [-0.42, 1.28, -0.16], jaw: 24 }], [6, { ...S }]] };
  },
  /** 1 menyambar kaki, 2 mengangkat, 3 membanting, 4 menindih, 5 tinju kanan, 7 tinju kiri, 8 kedua kepalan terangkat, 9 menghantam. */
  king() {
    const S = KING, mount: P = { hp: [0, -0.56, 0.3], lf: [0.32, 0.1, 0.5], rf: [-0.34, 0.13, 0.06], lk: [0.9, 0.3, 1], rk: [-0.9, 0.1, 1], lfr: [0, 24, 0], rfr: [46, -16, 0], gw: [0, 0, 0] };
    const hit = (left: boolean): P => (left ? { hr: [44, -26, 0], sr: [8, 0, 0], cr: [10, -20, 0], hd: [34, 0, 0], lh: [0.04, 0.36, 1.0], le: [1, 0.5, 0], rh: [-0.36, 1.0, 0.2], re: [-1, 0.2, -0.6], jaw: 12 } : { hr: [44, 26, 0], sr: [8, 0, 0], cr: [10, 20, 0], hd: [34, 0, 0], rh: [-0.04, 0.36, 1.0], re: [-1, 0.5, 0], lh: [0.36, 1.0, 0.2], le: [1, 0.2, -0.6], jaw: 12 });
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.2, 0.16], hr: [28, -4, 0], hd: [-4, 0, 0], lh: [0.18, 1.02, 0.62], rh: [-0.18, 1.0, 0.62], le: [1, -0.3, 0], re: [-1, -0.3, 0] }], [1, { hp: [0, -0.46, 0.16], hr: [40, 0, 0], hd: [-8, 0, 0], lh: [0.26, 0.56, 0.6], rh: [-0.26, 0.56, 0.6], lf: [0.2, 0.1, 0.34], rf: [-0.22, 0.14, -0.3], rfr: [44, -20, 0] }],
      [2, { hp: [0, -0.06, 0.02], hr: [-4, 0, 0], sr: [0, 0, 0], cr: [-6, 0, 0], hd: [-2, 0, 0], lh: [0.28, 0.98, 0.48], rh: [-0.28, 0.98, 0.46], lf: [0.2, 0.1, 0.16], rf: [-0.22, 0.1, -0.16], rfr: [0, -20, 0], jaw: 18 }, 'in'], [3, { hp: [0, -0.5, 0.24], hr: [52, 0, 0], sr: [6, 0, 0], cr: [8, 0, 0], hd: [20, 0, 0], lh: [0.28, 0.3, 0.86], rh: [-0.28, 0.3, 0.86], lf: [0.28, 0.1, 0.46], rf: [-0.28, 0.13, -0.2], rfr: [48, -16, 0], jaw: 30 }, 'in'],
      [4, { ...mount, hr: [14, -34, 0], sr: [2, 0, 0], cr: [-2, -12, 0], hd: [30, 0, 0], rh: [-0.42, 1.34, 0.0], re: [-1, 0.2, -0.6], lh: [0.14, 0.62, 0.84], le: [1, 0.2, 0], jaw: 6 }], [5, hit(false), 'in'], [6, { hr: [22, 30, 0], cr: [0, 14, 0], lh: [0.42, 1.3, 0.04], le: [1, 0.2, -0.6], rh: [-0.16, 0.66, 0.8] }], [7, hit(true), 'in'],
      [8, { hr: [-2, 0, 0], sr: [-4, 0, 0], cr: [-10, 0, 0], hd: [24, 0, 0], lh: [0.12, 1.72, 0.1], rh: [-0.12, 1.72, 0.1], le: [1, 0, 0.2], re: [-1, 0, 0.2], jaw: 26 }], [9, { hr: [54, 0, 0], sr: [8, 0, 0], cr: [14, 0, 0], hd: [36, 0, 0], lh: [0.07, 0.32, 1.0], rh: [-0.07, 0.32, 1.0], le: [1, 0.5, 0], re: [-1, 0.5, 0], jaw: 34 }, 'in'], [9.25, {}], [10, { ...S }]] };
  },
  /** 1 merendah memeluk, 2 terangkat ke bahu, 3 dipikul melintang, 4 puncak lompatan, 5 menindih, 6 menekan. */
  badra() {
    const S = BADRA, carry: P = { lh: [0.42, 1.66, 0.34], rh: [-0.42, 1.66, -0.24], le: [1, -0.4, 0], re: [-1, -0.4, 0] };
    const belly: P = { hp: [0, -0.58, 0.24], hr: [70, 0, 0], sr: [-4, 0, 0], cr: [-6, 0, 0], hd: [16, 0, 0], lh: [0.56, 0.16, 0.92], rh: [-0.56, 0.16, 0.92], le: [1, 0.4, 0], re: [-1, 0.4, 0], lf: [0.32, 0.12, -0.58], rf: [-0.34, 0.12, -0.6], lk: [0.6, -0.6, 0.6], rk: [-0.6, -0.6, 0.6], lfr: [60, 10, 0], rfr: [60, -10, 0], jaw: 32 };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.2, 0.16], hr: [22, -4, 0], lh: [0.22, 1.2, 0.64], rh: [-0.22, 1.18, 0.62], le: [1, -0.3, 0], re: [-1, -0.3, 0] }], [1, { hp: [0, -0.44, 0.1], hr: [38, 0, 0], cr: [6, 0, 0], hd: [12, 0, 0], lh: [0.28, 0.72, 0.6], rh: [-0.28, 0.72, 0.58] }],
      [2, { hp: [0, -0.26, 0], hr: [16, 0, 0], sr: [4, 0, 0], cr: [4, 0, 0], hd: [18, 0, 0], ...carry, lh: [0.44, 1.5, 0.4], rh: [-0.44, 1.44, 0.1], jaw: 14 }, 'in'], [2.6, { hp: [0, -0.1, 0], hr: [8, 0, 0], ...carry }], [3, { hp: [0, -0.12, 0], hr: [10, 0, 0], hd: [10, -10, 0], jaw: 6 }], [3.15, { hp: [0, -0.4, 0.02], hr: [22, 0, 0], jaw: 0 }],
      [3.5, { hp: [0, 0.02, 0], hr: [2, 0, 0], hd: [-8, 0, 0], lf: [0.24, 0.24, 0.1], rf: [-0.24, 0.2, -0.06], lfr: [40, 10, 0], rfr: [40, -10, 0], jaw: 24 }, 'out'], [4, { hr: [22, 0, 0], hd: [6, 0, 0], lh: [0.5, 1.7, 0.4], rh: [-0.5, 1.7, 0.1], lf: [0.26, 0.4, -0.1], rf: [-0.26, 0.4, -0.16] }], [5, belly, 'in'], [5.4, { hp: [0, -0.56, 0.24], jaw: 38 }], [6, { hp: [0, -0.5, 0.18], hr: [58, 0, 0], hd: [-4, 0, 0], lh: [0.46, 0.2, 0.7], rh: [-0.46, 0.2, 0.68], lf: [0.32, 0.1, 0.02], rf: [-0.34, 0.12, -0.2], lk: S.lk, rk: S.rk, lfr: [10, 20, 0], rfr: [30, -30, 0], jaw: 6 }], [7, { ...S }]] };
  },
  /** 1 memeluk, 2 menindih, 3 terjungkir bersama, 4 lawan di atas, 5 menolaknya dengan kedua kaki, 6 lawan jatuh. */
  sisik() {
    const S = SISIK, hug: P = { lh: [0.24, 1.2, 0.4], rh: [-0.24, 1.14, 0.4], le: [1, -0.1, 0.1], re: [-1, -0.1, 0.1] }, done = add(S.hr, [360, 0, 0]);
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.14, 0.14], hr: [14, -8, 0], lh: [0.14, 1.26, 0.6], rh: [-0.14, 1.2, 0.58], le: [1, -0.4, 0], re: [-1, -0.4, 0] }], [1, { hp: [0, -0.16, 0.12], hr: [18, 0, 0], cr: [6, 0, 0], hd: [2, 30, 0], ...hug, lf: [0.16, 0.1, 0.26], rf: [-0.18, 0.12, -0.3], rfr: [34, -20, 0] }],
      [2, { loc: 1, hp: [0, -0.5, 0.0], hr: [92, 0, 0], sr: [4, 0, 0], cr: [4, 0, 0], hd: [-10, 24, 0], ...hug, lf: [0.18, 0.2, -0.06], rf: [-0.18, 0.24, 0.0], lk: [0.4, 0, 1], rk: [-0.4, 0, 1], lfr: [50, 0, 0], rfr: [50, 0, 0], tl: [30, 0, 4], jaw: 10 }, 'in'],
      [3, { hp: [0, -0.16, 0.06], hr: [180, 0, 0], sr: [22, 0, 0], cr: [24, 0, 0], hd: [40, 0, 0], lf: [0.15, 0.42, 0.34], rf: [-0.15, 0.42, 0.34], tl: [60, 0, 8] }, 'lin'], [4, { hp: [0, -0.7, 0.04], hr: [268, 0, 0], sr: [22, 0, 0], cr: [18, 0, 0], hd: [20, 0, 0], lh: [0.2, 1.2, 0.5], rh: [-0.2, 1.18, 0.5], lf: [0.12, 0.92, 0.5], rf: [-0.12, 0.92, 0.5], lk: [0.6, 1, 0.3], rk: [-0.6, 1, 0.3], lfr: [-70, 0, 0], rfr: [-70, 0, 0], tl: [150, 0, 8] }, 'lin'],
      [5, { hp: [0, -0.56, 0.06], hr: [312, 0, 0], sr: [16, 0, 0], cr: [10, 0, 0], hd: [6, 0, 0], lh: [0.42, 0.98, -0.2], rh: [-0.42, 0.98, -0.2], le: [1, 0, -0.4], re: [-1, 0, -0.4], lf: [0.12, 0.98, 0.72], rf: [-0.12, 0.96, 0.72], tl: [80, 0, 4], jaw: 30 }, 'out'], [5.3, { hp: [0, -0.5, 0.06], hr: [336, 0, 0], lf: [0.14, 0.5, 0.6], rf: [-0.14, 0.44, 0.5], lfr: [-20, 0, 0], rfr: [-20, 0, 0] }],
      [5.65, { ...S, loc: 0, hp: [0, -0.4, 0.04], hr: [386, -20, 0], sr: [10, 0, 0], cr: [8, 0, 0], hd: [2, -8, 0], tl: [10, 10, 2], jaw: 0 }, 'out'], [6, { ...S, hp: [0, -0.2, 0.02], hr: done }], [7, { ...S, hr: done }]] };
  },
  /** 1 meroda, 2 berdiri tangan dan menjepit leher, 3 kuncian mengencang, 4 lawan terbalik, 5 kepalanya menghantam tanah, 6 berdiri. */
  cili() {
    const S = CILI, hands: P = { loc: 1, sr: [0, 0, 0], cr: [0, 0, 0], hd: [-30, 0, 0], lh: [0.24, 1.72, 0.04], rh: [-0.24, 1.72, 0.02], le: [0.8, 0, -0.4], re: [-0.8, 0, -0.4], lk: [0.4, 0.2, 1], rk: [-0.4, 0.2, 1], tl: [0, 0, 0] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, -0.12, 0.14], hr: [14, -10, 0], lh: [0.12, 1.32, 0.58], rh: [-0.12, 1.28, 0.56], le: [1, -0.4, 0], re: [-1, -0.4, 0] }], [0.45, { hp: [0, -0.3, 0.1], hr: [14, 0, 44], hd: [0, 0, 20], lh: [0.2, 1.4, 0.3], rh: [-0.5, 0.24, 0.2] }], [1, { ...hands, hp: [0, -0.1, 0.18], hr: [0, 0, 124], lf: [0.32, 0.22, 0.1], rf: [-0.28, 0.34, 0.2], lfr: [30, 0, 0], rfr: [30, 0, 0] }, 'lin'],
      [2, { hp: [0, 0.08, 0.26], hr: [0, 0, 180], lf: [0.13, 0.4, 0.52], rf: [-0.13, 0.42, 0.52], lfr: [-10, 0, -20], rfr: [-10, 0, 20], jaw: 10 }], [3, { hp: [0, 0.04, 0.2], hr: [-10, 0, 184], lf: [0.08, 0.46, 0.5], rf: [-0.08, 0.48, 0.5], jaw: 24 }, 'in'], [4, { hp: [0, -0.04, 0.12], hr: [14, 0, 196], sr: [16, 0, 0], cr: [6, 0, 0], lf: [0.1, 0.7, 0.42], rf: [-0.1, 0.72, 0.42] }],
      [5, { hp: [0, -0.16, 0.06], hr: [10, 0, 290], sr: [6, 0, 0], lf: [0.3, 0.3, 0.3], rf: [-0.26, 0.3, 0.1], rh: [-0.3, 1.3, 0.2], lfr: [20, 0, 0], rfr: [20, 0, 0], jaw: 30 }, 'in'], [5.5, { ...S, hp: [0, -0.42, 0.02], hr: [28, -20, 360], hd: [-6, -10, 0], lh: [0.4, 0.8, 0.12], rh: [-0.42, 0.78, -0.1], jaw: 8 }, 'out'], [6, { ...S, hp: [0, -0.26, 0], hr: [18, -40, 360] }], [7, { ...S, hr: add(S.hr, [0, 0, 360]) }]] };
  },
  /** 1 cakar mencengkeram dada, 2 menginjak lawan ke tanah, 3 menekan, 4 mengangkatnya dengan satu kaki, 5 kaki lain menendang, 6 lawan jatuh. */
  kasu() {
    const S = KASU, bal: P = { lh: [0.52, 1.5, 0.0], rh: [-0.52, 1.46, -0.12], le: [0.6, 0, -1], re: [-0.6, 0, -1] };
    return { name: 'throw', base: S, keys: [[0, { hp: [0, 0, 0.1], hr: [-12, -30, 2], hd: [2, -6, 0], lf: [0.04, 1.18, 0.5], lk: [0.3, 0.9, 0.7], lfr: [0, -10, 0], rf: [-0.08, 0.1, -0.06], rfr: [10, -84, 0], ...bal }], [1, { hp: [0, 0.02, 0.06], hr: [-20, -24, 2], lf: [0.02, 1.34, 0.72], lfr: [-20, 0, 0], jaw: 20 }],
      [2, { hp: [0, -0.18, 0.3], hr: [26, -10, 0], sr: [8, 0, 0], cr: [6, 0, 0], hd: [20, -4, 0], lf: [0.02, 0.32, 1.02], lk: [0.3, 0.4, 1], lfr: [16, 0, 0], rf: [-0.12, 0.14, -0.2], rk: [-0.4, 0, 1], rfr: [40, -40, 0], ...bal, tl: [-40, 0, 0], jaw: 40 }, 'in'], [2.5, { hp: [0, -0.22, 0.32], hr: [34, -10, 0], hd: [34, 8, 0] }], [3, { hp: [0, -0.18, 0.28], hr: [28, -10, 0], hd: [26, -6, 0], jaw: 16 }],
      [4, { hp: [0, 0.02, 0.04], hr: [-22, -20, 2], sr: [2, 0, 0], cr: [2, 0, 0], hd: [2, -6, 0], lf: [0.02, 1.3, 0.86], lk: [0.3, 0.9, 0.5], lfr: [-24, 0, 0], rf: [-0.08, 0.1, -0.04], rfr: [10, -70, 0], tl: S.tl, jaw: 6 }, 'out'], [4.35, { hp: [0, 0.0, 0.04], hr: [-6, 6, -6], lf: [0.08, 0.5, 0.4], lfr: [0, 20, 0], rf: [-0.2, 0.8, 0.12], rk: [-0.5, 0.8, 0.6], rfr: [20, 10, 0] }, 'lin'],
      [5, { hp: [0, 0.03, 0.12], hr: [-32, 16, -6], hd: [6, 0, 0], lf: [0.08, 0.1, 0.06], lk: [0.3, 0, 1], lfr: [10, 40, 0], rf: [0.0, 1.26, 1.04], rk: [-0.3, 0.9, 0.3], rfr: [-50, 10, 0], jaw: 44, tl: [-40, 0, 0] }, 'in'], [5.35, { rf: [0.0, 1.3, 1.06] }], [5.75, { hp: [0, -0.04, 0.04], hr: [0, -10, 0], rf: [-0.12, 0.46, 0.26], rfr: [10, 0, 0], lfr: [0, 0, 0], jaw: 10 }], [6, { ...S, hp: [0, -0.1, 0] }], [7, { ...S }]] };
  },
};
/** Ekor dan sayap yang tidak boleh menembus badan atau lantai saat tubuhnya diangkat. */
const LIMP: Record<string, [P, P]> = { krok: [{ tl: [70, 10, 2] }, { tl: [84, 0, 4] }], komo: [{ tl: [70, 10, 2] }, { tl: [84, 0, 4] }], sisik: [{ tl: [70, 10, 2] }, { tl: [90, 0, 6] }], aeris: [{ wg: [-20, 20, 14] }, { wg: [40, -10, 50] }], king: [{ ...SPLAY, sr: [-4, 0, 0], cr: [-4, 0, 0], hd: [18, 8, 0] }, SPLAY] };
const STANCE: Record<string, Pose> = { ragnar: RAGNAR, fenrir: FENRIR, brutus: BRUTUS, kitsune: KITSUNE, nox: NOX, aeris: AERIS, krok: KROK, pandu: PANDU, komo: KOMO, badra: BADRA, mao: MAO, king: KING, sisik: SISIK, cili: CILI, kasu: KASU };

/** Petarung yang klip udara lamanya sudah berupa tendangan; pukulan udaranya ditulis di atas. */
const KICKS_IN_AIR = new Set(['ragnar', 'fenrir', 'kitsune', 'aeris', 'pandu']);
const WHOLE: Record<string, () => Clip[]> = { ragnar: ragnarClips, fenrir: fenrirClips, brutus: brutusClips, kitsune: kitsuneClips, nox: noxClips, aeris: aerisClips, krok: krokClips, pandu: panduClips, komo: komoClips, badra: badraClips, mao: maoClips, king: kingClips, sisik: sisikClips, cili: ciliClips, kasu: kasuClips };
export const CLIPS: Record<string, () => Clip[]> = Object.fromEntries(Object.entries(WHOLE).map(([id, clips]) => [id, () => [
  ...clips().map((c) => (c.name === 'air' && KICKS_IN_AIR.has(id) ? { ...c, name: 'airKick' } : c.name === 'grab' ? missed(c) : c)), ...DIRECTED[id](), HURLS[id](), heldClip(STANCE[id], ...(LIMP[id] ?? [])),
]]));
