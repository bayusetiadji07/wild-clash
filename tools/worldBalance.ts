/** Menyetel kesulitan dunia jelajah: waktu, sisa nyawa, dan banyaknya tumbang sampai semua pecahan terkumpul. Pakai: npx tsx tools/worldBalance.ts [tingkat] */
import { CHARACTER_IDS } from '@wild-clash/shared';
import { REGIONS } from '../packages/client/src/world/maps.ts';
import { ALL_SHARDS, goalOf, kindsOf, questOf, toughness } from '../packages/client/src/world/quest.ts';
import { createWorld, revive, step, takenMask } from '../packages/client/src/world/sim.ts';
import { LEVEL_IDS } from '../packages/client/src/story/story.ts';
import { Bot } from './worldBot.ts';

/** Bermain sampai tiga pecahan terkumpul. */
export function explore(hero: string, chapter: number, level: (typeof LEVEL_IDS)[number], skill: number, limit = 60 * 60 * 8) {
  const w = createWorld({ hero, chapter, taken: 0, kinds: kindsOf(chapter), ...toughness(level, chapter) }), bot = new Bot(skill), q = questOf(hero, chapter);
  let falls = 0, low = w.hero.hp, down = 0;
  while (takenMask(w) !== ALL_SHARDS && w.tick < limit) {
    const { spot } = goalOf(hero, { ...q, rivals: [] }, q.boss, takenMask(w), w.hero);
    step(w, bot.input(w, spot));
    low = Math.min(low, w.hero.hp);
    if (w.hero.hp <= 0 && ++down > 90) { down = 0; falls++; revive(w); }
  }
  return { done: takenMask(w) === ALL_SHARDS, seconds: Math.round(w.tick / 60), falls, low, hp: w.hero.hp, w };
}
if (process.argv[1]?.endsWith('worldBalance.ts')) for (const level of process.argv[2] ? [process.argv[2] as (typeof LEVEL_IDS)[number]] : LEVEL_IDS) for (const skill of [0.2, 0.7]) {
  const rows = Array.from({ length: REGIONS }, (_, c) => CHARACTER_IDS.map((h) => explore(h, c, level, skill)));
  console.log(level.padEnd(7), `terampil ${skill}`, rows.map((r) => `${r.filter((x) => x.done).length}/${r.length} ${Math.round(r.reduce((a, x) => a + x.seconds, 0) / r.length)} dtk, tumbang ${r.reduce((a, x) => a + x.falls, 0)}, terendah ${Math.round(r.reduce((a, x) => a + x.low, 0) / r.length)}`).join(' | '));
}
