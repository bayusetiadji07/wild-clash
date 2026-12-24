/**
 * Angka kemenangan bot di tiap babak Petualangan, untuk menyetel tanjakannya.
 * Pakai: npx tsx tools/storyBalance.ts [kekuatan bot 0-2] [santai|biasa|berat] [ulangan per petarung]
 */
import { AiController, CHARACTER_IDS, createMatch, step } from '@wild-clash/shared';
import { rng } from './balance.ts';
import { STAGES, aiFor, applyRules, stagesOf, type Level } from '../packages/client/src/story/story.ts';

const bot = Number(process.argv[2] ?? 1), level = (process.argv[3] ?? 'biasa') as Level, n = Number(process.argv[4] ?? 8);
const win = Array(STAGES).fill(0), secs = Array(STAGES).fill(0), by: Record<string, number> = {};
let seed = 1;
for (const hero of CHARACTER_IDS) stagesOf(hero).forEach((st, i) => {
  for (let k = 0; k < n; k++) {
    const s = createMatch(hero, st.foe), ai = [new AiController(0, bot, rng(seed++)), new AiController(1, aiFor(st, level), rng(seed++))];
    let t = 0;
    for (; s.phase !== 'matchEnd' && t < 60000; t++) { applyRules(st.rules, s); step(s, [ai[0].input(s), ai[1].input(s)]); }
    if (s.winner === 0) { win[i]++; by[hero] = (by[hero] ?? 0) + 1; }
    secs[i] += t / 60;
  }
});
const all = CHARACTER_IDS.length * n;
console.log(`bot ${bot}, ${level}: ${win.map((w) => `${Math.round((w / all) * 100)}%`).join(' ')} | per petarung ${CHARACTER_IDS.map((c) => `${c} ${Math.round(((by[c] ?? 0) / (n * STAGES)) * 100)}`).join(' ')} | detik ${secs.map((x) => Math.round(x / all)).join(' ')}`);
