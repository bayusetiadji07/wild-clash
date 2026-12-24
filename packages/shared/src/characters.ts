/** Data petarung: semua angka combat ada di sini supaya mudah diseimbangkan dan diuji. */
export type MoveId = 'light' | 'light2' | 'heavy' | 'air' | 'special' | 'ultimate' | 'grab';

/** Kotak 3D relatif terhadap petarung. x = arah hadap. h* = setengah ukuran. */
export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number }

export interface HitWindow {
  from: number; // tick pertama yang aktif, inklusif
  to: number; // tick terakhir yang aktif, inklusif
  box: Box;
  damage: number;
  hitstun: number;
  blockstun: number;
  push: number; // kecepatan dorong ke lawan
  launch?: number; // kecepatan vertikal; lawan terlempar lalu knockdown
  hitstop: number;
  strong?: boolean;
}

export interface Move {
  id: MoveId;
  label: string;
  total: number;
  startup: number; // = hits[0].from
  hits: HitWindow[];
  meterCost: number;
  /** Dorongan maju: [tick awal, tick akhir, kecepatan] */
  drive?: [number, number, number][];
  /** Lompatan kecil saat tick tertentu: [tick, kecepatan vertikal] */
  hop?: [number, number];
  passThrough?: boolean; // tidak bertabrakan dengan badan lawan
  invuln?: [number, number];
  cancels: MoveId[]; // hanya sah setelah mengenai / diblok
  chip: number;
  unblockable?: boolean;
}

export interface CharacterDef {
  id: string;
  name: string;
  species: string;
  style: string;
  blurb: string;
  stats: { power: number; speed: number; reach: number; technique: number };
  walk: number;
  back: number;
  run: number;
  jump: number;
  weight: number;
  moves: Record<MoveId, Move>;
}

const box = (x: number, y: number, hx: number, hy: number, hz = 0.3): Box => ({ x, y, z: 0, hx, hy, hz });

type Raw = Omit<Move, 'startup' | 'id'>;
const mv = (id: MoveId, m: Raw): Move => ({ id, startup: m.hits[0].from, ...m });

const ragnar: CharacterDef = {
  id: 'ragnar', name: 'Ragnar', species: 'Harimau', style: 'Muay Thai',
  blurb: 'Seimbang di semua jarak. Lutut dan siku yang menghukum lawan ceroboh.',
  stats: { power: 7, speed: 6, reach: 7, technique: 6 },
  walk: 2.5, back: 2.0, run: 5.4, jump: 9.4, weight: 1,
  moves: {
    light: mv('light', {
      label: 'Jab', total: 20, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'special', 'ultimate'],
      drive: [[2, 6, 1.6]],
      hits: [{ from: 5, to: 7, box: box(0.72, 1.42, 0.34, 0.14), damage: 40, hitstun: 17, blockstun: 11, push: 2.2, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Siku', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'special', 'ultimate'],
      drive: [[2, 8, 2.4]],
      hits: [{ from: 7, to: 9, box: box(0.62, 1.42, 0.36, 0.2), damage: 51, hitstun: 20, blockstun: 13, push: 2.8, hitstop: 6 }],
    }),
    heavy: mv('heavy', {
      label: 'Tendangan sabit', total: 42, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 14, 2.2]],
      hits: [{ from: 14, to: 17, box: box(0.88, 1.25, 0.46, 0.26), damage: 97, hitstun: 25, blockstun: 18, push: 5.2, hitstop: 9, strong: true }],
    }),
    air: mv('air', {
      label: 'Lutut terbang', total: 30, meterCost: 0, chip: 0, cancels: [],
      hits: [{ from: 6, to: 16, box: box(0.48, 0.78, 0.38, 0.36), damage: 66, hitstun: 22, blockstun: 14, push: 3.0, hitstop: 7 }],
    }),
    special: mv('special', {
      label: 'Tiger Flame Strike', total: 50, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[8, 17, 5.4]],
      hits: [{ from: 13, to: 18, box: box(0.68, 1.35, 0.46, 0.5), damage: 138, hitstun: 30, blockstun: 22, push: 3.6, launch: 7.4, hitstop: 11, strong: true }],
    }),
    ultimate: mv('ultimate', {
      label: 'King of the Jungle', total: 92, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 20],
      drive: [[18, 25, 9], [34, 38, 3], [52, 60, 4]],
      hits: [
        { from: 20, to: 25, box: box(0.75, 1.3, 0.55, 0.4), damage: 70, hitstun: 30, blockstun: 20, push: 1.4, hitstop: 8 },
        { from: 38, to: 41, box: box(0.8, 1.3, 0.6, 0.4), damage: 80, hitstun: 34, blockstun: 20, push: 1.6, hitstop: 8 },
        { from: 60, to: 65, box: box(0.85, 1.3, 0.65, 0.6), damage: 190, hitstun: 40, blockstun: 26, push: 6.5, launch: 9, hitstop: 18, strong: true },
      ],
    }),
    grab: mv('grab', {
      label: 'Clinch lempar', total: 36, meterCost: 0, chip: 0, cancels: [], unblockable: true,
      hits: [{ from: 6, to: 8, box: box(0.55, 1.2, 0.3, 0.4), damage: 120, hitstun: 0, blockstun: 0, push: 4.2, launch: 5.4, hitstop: 6, strong: true }],
    }),
  },
};

const fenrir: CharacterDef = {
  id: 'fenrir', name: 'Fenrir', species: 'Serigala', style: 'Kickboxing',
  blurb: 'Cepat dan sulit dikunci. Pukulan ringan, tekanan tanpa jeda.',
  stats: { power: 5, speed: 9, reach: 6, technique: 7 },
  walk: 3.0, back: 2.5, run: 6.6, jump: 9.9, weight: 0.92,
  moves: {
    light: mv('light', {
      label: 'Jab kilat', total: 17, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'special', 'ultimate'],
      drive: [[1, 5, 2.0]],
      hits: [{ from: 4, to: 6, box: box(0.68, 1.42, 0.32, 0.14), damage: 35, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Cross', total: 22, meterCost: 0, chip: 0, cancels: ['heavy', 'special', 'ultimate'],
      drive: [[2, 7, 2.8]],
      hits: [{ from: 6, to: 8, box: box(0.72, 1.42, 0.36, 0.16), damage: 45, hitstun: 19, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Side kick', total: 36, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 11, 3.0]],
      hits: [{ from: 11, to: 14, box: box(0.9, 1.12, 0.44, 0.22), damage: 88, hitstun: 23, blockstun: 16, push: 5.6, hitstop: 8, strong: true }],
    }),
    air: mv('air', {
      label: 'Tendangan udara', total: 28, meterCost: 0, chip: 0, cancels: [],
      hits: [{ from: 5, to: 14, box: box(0.58, 0.72, 0.42, 0.32), damage: 56, hitstun: 21, blockstun: 13, push: 2.8, hitstop: 6 }],
    }),
    special: mv('special', {
      label: 'Shadow Dash', total: 44, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[10, 20, 13]], passThrough: true, invuln: [8, 14],
      hits: [{ from: 11, to: 19, box: box(0.3, 1.15, 0.5, 0.5), damage: 126, hitstun: 34, blockstun: 20, push: -1.2, launch: 5.6, hitstop: 9, strong: true }],
    }),
    ultimate: mv('ultimate', {
      label: 'Lunar Execution', total: 96, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 18],
      drive: [[16, 24, 10], [30, 34, 3], [40, 44, 3], [58, 64, 4]],
      hits: [
        { from: 18, to: 24, box: box(0.7, 1.3, 0.55, 0.4), damage: 55, hitstun: 26, blockstun: 18, push: 1.2, hitstop: 6 },
        { from: 34, to: 37, box: box(0.75, 1.3, 0.6, 0.4), damage: 55, hitstun: 26, blockstun: 18, push: 1.2, hitstop: 6 },
        { from: 44, to: 47, box: box(0.75, 1.2, 0.6, 0.4), damage: 55, hitstun: 32, blockstun: 18, push: 1.2, hitstop: 6 },
        { from: 64, to: 69, box: box(0.8, 1.3, 0.65, 0.65), damage: 165, hitstun: 40, blockstun: 26, push: 6, launch: 9.6, hitstop: 18, strong: true },
      ],
    }),
    grab: mv('grab', {
      label: 'Sapuan jatuh', total: 34, meterCost: 0, chip: 0, cancels: [], unblockable: true,
      hits: [{ from: 5, to: 7, box: box(0.52, 1.2, 0.28, 0.4), damage: 114, hitstun: 0, blockstun: 0, push: 4.6, launch: 5.0, hitstop: 6, strong: true }],
    }),
  },
};

const brutus: CharacterDef = {
  id: 'brutus', name: 'Brutus', species: 'Gorila', style: 'Boxing',
  blurb: 'Lambat, tetapi setiap pukulannya mahal. Hantaman tanahnya menyapu jauh; lompati, jangan ditahan.',
  stats: { power: 10, speed: 3, reach: 8, technique: 4 },
  walk: 2.1, back: 1.7, run: 4.6, jump: 8.7, weight: 1.15,
  moves: {
    light: mv('light', {
      label: 'Jab berat', total: 23, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'special', 'ultimate'],
      drive: [[2, 7, 1.7]],
      hits: [{ from: 6, to: 8, box: box(0.8, 1.42, 0.38, 0.15), damage: 46, hitstun: 18, blockstun: 12, push: 2.4, hitstop: 6 }],
    }),
    light2: mv('light2', {
      label: 'Hook', total: 28, meterCost: 0, chip: 0, cancels: ['heavy', 'special', 'ultimate'],
      drive: [[2, 9, 2.4]],
      hits: [{ from: 9, to: 11, box: box(0.72, 1.42, 0.4, 0.2), damage: 58, hitstun: 24, blockstun: 14, push: 2.6, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Uppercut', total: 48, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[8, 17, 2.6]],
      hits: [{ from: 17, to: 21, box: box(0.78, 1.4, 0.42, 0.42), damage: 104, hitstun: 27, blockstun: 19, push: 5.0, hitstop: 11, strong: true }],
    }),
    air: mv('air', {
      label: 'Palu udara', total: 34, meterCost: 0, chip: 0, cancels: [],
      hits: [{ from: 8, to: 18, box: box(0.55, 0.85, 0.42, 0.42), damage: 80, hitstun: 24, blockstun: 15, push: 3.2, hitstop: 9 }],
    }),
    // Gelombang rendah: menjangkau jauh, tetapi lawan yang melompat tidak kena.
    special: mv('special', {
      label: 'Ground Smash', total: 54, meterCost: 25, chip: 0.14, cancels: ['ultimate'],
      drive: [[8, 17, 2.4]],
      hits: [{ from: 18, to: 22, box: box(1.05, 0.4, 0.95, 0.4), damage: 126, hitstun: 30, blockstun: 22, push: 3.0, launch: 7.0, hitstop: 12, strong: true }],
    }),
    ultimate: mv('ultimate', {
      label: 'Earthquake Punch', total: 108, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 24],
      drive: [[20, 27, 8.5], [46, 60, 2.6]],
      hits: [
        { from: 24, to: 29, box: box(0.85, 1.35, 0.55, 0.4), damage: 115, hitstun: 48, blockstun: 30, push: 1.2, hitstop: 12, strong: true },
        { from: 62, to: 68, box: box(1.1, 0.6, 1.1, 0.6), damage: 235, hitstun: 40, blockstun: 26, push: 6, launch: 10, hitstop: 20, strong: true },
      ],
    }),
    grab: mv('grab', {
      label: 'Bantingan', total: 40, meterCost: 0, chip: 0, cancels: [], unblockable: true,
      hits: [{ from: 7, to: 9, box: box(0.6, 1.2, 0.34, 0.4), damage: 145, hitstun: 0, blockstun: 0, push: 4.2, launch: 5.6, hitstop: 7, strong: true }],
    }),
  },
};

const kitsune: CharacterDef = {
  id: 'kitsune', name: 'Kitsune', species: 'Rubah', style: 'Ninja',
  blurb: 'Lincah dan menipu. Mundur meninggalkan bayangan, lalu membalas dari celah. Damage kecil, jadi harus sering masuk.',
  stats: { power: 4, speed: 8, reach: 7, technique: 10 },
  walk: 2.8, back: 2.8, run: 6.2, jump: 10.4, weight: 0.9,
  moves: {
    light: mv('light', {
      label: 'Tusukan tapak', total: 18, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'special', 'ultimate'],
      drive: [[1, 5, 2.0]],
      hits: [{ from: 4, to: 6, box: box(0.7, 1.4, 0.34, 0.14), damage: 32, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Tendangan sabit', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'special', 'ultimate'],
      drive: [[2, 7, 2.6]],
      hits: [{ from: 7, to: 9, box: box(0.76, 1.3, 0.38, 0.22), damage: 44, hitstun: 22, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Sabetan ekor', total: 40, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 12, 2.2]],
      hits: [{ from: 13, to: 17, box: box(0.92, 1.05, 0.52, 0.4), damage: 84, hitstun: 25, blockstun: 16, push: 5.2, hitstop: 8, strong: true }],
    }),
    air: mv('air', {
      label: 'Tendangan selam', total: 28, meterCost: 0, chip: 0, cancels: [],
      hits: [{ from: 5, to: 16, box: box(0.55, 0.6, 0.4, 0.36), damage: 58, hitstun: 21, blockstun: 13, push: 2.8, hitstop: 6 }],
    }),
    // Mundur dulu sambil kebal, lalu menerjang balik: menghukum serangan yang meleset.
    special: mv('special', {
      label: 'Fox Illusion', total: 52, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[2, 8, -5], [13, 21, 12]], invuln: [3, 15],
      hits: [{ from: 17, to: 23, box: box(0.62, 1.25, 0.46, 0.45), damage: 124, hitstun: 32, blockstun: 20, push: 3.4, launch: 6.6, hitstop: 9, strong: true }],
    }),
    ultimate: mv('ultimate', {
      label: 'Nine Tails Fury', total: 104, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 20],
      drive: [[16, 23, 10], [28, 31, 3], [38, 41, 3], [48, 51, 3], [64, 70, 4]],
      hits: [
        { from: 18, to: 23, box: box(0.72, 1.3, 0.55, 0.4), damage: 48, hitstun: 28, blockstun: 18, push: 1.0, hitstop: 5 },
        { from: 31, to: 33, box: box(0.75, 1.3, 0.6, 0.4), damage: 48, hitstun: 28, blockstun: 18, push: 1.0, hitstop: 5 },
        { from: 41, to: 43, box: box(0.75, 1.3, 0.6, 0.4), damage: 48, hitstun: 28, blockstun: 18, push: 1.0, hitstop: 5 },
        { from: 51, to: 53, box: box(0.75, 1.2, 0.6, 0.4), damage: 48, hitstun: 38, blockstun: 22, push: 1.0, hitstop: 5 },
        { from: 71, to: 77, box: box(0.95, 1.3, 0.75, 0.7), damage: 190, hitstun: 40, blockstun: 26, push: 6, launch: 9.4, hitstop: 18, strong: true },
      ],
    }),
    grab: mv('grab', {
      label: 'Lempar salto', total: 34, meterCost: 0, chip: 0, cancels: [], unblockable: true,
      hits: [{ from: 5, to: 7, box: box(0.52, 1.2, 0.28, 0.4), damage: 102, hitstun: 0, blockstun: 0, push: 4.6, launch: 5.0, hitstop: 6, strong: true }],
    }),
  },
};

/** Urutan ini dipakai jaringan (pack.ts): tambah di akhir, jangan diacak. */
export const CHARACTERS: Record<string, CharacterDef> = { ragnar, fenrir, brutus, kitsune };
export const CHARACTER_IDS = Object.keys(CHARACTERS);
export const isCharacter = (id: unknown): id is string =>
  typeof id === 'string' && Object.hasOwn(CHARACTERS, id);
