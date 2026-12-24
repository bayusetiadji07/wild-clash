/** Tampilan tiap petarung di luar GLB: warna efek, bulu, mata, suara, dan bagian tubuh yang memukul. */
import type { MoveId } from '@wild-clash/shared';
import type { Sfx } from './audio.ts';

export interface Look {
  /** [panas, dalam] untuk percikan dan jejak energi. */
  aura: [string, string];
  sheen: string; eye: string;
  /** Pengali nada geraman dan jurus. */
  voice: number;
  /** Paling banyak dua sendi per jurus. */
  striker: Record<MoveId, string[]>;
  /** Jurus yang menghantam tanah: tick hantamannya memunculkan gelombang dan debu. */
  quake?: Partial<Record<MoveId, number>>;
  /** twin = bayangan ilusi ikut menyerang; shade = tubuh menghilang menjadi bayangan pada rentang tick di vanish. */
  illusion?: 'twin' | 'shade';
  vanish?: Partial<Record<MoveId, [number, number][]>>;
  /** Gelombang angin: [tick, arah]. */
  gust?: Partial<Record<MoveId, [number, 'maju' | 'bawah'][]>>;
  /** Pusaran energi: [tick awal, tick akhir, poros]. tegak = badan berputar berdiri, rebah = berguling. */
  vortex?: Partial<Record<MoveId, [number, number, 'tegak' | 'rebah']>>;
  /** Jurus yang memanggil roh naga. */
  dragon?: MoveId;
  /** Bunyi tambahan pada tick tertentu. */
  cue?: Partial<Record<MoveId, [number, Sfx][]>>;
}
export const LOOKS: Record<string, Look> = {
  ragnar: { aura: ['#ffb02e', '#ff3d0a'], sheen: '#ffb067', eye: '#7a4a00', voice: 1, cue: { throw: [[41, 'swingBig']] }, striker: { light: ['handL'], light2: ['lowerArmR'], heavy: ['footR'], low: ['handR'], sweep: ['footR'], rise: ['lowerArmR'], air: ['lowerArmR'], airKick: ['shinR'], special: ['handR'], ultimate: ['handL', 'handR'], grab: [], throw: ['shinR'] } },
  fenrir: { aura: ['#a9f1ff', '#2a6bff'], sheen: '#9ed7ff', eye: '#0a6a86', voice: 1.3, cue: { throw: [[10, 'swing'], [25, 'swingBig']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['footL'], low: ['handL'], sweep: ['footR'], rise: ['footL'], air: ['handR'], airKick: ['footL'], special: ['handR'], ultimate: ['handR', 'footR'], grab: [], throw: ['footR', 'footL'] } },
  brutus: { aura: ['#e4ff8a', '#3f9e2a'], sheen: '#a9b8c9', eye: '#7a3c00', voice: 0.68, quake: { special: 18, ultimate: 62, throw: 48 }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handR'], low: ['handL'], sweep: ['handR'], rise: ['handL'], air: ['handL', 'handR'], airKick: ['footL', 'footR'], special: ['handL', 'handR'], ultimate: ['handR'], grab: [], throw: [] } },
  kitsune: { aura: ['#ffb3f4', '#8a2bff'], sheen: '#ffd9ec', eye: '#8a5a00', voice: 1.75, illusion: 'twin', cue: { throw: [[22, 'swingBig']] }, striker: { light: ['handL'], light2: ['footR'], heavy: ['tail4', 'tail3'], low: ['handL'], sweep: ['tail4', 'tail3'], rise: ['footR', 'tail4'], air: ['handR'], airKick: ['footR'], special: ['handR', 'handL'], ultimate: ['handR', 'tail4'], grab: [], throw: [] } },
  nox: { aura: ['#ff6b86', '#a3062c'], sheen: '#8f9bff', eye: '#7c8c00', voice: 1.15, illusion: 'shade', vanish: { special: [[4, 10]], ultimate: [[14, 19], [31, 36]], throw: [[9, 15]] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handR'], low: ['handL'], sweep: ['footR'], rise: ['handR'], air: ['handL', 'handR'], airKick: ['footR'], special: ['handR', 'handL'], ultimate: ['handR', 'handL'], grab: [], throw: [] } },
  aeris: { aura: ['#c8fff0', '#12b59a'], sheen: '#ffe2b0', eye: '#8a5200', voice: 2.1, quake: { ultimate: 57 }, cue: { throw: [[38, 'swingBig']] }, gust: { special: [[16, 'maju'], [21, 'maju']], ultimate: [[31, 'bawah'], [42, 'bawah']], throw: [[13, 'bawah'], [22, 'bawah']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['footR'], low: ['handL'], sweep: ['footR'], rise: ['footL', 'footR'], air: ['handR'], airKick: ['footL', 'footR'], special: ['handL', 'handR'], ultimate: ['handL', 'footR'], grab: [], throw: [] } },
  krok: { aura: ['#9cc2ff', '#1f4fe0'], sheen: '#d8e6a0', eye: '#7a5200', voice: 0.56, quake: { ultimate: 65 }, vortex: { ultimate: [26, 58, 'rebah'] }, cue: { throw: [[9, 'snap'], [24, 'swingBig'], [38, 'gust'], [50, 'gust'], [62, 'swingBig']], special: [[25, 'snap'], [40, 'snap']], ultimate: [[22, 'snap'], [36, 'gust'], [50, 'gust']] }, striker: { light: ['handL'], light2: ['head'], heavy: ['handR'], low: ['handL'], sweep: ['tail4'], rise: ['jaw', 'head'], air: ['chest'], airKick: ['footL', 'footR'], special: ['jaw', 'head'], ultimate: ['jaw', 'tail4'], grab: [], throw: [] } },
  pandu: { aura: ['#ffe27a', '#ff8a12'], sheen: '#ffc08a', eye: '#5a2c08', voice: 1.9, vortex: { special: [10, 31, 'tegak'] }, dragon: 'ultimate', cue: { throw: [[13, 'swingBig'], [41, 'gust']], special: [[14, 'gust'], [23, 'gust']], ultimate: [[24, 'gust'], [42, 'gust'], [63, 'roar']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handL', 'handR'], low: ['handR'], sweep: ['footR'], rise: ['handL', 'handR'], air: ['handR'], airKick: ['footR', 'footL'], special: ['handL', 'handR'], ultimate: ['handR', 'handL'], grab: [], throw: ['handR'] } },
};
