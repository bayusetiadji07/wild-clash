/** Konten: tiap petarung benar-benar berbeda, dan tidak ada pasangan yang timpang. */
import { describe, expect, it } from 'vitest';
import { tournament } from '../../../tools/balance.ts';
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
});

it('arena: ID sah dikenali, yang lain ditolak', () => {
  expect(ARENA_IDS.every((id) => isArena(id) && ARENAS[id].id === id)).toBe(true);
  for (const bad of ['', 'toString', '../x', null, 3]) expect(isArena(bad)).toBe(false);
});

// Pemain sungguhan bisa memberi hasil lain; ini hanya menjaga agar tidak ada pasangan yang timpang.
it.each(['normal', 'hard'] as const)('keseimbangan AI %s: tiap pasangan 30–70%%, rata-rata tiap petarung 40–60%%', (level) => {
  const r = tournament(60, level);
  for (const a of CHARACTER_IDS) {
    const v = Object.entries(r[a]);
    for (const [b, w] of v) expect(w, `${a} lawan ${b}`).toBeGreaterThanOrEqual(0.3);
    expect(v.reduce((x, y) => x + y[1], 0) / v.length, a).toBeGreaterThan(0.4);
  }
}, 60000);
