/** Bantingan khas tiap petarung: adil, selalu selesai, dan memang berbeda satu sama lain. */
import { describe, expect, it } from 'vitest';
import { ARENA_HALF, CHARACTERS, CHARACTER_IDS, IN, INTRO_TICKS, LIE, MAX_HP, createMatch, holdAt, liftAt, packMatch, step, unpackMatch, type MatchState, type SimEvent } from '../src/index.ts';

function ready(a: string, b: string, x0 = -0.45, x1 = 0.45) {
  const s = createMatch(a, b);
  for (let i = 0; i < INTRO_TICKS; i++) step(s, [0, 0]);
  s.f[0].x = x0; s.f[1].x = x1;
  return s;
}
const hold = (id: string) => CHARACTERS[id].moves.throw.hold!;
const sum = (id: string) => CHARACTERS[id].moves.throw.hits.reduce((a, h) => a + h.damage, 0);
/** HP yang hilang karena bantingannya sendiri, tanpa racun yang terkuras sesudahnya. */
const lost = (id: string, f: MatchState['f'][number]) => MAX_HP - f.hp - (Math.max(...CHARACTERS[id].moves.throw.hits.map((h) => h.venom ?? 0)) - f.venom);
/** Menjalankan satu Grab sampai pelemparnya bebas. `each` dipanggil sesudah tiap tick. */
function hurl(s: MatchState, each: (s: MatchState, ev: SimEvent[]) => void = () => {}, spam = 0, by: 0 | 1 = 0) {
  const ev: SimEvent[] = [];
  for (let i = 0; i < 220; i++) {
    const a = i === 0 ? IN.GRAB : i % 2 ? spam : 0, e = step(s, by ? [0, a] : [a, 0]);
    ev.push(...e); each(s, e);
    if (i > 12 && !['attack'].includes(s.f[by].status) && s.f[1 - by].status !== 'grabbed') break;
  }
  return ev;
}

describe.each(CHARACTER_IDS)('bantingan %s', (id) => {
  it('mengenai semua lawan dengan damage penuh, lalu menjatuhkannya di dalam arena', () => {
    for (const foe of CHARACTER_IDS) {
      const s = ready(id, foe), ev = hurl(s);
      expect(lost(id, s.f[1]), foe).toBe(sum(id));
      expect(ev.filter((e) => e.type === 'seize')).toHaveLength(1); expect(ev.filter((e) => e.type === 'down')).toHaveLength(1);
      expect(s.f[0].y).toBe(0); expect(s.f[1].y).toBe(0); expect(['knockdown', 'getup', 'idle']).toContain(s.f[1].status);
      expect(s.f[0].bestCombo).toBe(1);
    }
  });
  it('data jalurnya utuh: berakhir terbaring, penanda urut, dan selesai sebelum jurusnya habis', () => {
    const h = hold(id), m = CHARACTERS[id].moves.throw, t = h.path.map((p) => p[0]), end = h.path.at(-1)!;
    expect(t[0]).toBe(0); for (const list of [t, [0, ...h.marks, m.total], (h.lift ?? []).map((p) => p[0])]) list.reduce((a, b) => { expect(b).toBeGreaterThan(a); return b; }, -1);
    expect(end[0]).toBe(h.land); expect(end[2]).toBe(LIE); expect((((end[3] - 90) % 360) + 360) % 360).toBe(0); expect((end[5] ?? 0) % 360).toBe(0);
    expect(m.hits.at(-1)!.from).toBeLessThanOrEqual(h.land); expect(m.total).toBeGreaterThan(h.land + 5); expect(liftAt(h, m.total)).toBe(0);
  });
  it('tubuh lawan bergerak mulus, tidak melompat-lompat', () => {
    const most = id === 'aeris' ? 0.5 : 0.36; // meter per tick; menukik paling cepat
    const s = ready(id, 'ragnar'); let x = s.f[1].x, y = 0, me = 0;
    hurl(s, () => { const f = s.f[1]; if (f.status === 'grabbed' && !s.hitstop) { expect(Math.abs(f.x - x), `tick ${s.f[0].t}`).toBeLessThan(most); expect(Math.abs(f.y - y)).toBeLessThan(most); expect(Math.abs(s.f[0].y - me)).toBeLessThan(most); } x = f.x; y = f.y; me = s.f[0].y; });
    for (let t = 1; t <= hold(id).land; t++) expect(Math.abs(holdAt(hold(id), t).tilt - holdAt(hold(id), t - 1).tilt), `rebah ${t}`).toBeLessThan(30);
  });
  it('hasilnya sama dari kedua sisi, dan juga di kedua sudut arena', () => {
    const a = ready(id, 'fenrir'), b = ready('fenrir', id);
    hurl(a); hurl(b, () => {}, 0, 1);
    expect(b.f[0].x).toBeCloseTo(-a.f[1].x, 9); expect(b.f[1].x).toBeCloseTo(-a.f[0].x, 9); expect(b.f[0].hp).toBe(a.f[1].hp);
    for (const [x0, x1] of [[ARENA_HALF - 0.8, ARENA_HALF], [-ARENA_HALF, 0.8 - ARENA_HALF]]) {
      const s = ready(id, 'krok', x0, x1);
      hurl(s, () => { for (const f of s.f) expect(Math.abs(f.x)).toBeLessThanOrEqual(ARENA_HALF + 1e-9); });
      expect(lost(id, s.f[1])).toBe(sum(id));
    }
  });
  it('tidak bisa disambung pukulan gratis sesudahnya', () => {
    for (const mash of [IN.LIGHT, IN.HEAVY, IN.SPECIAL, IN.DOWN | IN.HEAVY, IN.RIGHT, IN.LEFT]) {
      const s = ready(id, 'nox'); s.f[0].meter = 100; let left = 0;
      for (let i = 0, free = false; i < 240 && !free; i++) {
        const press = i === 0 ? IN.GRAB : i > 8 && i % 3 === 0 ? mash : i > 8 && mash >= IN.LIGHT ? (s.f[1].x > s.f[0].x ? IN.RIGHT : IN.LEFT) : i > 8 ? mash : 0;
        step(s, [press, 0]); left = lost(id, s.f[1]); free = i > 12 && s.f[1].status === 'idle';
      }
      expect(left, `tombol ${mash}`).toBe(sum(id));
    }
  });
  it('hanya pukulan terakhir yang bisa meng-KO, dan ronde berikutnya mulai bersih', () => {
    const s = ready(id, 'brutus'); s.f[1].hp = 5; let ko = -1, down = -1, n = 0;
    hurl(s, (_, ev) => { n++; if (ev.some((e) => e.type === 'ko')) ko = n; if (ev.some((e) => e.type === 'down')) down = n; });
    expect(ko).toBeGreaterThan(0); expect(down).toBeGreaterThanOrEqual(ko); expect(s.f[1].hp).toBe(0); expect(s.f[0].wins).toBe(1); expect(s.f[1].status).toBe('knockdown');
    for (let i = 0; i < 400 && s.phase !== 'fight'; i++) step(s, [0, 0]);
    expect(s.round).toBe(2); for (const f of s.f) { expect(f.status).toBe('idle'); expect(f.hp).toBe(MAX_HP); expect(f.y).toBe(0); }
  });
  it('waktu habis di tengah bantingan: damage berhenti dan keduanya tetap mendarat', () => {
    const s = ready(id, 'aeris'), first = CHARACTERS[id].moves.throw.hits[0].from; s.f[0].hp = 990;
    let over = 0; hurl(s, (_, ev) => { if (s.f[0].move === 'throw' && s.f[0].t === first - 2) s.clock = 1; if (ev.some((e) => e.type === 'timeUp')) over = s.f[1].hp; }); // ronde habis satu tick sebelum pukulan pertama
    expect(over).toBe(MAX_HP); expect(s.f[1].hp).toBe(MAX_HP); expect(s.f[0].y).toBe(0); expect(s.f[1].y).toBe(0); expect(s.f[1].status).toBe('knockdown');
    for (let i = 0; i < 160 && s.f[1].status !== 'victory'; i++) step(s, [0, 0]);
    expect(s.f.map((f) => f.status)).toEqual(['defeat', 'victory']);
  });
  it('bentuk jaringan utuh di setiap tick bantingan', () => {
    const s = ready(id, 'pandu');
    hurl(s, () => expect(unpackMatch(packMatch(s))).toEqual(s));
  });
});

describe('gaya bantingan', () => {
  const end = Object.fromEntries(CHARACTER_IDS.map((id) => { const s = ready(id, 'ragnar', -0.45, 0.45); const from = s.f[0].x; hurl(s); return [id, { gap: s.f[1].x - s.f[0].x, land: hold(id).land, from }]; }));
  it('nama, jalur, dan uraiannya tidak ada yang sama', () => {
    for (const pick of [(c: string) => CHARACTERS[c].moves.throw.label, (c: string) => CHARACTERS[c].moves.throw.note, (c: string) => JSON.stringify(hold(c).path)]) expect(new Set(CHARACTER_IDS.map(pick)).size).toBe(CHARACTER_IDS.length);
  });
  it('ciri khasnya benar-benar terjadi', () => {
    expect(CHARACTER_IDS.filter((c) => end[c].gap < 0).sort()).toEqual(['kitsune', 'mao', 'nox']); // bertukar sisi
    expect(CHARACTER_IDS.reduce((a, b) => (Math.abs(end[a].gap) > Math.abs(end[b].gap) ? a : b))).toBe('krok'); // terjauh
    expect(CHARACTER_IDS.reduce((a, b) => (CHARACTERS[a].moves.throw.total < CHARACTERS[b].moves.throw.total ? a : b))).toBe('fenrir'); // tercepat
    expect(CHARACTER_IDS.filter((c) => hold(c).lift)).toEqual(['aeris', 'badra']); // ikut naik
    const top = (c: string) => Math.max(...hold(c).lift!.map((p) => p[1])); expect(top('aeris')).toBeGreaterThan(top('badra') * 2); // yang satu terbang, yang satu melompat
    expect(CHARACTER_IDS.filter((c) => CHARACTERS[c].moves.throw.hits.some((h) => h.venom))).toEqual(['komo']);
    expect(CHARACTERS.ragnar.moves.throw.hits).toHaveLength(3);
  });
});
