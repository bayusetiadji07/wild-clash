/** Turnamen AI lawan AI untuk memeriksa keseimbangan. Pakai: npx tsx tools/balance.ts [match per pasangan] [easy|normal|hard] */
import { AiController, CHARACTERS, CHARACTER_IDS, createMatch, step, type Difficulty } from '@wild-clash/shared';

export const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Peluang menang tiap petarung lawan yang lain; sisi kiri/kanan bergantian. */
export function tournament(n: number, level: Difficulty) {
  const rate: Record<string, Record<string, number>> = Object.fromEntries(CHARACTER_IDS.map((c) => [c, {}]));
  CHARACTER_IDS.forEach((a, i) => CHARACTER_IDS.slice(i + 1).forEach((b) => {
    let win = 0;
    for (let k = 0; k < n; k++) {
      const flip = k % 2, s = flip ? createMatch(b, a) : createMatch(a, b);
      const ai = [new AiController(0, level, rng(k * 7 + 1)), new AiController(1, level, rng(k * 7 + 4))];
      for (let t = 0; s.phase !== 'matchEnd' && t < 36000; t++) step(s, [ai[0].input(s), ai[1].input(s)]);
      win += s.winner < 0 ? 0.5 : s.winner === flip ? 1 : 0;
    }
    rate[a][b] = win / n; rate[b][a] = 1 - win / n;
  }));
  return rate;
}
if (process.argv[1]?.endsWith('balance.ts')) {
  const n = Number(process.argv[2] ?? 100);
  for (const level of (process.argv[3] ? [process.argv[3]] : ['normal', 'hard']) as Difficulty[]) {
    const r = tournament(n, level), pct = (v: number) => `${Math.round(v * 100)}%`.padStart(5);
    console.log(`\n${level}, ${n} match per pasangan\n${''.padEnd(10)}${CHARACTER_IDS.map((c) => c.slice(0, 8).padStart(9)).join('')}    rata-rata`);
    for (const a of CHARACTER_IDS) { const v = Object.values(r[a]); console.log(CHARACTERS[a].name.padEnd(10) + CHARACTER_IDS.map((b) => (a === b ? '-' : pct(r[a][b])).padStart(9)).join('') + `    ${pct(v.reduce((x, y) => x + y, 0) / v.length)}`); }
  }
}
