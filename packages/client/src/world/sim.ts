/**
 * Aturan dunia jelajah Petualangan: berjalan bebas, bayangan penjaga, pecahan lonceng, buah, dan bahaya tanah.
 * Jurusnya memakai data combat yang sama dengan duel (paket shared), tetapi arahnya bebas dan lawannya bisa beberapa.
 * Tanpa DOM dan tanpa Babylon; berjalan pada 60 tick per detik.
 */
import { ARMOR_KEEP, CHARACTERS, CROUCH_TOP, DT, GRAVITY, IN, INPUT_BUFFER, MAX_HP, MAX_METER, PARRY_LEAD, PARRY_STUN, VENOM_EVERY, answers, braced, comboScale, createMatch, crouching, defOf, holdAt, isFree, liftAt, moveOf, parries, poison, type Box, type Fighter, type MoveId, type Status } from '@wild-clash/shared';
import { EDGE, gapOf, region, type Region, type Spot } from './maps.ts';

export interface Body extends Fighter {
  id: number; z: number; vz: number;
  /** Arah hadap: (sin yaw, cos yaw) pada (x, z). `y` di sini adalah tinggi di atas tanah, bukan tinggi mutlak. */
  yaw: number;
  maxHp: number; elite: boolean;
  /** 0–2 = penjaga pecahan ke-n, 3 ke atas = pengelana. */
  camp: number; home: Spot;
  mood: 'tenang' | 'kejar' | 'siap' | 'mundur'; wait: number; plan: MoveId[];
  /** Dorongan mendekat selama awalan jurus, dan siapa saja yang sudah kena oleh tiap jendela serang. */
  lunge: number; struck: Set<number>;
  /** Siapa yang sedang dibanting; -1 = tidak ada. */
  grip: number;
  /** Tick sejak kalah; hilang setelah GONE. */
  gone: number;
}
export interface Shard extends Spot { state: 'dijaga' | 'bebas' | 'diambil' }
export interface World {
  chapter: number; region: Region; tick: number; hitstop: number;
  hero: Body; foes: Body[]; shards: Shard[]; fruits: (Spot & { taken: boolean })[];
  /** Bayangan yang sedang mendapat giliran menyerang. Hanya satu pada satu waktu. */
  turn: number | null;
  force: number; nerve: number; seed: number;
  /** Petarung setempat yang berdiri menunggu duel; badannya padat. */
  still: Spot[];
  /** Tick terakhir pemain diserang atau menyerang, untuk musik dan tombol bicara. */
  heat: number;
}
export interface WorldInput { x: number; z: number; bits: number }
export type WorldEvent =
  | { type: 'swing'; who: number; move: MoveId }
  | { type: 'answer'; who: number }
  | { type: 'hit' | 'block' | 'armor' | 'parry'; who: number; to: number; move: MoveId; strong: boolean; x: number; y: number; z: number; yaw: number; damage: number }
  | { type: 'jump' | 'land' | 'down' | 'alert' | 'tell' | 'gone' | 'burn' | 'step' | 'seize'; who: number }
  | { type: 'freed' | 'shard' | 'fruit'; at: number }
  | { type: 'fallen' };

export const HERO = 0;
export const GONE = 80;
const BODY = 0.36, SIGHT = 9.5, LEASH = 21, REACH_PICK = 1.5;
/** Hanya bayangan sedekat ini yang bergerak dan digambar. */
export const AWAKE = 30;

const spin = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const toward = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);
const rnd = (w: World) => ((w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const alive = (b: Body) => b.hp > 0;

function set(b: Body, status: Status) {
  b.status = status; b.t = 0;
  if (status !== 'attack') { b.move = null; b.contact = false; b.lunge = 0; }
  if (status !== 'crouch' && status !== 'block' && status !== 'blockstun') b.low = false;
}
function body(id: number, char: string, at: Spot, hp: number, camp: number, elite = false): Body {
  return { ...createMatch(char, char).f[0], facing: 1, id, x: at.x, z: at.z, vz: 0, yaw: Math.PI, hp, maxHp: hp, camp, home: at, elite, mood: 'tenang', wait: 0, plan: [], lunge: 0, struck: new Set(), grip: -1, gone: 0 };
}

export interface Setup { hero: string; chapter: number; /** Bit pecahan yang sudah diambil. */ taken: number; kinds: string[]; force: number; nerve: number; at?: Spot }
export function createWorld(o: Setup): World {
  const r = region(o.chapter), start = o.at ?? r.start, foes: Body[] = [];
  let id = 1;
  const guard = (camp: number, c: Spot, n: number, wide: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + camp, elite = camp < 3 && i === 0 && camp + o.chapter >= 2;
      const b = body(id, o.kinds[(id + camp) % o.kinds.length], { x: c.x + Math.sin(a) * wide, z: c.z + Math.cos(a) * wide }, elite ? 380 : 190 + o.chapter * 25, camp, elite);
      b.yaw = a; b.wait = i * 60; foes.push(b); id++;
    }
  };
  r.shards.forEach((s, i) => { if (!(o.taken & (1 << i))) guard(i, s, Math.min(4, 2 + (i > 0 ? 1 : 0) + (o.chapter > 1 && i === 2 ? 1 : 0)), 2.3); });
  r.roam.forEach((s, i) => guard(3 + i, s, 2, 1.1));
  const hero = body(HERO, o.hero, start, MAX_HP, -1);
  hero.yaw = toward(start, start === r.start ? r.hub : r.start);
  return {
    chapter: o.chapter, region: r, tick: 0, hitstop: 0, hero, foes, turn: null, force: o.force, nerve: o.nerve, seed: 4711 + o.chapter * 97, heat: -999, still: [],
    shards: r.shards.map((s, i) => ({ ...s, state: o.taken & (1 << i) ? 'diambil' : 'dijaga' })), fruits: r.fruits.map((s) => ({ ...s, taken: false })),
  };
}
export const takenMask = (w: World) => w.shards.reduce((m, s, i) => m | (s.state === 'diambil' ? 1 << i : 0), 0);
export const fighting = (w: World) => w.tick - w.heat < 200 || w.foes.some((b) => alive(b) && b.mood !== 'tenang');

/** Setelah tumbang: kembali ke api unggun dengan nyawa penuh. Pecahan yang sudah diambil tetap ada. */
export function revive(w: World) {
  const old = w.hero;
  w.hero = body(HERO, old.char, w.region.start, MAX_HP, -1);
  w.hero.meter = old.meter; w.hero.yaw = toward(w.region.start, w.region.hub);
  w.turn = null; w.heat = -999; w.hitstop = 0;
  for (const b of w.foes) if (alive(b)) { Object.assign(b, { x: b.home.x, z: b.home.z, y: 0, vx: 0, vy: 0, vz: 0, hp: b.maxHp, mood: 'tenang', plan: [], combo: 0, venom: 0 }); set(b, 'idle'); }
}

/* ---------- jurus ---------- */
function start(w: World, b: Body, id: MoveId, foes: Body[], want: number | null, ev: WorldEvent[]) {
  const m = defOf(b).moves[id], hero = b.id === HERO;
  if (hero) b.meter -= m.meterCost;
  // Serangan mengarah sendiri ke lawan terdekat; arah stik menentukan yang mana.
  let best: Body | null = null, score = 1e9;
  const face = want ?? b.yaw, range = hero ? 4.4 : 3.2;
  for (const o of foes) {
    const d = gapOf(b, o), turn = Math.abs(spin(toward(b, o) - face));
    if (!alive(o) || d > range || (want !== null && turn > 1.7)) continue;
    const k = d + turn * (want === null ? 0.7 : 1.5);
    if (k < score) { score = k; best = o; }
  }
  if (best && gapOf(b, best) > 0.25) b.yaw = toward(b, best); else if (want !== null) b.yaw = want;
  const h = m.hits[0].box, near = h.x + h.hx * 0.4;
  set(b, 'attack');
  b.move = id; b.contact = false; b.armor = 0; b.struck.clear(); b.buf = null; b.bufT = 0;
  // Langkah tambahan supaya pukulan sampai, dihitung setelah dorongan bawaan jurusnya dan laju lawan yang sedang terdorong.
  const own = (m.drive ?? []).reduce((a, [p, q, v]) => a + Math.max(0, Math.min(q, m.startup) - p + 1) * v * DT, 0), flee = best ? Math.max(0, best.vx * Math.sin(b.yaw) + best.vz * Math.cos(b.yaw)) * 0.1 : 0;
  b.lunge = best ? Math.max(0, Math.min(hero ? 7 : 3.4, (gapOf(b, best) + flee - near - own) / (m.startup * DT))) : 0;
  if (id === 'air' || id === 'airKick') b.airActed = true;
  if (id === 'rise') { b.vy = -b.y / (m.hop![0][0] * DT); b.airActed = false; }
  if (hero) w.heat = w.tick;
  ev.push({ type: 'swing', who: b.id, move: id });
}
const inWindow = (r: [number, number] | undefined, t: number) => !!r && t >= r[0] && t <= r[1];
/** Rentang tinggi badan yang bisa kena, atau null bila kebal. */
function exposed(o: Body): [number, number] | null {
  const m = moveOf(o);
  if (o.invuln > 0 || !alive(o) || ['knockdown', 'getup', 'grabbed'].includes(o.status) || inWindow(m?.invuln, o.t)) return null;
  if (o.status === 'launched') return [o.y + 0.1, o.y + 1.3];
  return o.y > 0 ? [o.y + 0.3, o.y + 1.8] : [0, crouching(o) ? CROUCH_TOP : 1.8];
}
function meets(a: Body, box: Box, o: Body): boolean {
  const span = exposed(o);
  if (!span) return false;
  const dx = o.x - a.x, dz = o.z - a.z, f = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw), side = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)), wide = a.id === HERO ? 0.25 : 0;
  return Math.abs(f - box.x) < box.hx + BODY + wide && side < 0.5 + BODY * 0.7 + wide && a.y + box.y - box.hy < span[1] && a.y + box.y + box.hy > span[0];
}
function resolve(w: World, a: Body, foes: Body[], ev: WorldEvent[]) {
  const m = moveOf(a);
  if (!m || m.hold || a.status !== 'attack') return;
  m.hits.forEach((hit, k) => {
    if (a.status !== 'attack' || a.t < hit.from || a.t > hit.to) return;
    for (const o of foes) {
      const key = k * 1000 + o.id;
      if (a.struck.has(key) || !meets(a, hit.box, o) || (m.id === 'grab' && (o.y > 0 || (a.struck.size && !a.struck.has(key))))) continue;
      a.struck.add(key); a.contact = true;
      const hero = a.id === HERO, px = a.x + Math.sin(a.yaw) * Math.min(hit.box.x + hit.box.hx * 0.4, gapOf(a, o)), pz = a.z + Math.cos(a.yaw) * Math.min(hit.box.x + hit.box.hx * 0.4, gapOf(a, o));
      const push = (v: number) => { o.vx = Math.sin(a.yaw) * v; o.vz = Math.cos(a.yaw) * v; };
      w.hitstop = Math.max(w.hitstop, Math.min(6, hit.hitstop)); w.heat = w.tick;
      const guard = (o.status === 'block' || o.status === 'blockstun') && Math.abs(spin(toward(o, a) - o.yaw)) < 1.9 && !m.unblockable;
      if (!guard) o.yaw = toward(o, a);
      if (guard) {
        set(o, 'blockstun'); o.stun = hit.blockstun; push(hit.push * 0.9);
        if (!hero) o.meter = Math.min(MAX_METER, o.meter + 4);
        ev.push({ type: 'block', who: a.id, to: o.id, move: m.id, strong: false, x: px, y: a.y + hit.box.y, z: pz, yaw: a.yaw, damage: 0 });
        continue;
      }
      if (m.id === 'grab') {
        if (hero) { rouse(w, o, ev); if (w.turn === o.id) w.turn = null; o.plan = []; }
        set(o, 'grabbed'); o.vx = o.vy = o.vz = 0; o.combo++;
        set(a, 'attack'); a.move = 'throw'; a.grip = o.id; a.struck.clear(); a.lunge = 0; a.vx = a.vz = 0;
        ev.push({ type: 'seize', who: a.id });
        return;
      }
      if (parries(o, m)) {
        o.t = moveOf(o)!.startup - PARRY_LEAD; o.struck.clear();
        if (w.turn === a.id) w.turn = null;
        a.plan = []; set(a, a.y > 0 ? 'launched' : 'hitstun'); a.stun = PARRY_STUN; a.vx = a.vz = 0; if (a.y > 0) a.vy = 2.4;
        ev.push({ type: 'parry', who: a.id, to: o.id, move: m.id, strong: false, x: px, y: a.y + hit.box.y, z: pz, yaw: a.yaw, damage: 0 });
        return;
      }
      const full = Math.max(1, Math.round(hit.damage * comboScale(o.combo) * (hero ? 1 : w.force * (a.elite ? 1.25 : 1)))), damage = Math.min(o.hp, full);
      if (braced(o, m, full)) {
        const kept = Math.round(full * ARMOR_KEEP);
        o.armor++; o.hp -= kept; if (hero) rouse(w, o, ev);
        ev.push({ type: 'armor', who: a.id, to: o.id, move: m.id, strong: false, x: px, y: a.y + hit.box.y, z: pz, yaw: a.yaw, damage: kept });
        continue;
      }
      poison(o, hit, comboScale(o.combo)); o.combo++; o.hp -= damage;
      if (hero && !m.meterCost) a.meter = Math.min(MAX_METER, a.meter + Math.round(damage * 0.16));
      if (!hero) o.meter = Math.min(MAX_METER, o.meter + Math.round(damage * 0.12));
      if (hero) { rouse(w, o, ev); if (w.turn === o.id) w.turn = null; o.plan = []; }
      const wt = defOf(o).weight * (o.elite ? 1.2 : 1);
      if (hit.launch || o.y > 0 || o.hp <= 0) { set(o, 'launched'); o.vy = (hit.launch ?? 4.2) / wt; push(hit.push / wt); }
      else { set(o, 'hitstun'); o.stun = Math.max(8, hit.hitstun - Math.max(0, o.combo - 4) * 3); push(hit.push / wt); }
      ev.push({ type: 'hit', who: a.id, to: o.id, move: m.id, strong: !!hit.strong, x: px, y: a.y + hit.box.y, z: pz, yaw: a.yaw, damage });
    }
  });
}
/** Lawan yang dicengkeram mengikuti jalur bantingan yang sama dengan di duel, searah hadap pelemparnya. */
function carry(w: World, all: Body[], ev: WorldEvent[]) {
  for (const o of all) {
    if (o.status !== 'grabbed') continue;
    const a = all.find((b) => b.grip === o.id && b.status === 'attack' && moveOf(b)?.hold);
    if (!a) { set(o, 'launched'); o.vy = 3; o.vx = -Math.sin(o.yaw) * 2; o.vz = -Math.cos(o.yaw) * 2; continue; }
    const m = moveOf(a)!, h = m.hold!, p = holdAt(h, a.t), hero = a.id === HERO;
    if (a.t === h.swap) { a.yaw = spin(a.yaw + Math.PI); a.x = o.x - Math.sin(a.yaw) * p.x; a.z = o.z - Math.cos(a.yaw) * p.x; }
    const pull = a.t < 6 ? 0.35 : 1, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    o.x += (a.x + fx * p.x - o.x) * pull; o.z += (a.z + fz * p.x - o.z) * pull; o.y = Math.max(0, p.y);
    for (const [n, hit] of m.hits.entries()) {
      if (a.t !== hit.from) continue;
      const damage = Math.min(n === m.hits.length - 1 ? o.hp : o.hp - 1, Math.round(hit.damage * (hero ? 1 : w.force * (a.elite ? 1.25 : 1))));
      o.hp -= damage; poison(o, hit); w.hitstop = Math.max(w.hitstop, Math.min(6, hit.hitstop)); w.heat = w.tick;
      if (hero) a.meter = Math.min(MAX_METER, a.meter + Math.round(damage * 0.16)); else o.meter = Math.min(MAX_METER, o.meter + Math.round(damage * 0.12));
      ev.push({ type: 'hit', who: a.id, to: o.id, move: m.id, strong: !!hit.strong, x: o.x - fx * 0.12, y: Math.max(0.3, p.y + 1), z: o.z - fz * 0.12, yaw: a.yaw, damage });
    }
    if (a.t < h.land) continue;
    set(o, 'knockdown'); o.y = 0; o.vx = fx * h.slide; o.vz = fz * h.slide; a.grip = -1;
    ev.push({ type: 'down', who: o.id });
    if (o.id === HERO && o.hp <= 0) ev.push({ type: 'fallen' });
  }
}

/* ---------- pemain ---------- */
const CHAIN: Partial<Record<MoveId, MoveId>> = { light: 'light2', low: 'light2', light2: 'rise' };
function steer(w: World, inp: WorldInput, ev: WorldEvent[]) {
  const b = w.hero, held = inp.bits, hit = held & ~b.prev, push = Math.min(1, Math.hypot(inp.x, inp.z)), way = push > 0.25 ? Math.atan2(inp.x, inp.z) : null, foes = w.foes.filter((o) => gapOf(o, b) < 7);
  const guard = (held & IN.BLOCK) !== 0;
  const act: MoveId | null = hit & IN.ULT ? 'ultimate' : hit & IN.SPECIAL ? 'special' : hit & IN.GRAB ? 'grab' : hit & IN.HEAVY ? (guard ? 'sweep' : 'heavy') : hit & IN.LIGHT ? (guard ? 'low' : 'light') : null;
  if (act) { b.buf = act; b.bufT = INPUT_BUFFER; } else if (b.bufT > 0 && --b.bufT === 0) b.buf = null;
  const can = (id: MoveId) => b.meter >= defOf(b).moves[id].meterCost;
  const air = (id: MoveId | null): MoveId | null => (id === 'light' || id === 'low' ? 'air' : id === 'heavy' || id === 'sweep' ? 'airKick' : null);

  if (isFree(b)) {
    if (b.buf && can(b.buf)) { start(w, b, b.buf, foes, way, ev); return; }
    if (hit & IN.JUMP) { set(b, 'jump'); b.vy = defOf(b).jump; b.airActed = false; ev.push({ type: 'jump', who: HERO }); return; }
    if (guard) {
      if (b.status !== 'block') set(b, 'block');
      const o = foes.filter(alive).sort((p, q) => gapOf(p, b) - gapOf(q, b))[0];
      if (o) b.yaw = toward(b, o); else if (way !== null) b.yaw = way;
      b.vx *= 0.7; b.vz *= 0.7;
      return;
    }
    const d = defOf(b), pool = w.region.pools.find((p) => gapOf(p, b) < p.r), slip = pool?.kind === 'es' ? 0.035 : 0.24;
    const speed = push < 0.12 ? 0 : push > 0.72 ? d.run * 0.95 : d.walk * (0.6 + push * 0.6), v = speed * (pool?.kind === 'air' ? 0.6 : 1), dir = way ?? b.yaw;
    b.vx += (Math.sin(dir) * v - b.vx) * slip; b.vz += (Math.cos(dir) * v - b.vz) * slip;
    if (way !== null && speed) b.yaw += spin(way - b.yaw) * 0.22;
    const st: Status = !speed ? 'idle' : push > 0.72 ? 'run' : 'walkF';
    if (b.status !== st) set(b, st);
  } else if (answers(b, b.buf)) { ev.push({ type: 'answer', who: b.id }); start(w, b, b.buf, foes, way, ev); }
  else if (b.status === 'jump') {
    const id = air(b.buf);
    if (id && !b.airActed) { start(w, b, id, foes, way, ev); return; }
    if (way !== null) { const v = defOf(b).run * 0.9 * push; b.vx += (Math.sin(way) * v - b.vx) * 0.06; b.vz += (Math.cos(way) * v - b.vz) * 0.06; b.yaw += spin(way - b.yaw) * 0.12; }
  } else if (b.status === 'attack' && b.buf) {
    const m = moveOf(b)!, next = m.aerial ? air(b.buf) ?? b.buf : b.buf === 'light' ? CHAIN[b.move!] ?? 'light' : b.buf;
    // Rangkaian pukulan boleh diteruskan walau meleset; sambungan lain hanya setelah mengenai.
    const loose = !m.aerial && b.buf === 'light' && b.t > m.hits.at(-1)!.to + 2;
    if (m.cancels.includes(next) && can(next) && (b.contact || loose)) start(w, b, next, foes, way, ev);
  }
}

/* ---------- bayangan ---------- */
/** Satu bayangan yang sadar membangunkan seluruh kelompoknya. */
function rouse(w: World, b: Body, ev: WorldEvent[]) {
  if (b.mood !== 'tenang') return;
  ev.push({ type: 'alert', who: b.id });
  for (const o of w.foes) if (o.camp === b.camp && o.mood === 'tenang' && alive(o)) { o.mood = 'kejar'; o.wait = 30 + Math.floor(rnd(w) * 60); }
}
const PLANS: MoveId[][] = [['light'], ['light', 'light2'], ['heavy'], ['low', 'light2'], ['sweep'], ['heavy']];
const FIERCE: MoveId[][] = [['light', 'light2', 'heavy'], ['sweep'], ['heavy'], ['special'], ['low', 'light2', 'rise']];
function walk(b: Body, way: number, v: number, face = way) {
  b.vx += (Math.sin(way) * v - b.vx) * 0.16; b.vz += (Math.cos(way) * v - b.vz) * 0.16;
  b.yaw += spin(face - b.yaw) * 0.18;
  const st: Status = v < 0.15 ? 'idle' : v > defOf(b).walk * 1.25 ? 'run' : Math.abs(spin(way - face)) > 1.6 ? 'walkB' : 'walkF';
  if (b.status !== st) set(b, st);
}
function think(w: World, b: Body, ev: WorldEvent[]) {
  const h = w.hero, d = gapOf(b, h), way = toward(b, h), def = defOf(b);
  if (b.status === 'attack' && b.contact && b.plan.length && b.t > moveOf(b)!.hits.at(-1)!.to) { start(w, b, b.plan.shift()!, [h], null, ev); return; }
  if (!isFree(b)) return;
  if (b.wait > 0) b.wait--;
  if (!alive(h)) { b.mood = 'tenang'; b.plan = []; }
  switch (b.mood) {
    case 'tenang': {
      if (alive(h) && d < SIGHT && Math.abs(h.y) < 3) { rouse(w, b, ev); return; }
      const back = gapOf(b, b.home);
      if (back > 3.2) { walk(b, toward(b, b.home), def.walk); return; }
      if (b.wait <= 0) { b.wait = 90 + Math.floor(rnd(w) * 160); b.tapT = rnd(w) < 0.55 ? 40 : 0; b.stun = rnd(w) * 6.28; } // mondar-mandir di dekat rumahnya
      if (b.tapT > 0) { b.tapT--; walk(b, back > 2 ? toward(b, b.home) : b.stun, def.walk * 0.7); } else walk(b, b.yaw, 0);
      return;
    }
    case 'kejar': {
      if (gapOf(b, b.home) > LEASH) { b.mood = 'tenang'; if (w.turn === b.id) w.turn = null; return; }
      // Bertahan bila pemain sedang menyerang di dekatnya.
      if (h.status === 'attack' && h.t === 3 && d < 2.6 && rnd(w) < w.nerve * 0.55) { set(b, 'block'); b.yaw = way; b.wait = Math.max(b.wait, 26); b.mood = 'mundur'; b.vx = b.vz = 0; return; }
      if (w.turn === null && b.wait <= 0 && !['knockdown', 'getup', 'launched', 'grabbed'].includes(h.status)) w.turn = b.id;
      if (w.turn === b.id) {
        if (d < 1.55) { b.mood = 'siap'; b.wait = Math.round(26 - w.nerve * 12); set(b, 'crouch'); b.vx = b.vz = 0; b.yaw = way; ev.push({ type: 'tell', who: b.id }); return; }
        walk(b, way, d > 3.2 ? def.run * 0.8 : def.walk * 1.15);
        return;
      }
      // Yang belum mendapat giliran mengitari pemain dari jarak aman.
      const ring = 3 + (b.id % 3) * 0.45, side = b.id % 2 ? 1 : -1;
      if (d > ring + 0.8) walk(b, way + side * 0.3, d > ring + 3 ? def.run * 0.8 : def.walk, way);
      else if (d < ring - 0.7) walk(b, way + Math.PI, def.back * 0.9, way);
      else walk(b, way + (side * Math.PI) / 2, def.walk * 0.45, way);
      return;
    }
    case 'siap': {
      b.yaw += spin(way - b.yaw) * 0.1; b.vx = b.vz = 0;
      if (b.wait > 0) return;
      const list = b.elite ? FIERCE : PLANS;
      b.plan = [...list[Math.floor(rnd(w) * list.length)]];
      start(w, b, b.plan.shift()!, [h], null, ev);
      b.mood = 'mundur'; b.wait = 0;
      return;
    }
    case 'mundur': {
      if (b.status === 'block') { if (b.wait <= 0) { set(b, 'idle'); b.mood = 'kejar'; b.wait = 20; } return; }
      if (w.turn === b.id) { w.turn = null; b.tapT = 34; }
      if (b.tapT > 0) { b.tapT--; walk(b, way + Math.PI, def.back, way); return; }
      b.mood = 'kejar'; b.wait = Math.round((70 + rnd(w) * 90) * (1.35 - w.nerve));
    }
  }
}

/* ---------- gerak ---------- */
function advance(w: World, b: Body, ev: WorldEvent[]) {
  b.t++;
  if (b.invuln > 0) b.invuln--;
  const slow = (k: number) => { b.vx *= k; b.vz *= k; };
  switch (b.status) {
    case 'attack': {
      const m = moveOf(b)!, drive = m.drive?.find(([p, q]) => b.t >= p && b.t <= q), v = (drive ? drive[2] : 0) + (b.t < m.startup ? b.lunge : 0);
      if (v || !m.aerial) { b.vx = Math.sin(b.yaw) * v; b.vz = Math.cos(b.yaw) * v; }
      const hop = m.hop?.find(([at]) => at === b.t);
      if (hop) b.vy = hop[1];
      if (m.hold) b.y = liftAt(m.hold, b.t);
      if (b.t >= m.total) set(b, m.aerial && b.y > 0 ? 'jump' : 'idle');
      break;
    }
    case 'blockstun': case 'hitstun': slow(0.86); if (b.t >= b.stun) { set(b, b.id === HERO && b.prev & IN.BLOCK ? 'block' : 'idle'); b.combo = 0; } break;
    case 'knockdown': slow(0.8); if (b.t >= 34 && b.hp > 0) { set(b, 'getup'); b.combo = 0; } break;
    case 'getup': slow(0.5); if (b.t >= 24) { set(b, 'idle'); b.invuln = b.id === HERO ? 45 : 8; } break;
    case 'grabbed': b.vx = b.vy = b.vz = 0; break; // letaknya diatur carry()
  }
  b.x += b.vx * DT; b.z += b.vz * DT;
  if (b.status !== 'grabbed' && !moveOf(b)?.hold && (b.y > 0 || b.vy !== 0)) {
    b.vy -= GRAVITY * DT; b.y += b.vy * DT;
    if (b.y <= 0) {
      b.y = 0; b.vy = 0;
      if (b.status === 'launched') { set(b, 'knockdown'); ev.push({ type: 'down', who: b.id }); if (b.id === HERO && b.hp <= 0) ev.push({ type: 'fallen' }); }
      else if (b.status === 'jump' || (moveOf(b)?.aerial && b.t >= (moveOf(b)!.hop?.[0][0] ?? 0))) { set(b, 'idle'); ev.push({ type: 'land', who: b.id }); }
    }
  }
  if (b.hp <= 0) { if (b.status === 'knockdown') b.gone++; if (b.gone === 26 && b.id !== HERO) ev.push({ type: 'gone', who: b.id }); }
}
const ghost = (b: Body) => !alive(b) || !!moveOf(b)?.passThrough || ['launched', 'knockdown', 'grabbed'].includes(b.status);
function collide(w: World, all: Body[]) {
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], d = gapOf(a, b), need = BODY * 2 - d;
    if (need <= 0 || ghost(a) || ghost(b) || Math.abs(a.y - b.y) > 1.1) continue;
    const ux = d > 1e-4 ? (b.x - a.x) / d : 1, uz = d > 1e-4 ? (b.z - a.z) / d : 0;
    a.x -= (ux * need) / 2; a.z -= (uz * need) / 2; b.x += (ux * need) / 2; b.z += (uz * need) / 2;
  }
  for (const b of all) {
    for (const s of [...w.region.solids, ...w.still.map((p) => ({ ...p, r: BODY }))]) {
      const dx = b.x - s.x, dz = b.z - s.z, need = s.r + 0.32;
      if (Math.abs(dx) > need || Math.abs(dz) > need) continue;
      const d = Math.hypot(dx, dz) || 1e-3;
      if (d < need) { b.x = s.x + (dx / d) * need; b.z = s.z + (dz / d) * need; }
    }
    const d = Math.hypot(b.x, b.z);
    if (d > EDGE) { b.x *= EDGE / d; b.z *= EDGE / d; }
  }
}

export function step(w: World, inp: WorldInput): WorldEvent[] {
  const ev: WorldEvent[] = [], h = w.hero;
  w.tick++;
  if (w.hitstop > 0) {
    w.hitstop--;
    const press = inp.bits & ~h.prev; // tombol yang ditekan saat jeda pukulan tidak hilang
    if (press & (IN.LIGHT | IN.HEAVY | IN.SPECIAL | IN.ULT)) { h.buf = press & IN.ULT ? 'ultimate' : press & IN.SPECIAL ? 'special' : press & IN.HEAVY ? 'heavy' : 'light'; h.bufT = INPUT_BUFFER; }
    h.prev = inp.bits;
    return ev;
  }
  const near = w.foes.filter((b) => b.gone < GONE && gapOf(b, h) < AWAKE);
  if (w.turn !== null && !near.some((b) => b.id === w.turn && alive(b) && b.mood !== 'tenang')) w.turn = null;
  if (alive(h)) steer(w, inp, ev);
  h.prev = inp.bits;
  for (const b of near) if (alive(b)) think(w, b, ev);
  const all = [h, ...near];
  for (const b of all) advance(w, b, ev);
  carry(w, all, ev);
  collide(w, all);
  resolve(w, h, near, ev);
  for (const b of near) if (alive(b)) resolve(w, b, [h], ev);

  // Racun menguras perlahan dan tidak pernah menumbangkan.
  if (w.tick % VENOM_EVERY === 0) for (const b of all) if (b.venom > 0 && alive(b)) { b.venom--; if (b.hp > 1) b.hp--; }

  // Bahaya tanah.
  if (alive(h) && h.y <= 0 && w.tick % 12 === 0 && w.region.pools.some((p) => p.kind === 'lava' && gapOf(p, h) < p.r - 0.2)) {
    h.hp -= 12; ev.push({ type: 'burn', who: HERO });
    if (h.hp <= 0) { h.hp = 0; set(h, 'launched'); h.vy = 4; }
  }
  w.shards.forEach((s, i) => {
    if (s.state === 'dijaga' && !w.foes.some((b) => b.camp === i && alive(b))) { s.state = 'bebas'; ev.push({ type: 'freed', at: i }); }
    else if (s.state === 'bebas' && alive(h) && gapOf(s, h) < REACH_PICK) { s.state = 'diambil'; h.hp = Math.min(MAX_HP, h.hp + 200); ev.push({ type: 'shard', at: i }); }
  });
  w.fruits.forEach((s, i) => { if (!s.taken && alive(h) && h.hp < MAX_HP && gapOf(s, h) < REACH_PICK) { s.taken = true; h.venom = 0; h.hp = Math.min(MAX_HP, h.hp + 300); ev.push({ type: 'fruit', at: i }); } });
  return ev;
}
export const nameOf = (b: Body) => `Bayangan ${CHARACTERS[b.char].name}`;
