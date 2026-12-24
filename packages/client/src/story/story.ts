/** Petualangan: urutan babak, aturan khusus, tingkat kesulitan, dan kemajuan yang tersimpan di browser. Tanpa DOM dan tanpa Babylon. */
import { ARENA_HALF, CHARACTERS, CHARACTER_IDS, MAX_METER, TICK_RATE, type MatchState } from '@wild-clash/shared';
import { BOSS_HINT, FINALE, FOES, INTRO, SHADOW_HINT, TALES, type Line } from './script.ts';

/** Aturan tambahan di atas simulasi. Hanya dipakai di sini; match online dan Training tidak mengenalnya. */
export type Rule = 'charge' | 'wind' | 'heat' | 'full';
export const RULES: Record<Rule, { name: string; text: string }> = {
  charge: { name: 'Meter terisi sendiri', text: 'Listrik kota mengisi meter kedua petarung, juga saat tidak menyerang.' },
  wind: { name: 'Angin gunung', text: 'Angin mendorong kedua petarung, bergantian ke kiri dan ke kanan.' },
  heat: { name: 'Tepi membara', text: 'Lantai di kedua ujung arena membakar siapa pun yang berdiri di atasnya.' },
  full: { name: 'Bayangan bermeter penuh', text: 'Bayangan memulai tiap ronde dengan meter penuh.' },
};

interface Chapter { arena: string; bell: string; foes: [string, string]; rules: Rule[]; toll: Line[] }
export const CHAPTERS: Chapter[] = [
  { arena: 'jungle-temple', bell: 'Lonceng Akar', foes: ['ragnar', 'krok'], rules: [], toll: [
    { who: null, text: '{hero} memukul Lonceng Akar. Burung kembali bersuara, dan bayangan pohon menempel lagi di tanah.', bell: true },
    { who: null, text: 'Di jalan setapak, ada bayangan tanpa pemilik yang bergerak ke arah kota.' }] },
  { arena: 'neon-city', bell: 'Lonceng Cahaya', foes: ['kitsune', 'nox'], rules: ['charge'], toll: [
    { who: null, text: 'Lonceng Cahaya berdentang di atas lalu lintas. Satu per satu papan neon menyala.', bell: true },
    { who: null, text: 'Di kaca gedung seberang, bayangan {hero} menunjuk ke gunung bersalju, lalu lenyap.' }] },
  { arena: 'frozen-mountain', bell: 'Lonceng Salju', foes: ['fenrir', 'pandu'], rules: ['wind'], toll: [
    { who: null, text: 'Lonceng Salju menjawab dari menaranya. Angin berhenti sebentar, cukup untuk mendengar tiga lonceng bersahutan.', bell: true },
    { who: null, text: 'Tinggal satu lagi. Asap gunungnya kelihatan dari sini.' }] },
  { arena: 'lava-kingdom', bell: 'Lonceng Api', foes: ['aeris', 'brutus'], rules: ['heat'], toll: [
    { who: null, text: 'Di ujung balairung tergantung Lonceng Api. Di bawahnya duduk sesuatu dengan wajah {hero}.' }] },
];

export interface Stage { chapter: number; arena: string; foe: string; kind: 'foe' | 'shadow' | 'boss'; rules: Rule[]; hint: string; steep: number }
/** Tanjakan babak, 0 = pertama, 1 = bos. */
const RAMP = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 1];
/** Kekuatan AI di babak pertama dan di bos: 0 = mudah, 1 = sedang, 2 = sulit. Disetel dengan tools/storyBalance.ts. */
export const LEVELS = { santai: { name: 'Santai', from: -0.9, to: -0.05 }, biasa: { name: 'Biasa', from: -0.2, to: 1.05 }, berat: { name: 'Berat', from: 0.5, to: 1.9 } } as const;
export type Level = keyof typeof LEVELS;
export const LEVEL_IDS = Object.keys(LEVELS) as Level[];

/** Tujuh petarung lain ditemui di rumahnya. Di rumah pemain sendiri, bayangannyalah yang menunggu lebih dulu. */
export function stagesOf(hero: string): Stage[] {
  const out: Omit<Stage, 'steep'>[] = CHAPTERS.flatMap((c, chapter) => {
    const foe = (id: string): Omit<Stage, 'steep'> => ({ chapter, arena: c.arena, foe: id, kind: 'foe', rules: c.rules, hint: FOES[id].hint });
    return c.foes.includes(hero)
      ? [{ chapter, arena: c.arena, foe: hero, kind: 'shadow' as const, rules: c.rules, hint: SHADOW_HINT }, foe(c.foes.find((x) => x !== hero)!)]
      : c.foes.map(foe);
  });
  const last = CHAPTERS.length - 1;
  out.push({ chapter: last, arena: CHAPTERS[last].arena, foe: hero, kind: 'boss', rules: ['heat', 'full'], hint: BOSS_HINT });
  return out.map((s, i) => ({ ...s, steep: RAMP[i] }));
}
export const STAGES = RAMP.length;
export const aiFor = (s: Stage, level: Level) => LEVELS[level].from + (LEVELS[level].to - LEVELS[level].from) * s.steep;
export const foeName = (s: Stage) => (s.kind === 'foe' ? CHARACTERS[s.foe].name : `Bayangan ${CHARACTERS[s.foe].name}`);

const fill = (hero: string, l: Line[]) => l.map((x) => ({ ...x, text: x.text.replaceAll('{hero}', CHARACTERS[hero].name) }));
export const prologue = (hero: string) => fill(hero, [...INTRO, ...TALES[hero].prologue]);
export function before(hero: string, i: number): Line[] {
  const s = stagesOf(hero)[i], t = TALES[hero];
  if (s.kind !== 'foe') return fill(hero, (s.kind === 'boss' ? t.boss : t.meet)[0]);
  return fill(hero, [{ who: 'foe', text: FOES[s.foe].open }, { who: 'hero', text: t.reply[s.foe] }]);
}
export function after(hero: string, i: number): Line[] {
  const all = stagesOf(hero), s = all[i], t = TALES[hero];
  if (s.kind === 'boss') return fill(hero, t.boss[1]);
  const said: Line[] = s.kind === 'shadow' ? t.meet[1] : FOES[s.foe].lose.map((text) => ({ who: 'foe', text }));
  return fill(hero, all[i + 1].chapter !== s.chapter || all[i + 1].kind === 'boss' ? [...said, ...CHAPTERS[s.chapter].toll] : said);
}
export const epilogue = (hero: string) => fill(hero, [FINALE, ...TALES[hero].end]);

/* ---------- aturan ---------- */
const CHARGE_SECONDS = 16; // dari kosong sampai penuh
const WIND = { calm: 4 * TICK_RATE, blow: 2.5 * TICK_RATE, speed: 1.3 };
export const HEAT_X = ARENA_HALF - 1.4;
const HEAT_EVERY = 4; // tick per 1 HP

/** Angin saat ini, -1 (ke kiri) sampai 1 (ke kanan). Tiap ronde mulai dengan tenang. */
export function galeAt(s: MatchState) {
  if (s.phase !== 'fight') return 0;
  const len = WIND.calm + WIND.blow, k = Math.floor(s.phaseT / len), t = s.phaseT - k * len - WIND.calm;
  return t <= 0 ? 0 : Math.min(1, t / 20, (WIND.blow - t) / 20) * (k % 2 ? -1 : 1);
}
export const inHeat = (s: MatchState, i: number) => s.phase === 'fight' && !s.sudden && s.f[i].y <= 0 && Math.abs(s.f[i].x) > HEAT_X;

/** Dijalankan tepat sebelum tiap tick simulasi. Petarung 1 adalah lawan. */
export function applyRules(rules: readonly Rule[], s: MatchState) {
  if (rules.includes('full') && s.phase === 'intro') s.f[1].meter = MAX_METER;
  if (s.phase !== 'fight' || s.hitstop > 0) return;
  if (rules.includes('charge')) for (const f of s.f) f.meter = Math.min(MAX_METER, f.meter + MAX_METER / (CHARGE_SECONDS * TICK_RATE));
  if (rules.includes('wind')) { const g = galeAt(s) * WIND.speed / TICK_RATE; for (const f of s.f) if (f.status !== 'grabbed') f.x += g; } // batas arena ditegakkan simulasi
  if (rules.includes('heat') && s.phaseT % HEAT_EVERY === 0) s.f.forEach((f, i) => { if (inHeat(s, i)) f.hp = Math.max(1, f.hp - 1); }); // membakar, tetapi tidak meng-KO
}

/* ---------- kemajuan ---------- */
/** `shards` = bit pecahan lonceng yang sudah diambil di wilayah yang sedang dijalani. */
export interface Progress { stage: number; begun: boolean; shards: number }
export interface Save { last: string; level: Level; heroes: Record<string, Progress> }
const KEY = 'wc.story';
/** Isi penyimpanan browser bisa rusak atau dari versi lain, jadi tiap bagian diperiksa. */
export function parseSave(raw: string | null): Save {
  let d: any = null;
  try { d = JSON.parse(raw ?? 'null'); } catch { /* mulai baru */ }
  const heroes = Object.fromEntries(CHARACTER_IDS.map((id) => {
    const p = d?.heroes?.[id], stage = Number.isInteger(p?.stage) ? Math.max(0, Math.min(STAGES, p.stage)) : 0;
    const shards = Number.isInteger(p?.shards) && p.shards >= 0 && p.shards < 8 ? p.shards : 0;
    return [id, { stage, begun: stage > 0 || p?.begun === true, shards }];
  }));
  return { last: CHARACTER_IDS.includes(d?.last) ? d.last : CHARACTER_IDS[0], level: LEVEL_IDS.includes(d?.level) ? d.level : 'biasa', heroes };
}
export const loadSave = () => { try { return parseSave(localStorage.getItem(KEY)); } catch { return parseSave(null); } };
/** `false` bila browser menolak menyimpan, misalnya mode penyamaran yang ketat. */
export const storeSave = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } };
