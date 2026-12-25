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
  /** Racun: HP yang terkuras perlahan sesudah pukulan ini masuk. Tidak masuk kalau diblok, tidak menumpuk, tidak meng-KO. */
  venom?: number;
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
  /** Selama tick ini satu pukulan ditahan tanpa menghentikan jurus. Pukulan kedua, cengkeraman, dan jurus penembus blok tetap mempan. */
  armor?: [number, number];
  /** Selama tick ini pukulan yang bisa diblok ditepis tanpa damage: penyerangnya oleng dan jurus ini langsung melompat ke balasannya. Cengkeraman dan jurus penembus blok tetap mempan. */
  parry?: [number, number];
  /** Boleh dikeluarkan langsung saat bloknya baru saja dipukul, tanpa menunggu lepas dari tahanan. */
  riposte?: boolean;
  /** Selama tick ini badannya setinggi orang jongkok: pukulan setinggi kepala lewat di atasnya. */
  duck?: [number, number];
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
/** Bantingan: tiap pukulan = [tick, damage, keras, racun]. Pukulan sebelum yang terakhir tidak bisa meng-KO. */
const hurl = (label: string, note: string, total: number, beats: [number, number, boolean?, number?][], hold: Hold, extra: Partial<Raw> = {}) => mv('throw', {
  label, note, total, meterCost: 0, chip: 0, cancels: [], unblockable: true, invuln: [0, hold.land], hold, ...extra,
  hits: beats.map(([at, damage, strong, venom]) => ({ from: at, to: at, box: box(0.55, 1.1, 0.3, 0.4), damage, hitstun: 0, blockstun: 0, push: 0, hitstop: strong ? 9 : 5, strong, ...(venom ? { venom } : {}) })),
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
      hits: [{ from: 4, to: 6, box: box(0.68, 1.42, 0.32, 0.14), damage: 38, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Cross', total: 22, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.8]],
      hits: [{ from: 6, to: 8, box: box(0.72, 1.42, 0.36, 0.16), damage: 53, hitstun: 19, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Side kick', total: 36, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 11, 3.0]],
      hits: [{ from: 11, to: 14, box: box(0.9, 1.12, 0.44, 0.22), damage: 100, hitstun: 23, blockstun: 16, push: 5.6, hitstop: 8, strong: true }],
    }),
    low: low(['Jab rendah', 17, 4, 6, box(0.68, 0.8, 0.33, 0.15), 27]),
    sweep: sweep(['Sapuan salju', 35, 10, 13, box(0.84, 0.26, 0.45, 0.22), 55]),
    rise: rise(['Tendangan taring', 36, 7, 13, box(0.55, 1.4, 0.36, 0.58), 60]),
    air: air(['Pukulan kilat udara', 21, 4, 10, box(0.54, 1.08, 0.34, 0.3), 38]),
    airKick: airKick(['Tendangan udara', 28, 5, 14, box(0.58, 0.72, 0.42, 0.32), 56], [], 21),
    special: mv('special', {
      label: 'Shadow Dash', total: 44, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      drive: [[10, 20, 13]], passThrough: true, invuln: [8, 14],
      hits: [{ from: 11, to: 19, box: box(0.3, 1.15, 0.5, 0.5), damage: 120, hitstun: 34, blockstun: 20, push: -1.2, launch: 5.6, hitstop: 9, strong: true }],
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
    grab: grab(6, 8, 35, box(0.52, 1.2, 0.28, 0.4)),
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
      hits: [{ from: 6, to: 8, box: box(0.8, 1.42, 0.38, 0.15), damage: 43, hitstun: 18, blockstun: 12, push: 2.4, hitstop: 6 }],
    }),
    light2: mv('light2', {
      label: 'Hook', total: 28, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 9, 2.4]],
      hits: [{ from: 9, to: 11, box: box(0.72, 1.42, 0.4, 0.2), damage: 51, hitstun: 24, blockstun: 14, push: 2.6, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Uppercut', total: 48, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[8, 17, 2.6]],
      hits: [{ from: 17, to: 21, box: box(0.78, 1.4, 0.42, 0.42), damage: 93, hitstun: 27, blockstun: 19, push: 5.0, hitstop: 11, strong: true }],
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
      hits: [{ from: 18, to: 22, box: box(1.05, 0.4, 0.95, 0.4), damage: 112, hitstun: 30, blockstun: 22, push: 3.0, launch: 7.0, hitstop: 12, strong: true }],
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
      hits: [{ from: 4, to: 6, box: box(0.7, 1.4, 0.34, 0.14), damage: 36, hitstun: 16, blockstun: 10, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Tendangan sabit', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.6]],
      hits: [{ from: 7, to: 9, box: box(0.76, 1.3, 0.38, 0.22), damage: 48, hitstun: 22, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Sabetan ekor', total: 40, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[5, 12, 2.2]],
      hits: [{ from: 13, to: 17, box: box(0.92, 1.05, 0.52, 0.4), damage: 93, hitstun: 25, blockstun: 16, push: 5.2, hitstop: 8, strong: true }],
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
      label: 'Tendangan cakar', total: 44, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 14, 2.0]],
      hits: [{ from: 14, to: 18, box: box(1.0, 1.2, 0.5, 0.26), damage: 80, hitstun: 25, blockstun: 17, push: 5.8, hitstop: 8, strong: true }],
    }),
    low: low(['Totokan rendah', 21, 6, 8, box(0.8, 0.82, 0.37, 0.15), 29]),
    sweep: sweep(['Sapuan talon', 40, 12, 15, box(0.94, 0.28, 0.48, 0.23), 56]),
    rise: rise(['Lepas landas', 39, 8, 15, box(0.56, 1.4, 0.4, 0.62), 60]),
    air: air(['Cakar udara', 24, 5, 13, box(0.56, 1.02, 0.36, 0.34), 41], ['airKick', 'special', 'ultimate']),
    airKick: airKick(['Tukikan', 32, 6, 19, box(0.52, 0.5, 0.44, 0.44), 60], ['special', 'ultimate'], 24),
    // Melayang di atas serangan rendah. Dari dekat kena dua kali, dari jauh hanya gelombangnya.
    special: mv('special', {
      label: 'Wind Slash', total: 62, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      hop: [[7, 5.6]],
      hits: [
        { from: 16, to: 19, box: box(0.8, 0.9, 0.55, 0.5), damage: 50, hitstun: 26, blockstun: 16, push: 1.4, hitstop: 5 },
        { from: 21, to: 26, box: box(1.8, 0.85, 0.75, 0.5), damage: 66, hitstun: 30, blockstun: 20, push: 4.2, launch: 6.2, hitstop: 8, strong: true },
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
    grab: grab(7, 9, 37, box(0.6, 1.2, 0.32, 0.4)),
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

const komo: CharacterDef = {
  id: 'komo', name: 'Komo', species: 'Komodo', style: 'Pencak Silat',
  blurb: 'Rendah, sabar, dan beracun. Pukulannya ringan, tetapi racunnya terus menguras HP selagi ia menjaga jarak.',
  stats: { power: 4, speed: 7, reach: 7, technique: 9 },
  walk: 2.5, back: 2.1, run: 5.4, jump: 9.5, weight: 0.96,
  moves: {
    light: mv('light', {
      label: 'Tebak', total: 19, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 1.8]],
      hits: [{ from: 5, to: 7, box: box(0.7, 1.4, 0.35, 0.15), damage: 42, hitstun: 17, blockstun: 11, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Sikut dalam', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.6]],
      hits: [{ from: 7, to: 9, box: box(0.62, 1.38, 0.36, 0.2), damage: 56, hitstun: 20, blockstun: 12, push: 2.4, hitstop: 5 }],
    }),
    heavy: mv('heavy', {
      label: 'Tendangan T', total: 41, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 13, 2.2]],
      hits: [{ from: 13, to: 16, box: box(0.92, 1.18, 0.46, 0.22), damage: 106, hitstun: 26, blockstun: 18, push: 5.6, hitstop: 9, strong: true }],
    }),
    low: low(['Cakar rendah', 18, 4, 6, box(0.7, 0.78, 0.35, 0.16), 30]),
    sweep: sweep(['Sirkel bawah', 39, 11, 15, box(0.88, 0.24, 0.5, 0.2), 55]),
    rise: rise(['Colok naik', 37, 8, 14, box(0.5, 1.35, 0.36, 0.58), 59]),
    air: air(['Cakar udara', 23, 5, 12, box(0.54, 1.0, 0.36, 0.34), 40]),
    airKick: airKick(['Tendangan gejos', 29, 6, 16, box(0.56, 0.66, 0.42, 0.34), 58]),
    // Semburan pendek: damage langsungnya kecil, racunnya yang mahal.
    special: mv('special', {
      label: 'Liur Purba', total: 49, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      note: 'Semburan racun. Kalau masuk, HP lawan terkuras perlahan. Diblok, racunnya tidak bekerja.',
      hits: [{ from: 15, to: 20, box: box(1.15, 1.2, 0.7, 0.34), damage: 64, hitstun: 27, blockstun: 15, push: 3.4, hitstop: 7, strong: true, venom: 50 }],
    }),
    // Merayap cepat dari bawah: dua cakaran, gigitan beracun, lalu sabetan ekor.
    ultimate: mv('ultimate', {
      label: 'Amarah Pulau Naga', total: 106, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 22],
      drive: [[16, 23, 9.6], [30, 34, 3], [44, 50, 4], [62, 68, 3]],
      hits: [
        { from: 19, to: 24, box: box(0.74, 1.0, 0.55, 0.55), damage: 56, hitstun: 32, blockstun: 22, push: 0.8, hitstop: 6 },
        { from: 34, to: 36, box: box(0.76, 1.15, 0.6, 0.45), damage: 56, hitstun: 34, blockstun: 22, push: 0.8, hitstop: 6 },
        { from: 50, to: 53, box: box(0.7, 1.35, 0.55, 0.45), damage: 78, hitstun: 44, blockstun: 26, push: 0.4, hitstop: 14, strong: true, venom: 70 },
        { from: 70, to: 76, box: box(0.95, 0.9, 0.8, 0.75), damage: 120, hitstun: 40, blockstun: 26, push: 6.4, launch: 9.2, hitstop: 17, strong: true },
      ],
    }),
    grab: grab(6, 8, 36, box(0.55, 1.2, 0.3, 0.4)),
    throw: hurl('Guntingan', 'Kedua kaki menggunting pinggang lawan sampai rebah, lalu ia dikunci dan digigit. Gigitannya beracun.', 88, [[28, 40, true], [50, 14], [70, 20, true, 25]], {
      marks: [8, 18, 28, 38, 50, 60, 70], land: 74, slide: 0.6, tuck: 0,
      path: [[0, 0.62, 0, 0], [8, 0.66, 0, -6], [18, 0.72, -0.12, 30], [28, 0.86, LIE, 90, 'cepat'], [50, 0.86, LIE, 90], [70, 0.86, LIE, 90], [74, 0.86, LIE, 90]],
    }),
  },
};

const badra: CharacterDef = {
  id: 'badra', name: 'Badra', species: 'Badak Jawa', style: 'Sumo',
  blurb: 'Paling berat dan paling sulit digoyahkan. Serudukannya menahan satu pukulan dan terus maju.',
  stats: { power: 9, speed: 3, reach: 5, technique: 5 },
  walk: 2.1, back: 1.7, run: 4.8, jump: 8.4, weight: 1.2,
  moves: {
    light: mv('light', {
      label: 'Telapak', total: 23, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 1.9]],
      hits: [{ from: 6, to: 8, box: box(0.72, 1.36, 0.36, 0.18), damage: 40, hitstun: 18, blockstun: 12, push: 2.6, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Telapak kembar', total: 30, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[3, 10, 2.8]],
      hits: [{ from: 9, to: 12, box: box(0.7, 1.32, 0.38, 0.24), damage: 52, hitstun: 24, blockstun: 14, push: 3.2, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Hantaman bahu', total: 45, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[8, 17, 3.0]],
      hits: [{ from: 16, to: 20, box: box(0.68, 1.2, 0.46, 0.34), damage: 100, hitstun: 30, blockstun: 19, push: 4.8, hitstop: 11, strong: true }],
    }),
    low: low(['Tepisan lutut', 23, 6, 8, box(0.7, 0.8, 0.36, 0.18), 36]),
    sweep: sweep(['Hentakan kaki', 46, 14, 17, box(0.72, 0.26, 0.5, 0.26), 71]),
    rise: rise(['Cula naik', 42, 10, 16, box(0.54, 1.4, 0.38, 0.6), 74]),
    air: air(['Perut besi', 36, 9, 22, box(0.4, 0.8, 0.5, 0.42), 76]),
    airKick: airKick(['Injakan batu', 37, 10, 22, box(0.4, 0.46, 0.44, 0.42), 83], [], 25),
    special: mv('special', {
      label: 'Seruduk Cula', total: 52, meterCost: 25, chip: 0.12, cancels: ['ultimate'], armor: [4, 30],
      note: 'Menahan satu pukulan sambil terus maju. Pukulan kedua, cengkeraman, dan gigitan Krok tetap menghentikannya.',
      drive: [[9, 30, 6.6]],
      hits: [{ from: 18, to: 30, box: box(0.68, 1.15, 0.42, 0.45), damage: 124, hitstun: 32, blockstun: 26, push: 5.4, launch: 6.6, hitstop: 13, strong: true }],
    }),
    // Tiga hentakan sumo: tanah berguncang di depan dan di belakang, dan yang terakhir dijatuhkan dari udara.
    ultimate: mv('ultimate', {
      label: 'Gempa Ujung Kulon', total: 116, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 26],
      drive: [[18, 24, 5.5]], hop: [[56, 6.6]],
      hits: [
        { from: 25, to: 29, box: box(0.3, 0.55, 1.35, 0.55), damage: 74, hitstun: 40, blockstun: 26, push: 0.5, launch: 5.2, hitstop: 10, strong: true },
        { from: 47, to: 51, box: box(0.4, 0.8, 1.6, 0.8), damage: 74, hitstun: 40, blockstun: 26, push: 0.5, launch: 7.6, hitstop: 10, strong: true },
        { from: 87, to: 92, box: box(0.4, 0.9, 1.95, 0.9), damage: 214, hitstun: 40, blockstun: 26, push: 6, launch: 9.6, hitstop: 20, strong: true },
      ],
    }),
    grab: grab(6, 9, 39, box(0.62, 1.2, 0.36, 0.4)),
    throw: hurl('Pikul gunung', 'Lawan dipikul melintang di bahu, lalu Badra melompat dan menindihnya dengan seluruh berat badan.', 92, [[62, 126, true]], {
      marks: [8, 20, 34, 48, 62, 76], land: 62, slide: 0.2, tuck: 0, lift: [[36, 0], [49, 0.52, 'pelan'], [62, 0, 'cepat']],
      path: [[0, 0.64, 0, 0], [8, 0.52, -0.05, 12], [20, 0.18, 0.62, 78], [34, 0.02, 0.78, 92], [49, 0.12, 1.28, 94, 'pelan'], [62, 0.42, LIE, 90, 'cepat']],
    }),
  },
};

const mao: CharacterDef = {
  id: 'mao', name: 'Mao', species: 'Harimau', style: 'Tapak Suci',
  blurb: 'Kuda-kuda rendah, telapak terbuka. Ia menunggu pukulan lawan, menepisnya, lalu membalas sebelum lawan sempat berdiri tegak.',
  stats: { power: 6, speed: 7, reach: 6, technique: 9 },
  walk: 2.6, back: 2.2, run: 5.7, jump: 9.6, weight: 0.98,
  moves: {
    light: mv('light', {
      label: 'Tapak lurus', total: 19, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.7]],
      hits: [{ from: 5, to: 7, box: box(0.72, 1.4, 0.35, 0.15), damage: 40, hitstun: 17, blockstun: 11, push: 2.1, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Tebasan telapak', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.3]],
      hits: [{ from: 7, to: 9, box: box(0.68, 1.44, 0.38, 0.2), damage: 52, hitstun: 20, blockstun: 13, push: 2.6, hitstop: 6 }],
    }),
    // Berputar penuh, tumit kanan menyabet dari belakang.
    heavy: mv('heavy', {
      label: 'Tendangan balik', total: 43, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 15, 2.3]],
      hits: [{ from: 15, to: 18, box: box(0.9, 1.3, 0.46, 0.27), damage: 100, hitstun: 26, blockstun: 18, push: 5.4, hitstop: 10, strong: true }],
    }),
    low: low(['Tapak bawah', 19, 5, 7, box(0.7, 0.8, 0.35, 0.16), 32]),
    sweep: sweep(['Sapuan belakang', 41, 12, 16, box(0.86, 0.24, 0.5, 0.2), 58]),
    rise: rise(['Tapak naik', 37, 8, 14, box(0.52, 1.35, 0.36, 0.57), 62]),
    air: air(['Terkaman', 25, 6, 13, box(0.54, 1.0, 0.38, 0.36), 46]),
    airKick: airKick(['Tendangan terbang', 30, 6, 16, box(0.66, 0.74, 0.44, 0.32), 62]),
    // Menunggu dalam kuda-kuda; pukulan yang masuk selama itu ditepis dan balasannya keluar seketika.
    special: mv('special', {
      label: 'Tangkis Rimba', total: 56, meterCost: 25, chip: 0.12, cancels: ['ultimate'], parry: [3, 18],
      note: 'Menepis pukulan yang datang tanpa kehilangan HP, lalu membalas dengan tapak yang tidak sempat diblok. Cengkeraman dan gigitan Krok tidak bisa ditepis.',
      drive: [[19, 25, 5]],
      hits: [{ from: 24, to: 27, box: box(0.8, 1.32, 0.46, 0.36), damage: 104, hitstun: 30, blockstun: 20, push: 5.6, launch: 6.2, hitstop: 12, strong: true }],
    }),
    ultimate: mv('ultimate', {
      label: 'Auman Rimba Raya', total: 106, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 22],
      drive: [[16, 23, 9.4], [32, 36, 3], [46, 53, 3.4], [72, 77, 3]],
      hits: [
        { from: 20, to: 24, box: box(0.74, 1.35, 0.55, 0.4), damage: 58, hitstun: 34, blockstun: 22, push: 0.8, hitstop: 7 },
        { from: 36, to: 39, box: box(0.74, 1.4, 0.58, 0.4), damage: 58, hitstun: 38, blockstun: 22, push: 0.8, hitstop: 7 },
        { from: 53, to: 57, box: box(0.86, 1.25, 0.62, 0.42), damage: 78, hitstun: 46, blockstun: 26, push: 0.6, hitstop: 11, strong: true },
        { from: 77, to: 83, box: box(1.05, 1.2, 0.9, 0.75), damage: 128, hitstun: 40, blockstun: 26, push: 8, launch: 9, hitstop: 18, strong: true },
      ],
    }),
    grab: grab(6, 8, 36, box(0.55, 1.2, 0.3, 0.4)),
    throw: hurl('Lontar punggung', 'Merunduk ke bawah tubuh lawan, mengangkatnya dengan punggung, lalu melontarkannya terbalik ke belakang. Posisi kalian bertukar.', 68, [[22, 40], [46, 70, true]], {
      marks: [8, 16, 24, 34, 46], land: 46, slide: -0.8, tuck: 0.35,
      path: [[0, 0.62, 0, 0], [8, 0.5, 0, -16], [16, 0.32, 0.14, -58], [24, 0.02, 0.62, -108, 'rata'], [46, -1.7, LIE, -270, 0.62]],
    }),
  },
};

const king: CharacterDef = {
  id: 'king', name: 'King', species: 'Kucing', style: 'MMA',
  blurb: 'Mukanya menggemaskan, tangannya tidak. Tinju, bantingan, dan dua gada raksasa yang tidak cukup ditahan dengan blok.',
  stats: { power: 8, speed: 6, reach: 6, technique: 5 },
  walk: 2.5, back: 2.1, run: 5.4, jump: 9.2, weight: 1.06,
  moves: {
    light: mv('light', {
      label: 'Jab bertubi', total: 18, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.7]],
      hits: [{ from: 5, to: 7, box: box(0.7, 1.36, 0.34, 0.15), damage: 38, hitstun: 17, blockstun: 11, push: 2.1, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Hook kanan', total: 25, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.3]],
      hits: [{ from: 8, to: 10, box: box(0.62, 1.4, 0.37, 0.2), damage: 54, hitstun: 21, blockstun: 13, push: 2.8, hitstop: 7 }],
    }),
    heavy: mv('heavy', {
      label: 'Overhand', total: 43, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[7, 15, 2.6]],
      hits: [{ from: 15, to: 18, box: box(0.76, 1.3, 0.42, 0.34), damage: 104, hitstun: 27, blockstun: 19, push: 5, hitstop: 11, strong: true }],
    }),
    low: low(['Pukulan rusuk', 20, 5, 7, box(0.68, 0.8, 0.34, 0.17), 33]),
    sweep: sweep(['Tendangan betis', 40, 12, 15, box(0.78, 0.32, 0.44, 0.24), 62]),
    rise: rise(['Uppercut', 38, 8, 14, box(0.5, 1.35, 0.36, 0.56), 70]),
    air: air(['Superman punch', 26, 7, 14, box(0.64, 1.08, 0.4, 0.32), 54]),
    airKick: airKick(['Tendangan dua kaki', 32, 7, 17, box(0.62, 0.7, 0.44, 0.32), 68]),
    // Satu gada dicabut dari punggung dan dihantamkan dari atas kepala.
    special: mv('special', {
      label: 'Hantam Gada', total: 64, meterCost: 25, chip: 0.35, cancels: ['ultimate'],
      note: 'Terlalu berat untuk ditahan: blok tetap menerima sepertiga damage. Ayunannya lambat, jadi masih bisa dihindari atau disela.',
      drive: [[14, 25, 2.6]],
      hits: [{ from: 25, to: 28, box: box(1.0, 0.85, 0.52, 0.85), damage: 120, hitstun: 32, blockstun: 24, push: 3.4, launch: 6.4, hitstop: 15, strong: true }],
    }),
    // Satu pukulan pembuka, dua sabetan gada berputar, lalu kedua gada jatuh bersamaan.
    ultimate: mv('ultimate', {
      label: 'Badai Dua Gada', total: 118, meterCost: 100, chip: 0.2, cancels: [], invuln: [0, 22],
      drive: [[16, 23, 9.2], [40, 62, 1.6], [80, 88, 3]],
      hits: [
        { from: 20, to: 24, box: box(0.72, 1.3, 0.55, 0.42), damage: 56, hitstun: 46, blockstun: 30, push: 0.5, hitstop: 8 },
        { from: 47, to: 50, box: box(0.95, 1.1, 0.8, 0.5), damage: 66, hitstun: 42, blockstun: 26, push: 0.7, hitstop: 9, strong: true },
        { from: 61, to: 64, box: box(0.95, 1.1, 0.85, 0.5), damage: 66, hitstun: 46, blockstun: 32, push: 0.6, hitstop: 9, strong: true },
        { from: 88, to: 92, box: box(1.0, 0.9, 0.85, 0.9), damage: 146, hitstun: 40, blockstun: 28, push: 5.6, launch: 9.4, hitstop: 20, strong: true },
      ],
    }),
    grab: grab(6, 8, 37, box(0.56, 1.1, 0.32, 0.4)),
    throw: hurl('Double leg', 'Menyambar kedua kaki lawan, membantingnya telentang, lalu menindih dan menghujaninya dengan tinju.', 92, [[28, 46, true], [42, 12], [52, 12], [64, 34, true]], {
      marks: [8, 18, 28, 36, 42, 47, 52, 59, 64], land: 70, slide: 0.5, tuck: 0.15,
      path: [[0, 0.64, 0, 0], [8, 0.6, 0, -10], [18, 0.4, 0.4, 46], [28, 0.72, LIE, 90, 'cepat'], [36, 0.56, LIE, 90], [64, 0.56, LIE, 90], [70, 0.62, LIE, 90]],
    }),
  },
};

const sisik: CharacterDef = {
  id: 'sisik', name: 'Sisik', species: 'Trenggiling', style: 'Aikido',
  blurb: 'Tenang dan berlapis baja. Ia membiarkan lawan memukul bloknya, lalu menggulung balik sebelum lawan sempat menarik tangan.',
  stats: { power: 5, speed: 5, reach: 5, technique: 10 },
  walk: 2.4, back: 2.2, run: 5.2, jump: 9.0, weight: 1.1,
  moves: {
    light: mv('light', {
      label: 'Tepukan telapak', total: 19, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.8]],
      hits: [{ from: 5, to: 7, box: box(0.68, 1.36, 0.35, 0.16), damage: 36, hitstun: 17, blockstun: 11, push: 2.0, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Tebasan lengan', total: 25, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.3]],
      hits: [{ from: 8, to: 10, box: box(0.68, 1.4, 0.37, 0.22), damage: 47, hitstun: 21, blockstun: 13, push: 2.5, hitstop: 6 }],
    }),
    // Berputar masuk seperti pintu, lalu ekornya menyabet dari luar.
    heavy: mv('heavy', {
      label: 'Sabetan ekor sisik', total: 42, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[6, 14, 2.3]],
      hits: [{ from: 14, to: 18, box: box(0.9, 0.95, 0.5, 0.36), damage: 96, hitstun: 26, blockstun: 18, push: 5.2, hitstop: 10, strong: true }],
    }),
    low: low(['Tusukan jari', 19, 5, 7, box(0.68, 0.8, 0.34, 0.16), 30]),
    sweep: sweep(['Ekor menyapu', 41, 12, 16, box(0.86, 0.24, 0.5, 0.2), 58]),
    rise: rise(['Dorongan dagu', 38, 8, 14, box(0.5, 1.35, 0.36, 0.56), 62]),
    air: air(['Tebasan jatuh', 25, 6, 13, box(0.52, 1.0, 0.36, 0.34), 44]),
    airKick: airKick(['Bola jatuh', 34, 7, 20, box(0.3, 0.62, 0.46, 0.44), 64], [], 24),
    // Menggulung menjadi bola: kebal selama melipat, lalu menggelinding. Satu-satunya jurus yang bisa keluar saat blok baru saja dipukul.
    special: mv('special', {
      label: 'Bola Sisik', total: 50, meterCost: 25, chip: 0.12, cancels: ['ultimate'], riposte: true, invuln: [0, 14],
      note: 'Bisa dikeluarkan saat blokmu baru saja dipukul: sisiknya menutup, serangan lawan lewat, dan bolanya menggilas balik.',
      drive: [[8, 26, 5.6]],
      hits: [{ from: 12, to: 24, box: box(0.36, 0.6, 0.5, 0.5), damage: 104, hitstun: 30, blockstun: 16, push: 4.6, launch: 6.4, hitstop: 11, strong: true }],
    }),
    // Menggilas maju menembus lawan, menggilas balik dari belakang, lalu semua sisiknya terbuka sekaligus.
    ultimate: mv('ultimate', {
      label: 'Gulungan Seribu Perisai', total: 112, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 24], passThrough: true,
      drive: [[16, 29, 10], [42, 54, -10], [68, 73, 5]],
      hits: [
        { from: 18, to: 28, box: box(0.1, 0.7, 0.6, 0.6), damage: 68, hitstun: 44, blockstun: 28, push: 0.3, hitstop: 8 },
        { from: 43, to: 53, box: box(-0.1, 0.7, 0.6, 0.6), damage: 72, hitstun: 46, blockstun: 30, push: 0.3, hitstop: 8 },
        { from: 75, to: 80, box: box(0.3, 1.1, 1.35, 1.0), damage: 188, hitstun: 40, blockstun: 26, push: 6, launch: 9.4, hitstop: 19, strong: true },
      ],
    }),
    grab: grab(5, 8, 36, box(0.55, 1.2, 0.3, 0.4)),
    throw: hurl('Roda sisik', 'Memeluk lawan, menggelinding satu putaran penuh bersamanya, lalu melontarkannya dari puncak putaran.', 82, [[20, 30], [32, 26], [58, 60, true]], {
      marks: [9, 20, 26, 32, 38, 58], land: 58, slide: 1.8, tuck: 0.6,
      path: [[0, 0.62, 0, 0], [9, 0.5, 0, 12], [20, 0.12, LIE, 90, 'cepat'], [26, -0.36, -0.5, 180, 'rata'], [32, -0.06, -0.14, 270, 'rata'], [38, 0.42, 0.3, 330, 'rata'], [58, 2.5, LIE, 450, 0.42]],
    }, { drive: [[10, 36, 2.6]] }),
  },
};

const cili: CharacterDef = {
  id: 'cili', name: 'Cili', species: 'Kancil', style: 'Capoeira',
  blurb: 'Kecil, cerdik, dan tidak pernah diam. Ia menghindar dengan menari, lalu kakinya datang dari arah yang tidak disangka.',
  stats: { power: 4, speed: 10, reach: 6, technique: 8 },
  walk: 3.0, back: 2.9, run: 6.8, jump: 10.6, weight: 0.86,
  moves: {
    light: mv('light', {
      label: 'Kibasan tumit', total: 17, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[1, 5, 2.0]],
      hits: [{ from: 4, to: 6, box: box(0.72, 1.34, 0.35, 0.17), damage: 37, hitstun: 16, blockstun: 10, push: 1.9, hitstop: 4 }],
    }),
    light2: mv('light2', {
      label: 'Sabit bulan', total: 24, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 7, 2.7]],
      hits: [{ from: 7, to: 10, box: box(0.76, 1.35, 0.4, 0.24), damage: 51, hitstun: 21, blockstun: 12, push: 2.3, hitstop: 5 }],
    }),
    // Kedua tangan di tanah dan badan merunduk; pukulan setinggi kepala lewat di atasnya.
    heavy: mv('heavy', {
      label: 'Kaki kompas', total: 41, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'], duck: [3, 14],
      note: 'Merunduk sebelum menendang, jadi pukulan setinggi kepala lewat di atasnya.',
      drive: [[5, 13, 2.6]],
      hits: [{ from: 14, to: 18, box: box(0.86, 1.15, 0.48, 0.36), damage: 90, hitstun: 25, blockstun: 16, push: 5, hitstop: 9, strong: true }],
    }),
    low: low(['Kuku rendah', 17, 4, 6, box(0.7, 0.7, 0.35, 0.18), 27]),
    sweep: sweep(['Rasteira', 36, 10, 14, box(0.86, 0.22, 0.48, 0.2), 54]),
    rise: rise(['Tumit naik', 36, 7, 13, box(0.52, 1.38, 0.38, 0.6), 58]),
    air: air(['Lutut lompat', 22, 4, 12, box(0.5, 0.95, 0.35, 0.34), 38]),
    airKick: airKick(['Kincir udara', 29, 6, 17, box(0.58, 0.78, 0.44, 0.4), 58]),
    // Mundur berputar sambil kebal, lalu kaki panjangnya datang memutar.
    special: mv('special', {
      label: 'Putaran Akal', total: 50, meterCost: 25, chip: 0.12, cancels: ['ultimate'], invuln: [2, 13],
      note: 'Berjungkir mundur dan kebal sesaat, lalu berputar maju dengan tendangan panjang. Paling ampuh saat lawan baru mulai memukul.',
      drive: [[2, 9, -3.6], [13, 21, 8.4]],
      hits: [{ from: 18, to: 23, box: box(0.8, 1.2, 0.52, 0.42), damage: 106, hitstun: 30, blockstun: 18, push: 4, launch: 6.4, hitstop: 10, strong: true }],
    }),
    // Lima tendangan yang mengalir satu ke yang lain, ditutup salto dengan kedua kaki.
    ultimate: mv('ultimate', {
      label: 'Tarian Rimba', total: 112, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 21],
      drive: [[15, 22, 10], [30, 33, 3], [42, 46, 3], [55, 59, 3], [70, 78, 4]], hop: [[68, 5.4]],
      hits: [
        { from: 18, to: 22, box: box(0.76, 1.2, 0.55, 0.42), damage: 46, hitstun: 30, blockstun: 19, push: 0.9, hitstop: 5 },
        { from: 33, to: 36, box: box(0.78, 0.7, 0.58, 0.6), damage: 46, hitstun: 30, blockstun: 19, push: 0.9, hitstop: 5 },
        { from: 46, to: 49, box: box(0.78, 1.25, 0.58, 0.45), damage: 46, hitstun: 30, blockstun: 19, push: 0.9, hitstop: 5 },
        { from: 59, to: 62, box: box(0.78, 1.2, 0.6, 0.5), damage: 46, hitstun: 36, blockstun: 22, push: 0.8, hitstop: 6 },
        { from: 79, to: 85, box: box(0.8, 0.8, 0.75, 0.8), damage: 146, hitstun: 40, blockstun: 26, push: 6, launch: 9.2, hitstop: 17, strong: true },
      ],
    }),
    grab: grab(5, 7, 34, box(0.54, 1.2, 0.28, 0.4)),
    throw: hurl('Jepit kancil', 'Bertumpu pada kedua tangan, menjepit leher lawan dengan kaki, lalu membalikkannya sampai kepala mendarat duluan.', 72, [[20, 22], [40, 78, true]], {
      marks: [8, 14, 20, 30, 40, 54], land: 44, slide: 1.2, tuck: 0.1,
      path: [[0, 0.62, 0, 0], [8, 0.74, 0, 0], [14, 0.86, 0, -4], [20, 0.88, 0, -18], [30, 1.02, 0.34, -110], [40, 1.2, -0.3, -196, 'cepat'], [44, 1.45, LIE, -270]],
    }),
  },
};

const kasu: CharacterDef = {
  id: 'kasu', name: 'Kasu', species: 'Kasuari', style: 'Taekwondo',
  blurb: 'Semua serangannya kaki, dan kakinya paling panjang. Lawan jarang sempat mendekat; tetapi sekali mendekat, ia kerepotan.',
  stats: { power: 7, speed: 6, reach: 10, technique: 5 },
  walk: 2.6, back: 2.4, run: 6.4, jump: 9.8, weight: 1.02,
  moves: {
    light: mv('light', {
      label: 'Tendangan depan', total: 21, meterCost: 0, chip: 0, cancels: ['light2', 'heavy', 'low', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 6, 1.4]],
      hits: [{ from: 6, to: 8, box: box(0.9, 1.34, 0.4, 0.16), damage: 34, hitstun: 17, blockstun: 11, push: 2.5, hitstop: 5 }],
    }),
    light2: mv('light2', {
      label: 'Tendangan putar', total: 28, meterCost: 0, chip: 0, cancels: ['heavy', 'sweep', 'rise', 'special', 'ultimate'],
      drive: [[2, 8, 2.0]],
      hits: [{ from: 9, to: 12, box: box(0.92, 1.35, 0.44, 0.22), damage: 42, hitstun: 22, blockstun: 13, push: 2.8, hitstop: 6 }],
    }),
    heavy: mv('heavy', {
      label: 'Tendangan samping', total: 44, meterCost: 0, chip: 0, cancels: ['special', 'ultimate'],
      drive: [[7, 15, 2.0]],
      hits: [{ from: 14, to: 17, box: box(1.08, 1.25, 0.52, 0.24), damage: 86, hitstun: 26, blockstun: 17, push: 6, hitstop: 10, strong: true }],
    }),
    low: low(['Cakar tulang kering', 21, 6, 8, box(0.84, 0.55, 0.38, 0.18), 31]),
    sweep: sweep(['Sapuan kaki panjang', 42, 13, 16, box(1.0, 0.22, 0.5, 0.2), 60]),
    rise: rise(['Tendangan kapak', 40, 9, 15, box(0.6, 1.4, 0.4, 0.6), 64]),
    air: air(['Lutut terbang', 26, 6, 14, box(0.56, 0.95, 0.38, 0.36), 45]),
    airKick: airKick(['Tendangan belah angin', 31, 7, 18, box(0.74, 0.72, 0.48, 0.34), 64]),
    // Melompat pendek, lalu cakar belati di jari tengahnya menyayat dua kali dari atas.
    special: mv('special', {
      label: 'Cakar Belati', total: 51, meterCost: 25, chip: 0.12, cancels: ['ultimate'],
      note: 'Melompat maju dan menyayat dua kali dengan cakar. Jangkauannya sangat jauh, tetapi pendaratannya lambat.',
      drive: [[6, 22, 3.6]], hop: [[6, 4.6]],
      hits: [
        { from: 13, to: 16, box: box(0.92, 0.95, 0.5, 0.42), damage: 42, hitstun: 26, blockstun: 16, push: 1, hitstop: 6 },
        { from: 21, to: 25, box: box(0.96, 0.8, 0.52, 0.6), damage: 68, hitstun: 30, blockstun: 18, push: 4.6, launch: 6.4, hitstop: 11, strong: true },
      ],
    }),
    // Berlari menerjang, empat tendangan beruntun, lalu kedua cakar turun bersama badai.
    ultimate: mv('ultimate', {
      label: 'Badai Papua', total: 116, meterCost: 100, chip: 0.12, cancels: [], invuln: [0, 22],
      drive: [[15, 23, 9.6], [32, 35, 2.4], [43, 46, 2.4], [54, 57, 2.4], [68, 80, 3.4]], hop: [[66, 7]],
      hits: [
        { from: 19, to: 24, box: box(0.86, 1.2, 0.6, 0.42), damage: 46, hitstun: 30, blockstun: 18, push: 0.9, hitstop: 5 },
        { from: 35, to: 37, box: box(0.92, 1.3, 0.62, 0.4), damage: 42, hitstun: 28, blockstun: 17, push: 0.9, hitstop: 5 },
        { from: 46, to: 48, box: box(0.92, 0.8, 0.62, 0.5), damage: 42, hitstun: 28, blockstun: 17, push: 0.9, hitstop: 5 },
        { from: 57, to: 60, box: box(0.92, 1.35, 0.62, 0.45), damage: 42, hitstun: 40, blockstun: 24, push: 0.7, hitstop: 6 },
        { from: 84, to: 90, box: box(0.95, 0.9, 0.95, 0.85), damage: 160, hitstun: 40, blockstun: 26, push: 6.6, launch: 9.4, hitstop: 19, strong: true },
      ],
    }),
    grab: grab(7, 9, 38, box(0.62, 1.2, 0.32, 0.4)),
    throw: hurl('Cengkeram belati', 'Satu cakar mencengkeram dada lawan dan menginjaknya ke tanah, mengangkatnya lagi, lalu kaki yang lain menendangnya jauh ke belakang.', 86, [[22, 42, true], [48, 66, true]], {
      marks: [10, 22, 30, 41, 48, 66], land: 66, slide: 2.2, tuck: 0,
      path: [[0, 0.66, 0, 0], [10, 0.86, 0, 6], [22, 0.92, LIE, 90, 'cepat'], [30, 0.92, LIE, 90], [41, 1.0, -0.02, 24, 'pelan'], [48, 1.02, 0.02, 14], [66, 3.4, LIE, 90, 0.42]],
    }),
  },
};

/** Urutan ini dipakai jaringan (pack.ts): tambah di akhir, jangan diacak. */
export const CHARACTERS: Record<string, CharacterDef> = { ragnar, fenrir, brutus, kitsune, nox, aeris, krok, pandu, komo, badra, mao, king, sisik, cili, kasu };
export const CHARACTER_IDS = Object.keys(CHARACTERS);
export const isCharacter = (id: unknown): id is string =>
  typeof id === 'string' && Object.hasOwn(CHARACTERS, id);
