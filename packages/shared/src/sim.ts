/**
 * Simulasi combat fixed-tick. Murni data masuk → data keluar: tanpa waktu nyata, tanpa Math.random,
 * tanpa renderer. Server menjalankannya sebagai sumber kebenaran; client menjalankannya untuk
 * mode Training dan untuk prediksi.
 */
import {
  ARENA_HALF, DOUBLE_TAP, DT, GRAVITY, IN, INPUT_BUFFER, INTRO_TICKS, MAX_HP, MAX_METER, MAX_ROUNDS,
  MAX_SEPARATION, PUSH_HALF, ROUND_END_TICKS, ROUND_SECONDS, ROUNDS_TO_WIN, START_X,
  SUDDEN_DEATH_SECONDS, TICK_RATE,
} from './config.ts';
import { CHARACTERS, holdAt, liftAt, type Box, type CharacterDef, type HitWindow, type Move, type MoveId } from './characters.ts';

export const STATUS = [
  'idle', 'walkF', 'walkB', 'run', 'backdash', 'jump', 'block', 'blockstun', 'attack',
  'hitstun', 'launched', 'grabbed', 'knockdown', 'getup', 'victory', 'defeat', 'crouch',
] as const;
export type Status = (typeof STATUS)[number];
export const MOVE_IDS: MoveId[] = ['light', 'light2', 'heavy', 'air', 'special', 'ultimate', 'grab', 'low', 'sweep', 'rise', 'airKick', 'throw'];
export const PHASES = ['intro', 'fight', 'roundEnd', 'matchEnd'] as const;
export type Phase = (typeof PHASES)[number];

export interface Fighter {
  char: string;
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  hp: number;
  meter: number;
  status: Status;
  t: number; // tick di status ini
  move: MoveId | null;
  hitMask: number; // window yang sudah mengenai
  contact: boolean; // move sekarang sudah mengenai / diblok
  stun: number;
  airActed: boolean;
  low: boolean; // sedang jongkok, juga saat menahan serangan
  combo: number; // pukulan beruntun yang sedang diterima
  comboDmg: number;
  invuln: number;
  venom: number; // sisa HP yang masih akan dikuras racun
  armor: number; // pukulan yang sudah ditahan oleh jurus ini
  buf: MoveId | null;
  bufT: number;
  prev: number;
  tapDir: number; // arah ketukan terakhir relatif dunia
  tapT: number;
  wins: number;
  dealt: number; // total damage selama match
  bestCombo: number;
}

export interface MatchState {
  tick: number;
  phase: Phase;
  phaseT: number;
  round: number;
  clock: number; // sisa tick ronde
  sudden: boolean;
  hitstop: number;
  f: [Fighter, Fighter];
  roundWinner: number; // 0/1, -1 = seri / belum ada
  winner: number; // 0/1, -1 = seri / belum ada
  history: number[]; // pemenang tiap ronde
}

export type SimEvent =
  | { type: 'hit'; by: number; move: MoveId; strong: boolean; x: number; y: number; damage: number; combo: number }
  | { type: 'block'; by: number; move: MoveId; x: number; y: number }
  /** Pukulan `by` masuk, tetapi lawannya menahannya dan terus menyerang. */
  | { type: 'armor'; by: number; move: MoveId; x: number; y: number; damage: number }
  /** Pukulan `by` ditepis: tanpa damage, dan `by` oleng. */
  | { type: 'parry'; by: number; move: MoveId; x: number; y: number }
  | { type: 'swing'; by: number; move: MoveId }
  /** 'seize' = cengkeraman berhasil; bantingannya menyusul. */
  | { type: 'jump' | 'land' | 'down' | 'seize'; by: number }
  /** Blok yang baru dipukul dijawab langsung dengan jurus balasan. */
  | { type: 'answer'; by: number }
  | { type: 'clash'; x: number }
  | { type: 'fight' | 'suddenDeath' }
  | { type: 'ko' | 'timeUp'; winner: number }
  | { type: 'matchEnd'; winner: number };

const GROUND_FREE: ReadonlySet<Status> = new Set(['idle', 'walkF', 'walkB', 'run', 'block', 'crouch']);
export const isFree = (f: Fighter) => GROUND_FREE.has(f.status);
export const defOf = (f: Fighter): CharacterDef => CHARACTERS[f.char];
export const moveOf = (f: Fighter): Move | null => (f.move ? defOf(f).moves[f.move] : null);

function newFighter(char: string, side: 0 | 1): Fighter {
  return {
    char, x: side ? START_X : -START_X, y: 0, vx: 0, vy: 0, facing: side ? -1 : 1,
    hp: MAX_HP, meter: 0, status: 'idle', t: 0, move: null, hitMask: 0, contact: false, stun: 0,
    airActed: false, low: false, combo: 0, comboDmg: 0, invuln: 0, venom: 0, armor: 0, buf: null, bufT: 0, prev: 0, tapDir: 0, tapT: 0,
    wins: 0, dealt: 0, bestCombo: 0,
  };
}

export function createMatch(charA: string, charB: string): MatchState {
  if (!CHARACTERS[charA] || !CHARACTERS[charB]) throw new Error('Karakter tidak dikenal');
  return {
    tick: 0, phase: 'intro', phaseT: 0, round: 1, clock: ROUND_SECONDS * TICK_RATE, sudden: false,
    hitstop: 0, f: [newFighter(charA, 0), newFighter(charB, 1)], roundWinner: -1, winner: -1, history: [],
  };
}

export const cloneMatch = (s: MatchState): MatchState =>
  ({ ...s, history: s.history.slice(), f: [{ ...s.f[0] }, { ...s.f[1] }] });

function setStatus(f: Fighter, status: Status) {
  f.status = status;
  f.t = 0;
  if (status !== 'attack') { f.move = null; f.hitMask = 0; f.contact = false; }
  if (status !== 'crouch' && status !== 'block' && status !== 'blockstun') f.low = false;
}

function startMove(f: Fighter, id: MoveId, i: number, ev: SimEvent[]) {
  f.meter -= defOf(f).moves[id].meterCost;
  f.status = 'attack'; f.t = 0; f.move = id; f.hitMask = 0; f.contact = false; f.armor = 0;
  f.buf = null; f.bufT = 0; f.low = false;
  if (id === 'air' || id === 'airKick') f.airActed = true; else f.vx = 0;
  if (id === 'rise') {
    // Dimulai saat sudah telanjur melompat: tubuh ditarik ke tanah dulu supaya pukulannya tetap naik dari bawah.
    f.vy = -f.y / (defOf(f).moves.rise.hop![0][0] * DT);
    f.airActed = false;
  }
  ev.push({ type: 'swing', by: i, move: id });
}

/** Tombol baru ditekan → aksi, dengan prioritas untuk aksi yang paling mahal. Arah yang ditahan mengubah Light dan Heavy. */
function readAction(pressed: number, held: number): MoveId | null {
  if (pressed & IN.ULT) return 'ultimate';
  if (pressed & IN.SPECIAL) return 'special';
  if (pressed & IN.GRAB) return 'grab';
  if (pressed & IN.HEAVY) return held & IN.DOWN ? 'sweep' : 'heavy';
  if (pressed & IN.LIGHT) return held & IN.DOWN ? 'low' : held & IN.JUMP ? 'rise' : 'light';
  return null;
}

/** Di udara, arah tidak berlaku: Light selalu pukulan udara dan Heavy selalu tendangan udara. */
const airborneMove = (b: MoveId): MoveId | null => (b === 'light' || b === 'low' || b === 'rise' ? 'air' : b === 'heavy' || b === 'sweep' ? 'airKick' : null);
/** Naik yang ditekan lebih dulu daripada Light tetap terbaca sebagai pukulan naik. Di stik HP jarak kedua jari biasanya sekitar 0,1 detik. */
const RISE_GRACE = 10;
const affordable = (f: Fighter, id: MoveId) => f.meter >= defOf(f).moves[id].meterCost;
/** Blok yang baru saja dipukul boleh langsung dijawab dengan jurus ini. */
export const answers = (f: Fighter, id: MoveId | null): id is MoveId => f.status === 'blockstun' && !!id && !!defOf(f).moves[id].riposte && affordable(f, id);

/** Dibaca juga saat hitstop supaya tekanan tombol tidak hilang. */
function bufferInput(f: Fighter, input: number) {
  const pressed = input & ~f.prev;
  const act = readAction(pressed, input);
  if (act) { f.buf = act; f.bufT = INPUT_BUFFER; }
  return pressed;
}

function control(s: MatchState, i: number, input: number, pressed: number, ev: SimEvent[]) {
  const f = s.f[i];
  const o = s.f[1 - i];
  const d = defOf(f);
  const dir = (input & IN.RIGHT ? 1 : 0) - (input & IN.LEFT ? 1 : 0);
  const tapped = (pressed & IN.RIGHT ? 1 : 0) - (pressed & IN.LEFT ? 1 : 0);
  let dash = 0;
  if (tapped) {
    if (f.tapDir === tapped && f.tapT > 0) dash = tapped;
    f.tapDir = tapped;
    f.tapT = DOUBLE_TAP;
  } else if (f.tapT > 0) f.tapT--;

  if (isFree(f)) {
    f.facing = o.x >= f.x ? 1 : -1;
    const jumpKick = f.buf === 'heavy' && (input & IN.JUMP) !== 0; // naik + Heavy: melompat dulu, lalu menendang
    if (f.buf && !jumpKick && affordable(f, f.buf)) return startMove(f, f.buf, i, ev);
    if (input & (IN.BLOCK | IN.DOWN)) {
      const st = input & IN.BLOCK ? 'block' : 'crouch';
      if (f.status !== st) setStatus(f, st);
      f.low = (input & IN.DOWN) !== 0;
      f.vx = 0;
      return;
    }
    if (input & IN.JUMP) {
      setStatus(f, 'jump');
      f.vy = d.jump;
      f.vx = dir * d.walk * 1.25;
      f.airActed = false;
      ev.push({ type: 'jump', by: i });
      return;
    }
    if (dash && dash !== f.facing) {
      setStatus(f, 'backdash');
      f.vx = dash * d.run * 1.1;
      return;
    }
    if (dir === f.facing) {
      const run = dash === f.facing || f.status === 'run';
      const st = run ? 'run' : 'walkF';
      if (f.status !== st) setStatus(f, st);
      f.vx = dir * (run ? d.run : d.walk);
    } else if (dir) {
      if (f.status !== 'walkB') setStatus(f, 'walkB');
      f.vx = dir * d.back;
    } else {
      if (f.status !== 'idle') setStatus(f, 'idle');
      f.vx = 0;
    }
    return;
  }

  if (answers(f, f.buf)) { f.facing = o.x >= f.x ? 1 : -1; ev.push({ type: 'answer', by: i }); return startMove(f, f.buf, i, ev); }

  if (f.status === 'jump' && f.buf && !f.airActed) {
    const act = f.buf === 'rise' && f.t <= RISE_GRACE ? 'rise' : airborneMove(f.buf);
    if (act) return startMove(f, act, i, ev);
  }

  if (f.status === 'attack' && f.contact && f.buf) {
    const m = moveOf(f)!;
    // Menekan Light lagi setelah pukulan pertama mengenai = sambungan kedua.
    const want: MoveId = m.aerial ? airborneMove(f.buf) ?? f.buf : f.buf === 'light' && (f.move === 'light' || f.move === 'low') ? 'light2' : f.buf;
    if (m.cancels.includes(want) && affordable(f, want)) startMove(f, want, i, ev);
  }
}

function advance(s: MatchState, i: number, ev: SimEvent[]) {
  const f = s.f[i];
  f.t++;
  if (f.invuln > 0) f.invuln--;
  const airborne = f.y > 0 || f.vy > 0;

  switch (f.status) {
    case 'attack': {
      const m = moveOf(f)!;
      const drive = m.drive?.find(([a, b]) => f.t >= a && f.t <= b);
      // Setelah mengenai, jurus tembus tetap meluncur; jurus lain berhenti agar tidak menempel. Serangan udara membawa laju lompatannya.
      if (drive) f.vx = f.facing * drive[2]; else if (!m.aerial) f.vx = 0;
      const hop = m.hop?.find(([at]) => at === f.t);
      if (hop) f.vy = hop[1];
      if (m.hold) f.y = liftAt(m.hold, f.t);
      if (f.t >= m.total) setStatus(f, m.aerial ? 'jump' : 'idle');
      break;
    }
    case 'backdash':
      f.vx *= 0.9;
      if (f.t >= 18) setStatus(f, 'idle');
      break;
    case 'blockstun':
    case 'hitstun':
      f.vx *= 0.86;
      // Yang tombol bloknya masih ditahan tetap memblok, tanpa celah satu tick di antaranya.
      if (f.t >= f.stun) { setStatus(f, f.status === 'blockstun' && f.prev & IN.BLOCK ? 'block' : 'idle'); f.vx = 0; f.combo = 0; f.comboDmg = 0; }
      break;
    case 'knockdown':
      f.vx *= 0.8;
      if (f.t >= 34 && f.hp > 0) { setStatus(f, 'getup'); f.combo = 0; f.comboDmg = 0; }
      break;
    case 'getup':
      f.vx = 0;
      if (f.t >= 24) { setStatus(f, 'idle'); f.invuln = 10; }
      break;
    case 'grabbed': // letaknya diatur carry()
      f.vx = f.vy = 0;
      break;
    case 'victory':
    case 'defeat':
      f.vx = 0;
      break;
  }

  f.x += f.vx * DT;
  if (f.status === 'grabbed' || moveOf(f)?.hold) return;
  if (airborne || f.vy !== 0) {
    f.vy -= GRAVITY * DT;
    f.y += f.vy * DT;
    if (f.y <= 0) {
      f.y = 0; f.vy = 0;
      if (f.status === 'launched') {
        setStatus(f, 'knockdown');
        ev.push({ type: 'down', by: i });
      } else if (f.status === 'jump' || (moveOf(f)?.aerial && f.t >= (moveOf(f)!.hop?.[0][0] ?? 0))) {
        setStatus(f, 'idle');
        f.vx = 0;
        ev.push({ type: 'land', by: i });
      }
    }
  }
}

/** Selama masih dalam jangkauan lengan, dinding menahan keduanya; sesudah lepas hanya yang dilempar. */
const ARM = 1.35;
/** Lawan yang dicengkeram mengikuti jalur bantingan pelemparnya sampai jatuh. */
function carry(s: MatchState, live: boolean, ev: SimEvent[]) {
  s.f.forEach((o, k) => {
    if (o.status !== 'grabbed') return;
    const i = 1 - k, f = s.f[i], m = moveOf(f), h = m?.hold;
    if (f.status !== 'attack' || !m || !h) { setStatus(o, 'launched'); o.vy = 3; o.vx = -o.facing * 2; return; }
    const p = holdAt(h, f.t);
    if (f.t === h.swap) { f.facing = -f.facing as 1 | -1; f.x = o.x - f.facing * p.x; }
    // Beberapa tick pertama lawan ditarik mendekat, bukan melompat ke tempatnya.
    const want = f.x + f.facing * p.x;
    o.x += (want - o.x) * (f.t < 6 ? 0.35 : 1);
    o.y = Math.max(0, p.y);
    const over = Math.abs(o.x) - ARENA_HALF, side = Math.sign(o.x);
    if (over > 0) { o.x = side * ARENA_HALF; if (Math.abs(p.x) < ARM) f.x -= side * over; }

    m.hits.forEach((hit, n) => {
      if (f.t !== hit.from || !live) return;
      const applied = Math.min(n === m.hits.length - 1 ? o.hp : o.hp - 1, hit.damage);
      o.hp -= applied; o.comboDmg += applied; f.dealt += applied; poison(o, hit);
      f.meter = Math.min(MAX_METER, f.meter + Math.round(hit.damage * 0.14));
      o.meter = Math.min(MAX_METER, o.meter + Math.round(hit.damage * 0.08));
      s.hitstop = Math.max(s.hitstop, hit.hitstop);
      ev.push({ type: 'hit', by: i, move: m.id, strong: !!hit.strong, x: o.x - f.facing * 0.12, y: Math.max(0.3, p.y + 1), damage: applied, combo: o.combo });
    });
    if (f.t < h.land) return;
    setStatus(o, 'knockdown');
    o.y = 0; o.vx = f.facing * h.slide;
    ev.push({ type: 'down', by: k });
  });
}

function separate(s: MatchState) {
  const [a, b] = s.f;
  const ghost = (f: Fighter) =>
    !!moveOf(f)?.passThrough || f.status === 'knockdown' || f.status === 'launched' || f.status === 'grabbed';
  if (!ghost(a) && !ghost(b) && Math.abs(a.y - b.y) < 1.1) {
    const gap = b.x - a.x;
    const need = PUSH_HALF * 2 - Math.abs(gap);
    if (need > 0) {
      const dir = gap === 0 ? a.facing : Math.sign(gap);
      a.x -= (dir * need) / 2;
      b.x += (dir * need) / 2;
    }
  }
  const mid = (a.x + b.x) / 2;
  for (const f of s.f) {
    f.x = Math.min(mid + MAX_SEPARATION / 2, Math.max(mid - MAX_SEPARATION / 2, f.x));
    f.x = Math.min(ARENA_HALF, Math.max(-ARENA_HALF, f.x));
  }
  // Di sudut arena hanya satu yang bisa bergeser.
  if (!ghost(a) && !ghost(b) && Math.abs(a.y - b.y) < 1.1) {
    const need = PUSH_HALF * 2 - Math.abs(b.x - a.x);
    if (need > 1e-6) {
      const right = b.x >= a.x ? b : a;
      const left = right === b ? a : b;
      if (right.x >= ARENA_HALF) left.x = right.x - PUSH_HALF * 2;
      else if (left.x <= -ARENA_HALF) right.x = left.x + PUSH_HALF * 2;
    }
  }
}

/** Tinggi badan saat jongkok: pukulan lurus setinggi kepala lewat di atasnya. */
export const CROUCH_TOP = 1.16;
/** Badannya sedang serendah orang jongkok: menahan arah bawah, serangan bawah, atau jurus yang merunduk. */
export function crouching(f: Fighter): boolean {
  const m = moveOf(f);
  return f.low || !!m?.low || (!!m?.duck && f.t >= m.duck[0] && f.t <= m.duck[1]);
}
/** Hurtbox 3D sederhana; terpisah dari mesh visual. */
export function hurtboxes(f: Fighter): Box[] {
  if (f.invuln > 0 || f.status === 'knockdown' || f.status === 'getup' || f.status === 'grabbed') return [];
  const m = moveOf(f);
  if (m?.invuln && f.t >= m.invuln[0] && f.t <= m.invuln[1]) return [];
  if (f.status === 'launched') return [{ x: 0, y: 0.7, z: 0, hx: 0.5, hy: 0.45, hz: 0.3 }];
  if (f.y > 0) return [{ x: 0, y: 1.1, z: 0, hx: 0.3, hy: 0.7, hz: 0.28 }];
  const out: Box[] = [crouching(f) ? { x: 0, y: CROUCH_TOP / 2, z: 0, hx: 0.32, hy: CROUCH_TOP / 2, hz: 0.28 } : { x: 0, y: 0.9, z: 0, hx: 0.3, hy: 0.9, hz: 0.28 }];
  // Anggota badan yang terulur bisa dihukum.
  if (m && f.t >= m.startup && f.t < m.total - 6) out.push({ x: 0.45, y: m.low ? 0.55 : 1.25, z: 0, hx: 0.22, hy: 0.2, hz: 0.25 });
  return out;
}

export function activeHit(f: Fighter): { hit: HitWindow; index: number } | null {
  const m = moveOf(f);
  if (!m || m.hold) return null;
  const index = m.hits.findIndex((h, k) => f.t >= h.from && f.t <= h.to && !(f.hitMask & (1 << k)));
  return index < 0 ? null : { hit: m.hits[index], index };
}

const overlap = (fa: Fighter, a: Box, fb: Fighter, b: Box) =>
  Math.abs(fa.x + a.x * fa.facing - (fb.x + b.x * fb.facing)) < a.hx + b.hx &&
  Math.abs(fa.y + a.y - (fb.y + b.y)) < a.hy + b.hy &&
  Math.abs(a.z - b.z) < a.hz + b.hz;

/** Racun menguras 1 HP tiap sekian tick. */
export const VENOM_EVERY = 5;
/** Racun yang lebih kuat menggantikan sisa racun lama; keduanya tidak dijumlahkan. */
export const poison = (f: Fighter, hit: HitWindow, scale = 1) => { if (hit.venom && f.hp > 0) f.venom = Math.max(f.venom, Math.round(hit.venom * scale)); };
/** Bagian damage yang tetap masuk saat pukulan ditahan. */
export const ARMOR_KEEP = 0.6;
/** Apakah pukulan ini ditahan oleh jurus yang sedang dikeluarkan `o`. */
export function braced(o: Fighter, by: Move, damage: number): boolean {
  const a = moveOf(o)?.armor;
  return !!a && !o.armor && o.t >= a[0] && o.t <= a[1] && !by.unblockable && o.hp > damage;
}
function drain(s: MatchState) {
  if (s.phaseT % VENOM_EVERY) return;
  s.f.forEach((f, i) => {
    if (!f.venom) return;
    f.venom--;
    if (f.hp > 1) { f.hp--; s.f[1 - i].dealt++; }
  });
}

export const comboScale = (hitsBefore: number) => Math.max(0.3, 1 - 0.12 * hitsBefore);
/** Pukulan ke-n menjatuhkan paksa: tidak ada infinite. */
export const COMBO_LIMIT = 9;

/** Berapa tick sebelum balasannya mengenai jurus tangkisan melompat, dan berapa lama penyerang yang ditepis oleng. */
export const PARRY_LEAD = 5, PARRY_STUN = 26;
/** Apakah pukulan ini ditepis oleh jurus yang sedang dikeluarkan `o`. */
export function parries(o: Fighter, by: Move): boolean {
  const p = moveOf(o)?.parry;
  return !!p && o.t >= p[0] && o.t <= p[1] && !by.unblockable;
}

function resolveHits(s: MatchState, ev: SimEvent[]) {
  const found = [0, 1].map((i) => {
    const f = s.f[i], o = s.f[1 - i];
    const act = activeHit(f);
    if (!act || !hurtboxes(o).some((h) => overlap(f, act.hit.box, o, h))) return null;
    if (f.move === 'grab' && (o.y > 0 || o.status === 'hitstun' || o.status === 'blockstun')) return null;
    return { ...act, move: moveOf(f)! };
  });

  if (found[0]?.move.id === 'grab' && found[1]?.move.id === 'grab') {
    for (const f of s.f) { setStatus(f, 'blockstun'); f.stun = 16; f.vx = -f.facing * 4.5; }
    ev.push({ type: 'clash', x: (s.f[0].x + s.f[1].x) / 2 });
    s.hitstop = 6;
    return;
  }
  // Pukulan mengalahkan grab pada tick yang sama.
  if (found[0] && found[1]) {
    if (found[0].move.id === 'grab') found[0] = null;
    else if (found[1].move.id === 'grab') found[1] = null;
  }

  // Status blok dibaca sebelum ada yang diterapkan, agar urutan pemain tidak memengaruhi hasil.
  const blocking = s.f.map((f) => f.status === 'block' || f.status === 'blockstun');
  found.forEach((h, i) => {
    if (!h) return;
    const f = s.f[i], o = s.f[1 - i];
    const { hit, move } = h;
    f.hitMask |= 1 << h.index;
    if (f.move === move.id) f.contact = true;
    if (move.id === 'grab') {
      setStatus(o, 'grabbed');
      o.stun = defOf(f).moves.throw.hold!.land;
      o.vx = o.vy = f.vx = 0;
      o.combo++;
      f.bestCombo = Math.max(f.bestCombo, o.combo);
      f.move = 'throw'; f.t = 0; f.hitMask = 0;
      s.hitstop = Math.max(s.hitstop, hit.hitstop);
      ev.push({ type: 'seize', by: i });
      return;
    }
    const px = f.x + f.facing * Math.min(hit.box.x + hit.box.hx * 0.4, Math.abs(o.x - f.x));
    const py = f.y + hit.box.y;
    s.hitstop = Math.max(s.hitstop, hit.hitstop);

    if (blocking[1 - i] && !move.unblockable) {
      const chip = Math.round(hit.damage * move.chip);
      o.hp = Math.max(1, o.hp - chip); // chip tidak bisa meng-KO
      f.dealt += chip;
      setStatus(o, 'blockstun');
      o.stun = hit.blockstun;
      o.vx = f.facing * Math.abs(hit.push) * 0.9;
      f.meter = Math.min(MAX_METER, f.meter + (move.meterCost ? 0 : 3));
      o.meter = Math.min(MAX_METER, o.meter + 2);
      ev.push({ type: 'block', by: i, move: move.id, x: px, y: py });
      return;
    }

    if (parries(o, move)) {
      o.t = moveOf(o)!.startup - PARRY_LEAD;
      o.meter = Math.min(MAX_METER, o.meter + 4);
      setStatus(f, f.y > 0 ? 'launched' : 'hitstun');
      f.stun = PARRY_STUN; f.vx = f.y > 0 ? -f.facing * 0.6 : 0; f.vy = f.y > 0 ? 2.4 : 0;
      s.hitstop = Math.max(s.hitstop, 10);
      ev.push({ type: 'parry', by: i, move: move.id, x: px, y: py });
      return;
    }

    const scale = comboScale(o.combo), damage = Math.round(hit.damage * scale);
    if (braced(o, move, damage)) {
      const kept = Math.round(damage * ARMOR_KEEP);
      o.armor++; o.hp -= kept; f.dealt += kept;
      o.meter = Math.min(MAX_METER, o.meter + Math.round(damage * 0.08));
      ev.push({ type: 'armor', by: i, move: move.id, x: px, y: py, damage: kept });
      return;
    }
    o.combo++;
    o.comboDmg += damage;
    f.bestCombo = Math.max(f.bestCombo, o.combo);
    const applied = Math.min(o.hp, damage);
    o.hp -= applied;
    f.dealt += applied;
    poison(o, hit, scale);
    if (!move.meterCost) f.meter = Math.min(MAX_METER, f.meter + Math.round(damage * 0.14));
    o.meter = Math.min(MAX_METER, o.meter + Math.round(damage * 0.08));

    const w = defOf(o).weight;
    if (hit.launch || o.y > 0 || o.hp <= 0 || o.combo >= COMBO_LIMIT) {
      setStatus(o, 'launched');
      o.vy = (hit.launch ?? 4.2) / w;
      o.vx = (f.facing * hit.push) / w;
      if (o.combo >= COMBO_LIMIT) o.invuln = 60;
    } else {
      setStatus(o, 'hitstun');
      // Hitstun menyusut seiring combo, jadi link berulang akhirnya lepas.
      o.stun = Math.max(8, hit.hitstun - Math.max(0, o.combo - 3) * 3);
      o.vx = (f.facing * hit.push) / w;
    }
    ev.push({ type: 'hit', by: i, move: move.id, strong: !!hit.strong, x: px, y: py, damage: applied, combo: o.combo });
  });
}

function endRound(s: MatchState, winner: number, ev: SimEvent[], ko: boolean) {
  s.phase = 'roundEnd';
  s.phaseT = 0;
  s.roundWinner = winner;
  s.history.push(winner);
  if (winner >= 0) s.f[winner].wins++;
  ev.push({ type: ko ? 'ko' : 'timeUp', winner });
}

function checkRound(s: MatchState, ev: SimEvent[]) {
  const [a, b] = s.f;
  if (a.hp <= 0 || b.hp <= 0) return endRound(s, a.hp <= 0 && b.hp <= 0 ? -1 : a.hp <= 0 ? 1 : 0, ev, true);
  if (s.sudden && a.hp !== b.hp) return endRound(s, a.hp > b.hp ? 0 : 1, ev, false);
  if (--s.clock > 0) return;
  if (a.hp !== b.hp) return endRound(s, a.hp > b.hp ? 0 : 1, ev, false);
  if (!s.sudden) {
    s.sudden = true;
    s.clock = SUDDEN_DEATH_SECONDS * TICK_RATE;
    for (const f of s.f) f.venom = 0; // damage pertama menang, jadi sisa racun tidak boleh menentukan
    ev.push({ type: 'suddenDeath' });
  } else endRound(s, -1, ev, false);
}

function nextRound(s: MatchState, ev: SimEvent[]) {
  const champ = s.f.findIndex((f) => f.wins >= ROUNDS_TO_WIN);
  if (champ >= 0 || s.round >= MAX_ROUNDS) {
    s.phase = 'matchEnd';
    s.phaseT = 0;
    s.winner = champ >= 0 ? champ : s.f[0].wins === s.f[1].wins ? -1 : s.f[0].wins > s.f[1].wins ? 0 : 1;
    ev.push({ type: 'matchEnd', winner: s.winner });
    return;
  }
  s.round++;
  s.phase = 'intro';
  s.phaseT = 0;
  s.clock = ROUND_SECONDS * TICK_RATE;
  s.sudden = false;
  s.roundWinner = -1;
  s.hitstop = 0;
  s.f = s.f.map((f, i) => ({
    ...newFighter(f.char, i as 0 | 1), meter: f.meter, wins: f.wins, dealt: f.dealt, bestCombo: f.bestCombo, prev: f.prev,
  })) as [Fighter, Fighter];
}

/** Memajukan simulasi satu tick (mutasi di tempat). Mengembalikan kejadian untuk VFX/SFX. */
export function step(s: MatchState, inputs: readonly [number, number]): SimEvent[] {
  const ev: SimEvent[] = [];
  s.tick++;
  if (s.phase === 'matchEnd') { s.phaseT++; s.f.forEach((f) => f.t++); return ev; }

  const live = s.phase === 'fight';
  const inp = live ? inputs : ([0, 0] as const);
  const pressed = s.f.map((f, i) => (live ? bufferInput(f, inp[i]) : 0));
  s.f.forEach((f, i) => { f.prev = inputs[i]; });

  if (s.hitstop > 0) { s.hitstop--; return ev; }

  s.phaseT++;
  if (s.phase === 'intro' && s.phaseT >= INTRO_TICKS) {
    s.phase = 'fight';
    s.phaseT = 0;
    ev.push({ type: 'fight' });
  }
  if (s.phase === 'roundEnd') {
    // Bantingan dan jatuhnya diselesaikan dulu sebelum gaya menang atau kalah.
    if (s.phaseT === 50 && s.f.some((f) => f.hp > 0 && ['grabbed', 'launched', 'knockdown', 'getup'].includes(f.status))) s.phaseT--;
    else if (s.phaseT === 50) {
      s.f.forEach((f, i) => {
        if (f.hp > 0 && f.y === 0 && s.roundWinner === i) setStatus(f, 'victory');
        else if (f.hp > 0 && f.y === 0 && s.roundWinner >= 0) setStatus(f, 'defeat');
      });
    }
    if (s.phaseT >= ROUND_END_TICKS) { nextRound(s, ev); return ev; }
  }

  for (let i = 0; i < 2; i++) {
    const f = s.f[i];
    if (live) control(s, i, inp[i], pressed[i], ev);
    else if (isFree(f)) { f.vx = 0; if (f.status !== 'idle') setStatus(f, 'idle'); }
  }
  for (const f of s.f) if (f.bufT > 0 && --f.bufT === 0) f.buf = null;
  advance(s, 0, ev);
  advance(s, 1, ev);
  carry(s, live, ev);
  separate(s);
  if (live) {
    resolveHits(s, ev);
    drain(s);
    checkRound(s, ev);
  }
  return ev;
}
