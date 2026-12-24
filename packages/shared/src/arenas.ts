/** Arena hanya mengubah suasana. Batas gerak, lantai, dan aturan sama di semua arena (ARENA_HALF di config.ts). */
export interface ArenaDef { id: string; name: string; blurb: string }
export const ARENAS: Record<string, ArenaDef> = {
  'jungle-temple': { id: 'jungle-temple', name: 'Jungle Temple', blurb: 'Pelataran kuil tua di hutan tropis, saat matahari rendah.' },
  'lava-kingdom': { id: 'lava-kingdom', name: 'Lava Kingdom', blurb: 'Balairung basal di atas danau lava, di kaki gunung berapi.' },
  'neon-city': { id: 'neon-city', name: 'Neon City', blurb: 'Atap gedung tinggi pada malam hari, dikelilingi papan neon dan kota berlapis.' },
  'frozen-mountain': { id: 'frozen-mountain', name: 'Frozen Mountain', blurb: 'Pelataran biara di pegunungan bersalju, dengan angin kencang dan cahaya dingin.' },
};
export const ARENA_IDS = Object.keys(ARENAS);
export const isArena = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(ARENAS, id);
