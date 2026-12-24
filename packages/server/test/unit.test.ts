import { IN, INPUT_MASK, MAX_HP, INTRO_TICKS, unpackMatch } from '@wild-clash/shared';
import { describe, expect, it } from 'vitest';
import { RateLimit, checkName, newGuest, sign, verify } from '../src/guest.ts';
import { MatchRunner } from '../src/runner.ts';

describe('guest', () => {
  it('token asli diterima, token yang diubah / kedaluwarsa / sampah ditolak', () => {
    const g = newGuest(), t = sign(g);
    expect(verify(t)).toMatchObject(g);
    const [body, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ ...g, id: 'orang-lain', exp: 9e9 })).toString('base64url');
    expect(verify(`${forged}.${sig}`)).toBeNull();
    expect(verify(`${body}.${sig.slice(0, -2)}AA`)).toBeNull();
    expect(verify(sign(g, Date.now() - 40 * 864e5))).toBeNull();
    for (const x of [null, 5, '', 'a', 'a.b', 'a.b.c', {}, 'x'.repeat(5000)]) expect(verify(x)).toBeNull();
  });
  it('nama: panjang, karakter, kata terlarang, nama dicadangkan', () => {
    for (const ok of ['Kasuari', 'Raja Rimba', 'Bayu_07', 'Basuki']) expect(checkName(ok)).toEqual({ name: ok });
    for (const bad of ['ab', 'x'.repeat(17), '<b>hai</b>', 'admin', 'AI Sulit', 'b4ngs4t', 'f u c k', '   ', 42]) expect(checkName(bad)).toHaveProperty('error');
  });
  it('rate limit menutup lalu membuka lagi', () => {
    const r = new RateLimit(2, 1000);
    expect([r.allow('a', 0), r.allow('a', 1), r.allow('a', 2), r.allow('b', 2), r.allow('a', 1001)]).toEqual([true, true, false, true, true]);
  });
});

describe('MatchRunner', () => {
  const live = () => { const r = new MatchRunner('ragnar', 'fenrir'); for (let i = 0; i < INTRO_TICKS; i++) r.tick(); r.state.f[0].x = -0.45; r.state.f[1].x = 0.45; return r; };
  it('menolak input palsu tanpa mengubah state', () => {
    const r = live(), before = JSON.stringify(r.state);
    const forged = [null, 1, 'x', {}, [], [1], [1, 2, 3], [1, -1], [1, INPUT_MASK + 1], [1, 2 ** 32 + 16], [1.5, 1], [1, 1.5], ['1', 1], [NaN, 1], [1, NaN], [0, 1], [-4, 1], [99999, 1], { damage: 999 }, [{ hp: 0 }, 1]];
    for (const m of forged) expect(r.push(0, m)).toBe(false);
    expect(r.rejected[0]).toBe(forged.length);
    expect(JSON.stringify(r.state)).toBe(before);
  });
  it('input ulang atau mundur (replay) ditolak', () => {
    const r = live();
    expect(r.push(0, [5, IN.LIGHT])).toBe(true);
    expect(r.push(0, [5, IN.LIGHT])).toBe(false);
    expect(r.push(0, [4, IN.LIGHT])).toBe(false);
    r.tick();
    expect(r.push(0, [5, IN.LIGHT])).toBe(false);
  });
  it('membanjiri input tidak mempercepat serangan', () => {
    const flood = live(), fair = live();
    let seq = 0;
    for (let t = 0; t < 120; t++) {
      for (let k = 0; k < 10; k++) flood.push(0, [++seq, k % 2 ? IN.LIGHT : 0]);
      fair.push(0, [t + 1, t % 2 ? IN.LIGHT : 0]);
      flood.tick(); fair.tick();
      expect(flood.state.tick).toBe(fair.state.tick);
    }
    expect(MAX_HP - flood.state.f[1].hp).toBeLessThanOrEqual((MAX_HP - fair.state.f[1].hp) * 1.25);
  });
  it('tombol dilepas bila client berhenti mengirim', () => {
    const r = live();
    r.push(0, [1, IN.LEFT]);
    for (let i = 0; i < 60; i++) r.tick();
    expect(r.state.f[0].status).toBe('idle');
  });
  it('snapshot memuat state yang setara', () => {
    const r = live();
    const s = unpackMatch(r.snapshot().s);
    expect(s.f[0].hp).toBe(MAX_HP);
    expect(s.f[0].x).toBeCloseTo(-0.45, 5);
  });
});
