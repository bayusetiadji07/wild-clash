/** Tujuan di tiap wilayah: kumpulkan pecahan lonceng dan kalahkan petarung setempat, baru gerbang bos terbuka. */
import { CHAPTERS, LEVELS, foeName, stagesOf, type Level } from '../story/story.ts';
import { gapOf, region, type Spot } from './maps.ts';

export const SHARDS = 3;
export const ALL_SHARDS = (1 << SHARDS) - 1;
export interface Rival { stage: number; spot: Spot; char: string; shade: boolean }
export interface Quest { chapter: number; /** Babak cerita yang ditemui di dunia, berurutan. */ rivals: Rival[]; /** Babak di balik gerbang. */ boss: number }
export function questOf(hero: string, chapter: number): Quest {
  const all = stagesOf(hero), own = all.flatMap((s, i) => (s.chapter === chapter ? [i] : [])), r = region(chapter);
  return { chapter, rivals: own.slice(0, -1).map((stage, k) => ({ stage, spot: r.rivals[k], char: all[stage].foe, shade: all[stage].kind !== 'foe' })), boss: own.at(-1)! };
}
/** Bayangan yang berkeliaran memakai wujud petarung setempat. */
export const kindsOf = (chapter: number) => CHAPTERS[chapter].foes as string[];
/** Kekuatan bayangan menurut tingkat kesulitan dan bab. */
export function toughness(level: Level, chapter: number) {
  const { from, to } = LEVELS[level], k = from + (to - from) * (chapter / 3);
  return { force: Math.max(0.4, Math.min(1.9, 0.85 + k * 0.5)), nerve: Math.max(0.1, Math.min(1, 0.42 + k * 0.38)) };
}
/** Bayangan yang sudah dikalahkan lenyap, sampai wilayahnya tamat dan boleh diulang. Petarung lain tetap di tempatnya. */
export const present = (q: Quest, stage: number, r: Rival) => !r.shade || stage <= r.stage || stage > q.boss;
export const popcount = (m: number) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
/** @param stage babak yang sudah dicapai pemain. */
export const gateOpen = (q: Quest, stage: number, mask: number) => stage >= q.boss && (mask & ALL_SHARDS) === ALL_SHARDS;

export interface Goal { text: string; spot: Spot }
export function goalOf(hero: string, q: Quest, stage: number, mask: number, from: Spot): Goal {
  const r = region(q.chapter), bell = CHAPTERS[q.chapter].bell;
  if (stage > q.boss) return { text: `${bell} sudah berbunyi. Jelajahi sesukamu, atau tantang lagi petarung di sini.`, spot: r.gate };
  if (gateOpen(q, stage, mask)) return { text: `Gerbang ${bell} terbuka. Bosnya menunggu di dalam.`, spot: r.gate };
  const rival = q.rivals.find((x) => x.stage === stage), left = r.shards.filter((_, i) => !(mask & (1 << i))).sort((a, b) => gapOf(a, from) - gapOf(b, from))[0];
  if (left && (!rival || gapOf(left, from) <= gapOf(rival.spot, from))) return { text: 'Kalahkan bayangan penjaga, lalu ambil pecahan loncengnya.', spot: left };
  return { text: `Temui ${foeName(stagesOf(hero)[stage])} dan kalahkan dalam duel.`, spot: rival!.spot };
}
/** Yang bisa diajak bicara atau dimasuki dari tempat berdiri sekarang. */
export function doorAt(q: Quest, stage: number, mask: number, from: Spot): number | null {
  for (const x of q.rivals) if (x.stage <= stage && present(q, stage, x) && gapOf(x.spot, from) < 2.8) return x.stage;
  return gateOpen(q, stage, mask) && gapOf(region(q.chapter).gate, from) < 4.2 ? q.boss : null;
}
/** Penjelasan saat berdiri di depan sesuatu yang belum bisa dibuka. */
export function lockAt(hero: string, q: Quest, stage: number, mask: number, from: Spot): string | null {
  const next = q.rivals.find((x) => x.stage >= stage), name = next && foeName(stagesOf(hero)[next.stage]);
  if (q.rivals.some((x) => x.stage > stage && gapOf(x.spot, from) < 2.8)) return `Kalahkan ${name} dulu.`;
  if (gateOpen(q, stage, mask) || gapOf(region(q.chapter).gate, from) > 5) return null;
  const left = SHARDS - popcount(mask & ALL_SHARDS), need = [left && `${left} pecahan lonceng lagi`, next && `kemenangan atas ${name}`].filter(Boolean);
  return `Gerbang masih tersegel. Butuh ${need.join(' dan ')}.`;
}
