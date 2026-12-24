/** Data petarung: semua angka combat ada di sini supaya mudah diseimbangkan dan diuji. */
export type MoveId = 'light' | 'light2' | 'heavy' | 'air' | 'special' | 'ultimate' | 'grab'
  /** bawah + Light, bawah + Heavy, naik + Light, Heavy di udara */
  | 'low' | 'sweep' | 'rise' | 'airKick'
  /** Lanjutan Grab yang berhasil: bantingan khas tiap petarung. Tidak bisa dikeluarkan langsung. */
  | 'throw';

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

/**
 * Titik di jalur tubuh lawan yang sedang dibanting: [tick, jarak di depan pelempar, naik, rebah, lengkung, putar].
 * naik: 0 = berdiri di tanah, LIE = terbaring. rebah: derajat, positif = terlentang ke belakang, negatif = terjungkal ke depan.
 * lengkung: cara menuju titik ini, atau angka = tinggi lengkungan lemparan. putar: derajat mengelilingi pelempar.
 */
export type HoldKey = [number, number, number, number, ('halus' | 'cepat' | 'pelan' | 'rata' | number)?, number?];
export interface Hold {
  path: HoldKey[];
  /** Tick lawan menyentuh tanah dan lepas. Lajunya sesudah itu (meter per detik, positif = menjauh ke depan). */
  land: number;
  slide: number;
  /** Tick tiap penanda klip; penanda terakhir selalu Move.total. */
  marks: number[];
  /** Pelempar ikut naik: [tick, tinggi, lengkung]. */
  lift?: [number, number, ('halus' | 'cepat' | 'pelan' | 'rata')?][];
  /** Pada tick ini pelempar berpindah ke sisi lain lawannya. */
  swap?: number;
  /** Tubuh lawan di udara: 0 = terentang, 1 = meringkuk. */
  tuck: number;
}
/** Tinggi pinggul saat terbaring, dalam satuan tinggi pinggul berdiri. */
export const LIE = -0.86;

const ease = (u: number, k: HoldKey[4]) => (k === 'cepat' ? u * u : k === 'pelan' ? u * (2 - u) : k === 'rata' || typeof k === 'number' ? u : u * u * (3 - 2 * u));
/** Letak dan sikap tubuh lawan pada satu tick bantingan. Hanya tambah dan kali, jadi hasilnya sama di semua mesin. */
export function holdAt(h: Hold, t: number): { x: number; y: number; tilt: number; turn: number } {
  const next = h.path.findIndex((p) => p[0] >= t), k = next < 0 ? h.path.length - 1 : Math.max(1, next);
  const a = h.path[k - 1], b = h.path[k], v = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), u = ease(v, b[4]);
  const mix = (p = 0, q = 0) => p + (q - p) * u;
  return { x: mix(a[1], b[1]), y: mix(a[2], b[2]) + (typeof b[4] === 'number' ? 4 * b[4] * v * (1 - v) : 0), tilt: mix(a[3], b[3]), turn: mix(a[5], b[5]) };
}
export function liftAt(h: Hold, t: number): number {
  if (!h.lift || t <= h.lift[0][0]) return 0;
  const k = h.lift.findIndex((p) => p[0] >= t);
  if (k < 0) return h.lift.at(-1)![1];
  const a = h.lift[k - 1], b = h.lift[k];
  return a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0]), b[2]);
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
  /** Kecepatan vertikal baru pada tick tertentu: [tick, kecepatan]. Negatif = menukik. */
  hop?: [number, number][];
  passThrough?: boolean; // tidak bertabrakan dengan badan lawan
  invuln?: [number, number];
  cancels: MoveId[]; // hanya sah setelah mengenai / diblok
  chip: number;
  unblockable?: boolean;
  low?: boolean; // dilakukan sambil jongkok
  aerial?: boolean; // berakhir saat mendarat, bukan saat waktunya habis
  hold?: Hold; // hanya pada 'throw'
  note?: string; // ciri khas, ditampilkan di layar Petarung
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

/** Serangan berarah: [nama, total, awal, akhir, kotak pukul, damage]. Waktu dan kerasnya berbeda tiap petarung, sifatnya sama. */
type Dir = [string, number, number, number, Box, number];
const low = ([label, total, from, to, b, damage]: Dir) => mv('low', {
  label, total, meterCost: 0, chip: 0, low: true, cancels: ['light2', 'heavy', 'sweep', 'rise', 'special', 'ultimate'],
  hits: [{ from, to, box: b, damage, hitstun: 17, blockstun: 10, push: 1.8, hitstop: 4 }],
});
/** Menjatuhkan, tetapi lambat pulih dan bisa dilompati. */
const sweep = ([label, total, from, to, b, damage]: Dir) => mv('sweep', {
  label, total, meterCost: 0, chip: 0, low: true, cancels: ['special', 'ultimate'], drive: [[from - 5, from, 1.6]],
  hits: [{ from, to, box: b, damage, hitstun: 24, blockstun: 13, push: 2.4, launch: 3.4, hitstop: 7, strong: true }],
});
/** Melempar lawan ke atas; penyerang ikut naik supaya bisa menyambung di udara. */
const rise = ([label, total, from, to, b, damage]: Dir) => mv('rise', {
  label, total, meterCost: 0, chip: 0, aerial: true, cancels: ['air', 'airKick'], drive: [[2, from + 3, 2.2], [from + 4, total, 1.5]], hop: [[from, 6.4]],
  hits: [{ from, to, box: b, damage, hitstun: 26, blockstun: 14, push: 1.7, launch: 7.8, hitstop: 8, strong: true }],
});
const air = ([label, total, from, to, b, damage]: Dir, cancels: MoveId[] = ['airKick']) => mv('air', {
  label, total, meterCost: 0, chip: 0, aerial: true, cancels,
  hits: [{ from, to, box: b, damage, hitstun: 20, blockstun: 12, push: 1.8, hitstop: 5 }],
});
const airKick = ([label, total, from, to, b, damage]: Dir, cancels: MoveId[] = [], hitstun = 22) => mv('airKick', {
  label, total, meterCost: 0, chip: 0, aerial: true, cancels,
  hits: [{ from, to, box: b, damage, hitstun, blockstun: 14, push: 3, hitstop: 7 }],
});

/** Cengkeraman: [awal, akhir, total bila meleset, kotak]. Damage-nya ada di bantingan yang mengikutinya. */
const grab = (from: number, to: number, total: number, b: Box) => mv('grab', {
  label: 'Cengkeraman', total, meterCost: 0, chip: 0, cancels: [], unblockable: true,
  hits: [{ from, to, box: b, damage: 0, hitstun: 0, blockstun: 0, push: 0, hitstop: 5 }],
});
/** Bantingan: tiap pukulan = [tick, damage, keras]. Pukulan sebelum yang terakhir tidak bisa meng-KO. */
const hurl = (label: string, note: string, total: number, beats: [number, number, boolean?][], hold: Hold, extra: Partial<Raw> = {}) => mv('throw', {
  label, note, total, meterCost: 0, chip: 0, cancels: [], unblockable: true, invuln: [0, hold.land], hold, ...extra,
  hits: beats.map(([at, damage, strong]) => ({ from: at, to: at, box: box(0.55, 1.1, 0.3, 0.4), damage, hitstun: 0, blockstun: 0, push: 0, hitstop: strong ? 9 : 5, strong })),
});

const ragnar: CharacterDef = {
  id: 'ragnar', name: 'Ragnar', species: 'Harimau', style: 'Muay Thai',
  blurb: 'Seimbang di semua jarak. Lutut dan siku yang menghukum lawan ceroboh.',
  stats: { power: 7, speed: 6, reach: 7, technique: 6 },
  walk: 2.5, back: 2.0, run: 5.4, jump: 9.4, weight: 1,
  moves: {
    light: mv('light', {
      label: 'Jab', total: 20, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.6]],
      hits: [{ from: 5, to: 7, box: box(0.72, 1.42, 0.34, 0.14), damage: 40, hitstun: 17, blockstun: 11, push: 2.2, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Siku', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.4]],
      hits: [{ from: 7, to: 9, box: box(0.62, 1.42, 0.36, 0.2), damage: 51, hitstun: 20, blockstun: 13, push: 2.8, hitstop: 6 }],
    }),
    heavy: mv('heavy', {
      label: 'Tendangan sabit', total: 42, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 14, 2.2]],
      hits: [{ from: 14, to: 17, box: box(0.88, 1.25, 0.46, 0.26), damage: 97, hitstun: 25, blockstun: 18, push: 5.2, hitstop: 9, strong: true }],
    }),
    low: low(['Pukulan bawah', 20, 5, 7, box(0.7, 0.82, 0.34, 0.16), 31]),
    sweep: sweep(['Sapuan tulang kering', 40, 12, 15, box(0.82, 0.26, 0.46, 0.22), 62]),
    rise: rise(['Siku naik', 38, 8, 14, box(0.52, 1.35, 0.36, 0.56), 68]),
    air: air(['Siku udara', 24, 5, 12, box(0.5, 1.05, 0.34, 0.34), 46]),
    airKick: airKick(['Lutut terbang', 30, 6, 16, box(0.48, 0.78, 0.38, 0.36), 66]),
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
    grab: grab(6, 8, 36, box(0.55, 1.2, 0.3, 0.4)),
    throw: hurl('Clinch dua lutut', 'Menarik leher lawan, dua kali lutut ke perut, lalu memuntirnya jatuh tepat di depan.', 64, [[14, 36], [28, 36], [46, 48, true]], {
      marks: [8, 14, 22, 28, 38, 46], land: 46, slide: 0.6, tuck: 0.5,
      path: [[0, 0.62, 0, 0], [8, 0.46, 0, -14], [14, 0.5, 0.08, -34, 'cepat'], [22, 0.46, 0, -18], [28, 0.5, 0.14, -40, 'cepat'], [38, 0.5, 0.12, -10], [46, 1.0, LIE, 90, 'cepat']],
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
      label: 'Jab kilat', total: 17, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 2.0]],
      hits: [{ from: 4, to: 6, box: box(0.68, 1.42, 0.32, 0.14), damage: 35, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Cross', total: 22, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.8]],
      hits: [{ from: 6, to: 8, box: box(0.72, 1.42, 0.36, 0.16), damage: 45, hitstun: 19, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Side kick', total: 36, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 11, 3.0]],
      hits: [{ from: 11, to: 14, box: box(0.9, 1.12, 0.44, 0.22), damage: 88, hitstun: 23, blockstun: 16, push: 5.6, hitstop: 8, strong: true }],
    }),
    low: low(['Jab rendah', 17, 4, 6, box(0.68, 0.8, 0.33, 0.15), 27]),
    sweep: sweep(['Sapuan salju', 35, 10, 13, box(0.84, 0.26, 0.45, 0.22), 55]),
    rise: rise(['Tendangan taring', 36, 7, 13, box(0.55, 1.4, 0.36, 0.58), 60]),
    air: air(['Pukulan kilat udara', 21, 4, 10, box(0.54, 1.08, 0.34, 0.3), 38]),
    airKick: airKick(['Tendangan udara', 28, 5, 14, box(0.58, 0.72, 0.42, 0.32), 56], [], 21),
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
    grab: grab(5, 7, 34, box(0.52, 1.2, 0.28, 0.4)),
    throw: hurl('Sapu tendang bulan', 'Kaki lawan disapu sampai melayang, lalu ditendang jauh sebelum sempat jatuh.', 50, [[12, 40], [28, 74, true]], {
      marks: [6, 12, 20, 28], land: 44, slide: 3.2, tuck: 0.3,
      path: [[0, 0.62, 0, 0], [6, 0.58, 0, 10], [12, 0.76, 0.06, 34, 'cepat'], [20, 1.14, 0.3, 80, 'pelan'], [28, 1.2, 0.24, 88, 'rata'], [44, 3.4, LIE, 90, 0.35]],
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
      label: 'Jab berat', total: 23, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 1.7]],
      hits: [{ from: 6, to: 8, box: box(0.8, 1.42, 0.38, 0.15), damage: 46, hitstun: 18, blockstun: 12, push: 2.4, hitstop: 6 }],
    }),
    light2: mv('light2', {
      label: 'Hook', total: 28, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 9, 2.4]],
      hits: [{ from: 9, to: 11, box: box(0.72, 1.42, 0.4, 0.2), damage: 58, hitstun: 24, blockstun: 14, push: 2.6, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Uppercut', total: 48, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[8, 17, 2.6]],
      hits: [{ from: 17, to: 21, box: box(0.78, 1.4, 0.42, 0.42), damage: 104, hitstun: 27, blockstun: 19, push: 5.0, hitstop: 11, strong: true }],
    }),
    low: low(['Hook badan', 24, 7, 9, box(0.76, 0.84, 0.38, 0.18), 37]),
    sweep: sweep(['Sapuan lengan', 45, 14, 18, box(0.86, 0.3, 0.48, 0.26), 70]),
    rise: rise(['Uppercut rimba', 42, 10, 16, box(0.56, 1.4, 0.4, 0.6), 74]),
    air: air(['Palu udara', 34, 8, 18, box(0.55, 0.85, 0.42, 0.42), 74]),
    airKick: airKick(['Injakan gorila', 36, 9, 20, box(0.46, 0.5, 0.42, 0.42), 80], [], 24),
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
    grab: grab(7, 9, 40, box(0.6, 1.2, 0.34, 0.4)),
    throw: hurl('Angkat hantam', 'Lawan diangkat tinggi di atas kepala, ditahan sekejap, lalu dihantamkan sampai tanah bergetar.', 78, [[48, 145, true]], {
      marks: [8, 18, 28, 40, 48], land: 48, slide: 0.4, tuck: 0,
      path: [[0, 0.66, 0, 0], [8, 0.56, 0, 10], [18, 0.36, 0.5, 58], [28, 0, 1.02, 90], [40, -0.1, 1.12, 92], [48, 1.15, LIE, 90, 'cepat']],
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
      label: 'Tusukan tapak', total: 18, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 2.0]],
      hits: [{ from: 4, to: 6, box: box(0.7, 1.4, 0.34, 0.14), damage: 32, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Tendangan sabit', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.6]],
      hits: [{ from: 7, to: 9, box: box(0.76, 1.3, 0.38, 0.22), damage: 44, hitstun: 22, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Sabetan ekor', total: 40, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 12, 2.2]],
      hits: [{ from: 13, to: 17, box: box(0.92, 1.05, 0.52, 0.4), damage: 84, hitstun: 25, blockstun: 16, push: 5.2, hitstop: 8, strong: true }],
    }),
    low: low(['Tapak rendah', 18, 4, 6, box(0.68, 0.8, 0.33, 0.15), 26]),
    sweep: sweep(['Kibasan ekor', 37, 11, 15, box(0.88, 0.28, 0.48, 0.24), 54]),
    rise: rise(['Salto ekor', 36, 7, 13, box(0.52, 1.38, 0.38, 0.6), 58]),
    air: air(['Kibasan tapak', 21, 4, 11, box(0.52, 1.06, 0.34, 0.32), 37]),
    airKick: airKick(['Tendangan selam', 28, 5, 16, box(0.55, 0.6, 0.4, 0.36), 58], [], 21),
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
    grab: grab(5, 7, 34, box(0.52, 1.2, 0.28, 0.4)),
    throw: hurl('Roda rubah', 'Menjatuhkan diri ke belakang dan menendang lawan melewati kepala. Posisi kalian bertukar.', 66, [[24, 42], [46, 60, true]], {
      marks: [8, 16, 24, 34, 50], land: 46, slide: -2.4, tuck: 0.8,
      path: [[0, 0.62, 0, 0], [8, 0.52, -0.04, -22], [16, 0.42, 0.12, -76], [24, -0.1, 0.6, -128, 'rata'], [46, -2.6, LIE, -270, 0.55]],
    }),
  },
};

const nox: CharacterDef = {
  id: 'nox', name: 'Nox', species: 'Macan kumbang', style: 'Assassin',
  blurb: 'Paling cepat, tetapi jangkauannya paling pendek. Menghilang sekejap, muncul di depan lawan, lalu mencakar dua kali.',
  stats: { power: 6, speed: 10, reach: 4, technique: 8 },
  walk: 3.1, back: 2.4, run: 7.2, jump: 10.1, weight: 0.88,
  moves: {
    light: mv('light', {
      label: 'Cakar kilat', total: 16, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 2.2]],
      hits: [{ from: 4, to: 6, box: box(0.6, 1.4, 0.3, 0.16), damage: 32, hitstun: 15, blockstun: 9, push: 1.8, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Cakar silang', total: 21, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.8]],
      hits: [{ from: 6, to: 8, box: box(0.62, 1.38, 0.32, 0.22), damage: 43, hitstun: 20, blockstun: 11, push: 2.2, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Tikaman rendah', total: 37, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 13, 4.2]],
      hits: [{ from: 12, to: 15, box: box(0.76, 1.1, 0.42, 0.26), damage: 86, hitstun: 24, blockstun: 15, push: 4.6, hitstop: 8, strong: true }],
    }),
    low: low(['Cakar lutut', 16, 4, 6, box(0.6, 0.78, 0.32, 0.16), 26]),
    sweep: sweep(['Luncuran malam', 36, 10, 14, box(0.84, 0.24, 0.46, 0.2), 56]),
    rise: rise(['Cakar naik', 35, 7, 12, box(0.5, 1.35, 0.36, 0.58), 59]),
    air: air(['Terkaman', 28, 6, 15, box(0.52, 0.8, 0.38, 0.38), 54]),
    airKick: airKick(['Tendangan hening', 27, 6, 15, box(0.6, 0.62, 0.4, 0.34), 60]),
    // Kebal selama menghilang; bila cakaran pertama ditahan, jeda sebelum yang kedua bisa dihukum.
    special: mv('special', {
      label: 'Shadow Claw', total: 50, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[4, 10, 10.5], [16, 21, 3]], invuln: [3, 10],
      hits: [
        { from: 12, to: 14, box: box(0.62, 1.35, 0.4, 0.35), damage: 48, hitstun: 24, blockstun: 12, push: 0.8, hitstop: 6 },
        { from: 21, to: 24, box: box(0.68, 1.3, 0.44, 0.5), damage: 78, hitstun: 32, blockstun: 18, push: 3.4, launch: 6.2, hitstop: 10, strong: true },
      ],
    }),
    // Menembus lawan, kembali dari belakang, lalu menghabisi dari depan.
    ultimate: mv('ultimate', {
      label: 'Midnight Hunt', total: 102, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 21], passThrough: true,
      drive: [[14, 21, 13], [31, 38, -13], [52, 58, 6]],
      hits: [
        { from: 15, to: 21, box: box(0.1, 1.25, 0.6, 0.5), damage: 66, hitstun: 40, blockstun: 26, push: 0.3, hitstop: 7 },
        { from: 32, to: 38, box: box(-0.1, 1.25, 0.6, 0.5), damage: 66, hitstun: 42, blockstun: 28, push: 0.3, hitstop: 7 },
        { from: 55, to: 61, box: box(0.7, 1.3, 0.7, 0.65), damage: 190, hitstun: 40, blockstun: 26, push: 6, launch: 9.4, hitstop: 18, strong: true },
      ],
    }),
    grab: grab(5, 7, 33, box(0.5, 1.2, 0.27, 0.4)),
    throw: hurl('Jerat bayangan', 'Menghilang dari depan, muncul di belakang, mengunci leher, lalu menyeret lawan jatuh terlentang.', 62, [[30, 40], [42, 76, true]], {
      marks: [6, 10, 16, 30, 42], land: 42, slide: 0, tuck: 0.15, swap: 13,
      path: [[0, 0.6, 0, 0], [10, 0.5, 0, 0], [13, 0.5, 0, 0], [16, 0.36, 0, 10], [30, 0.32, 0.08, 20], [42, 1.15, LIE, 90, 'cepat']],
    }),
  },
};

const aeris: CharacterDef = {
  id: 'aeris', name: 'Aeris', species: 'Elang', style: 'Aerial',
  blurb: 'Raja jarak jauh. Lompatannya paling tinggi, dan serangan udaranya bisa disambung Wind Slash. Rapuh bila ditekan dari dekat.',
  stats: { power: 5, speed: 7, reach: 10, technique: 7 },
  walk: 2.7, back: 2.4, run: 6.0, jump: 11.2, weight: 0.86,
  moves: {
    light: mv('light', {
      label: 'Cakar lurus', total: 21, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.6]],
      hits: [{ from: 6, to: 8, box: box(0.84, 1.42, 0.38, 0.14), damage: 36, hitstun: 17, blockstun: 11, push: 2.4, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Kepak sayap', total: 27, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.2]],
      hits: [{ from: 8, to: 11, box: box(0.86, 1.3, 0.46, 0.34), damage: 47, hitstun: 22, blockstun: 13, push: 3.0, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Tendangan cakar', total: 43, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 14, 2.0]],
      hits: [{ from: 14, to: 18, box: box(1.0, 1.2, 0.5, 0.26), damage: 88, hitstun: 25, blockstun: 17, push: 5.8, hitstop: 8, strong: true }],
    }),
    low: low(['Totokan rendah', 21, 6, 8, box(0.8, 0.82, 0.37, 0.15), 29]),
    sweep: sweep(['Sapuan talon', 40, 12, 15, box(0.94, 0.28, 0.48, 0.23), 56]),
    rise: rise(['Lepas landas', 39, 8, 15, box(0.56, 1.4, 0.4, 0.62), 60]),
    air: air(['Cakar udara', 24, 5, 13, box(0.56, 1.02, 0.36, 0.34), 41], ['airKick', 'special', 'ultimate']),
    airKick: airKick(['Tukikan', 32, 6, 19, box(0.52, 0.5, 0.44, 0.44), 60], ['special', 'ultimate'], 24),
    // Melayang di atas serangan rendah. Dari dekat kena dua kali, dari jauh hanya gelombangnya.
    special: mv('special', {
      label: 'Wind Slash', total: 60, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      hop: [[7, 5.6]],
      hits: [
        { from: 16, to: 19, box: box(0.8, 0.9, 0.55, 0.5), damage: 56, hitstun: 26, blockstun: 16, push: 1.4, hitstop: 5 },
        { from: 21, to: 26, box: box(1.8, 0.85, 0.75, 0.5), damage: 74, hitstun: 30, blockstun: 20, push: 4.2, launch: 6.2, hitstop: 8, strong: true },
      ],
    }),
    ultimate: mv('ultimate', {
      label: 'Sky Dominator', total: 100, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 24],
      drive: [[8, 14, 9], [50, 56, 5]], hop: [[22, 9.2], [52, -15]],
      hits: [
        { from: 11, to: 15, box: box(0.78, 1.3, 0.58, 0.4), damage: 56, hitstun: 44, blockstun: 28, push: 0.8, hitstop: 7 },
        { from: 31, to: 34, box: box(0.75, 0.0, 0.95, 0.9), damage: 52, hitstun: 40, blockstun: 24, push: 0.6, hitstop: 5 },
        { from: 42, to: 45, box: box(0.75, -0.1, 0.95, 0.9), damage: 52, hitstun: 40, blockstun: 24, push: 0.6, hitstop: 5 },
        { from: 57, to: 63, box: box(0.65, 0.8, 0.95, 0.8), damage: 170, hitstun: 40, blockstun: 26, push: 6, launch: 9.6, hitstop: 18, strong: true },
      ],
    }),
    grab: grab(6, 8, 37, box(0.6, 1.2, 0.32, 0.4)),
    throw: hurl('Terkam langit', 'Mencengkeram bahu lawan, membawanya terbang, lalu menukik dan menjatuhkannya dari ketinggian.', 80, [[50, 108, true]], {
      marks: [8, 14, 32, 38, 50, 62], land: 50, slide: 1.4, tuck: 0.25,
      lift: [[8, 0], [14, 1.45, 'pelan'], [32, 2.5], [38, 2.55], [50, 0.3, 'cepat'], [55, 0.55, 'pelan'], [62, 0, 'cepat']],
      path: [[0, 0.62, 0, 0], [8, 0.62, 0, 0], [14, 0.1, 0, 0, 'rata'], [32, 0.1, 1.05, 6], [38, 0.1, 1.1, 18], [50, 0.35, LIE, 90, 'cepat']],
    }, { drive: [[8, 13, 5.2], [52, 61, -3.4]] }),
  },
};

const krok: CharacterDef = {
  id: 'krok', name: 'Krok', species: 'Buaya', style: 'Grappler',
  blurb: 'Pegulat berbadan berat dan paling lambat. Gigitannya menembus blok, tetapi lawan yang melompat selamat.',
  stats: { power: 9, speed: 2, reach: 6, technique: 5 },
  walk: 2.0, back: 1.6, run: 4.4, jump: 8.5, weight: 1.12,
  moves: {
    light: mv('light', {
      label: 'Tampar cakar', total: 22, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 1.9]],
      hits: [{ from: 6, to: 8, box: box(0.74, 1.4, 0.36, 0.17), damage: 43, hitstun: 18, blockstun: 12, push: 1.7, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Tandukan', total: 29, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[3, 10, 2.8]],
      hits: [{ from: 9, to: 12, box: box(0.7, 1.45, 0.38, 0.24), damage: 57, hitstun: 24, blockstun: 14, push: 2.2, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Lariat', total: 47, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[8, 17, 2.4]],
      // Sengaja berumur pendek di blok: lawan sempat melompat sebelum Crushing Bite.
      hits: [{ from: 16, to: 21, box: box(0.76, 1.42, 0.48, 0.24), damage: 101, hitstun: 27, blockstun: 13, push: 4.4, hitstop: 10, strong: true }],
    }),
    low: low(['Tampar lutut', 23, 6, 8, box(0.72, 0.8, 0.37, 0.18), 35]),
    sweep: sweep(['Sabetan ekor rawa', 46, 14, 18, box(0.94, 0.3, 0.52, 0.26), 69]),
    rise: rise(['Moncong naik', 42, 10, 16, box(0.52, 1.4, 0.4, 0.6), 73]),
    air: air(['Timpa badan', 36, 9, 22, box(0.4, 0.7, 0.52, 0.4), 78]),
    airKick: airKick(['Injakan rawa', 37, 10, 22, box(0.44, 0.48, 0.44, 0.42), 82], [], 25),
    // Tidak bisa diblok, tetapi hanya menjangkau lawan yang berdiri di tanah.
    special: mv('special', {
      label: 'Crushing Bite', total: 69, meterCost: 25, chip: 0, cancels: ['ultimate'], unblockable: true,
      drive: [[15, 26, 4.4]],
      hits: [
        { from: 25, to: 28, box: box(0.72, 1.0, 0.4, 0.4), damage: 48, hitstun: 34, blockstun: 20, push: -0.6, hitstop: 12, strong: true },
        { from: 40, to: 43, box: box(0.72, 1.0, 0.55, 0.5), damage: 66, hitstun: 30, blockstun: 20, push: 4.0, launch: 6.0, hitstop: 9, strong: true },
      ],
    }),
    // Menerkam, menggulung lawan di udara dua kali, lalu membantingnya.
    ultimate: mv('ultimate', {
      label: 'Death Roll', total: 110, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 26],
      drive: [[18, 24, 8.6], [28, 56, 0.7]],
      hits: [
        { from: 22, to: 27, box: box(0.78, 1.1, 0.5, 0.5), damage: 80, hitstun: 40, blockstun: 26, push: 0.7, launch: 5.4, hitstop: 12, strong: true },
        { from: 36, to: 39, box: box(0.65, 0.95, 0.8, 0.8), damage: 54, hitstun: 36, blockstun: 22, push: 0.7, launch: 3.6, hitstop: 6 },
        { from: 50, to: 53, box: box(0.65, 0.95, 0.8, 0.8), damage: 54, hitstun: 36, blockstun: 22, push: 0.7, launch: 3.4, hitstop: 6 },
        { from: 65, to: 71, box: box(0.8, 0.95, 0.9, 0.95), damage: 205, hitstun: 40, blockstun: 26, push: 6, launch: 9.4, hitstop: 20, strong: true },
      ],
    }),
    grab: grab(6, 9, 39, box(0.66, 1.2, 0.36, 0.4)),
    throw: hurl('Kincir rawa', 'Menangkap kedua kaki lawan, memutarnya dua kali, lalu melemparnya paling jauh.', 96, [[10, 34], [84, 130, true]], {
      marks: [10, 18, 28, 38, 50, 62], land: 84, slide: 3, tuck: 0,
      path: [[0, 0.66, 0, 0], [10, 0.92, -0.32, 66, 'cepat'], [18, 1.14, -0.3, 88], [28, 1.22, -0.1, 90, 'rata', 90], [38, 1.28, 0, 90, 'rata', 250], [50, 1.3, 0.05, 90, 'rata', 480], [62, 1.3, 0.1, 90, 'rata', 720], [84, 4.5, LIE, 90, 0.6, 720]],
    }),
  },
};

const pandu: CharacterDef = {
  id: 'pandu', name: 'Pandu', species: 'Red panda', style: 'Kung Fu',
  blurb: 'Kecil, tetapi paling rapi. Pusarannya mengenai dua sisi dan menyeret lawan mendekat sebelum tapaknya mendorong jauh.',
  stats: { power: 5, speed: 7, reach: 6, technique: 9 },
  walk: 2.7, back: 2.6, run: 5.8, jump: 10.0, weight: 0.89,
  moves: {
    light: mv('light', {
      label: 'Tinju pendek', total: 17, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 2.1]],
      hits: [{ from: 4, to: 6, box: box(0.66, 1.36, 0.33, 0.15), damage: 34, hitstun: 16, blockstun: 11, push: 1.8, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Punggung tinju', total: 25, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.6]],
      hits: [{ from: 7, to: 9, box: box(0.7, 1.38, 0.36, 0.18), damage: 45, hitstun: 21, blockstun: 12, push: 2.2, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Tapak ganda', total: 39, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 13, 2.2]],
      hits: [{ from: 13, to: 16, box: box(0.8, 1.2, 0.42, 0.3), damage: 87, hitstun: 26, blockstun: 16, push: 6.4, hitstop: 9, strong: true }],
    }),
    low: low(['Tinju bawah', 17, 4, 6, box(0.64, 0.8, 0.33, 0.15), 27]),
    sweep: sweep(['Sapuan bambu', 37, 11, 14, box(0.82, 0.26, 0.45, 0.22), 56]),
    rise: rise(['Tapak langit', 37, 8, 14, box(0.5, 1.35, 0.36, 0.58), 60]),
    air: air(['Tapak jatuh', 22, 5, 11, box(0.5, 1.02, 0.34, 0.32), 39]),
    airKick: airKick(['Tendangan gunting', 29, 6, 16, box(0.54, 0.7, 0.42, 0.36), 59]),
    // Pusaran di sekeliling badan: kena di depan dan di belakang, menarik lawan, lalu tapak terakhir melempar.
    special: mv('special', {
      label: 'Mystic Spin', total: 59, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[8, 30, 2.4]],
      hits: [
        { from: 14, to: 17, box: box(0, 1.05, 1.25, 0.6), damage: 34, hitstun: 26, blockstun: 16, push: -2.2, hitstop: 4 },
        { from: 23, to: 26, box: box(0, 1.05, 1.25, 0.6), damage: 34, hitstun: 26, blockstun: 16, push: -1.6, hitstop: 4 },
        { from: 34, to: 38, box: box(0.68, 1.2, 0.5, 0.45), damage: 68, hitstun: 30, blockstun: 15, push: 4.6, launch: 6.6, hitstop: 10, strong: true },
      ],
    }),
    // Tapak pembuka, lalu roh naga menyambar dua kali; sambaran terakhir menjangkau sangat jauh.
    ultimate: mv('ultimate', {
      label: 'Dragon Spirit', total: 106, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 23],
      drive: [[17, 24, 9.4], [58, 64, 2]],
      hits: [
        { from: 20, to: 25, box: box(0.74, 1.3, 0.55, 0.4), damage: 72, hitstun: 44, blockstun: 28, push: 0.6, hitstop: 8 },
        { from: 42, to: 46, box: box(0.9, 1.2, 0.95, 0.7), damage: 78, hitstun: 44, blockstun: 28, push: 0.8, hitstop: 9 },
        { from: 66, to: 74, box: box(1.6, 1.2, 1.6, 0.8), damage: 190, hitstun: 40, blockstun: 26, push: 6.4, launch: 9.6, hitstop: 18, strong: true },
      ],
    }),
    grab: grab(5, 7, 35, box(0.52, 1.2, 0.29, 0.4)),
    throw: hurl('Puntir tapak naga', 'Pergelangan lawan dipuntir sampai ia bersalto di tempat, lalu tapaknya menghantam dari atas.', 62, [[24, 44], [42, 66, true]], {
      marks: [6, 12, 24, 32, 42], land: 42, slide: 4.6, tuck: 0.9,
      path: [[0, 0.62, 0, 0], [6, 0.6, 0, -6], [12, 0.64, 0.02, -30], [24, 1.0, LIE, -270, 0.95], [28, 1.0, -0.74, -270, 'pelan'], [32, 1.0, LIE, -270, 'cepat'], [42, 1.0, LIE, -270]],
    }),
  },
};

/** Urutan ini dipakai jaringan (pack.ts): tambah di akhir, jangan diacak. */
export const CHARACTERS: Record<string, CharacterDef> = { ragnar, fenrir, brutus, kitsune, nox, aeris, krok, pandu };
export const CHARACTER_IDS = Object.keys(CHARACTERS);
export const isCharacter = (id: unknown): id is string =>
  typeof id === 'string' && Object.hasOwn(CHARACTERS, id);
