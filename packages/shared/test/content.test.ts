/** Konten: tiap petarung benar-benar berbeda, dan tidak ada pasangan yang timpang. */
import { describe, expect, it } from 'vitest';
import { ARENAS, ARENA_IDS, CHARACTERS, CHARACTER_IDS, IN, INTRO_TICKS, MAX_HP, MOVE_IDS, createMatch, isArena, step } from '../src/index.ts';

const at = (a: string, b: string, gap: number) => {
  const s = createMatch(a, b);
  for (let i = 0; i < INTRO_TICKS; i++) step(s, [0, 0]);
  s.f[0].x = -gap / 2; s.f[1].x = gap / 2; s.f[0].meter = 100;
  return s;
};

describe('petarung', () => {
  it('statistik, nama jurus, dan angka setiap petarung berbeda', () => {
    for (const pick of [(c: string) => CHARACTERS[c].stats, (c: string) => CHARACTERS[c].blurb, (c: string) => CHARACTERS[c].moves.special, (c: string) => CHARACTERS[c].moves.ultimate, (c: string) => MOVE_IDS.map((m) => CHARACTERS[c].moves[m].total)])
      expect(new Set(CHARACTER_IDS.map((c) => JSON.stringify(pick(c)))).size).toBe(CHARACTER_IDS.length);
  });
  it('Ground Smash Brutus menjangkau jauh di tanah, tetapi lawan yang melompat selamat', () => {
    const hp = (jump: boolean) => { const s = at('brutus', 'ragnar', 2); for (let i = 0; i < 40; i++) step(s, [i ? 0 : IN.SPECIAL, jump && i === 8 ? IN.JUMP : 0]); return s.f[1].hp; };
    expect(hp(false)).toBeLessThan(MAX_HP);
    expect(hp(true)).toBe(MAX_HP);
  });
  it('Fox Illusion Kitsune menghindari jab lalu membalas', () => {
    const s = at('kitsune', 'ragnar', 1);
    for (let i = 0; i < 60; i++) step(s, [i ? 0 : IN.SPECIAL, i === 1 ? IN.LIGHT : 0]);
    expect(s.f[0].hp).toBe(MAX_HP);
    expect(s.f[1].hp).toBeLessThan(MAX_HP);
  });
  it('Shadow Claw Nox menghilang melewati jab lalu mencakar dua kali', () => {
    const s = at('nox', 'ragnar', 1.6);
    let hits = 0;
    for (let i = 0; i < 60; i++) hits += step(s, [i ? 0 : IN.SPECIAL, i === 3 ? IN.LIGHT : 0]).filter((e) => e.type === 'hit' && e.by === 0).length;
    expect(s.f[0].hp).toBe(MAX_HP);
    expect(hits).toBe(2);
  });
  it('Midnight Hunt Nox menembus lawan, lalu kembali ke sisi semula', () => {
    const s = at('nox', 'ragnar', 1.2), side: number[] = [];
    for (let i = 0; i < 140; i++) { step(s, [i ? 0 : IN.ULT, 0]); if (s.f[0].move === 'ultimate') side.push(Math.sign(s.f[1].x - s.f[0].x)); }
    expect(side.filter((v, i) => i && v !== side[i - 1])).toEqual([-1, 1]);
  });
  it('Wind Slash Aeris kena dari jarak yang tidak terjangkau heavy siapa pun, dan melayang di atas Ground Smash', () => {
    const hp = (c: string, bit: number) => { const s = at(c, 'ragnar', 2.6); for (let i = 0; i < 40; i++) step(s, [i ? 0 : bit, 0]); return s.f[1].hp; };
    expect(hp('aeris', IN.SPECIAL)).toBeLessThan(MAX_HP);
    for (const c of CHARACTER_IDS) expect(hp(c, IN.HEAVY), c).toBe(MAX_HP);
    const s = at('aeris', 'brutus', 2); s.f[1].meter = 100;
    for (let i = 0; i < 24; i++) step(s, [i ? 0 : IN.SPECIAL, i ? 0 : IN.SPECIAL]);
    expect(s.f[0].hp).toBe(MAX_HP);
  });
  it('Aeris bisa menyambung serangan udara ke Wind Slash dan selalu mendarat sebelum jurusnya selesai', () => {
    const midair = new Set<string>();
    for (const start of [IN.LIGHT, IN.HEAVY]) for (const bit of [IN.SPECIAL, IN.ULT]) for (const wait of [0, 6, 12, 18, 24, 30]) {
      const s = at('aeris', 'ragnar', 1.1);
      for (let i = 0; i < 260; i++) {
        const busy = s.f[0].status === 'attack', before = s.f[0].move;
        step(s, [i === 0 ? IN.JUMP : i === 6 + wait ? start : s.f[0].contact ? bit : 0, 0]);
        const { move, y } = s.f[0];
        if ((before === 'air' || before === 'airKick') && y > 0 && (move === 'special' || move === 'ultimate')) midair.add(`${before} ${move}`);
        if (busy && before && !CHARACTERS.aeris.moves[before].aerial && s.f[0].status === 'idle') expect(s.f[0].y, `jeda ${wait}`).toBe(0);
      }
      expect(s.f[0].y).toBe(0);
    }
    expect([...midair].sort()).toEqual(['air special', 'air ultimate', 'airKick special', 'airKick ultimate']);
  });
  it('Crushing Bite Krok menembus blok, tetapi lawan yang melompat selamat', () => {
    const hp = (foe: (i: number) => number) => { const s = at('krok', 'ragnar', 1.6); for (let i = 0; i < 70; i++) step(s, [i ? 0 : IN.SPECIAL, foe(i)]); return s.f[1].hp; };
    expect(hp(() => IN.BLOCK)).toBeLessThan(MAX_HP - 100);
    expect(hp((i) => (i === 14 ? IN.JUMP : 0))).toBe(MAX_HP);
    for (const c of CHARACTER_IDS) if (c !== 'krok') expect(CHARACTERS[c].moves.special.unblockable, c).toBeFalsy();
  });
  it('Death Roll Krok menggulung lawan di udara sampai empat kali kena, juga petarung terberat', () => {
    for (const foe of CHARACTER_IDS) {
      const s = at('krok', foe, 1.2);
      let hits = 0, air = 0;
      for (let i = 0; i < 150; i++) { hits += step(s, [i ? 0 : IN.ULT, 0]).filter((e) => e.type === 'hit').length; if (hits > 0 && hits < 4 && s.f[1].y > 0) air++; }
      expect(hits, foe).toBe(4);
      expect(air, foe).toBeGreaterThan(20);
    }
  });
  it('Mystic Spin Pandu kena di depan dan di belakang, dan menarik lawan mendekat', () => {
    const s = at('pandu', 'ragnar', 1.4);
    let gap = 9, hits = 0;
    for (let i = 0; i < 70; i++) { hits += step(s, [i ? 0 : IN.SPECIAL, 0]).filter((e) => e.type === 'hit').length; if (hits === 2) gap = Math.min(gap, Math.abs(s.f[1].x - s.f[0].x)); }
    expect(hits).toBe(3);
    expect(gap).toBeLessThan(0.9);
    const b = at('pandu', 'ragnar', 1);
    step(b, [IN.SPECIAL, 0]); b.f[1].x = b.f[0].x - 0.9; // lawan sudah menyeberang ke belakang
    for (let i = 0; i < 30; i++) step(b, [0, 0]);
    expect(b.f[1].hp).toBeLessThan(MAX_HP);
  });
  it('sambaran terakhir Dragon Spirit menjangkau lebih jauh daripada semua jurus lain', () => {
    const far = (c: string) => Math.max(...MOVE_IDS.flatMap((m) => CHARACTERS[c].moves[m].hits.map((h) => h.box.x + h.box.hx)));
    for (const c of CHARACTER_IDS) if (c !== 'pandu') expect(far('pandu'), c).toBeGreaterThan(far(c));
  });
});

it('arena: ID sah dikenali, yang lain ditolak', () => {
  expect(ARENA_IDS.every((id) => isArena(id) && ARENAS[id].id === id)).toBe(true);
  for (const bad of ['', 'toString', '../x', null, 3]) expect(isArena(bad)).toBe(false);
});
