import { describe, expect, it } from 'vitest';
import {
  AiController, CHARACTER_IDS, CHARACTERS, COMBO_LIMIT, IN, INTRO_TICKS, MAX_HP, MOVE_IDS, PUSH_HALF, ARENA_HALF,
  MAX_ROUNDS, cloneMatch, comboScale, createMatch, packMatch, step, unpackMatch, type MatchState, type SimEvent,
} from '../src/index.ts';

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function ready(a = 'ragnar', b = 'ragnar', gap = 0.9) {
  const s = createMatch(a, b);
  for (let i = 0; i < INTRO_TICKS; i++) step(s, [0, 0]);
  expect(s.phase).toBe('fight');
  s.f[0].x = -gap / 2;
  s.f[1].x = gap / 2;
  return s;
}
function run(s: MatchState, n: number, a: number | ((i: number) => number) = 0, b: number | ((i: number) => number) = 0) {
  const ev: SimEvent[] = [];
  for (let i = 0; i < n; i++) ev.push(...step(s, [typeof a === 'number' ? a : a(i), typeof b === 'number' ? b : b(i)]));
  return ev;
}
const tap = (bit: number) => (i: number) => (i === 0 ? bit : 0);

describe('serangan', () => {
  it('jab mengenai tepat pada tick startup, sekali saja', () => {
    const s = ready();
    const m = CHARACTERS.ragnar.moves.light;
    const early = run(s, m.startup - 1, tap(IN.LIGHT));
    expect(early.some((e) => e.type === 'hit')).toBe(false);
    const ev = run(s, 30);
    expect(ev.filter((e) => e.type === 'hit')).toHaveLength(1);
    expect(s.f[1].hp).toBe(MAX_HP - m.hits[0].damage);
  });
  it('di luar jangkauan hitbox tidak ada damage', () => {
    const s = ready('ragnar', 'ragnar', 3);
    run(s, 40, tap(IN.LIGHT));
    expect(s.f[1].hp).toBe(MAX_HP);
  });
  it('blok menahan damage biasa, special memberi chip, chip tidak meng-KO', () => {
    const s = ready();
    run(s, 40, tap(IN.HEAVY), IN.BLOCK);
    expect(s.f[1].hp).toBe(MAX_HP);
    const t = ready();
    t.f[0].meter = 100;
    t.f[1].hp = 3;
    run(t, 45, tap(IN.SPECIAL), IN.BLOCK);
    expect(t.f[1].hp).toBe(1);
  });
  it('blok yang terus ditahan tidak punya celah di antara dua pukulan, pada jarak waktu berapa pun', () => {
    for (let gap = 1; gap <= 24; gap++) {
      const s = ready();
      const hit = () => { Object.assign(s.f[0], { status: 'attack', move: 'light', t: CHARACTERS.ragnar.moves.light.startup - 1, hitMask: 0, contact: false }); s.f[0].x = -0.45; s.f[1].x = 0.45; };
      hit(); run(s, 1, 0, IN.BLOCK); while (s.hitstop > 0) run(s, 1, 0, IN.BLOCK); // pukulan pertama tertahan
      run(s, gap - 1, 0, IN.BLOCK); hit(); run(s, 1, 0, IN.BLOCK);
      expect(s.f[1].hp, `jarak ${gap}`).toBe(MAX_HP);
    }
  });
  it('grab menembus blok lalu membanting', () => {
    const s = ready();
    const ev = run(s, 90, tap(IN.GRAB), IN.BLOCK);
    expect(s.f[1].hp).toBe(MAX_HP - CHARACTERS.ragnar.moves.throw.hits.reduce((a, h) => a + h.damage, 0));
    expect(ev.some((e) => e.type === 'down')).toBe(true);
  });
  it('dua grab bersamaan saling melepas tanpa damage', () => {
    const s = ready();
    const ev = run(s, 30, tap(IN.GRAB), tap(IN.GRAB));
    expect(ev.some((e) => e.type === 'clash')).toBe(true);
    expect([s.f[0].hp, s.f[1].hp]).toEqual([MAX_HP, MAX_HP]);
  });
  it('trade simetris: kedua pemain kena pada tick yang sama', () => {
    const s = ready();
    run(s, 30, tap(IN.LIGHT), tap(IN.LIGHT));
    expect(s.f[0].hp).toBe(s.f[1].hp);
    expect(s.f[0].hp).toBeLessThan(MAX_HP);
  });
  it('special dan ultimate ditolak tanpa meter', () => {
    const s = ready();
    run(s, 5, tap(IN.ULT));
    expect(s.f[0].status).toBe('idle');
    s.f[0].meter = 100;
    run(s, 5, tap(IN.ULT));
    expect(s.f[0].move).toBe('ultimate');
    expect(s.f[0].meter).toBe(0);
  });
  it('Shadow Dash menembus dan bertukar sisi', () => {
    const s = ready('fenrir', 'ragnar', 1.2);
    s.f[0].meter = 50;
    run(s, 70, tap(IN.SPECIAL));
    expect(s.f[1].hp).toBeLessThan(MAX_HP);
    expect(s.f[0].x).toBeGreaterThan(s.f[1].x);
  });
  for (const id of CHARACTER_IDS) for (const m of MOVE_IDS) it(`${id}/${m}: frame data masuk akal`, () => {
    const mv = CHARACTERS[id].moves[m];
    expect(mv.startup).toBeGreaterThanOrEqual(4);
    let last = 0;
    for (const h of mv.hits) { expect(h.from).toBeGreaterThan(last); expect(h.to).toBeGreaterThanOrEqual(h.from); last = h.to; }
    expect(mv.total).toBeGreaterThan(last + 5);
  });
});

describe('combo', () => {
  it('Light → Light → Heavy → Special tersambung dengan damage menyusut', () => {
    const s = ready();
    s.f[0].meter = 25;
    let stage = 0;
    const want = [IN.LIGHT, IN.LIGHT, IN.HEAVY, IN.SPECIAL];
    const ev: SimEvent[] = [];
    const after = [null, 'light', 'light2', 'heavy'];
    for (let i = 0; i < 160; i++) {
      let bit = 0;
      if (stage < 4 && s.f[0].move === after[stage] && (stage === 0 || s.f[0].contact)) bit = want[stage++];
      ev.push(...step(s, [bit, 0]));
    }
    const hits = ev.filter((e) => e.type === 'hit');
    expect(hits.map((h) => h.type === 'hit' && h.move)).toEqual(['light', 'light2', 'heavy', 'special']);
    expect(hits.map((h) => h.type === 'hit' && h.combo)).toEqual([1, 2, 3, 4]);
    const mv = CHARACTERS.ragnar.moves;
    expect(hits[3].type === 'hit' && hits[3].damage).toBe(Math.round(mv.special.hits[0].damage * comboScale(3)));
  });
  it('tidak ada infinite: menekan tombol acak ke lawan pasif tidak melewati batas combo', () => {
    for (const id of CHARACTER_IDS) for (let seed = 1; seed <= 25; seed++) {
      const r = rng(seed);
      const s = ready(id, 'ragnar');
      s.f[1].x = ARENA_HALF; s.f[0].x = ARENA_HALF - 0.8; // sudut: kondisi terburuk
      let worst = 0;
      for (let i = 0; i < 1500; i++) {
        const way = [0, IN.DOWN, IN.JUMP][Math.floor(r() * 3)];
        const bits = [IN.LIGHT, IN.HEAVY, IN.SPECIAL, IN.ULT, IN.LIGHT][Math.floor(r() * 5)] | way;
        s.f[0].meter = 100;
        step(s, [(i % 2 ? bits : 0) | (r() < 0.6 ? IN.RIGHT : 0), 0]);
        s.f[1].hp = MAX_HP;
        worst = Math.max(worst, s.f[1].combo);
      }
      expect(worst).toBeGreaterThan(1);
      expect(worst).toBeLessThanOrEqual(COMBO_LIMIT);
    }
  });
});

describe('serangan berarah', () => {
  /** Menjalankan urutan tombol; tiap tombol ditekan begitu jurus sebelumnya mengenai. */
  const chain = (id: string, bits: number[]) => {
    const s = ready(id), moves: string[] = [], ev: SimEvent[] = [];
    let k = 0, top = 0;
    for (let i = 0; i < 200; i++) {
      const f = s.f[0], go = k < bits.length && (k === 0 ? f.status === 'idle' : f.contact && f.t > 2 && f.move === moves[k - 1]);
      const e = step(s, [go ? bits[k] : 0, 0]);
      if (go) { k++; }
      for (const x of e) if (x.type === 'swing' && x.by === 0) moves.push(x.move);
      ev.push(...e); top = Math.max(top, s.f[1].y);
    }
    return { s, moves, top, hits: ev.filter((e) => e.type === 'hit') };
  };
  for (const id of CHARACTER_IDS) {
    it(`${id}: pukulan, pukulan naik, lalu pukulan dan tendangan udara tersambung`, () => {
      const r = chain(id, [IN.LIGHT, IN.LIGHT, IN.JUMP | IN.LIGHT, IN.LIGHT, IN.HEAVY]);
      expect(r.moves).toEqual(['light', 'light2', 'rise', 'air', 'airKick']);
      expect(r.hits.map((h) => h.type === 'hit' && h.combo)).toEqual([1, 2, 3, 4, 5]);
      expect(r.top).toBeGreaterThan(0.6);
      expect(r.s.f[0].y).toBe(0);
    });
    it(`${id}: pukulan bawah tersambung ke sapuan yang menjatuhkan`, () => {
      const r = chain(id, [IN.DOWN | IN.LIGHT, IN.DOWN | IN.HEAVY]);
      expect(r.moves).toEqual(['low', 'sweep']);
      expect(r.hits).toHaveLength(2);
    });
    it(`${id}: jongkok menghindari pukulan setinggi kepala, tetapi tidak menghindari serangan bawah`, () => {
      const hp = (bit: number) => { const s = ready(id); run(s, bit === IN.GRAB ? 120 : 45, (i) => (i === 3 ? bit : 0), IN.DOWN); expect(s.f[1].status === 'crouch' || s.f[1].hp < MAX_HP).toBe(true); return s.f[1].hp; };
      expect(hp(IN.LIGHT)).toBe(MAX_HP);
      expect(hp(IN.DOWN | IN.LIGHT)).toBeLessThan(MAX_HP);
      expect(hp(IN.DOWN | IN.HEAVY)).toBeLessThan(MAX_HP);
      expect(hp(IN.GRAB)).toBeLessThan(MAX_HP);
    });
  }
  it('sapuan bisa dilompati', () => {
    const s = ready();
    run(s, 40, tap(IN.DOWN | IN.HEAVY), (i) => (i === 4 ? IN.JUMP : 0));
    expect(s.f[1].hp).toBe(MAX_HP);
  });
  it('jongkok sambil blok menahan serangan bawah', () => {
    const s = ready();
    run(s, 45, tap(IN.DOWN | IN.HEAVY), IN.DOWN | IN.BLOCK);
    expect(s.f[1].hp).toBe(MAX_HP);
    expect([s.f[1].status, s.f[1].low]).toEqual(['block', true]);
  });
  it('naik dan Heavy bersamaan menjadi tendangan lompat; naik sedikit lebih dulu tetap menjadi pukulan naik', () => {
    const s = ready('ragnar', 'ragnar', 3);
    run(s, 6, (i) => (i === 0 ? IN.JUMP | IN.HEAVY : 0));
    expect(s.f[0].move).toBe('airKick');
    const t = ready('ragnar', 'ragnar', 3);
    run(t, 6, (i) => (i < 3 ? IN.JUMP : IN.JUMP | IN.LIGHT));
    expect(t.f[0].move).toBe('rise');
  });
  it('pukulan naik yang terlambat 0,15 detik tetap mengenai lawan yang berdiri, untuk semua petarung', () => {
    for (const id of CHARACTER_IDS) {
      const s = ready(id, 'ragnar', 1);
      run(s, 40, (i) => (i < 9 ? IN.JUMP : i < 14 ? IN.JUMP | IN.LIGHT : 0));
      expect(s.f[1].hp, id).toBeLessThan(MAX_HP);
    }
  });
});

describe('gerak dan batas', () => {
  it('petarung tidak saling tembus dan tidak keluar arena', () => {
    const s = ready('ragnar', 'fenrir', 3);
    for (let i = 0; i < 600; i++) {
      step(s, [IN.RIGHT, IN.LEFT]);
      expect(s.f[1].x - s.f[0].x).toBeGreaterThanOrEqual(PUSH_HALF * 2 - 1e-6);
    }
    run(s, 400, IN.LEFT, IN.LEFT);
    expect(s.f[0].x).toBeGreaterThanOrEqual(-ARENA_HALF);
    expect(s.f[1].x - s.f[0].x).toBeGreaterThanOrEqual(PUSH_HALF * 2 - 1e-6);
  });
  it('melompati lawan membalik arah hadap', () => {
    const s = ready('fenrir', 'ragnar', 1);
    for (let i = 0; i < 90; i++) step(s, [i < 2 ? IN.JUMP | IN.RIGHT : 0, 0]);
    if (s.f[0].x > s.f[1].x) expect(s.f[0].facing).toBe(-1);
    else expect(s.f[0].facing).toBe(1);
    expect(s.f[0].y).toBe(0);
  });
});

describe('ronde', () => {
  const finish = (s: MatchState) => { let n = 0; while (s.phase === 'roundEnd' && n++ < 400) step(s, [0, 0]); };
  it('best of 3: dua kemenangan mengakhiri match', () => {
    const s = ready();
    for (let r = 0; r < 2; r++) {
      let n = 0;
      while (s.phase !== 'fight' && n++ < 500) step(s, [0, 0]);
      s.f[0].x = -0.4; s.f[1].x = 0.4; s.f[1].hp = 5;
      run(s, 30, tap(IN.LIGHT));
      expect(s.phase).toBe('roundEnd');
      finish(s);
    }
    expect(s.phase).toBe('matchEnd');
    expect(s.winner).toBe(0);
    expect(s.history).toEqual([0, 0]);
  });
  it('waktu habis: HP lebih tinggi menang', () => {
    const s = ready();
    s.f[0].hp = 400; s.clock = 2;
    run(s, 3);
    expect(s.roundWinner).toBe(1);
  });
  it('waktu habis dengan HP sama: sudden death, damage pertama menang', () => {
    const s = ready();
    s.clock = 2;
    run(s, 3);
    expect(s.sudden).toBe(true);
    expect(s.phase).toBe('fight');
    run(s, 20, 0, tap(IN.LIGHT));
    expect(s.roundWinner).toBe(1);
  });
  it('ronde seri terus-menerus tetap berakhir sebagai match seri', () => {
    const s = ready();
    let n = 0;
    while (s.phase !== 'matchEnd' && n++ < 6000) { if (s.phase === 'fight') s.clock = Math.min(s.clock, 1); step(s, [0, 0]); }
    expect(s.history).toHaveLength(MAX_ROUNDS);
    expect(s.winner).toBe(-1);
  });
});

describe('determinisme', () => {
  it('input sama menghasilkan state identik, juga setelah pack/unpack di tengah jalan', () => {
    const r = rng(7);
    const a = createMatch('ragnar', 'fenrir');
    let b = cloneMatch(a);
    for (let i = 0; i < 6000; i++) {
      const inp: [number, number] = [Math.floor(r() * 1024), Math.floor(r() * 1024)];
      step(a, inp); step(b, inp);
      if (i % 37 === 0) b = unpackMatch(JSON.parse(JSON.stringify(packMatch(b))));
    }
    expect(b).toEqual(a);
  });
  it('AI lawan AI menyelesaikan match tanpa macet', () => {
    const wins = [0, 0, 0];
    for (let seed = 1; seed <= 12; seed++) {
      const s = createMatch('ragnar', 'fenrir');
      const ai = [new AiController(0, 'normal', rng(seed)), new AiController(1, 'normal', rng(seed + 99))];
      let n = 0;
      while (s.phase !== 'matchEnd' && n++ < 60 * 600) step(s, [ai[0].input(s), ai[1].input(s)]);
      expect(s.phase).toBe('matchEnd');
      wins[s.winner + 1]++;
    }
    console.log('AI vs AI  seri/ragnar/fenrir =', wins.join('/'));
  });
});
