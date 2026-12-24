import { ARENA_IDS, AiController, CHARACTERS, CHARACTER_IDS, IN, createMatch, step, type MatchState } from '@wild-clash/shared';
import { describe, expect, it } from 'vitest';
import { FOES, TALES } from '../src/story/script.ts';
import { HEAT_X, LEVEL_IDS, STAGES, after, aiFor, applyRules, before, epilogue, foeName, galeAt, parseSave, prologue, stagesOf, type Rule } from '../src/story/story.ts';

const fight = (a: string, b: string, rules: Rule[] = []) => { const s = createMatch(a, b); while (s.phase !== 'fight') { applyRules(rules, s); step(s, [0, 0]); } return s; };
const run = (s: MatchState, rules: Rule[], ticks: number, keys: [number, number] = [0, 0]) => { for (let i = 0; i < ticks; i++) { applyRules(rules, s); step(s, keys); } };

describe.each(CHARACTER_IDS)('cerita %s', (hero) => {
  const all = stagesOf(hero);
  it('sembilan babak: tujuh petarung lain sekali, bayangan di rumah sendiri, lalu bos', () => {
    expect(all).toHaveLength(STAGES);
    expect(all.filter((s) => s.kind === 'foe').map((s) => s.foe).sort()).toEqual(CHARACTER_IDS.filter((c) => c !== hero).sort());
    expect(all.filter((s) => s.kind === 'shadow')).toHaveLength(1);
    expect(all.at(-1)!.kind).toBe('boss');
    expect(new Set(all.map((s) => s.arena))).toEqual(new Set(ARENA_IDS));
    expect(all.map((s) => s.chapter)).toEqual([...all.map((s) => s.chapter)].sort());
    for (const l of LEVEL_IDS) expect(all.map((s) => aiFor(s, l))).toEqual([...all.map((s) => aiFor(s, l))].sort((a, b) => a - b));
  });
  it('naskahnya lengkap, tanpa penanda tersisa, dan muat di layar ponsel', () => {
    const lines = [prologue(hero), ...all.flatMap((_, i) => [before(hero, i), after(hero, i)]), epilogue(hero)];
    for (const l of lines) { expect(l.length).toBeGreaterThan(0); for (const x of l) { expect(x.text).not.toMatch(/[{}]|undefined/); expect(x.text.length).toBeLessThan(150); } }
    expect(Object.keys(TALES[hero].reply).sort()).toEqual(CHARACTER_IDS.filter((c) => c !== hero).sort());
    expect(FOES[hero].hint.length).toBeGreaterThan(10);
    expect(foeName(all.at(-1)!)).toBe(`Bayangan ${CHARACTERS[hero].name}`);
  });
  it('lonceng berbunyi di akhir tiga babak pertama dan di penutup', () => {
    const rings = all.map((_, i) => after(hero, i).some((l) => l.bell));
    expect(rings).toEqual([false, true, false, true, false, true, false, false, false]);
    expect(epilogue(hero)[0].bell).toBe(true);
  });
});

describe('aturan khusus', () => {
  it('kota mengisi meter sampai penuh, tidak lebih', () => {
    const s = fight('ragnar', 'nox'); run(s, ['charge'], 8 * 60);
    expect(s.f[0].meter).toBeGreaterThan(45); expect(s.f[0].meter).toBeLessThan(55); expect(s.f[1].meter).toBeCloseTo(s.f[0].meter);
    run(s, ['charge'], 20 * 60); expect(s.f[0].meter).toBe(100);
  });
  it('angin mendorong kedua arah bergantian dan tidak menembus batas arena', () => {
    const s = fight('ragnar', 'nox'), x0 = s.f.map((f) => f.x), dirs = new Set<number>();
    for (let i = 0; i < 390; i++) { run(s, ['wind'], 1); dirs.add(Math.sign(galeAt(s))); }
    expect(s.f[0].x - x0[0]).toBeGreaterThan(1.5); expect(s.f[1].x - x0[1]).toBeCloseTo(s.f[0].x - x0[0]);
    for (let i = 0; i < 390; i++) { run(s, ['wind'], 1); dirs.add(Math.sign(galeAt(s))); }
    expect(dirs).toEqual(new Set([0, 1, -1])); expect(s.f[0].x).toBeCloseTo(x0[0], 1);
    s.f[0].x = 4.9; s.f[1].x = 6; run(s, ['wind'], 780); for (const f of s.f) expect(Math.abs(f.x)).toBeLessThanOrEqual(6.2);
  });
  it('tepi membara melukai yang berdiri di atasnya, tetapi tidak meng-KO', () => {
    const s = fight('ragnar', 'nox'); s.f[0].x = -HEAT_X - 0.3; s.f[1].x = 0;
    run(s, ['heat'], 60); expect(s.f[0].hp).toBe(985); expect(s.f[1].hp).toBe(1000);
    s.f[0].hp = 3; run(s, ['heat'], 240); expect(s.f[0].hp).toBe(1); expect(s.phase).toBe('fight');
  });
  it('bayangan memulai tiap ronde dengan meter penuh', () => {
    const s = fight('ragnar', 'ragnar', ['full']); expect(s.f.map((f) => f.meter)).toEqual([0, 100]);
    s.f[1].meter = 0; s.f[1].hp = 0; run(s, ['full'], 1); while (s.phase !== 'fight') run(s, ['full'], 1);
    expect(s.round).toBe(2); expect(s.f[1].meter).toBe(100);
  });
  it('tanpa aturan, hasilnya sama dengan simulasi biasa', () => {
    const a = fight('krok', 'pandu'), b = fight('krok', 'pandu'); run(a, [], 300, [IN.RIGHT, IN.LEFT]); for (let i = 0; i < 300; i++) step(b, [IN.RIGHT, IN.LEFT]);
    expect(a).toEqual(b);
  });
  it('semua babak selesai tanpa macet, dengan aturan dan AI-nya sendiri', () => {
    for (const hero of CHARACTER_IDS) for (const st of stagesOf(hero)) {
      const s = createMatch(hero, st.foe), ai = [new AiController(0, 1), new AiController(1, aiFor(st, 'biasa'))]; let t = 0;
      for (; s.phase !== 'matchEnd' && t < 60000; t++) { applyRules(st.rules, s); step(s, [ai[0].input(s), ai[1].input(s)]); for (const f of s.f) { expect(f.hp).toBeGreaterThanOrEqual(0); } }
      expect(s.phase).toBe('matchEnd');
    }
  }, 60000);
});

describe('kemajuan tersimpan', () => {
  it('data kosong, rusak, atau aneh menjadi awal baru yang sah', () => {
    for (const raw of [null, '', 'bukan json', '[]', '3', '{"heroes":5}', '{"last":"__proto__","level":"dewa","heroes":{"ragnar":{"stage":"9"},"krok":{"stage":1.5}}}']) {
      const s = parseSave(raw); expect(s.last).toBe('ragnar'); expect(s.level).toBe('biasa'); expect(Object.keys(s.heroes)).toEqual(CHARACTER_IDS); expect(s.heroes.ragnar.stage).toBe(0); expect(s.heroes.krok.stage).toBe(0);
    }
  });
  it('kemajuan yang sah dibaca kembali dan dibatasi', () => {
    const s = parseSave('{"last":"krok","level":"berat","heroes":{"krok":{"stage":4},"nox":{"stage":99},"aeris":{"stage":-3,"begun":true}}}');
    expect([s.last, s.level, s.heroes.krok, s.heroes.nox.stage, s.heroes.aeris]).toEqual(['krok', 'berat', { stage: 4, begun: true, shards: 0 }, STAGES, { stage: 0, begun: true, shards: 0 }]);
    expect(parseSave(JSON.stringify(s))).toEqual(s);
  });
});
