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
  /** Hantaman tanahnya memakai gada, jadi berbunyi besi, bukan kepalan. */
  slam?: MoveId[];
  /** Pusat tengkorak di atas sendi kepala dan jari-jarinya; dipakai supaya kepala besar tidak tembus lantai saat terbanting. */
  skull?: [number, number];
  /** Jurus yang menghantam tanah lebih dari sekali. */
  quakes?: Partial<Record<MoveId, number[]>>;
  /** Semburan cairan dari mulut: [tick awal, tick akhir]. */
  spit?: Partial<Record<MoveId, [number, number]>>;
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
  pandu: { aura: ['#ffe27a', '#ff8a12'], sheen: '#ffc08a', eye: '#5a2c08', voice: 1.9, skull: [0.14, 0.15], vortex: { special: [10, 31, 'tegak'] }, dragon: 'ultimate', cue: { throw: [[13, 'swingBig'], [41, 'gust']], special: [[14, 'gust'], [23, 'gust']], ultimate: [[24, 'gust'], [42, 'gust'], [63, 'roar']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handL', 'handR'], low: ['handR'], sweep: ['footR'], rise: ['handL', 'handR'], air: ['handR'], airKick: ['footR', 'footL'], special: ['handL', 'handR'], ultimate: ['handR', 'handL'], grab: [], throw: ['handR'] } },
  komo: { aura: ['#e6ff5a', '#3f9a1e'], sheen: '#e4d9a4', eye: '#6a4200', voice: 0.82, spit: { special: [15, 20] }, cue: { throw: [[16, 'swingBig'], [48, 'grab'], [69, 'snap']], special: [[14, 'spit']], ultimate: [[17, 'swingBig'], [32, 'swing'], [49, 'snap'], [66, 'swingBig']] }, striker: { light: ['handL'], light2: ['lowerArmR'], heavy: ['footL'], low: ['handR'], sweep: ['footR'], rise: ['handR'], air: ['handR'], airKick: ['footR'], special: ['jaw'], ultimate: ['handR', 'tail4'], grab: [], throw: ['jaw'] } },
  badra: { aura: ['#ffc79a', '#a8401c'], sheen: '#e6cfc6', eye: '#5a2408', voice: 0.6, quake: { sweep: 14, throw: 62 }, quakes: { ultimate: [25, 47, 87] }, cue: { throw: [[38, 'swingBig']], special: [[8, 'swingBig']], ultimate: [[58, 'swingBig']] }, striker: { light: ['handL'], light2: ['handL', 'handR'], heavy: ['upperArmL', 'lowerArmL'], low: ['handR'], sweep: ['footR'], rise: ['head'], air: ['spine'], airKick: ['footL', 'footR'], special: ['head', 'upperArmL'], ultimate: ['footL', 'footR'], grab: [], throw: [] } },
  mao: { aura: ['#ffe14a', '#d9631a'], sheen: '#ffc48a', eye: '#5a3a1c', voice: 0.94, skull: [0.12, 0.22], quake: { throw: 46 }, gust: { ultimate: [[77, 'maju'], [81, 'maju']] }, cue: { throw: [[24, 'swingBig']], special: [[20, 'swingBig']], ultimate: [[17, 'swing'], [33, 'swing'], [49, 'swingBig'], [70, 'roar']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['footR'], low: ['handR'], sweep: ['footR'], rise: ['handL'], air: ['handL', 'handR'], airKick: ['footL'], special: ['handR'], ultimate: ['handL', 'handR'], grab: [], throw: [] } },
  king: { aura: ['#c9d2ff', '#4a52d8'], sheen: '#ffe6d2', eye: '#3a2020', voice: 1.45, skull: [0.215, 0.2], slam: ['special', 'ultimate'], quake: { special: 25, ultimate: 88, throw: 28 }, vortex: { ultimate: [36, 70, 'tegak'] }, cue: { throw: [[24, 'swingBig'], [40, 'swing'], [50, 'swing'], [61, 'swingBig']], special: [[8, 'grab'], [20, 'swingBig']], ultimate: [[17, 'swingBig'], [30, 'grab'], [44, 'gust'], [58, 'gust'], [83, 'swingBig']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handR'], low: ['handL'], sweep: ['footR'], rise: ['handR'], air: ['handR'], airKick: ['footL', 'footR'], special: ['hammerTipR'], ultimate: ['hammerTipL', 'hammerTipR'], grab: [], throw: ['handR', 'handL'] } },
  sisik: { aura: ['#ffd98a', '#a8631c'], sheen: '#ffe2a8', eye: '#5a3212', voice: 0.88, skull: [0.13, 0.14], quake: { heavy: 16, throw: 58 }, quakes: { ultimate: [77] }, vortex: { special: [8, 26, 'rebah'], ultimate: [15, 54, 'rebah'] }, cue: { throw: [[16, 'roll'], [35, 'swingBig']], special: [[7, 'roll']], ultimate: [[15, 'roll'], [41, 'roll'], [73, 'snap']] }, striker: { light: ['handL'], light2: ['handR'], heavy: ['tail3', 'tail4'], low: ['handL'], sweep: ['tail3', 'tail4'], rise: ['handR'], air: ['handL', 'handR'], airKick: ['chest', 'hips'], special: ['chest', 'hips'], ultimate: ['chest', 'hips'], grab: [], throw: [] } },
  cili: { aura: ['#ff9ad0', '#d9287f'], sheen: '#ffe0b8', eye: '#5a2a10', voice: 1.38, skull: [0.13, 0.13], gust: { ultimate: [[80, 'maju']] }, vortex: { special: [13, 26, 'tegak'], ultimate: [16, 50, 'tegak'] }, cue: { throw: [[14, 'swing'], [30, 'swingBig']], special: [[3, 'swing'], [15, 'swingBig']], ultimate: [[17, 'swing'], [31, 'swing'], [44, 'swing'], [57, 'swing'], [72, 'swingBig']] }, striker: { light: ['footL'], light2: ['footR'], heavy: ['footR'], low: ['footL'], sweep: ['footR'], rise: ['footL'], air: ['shinL', 'shinR'], airKick: ['footL', 'footR'], special: ['footR'], ultimate: ['footL', 'footR'], grab: [], throw: [] } },
  kasu: { aura: ['#6fd2ff', '#1f5bd8'], sheen: '#a8c4ff', eye: '#8a3a08', voice: 0.76, skull: [0.09, 0.17], quake: { throw: 66 }, quakes: { ultimate: [88] }, gust: { ultimate: [[82, 'bawah'], [86, 'maju']] }, cue: { throw: [[20, 'swingBig'], [46, 'swingBig']], special: [[5, 'swing'], [12, 'snap'], [20, 'snap']], ultimate: [[18, 'swingBig'], [34, 'swing'], [45, 'swing'], [56, 'swingBig'], [68, 'swingBig']] }, striker: { light: ['footL'], light2: ['footR'], heavy: ['footL'], low: ['footR'], sweep: ['footR'], rise: ['footL'], air: ['shinL', 'shinR'], airKick: ['footL'], special: ['footL', 'footR'], ultimate: ['footL', 'footR'], grab: [], throw: [] } },
};
