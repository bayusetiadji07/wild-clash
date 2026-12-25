/**
 * Merapikan efek suara mentah (ElevenLabs Sound Effects v3) menjadi berkas siap pakai.
 * Mentahnya ada di .data/sfx-raw/<jenis>.<n>.mp3, resepnya di sini, prompt-nya di tools/sfx-prompts.json, hasilnya di packages/client/public/assets/sfx.
 * Pakai: npx tsx tools/sfx.ts   (butuh ffmpeg di PATH)
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';

const RAW = '.data/sfx-raw', OUT = 'packages/client/public/assets/sfx', SR = 44100;
/** Satu lapisan: berkas mentah, potong rumble di bawah hp Hz, kecepatan putar, porsi, dan mulai (detik setelah hentakan). */
interface Layer { from: string; hp?: number; rate?: number; mix?: number; at?: number; skip?: number }
interface Recipe { layers: Layer[]; max: number; level?: number }
const L = (from: string, hp = 45, mix = 1, rate = 1, at = 0, skip = 0): Layer => ({ from, hp, mix, rate, at, skip });
/** level = keras relatif; max = panjang maksimum (detik), ujungnya memudar. */
const RECIPES: Record<string, Recipe> = {
  // pukulan ringan: tepukan daging pendek
  'light.0': { layers: [L('light.0')], max: 0.24 }, 'light.1': { layers: [L('light.1')], max: 0.24 }, 'light.2': { layers: [L('light.2')], max: 0.24 },
  // tendangan/serangan berat: badan bas + tepukan supaya terdengar di speaker HP
  'heavy.0': { layers: [L('heavy.2'), L('light.0', 200, 0.6, 0.85)], max: 0.42, level: 1.15 }, 'heavy.1': { layers: [L('heavy.1'), L('light.2', 200, 0.7, 0.8)], max: 0.46, level: 1.15 }, 'heavy.2': { layers: [L('heavy.0'), L('rise.0', 200, 0.7, 0.9)], max: 0.46, level: 1.15 },
  'rise.0': { layers: [L('rise.0')], max: 0.36, level: 1.1 }, 'rise.1': { layers: [L('rise.1')], max: 0.38, level: 1.1 }, 'rise.2': { layers: [L('rise.2'), L('light.1', 300, 0.5)], max: 0.4, level: 1.1 },
  'sweep.0': { layers: [L('light.1', 80), L('sweep.0', 200, 0.8)], max: 0.34 }, 'sweep.1': { layers: [L('land.3', 80), L('sweep.1', 200, 0.5)], max: 0.34 },
  // kibasan: buang gemuruh angin, sisakan desisnya
  'swing.0': { layers: [L('swing.1', 220)], max: 0.2, level: 0.42 }, 'swing.1': { layers: [L('swing.3', 220)], max: 0.2, level: 0.42 }, 'swing.2': { layers: [L('swing.0', 260, 1, 1.15)], max: 0.2, level: 0.42 },
  'swingBig.0': { layers: [L('swingBig.0', 160)], max: 0.34, level: 0.55 }, 'swingBig.1': { layers: [L('swingBig.2', 160)], max: 0.36, level: 0.55 }, 'swingBig.2': { layers: [L('swingBig.1', 160)], max: 0.34, level: 0.55 },
  'block.0': { layers: [L('block.0')], max: 0.18, level: 0.8 }, 'block.1': { layers: [L('block.1')], max: 0.18, level: 0.8 }, 'block.2': { layers: [L('block.0', 45, 1, 0.86)], max: 0.2, level: 0.8 },
  'down.0': { layers: [L('down.1'), L('land.0', 250, 0.4)], max: 0.4 }, 'down.1': { layers: [L('down.2'), L('land.3', 250, 0.4)], max: 0.4 },
  'land.0': { layers: [L('land.1')], max: 0.24, level: 0.5 }, 'land.1': { layers: [L('land.3')], max: 0.24, level: 0.5 },
  'grab.0': { layers: [L('grab.1')], max: 0.4, level: 0.8 }, 'grab.1': { layers: [L('grab.2')], max: 0.36, level: 0.8 },
  'quake.0': { layers: [L('quake.1'), L('down.3', 100, 0.5)], max: 1.1, level: 1.2 }, 'quake.1': { layers: [L('quake.3'), L('down.1', 100, 0.5)], max: 1.1, level: 1.2 },
  'gust.0': { layers: [L('gust.0', 130)], max: 0.5, level: 0.8 }, 'gust.1': { layers: [L('gust.2', 130)], max: 0.5, level: 0.8 },
  'snap.0': { layers: [L('snap.2'), L('heavy.2', 60, 0.6)], max: 0.26, level: 1.1 }, 'snap.1': { layers: [L('snap.3'), L('heavy.1', 60, 0.6)], max: 0.26, level: 1.1 },
  'ko.0': { layers: [L('ko.1', 30, 0.8), L('heavy.2', 60, 0.9), L('quake.2', 120, 0.45)], max: 1.7, level: 1.3 },
  'fight.0': { layers: [L('gong.1'), L('ko.3', 60, 0.5)], max: 1.6, level: 0.9 }, 'round.0': { layers: [L('gong.2', 45, 1, 0.9)], max: 1.7, level: 0.7 },
  'bell.0': { layers: [L('bell.2', 45, 1, 0.62), L('bell.0', 45, 0.3, 0.62)], max: 6, level: 0.9 },
  'special.0': { layers: [L('special.2')], max: 0.7, level: 0.75 }, 'special.1': { layers: [L('special.0', 45, 1, 1.15, 0, 0.22)], max: 0.6, level: 0.75 },
  'roar.0': { layers: [L('dragon.2')], max: 1.9 },
  // dunia jelajah
  'step-grass.0': { layers: [L('step-grass.0', 200)], max: 0.26, level: 0.3 }, 'step-grass.1': { layers: [L('step-grass.1', 200)], max: 0.26, level: 0.3 }, 'step-grass.2': { layers: [L('step-grass.3', 200)], max: 0.26, level: 0.3 },
  'step-wet.0': { layers: [L('step-wet.0', 120)], max: 0.26, level: 0.32 }, 'step-wet.1': { layers: [L('step-wet.1', 120)], max: 0.26, level: 0.32 }, 'step-wet.2': { layers: [L('step-wet.2', 120)], max: 0.26, level: 0.32 },
  'step-snow.0': { layers: [L('step-snow.0', 120)], max: 0.3, level: 0.34 }, 'step-snow.1': { layers: [L('step-snow.1', 120)], max: 0.3, level: 0.34 }, 'step-snow.2': { layers: [L('step-snow.2', 120)], max: 0.3, level: 0.34 },
  'step-ash.0': { layers: [L('step-ash.0', 120)], max: 0.26, level: 0.32 }, 'step-ash.1': { layers: [L('step-ash.2', 120)], max: 0.26, level: 0.32 }, 'step-ash.2': { layers: [L('step-ash.3', 120)], max: 0.26, level: 0.32 },
  'step-water.0': { layers: [L('step-water.0', 120)], max: 0.34, level: 0.42 }, 'step-water.1': { layers: [L('step-water.1', 120)], max: 0.34, level: 0.42 }, 'step-water.2': { layers: [L('step-water.0', 120, 1, 0.86)], max: 0.36, level: 0.42 },
  'alert.0': { layers: [L('alert.0', 90)], max: 0.6, level: 0.8 }, 'alert.1': { layers: [L('alert.3', 90)], max: 0.6, level: 0.8 },
  'tell.0': { layers: [L('tell.0', 200)], max: 0.34, level: 0.6 }, 'tell.1': { layers: [L('tell.1', 200)], max: 0.4, level: 0.6 },
  'vanish.0': { layers: [L('vanish.0', 120)], max: 1.1, level: 0.7 }, 'vanish.1': { layers: [L('vanish.2', 120)], max: 1.1, level: 0.7 },
  'burn.0': { layers: [L('burn.0', 100)], max: 0.5, level: 0.7 }, 'burn.1': { layers: [L('burn.3', 100)], max: 0.5, level: 0.7 },
  'freed.0': { layers: [L('freed.0', 70), L('shard.0', 200, 0.3, 0.75, 0.2)], max: 1.4, level: 0.9 },
  'shard.0': { layers: [L('shard.2', 200), L('bell.0', 200, 0.45, 1.35)], max: 1.8, level: 0.8 },
  'fruit.0': { layers: [L('fruit.0', 120)], max: 0.4, level: 0.7 }, 'fruit.1': { layers: [L('fruit.2', 120)], max: 0.4, level: 0.7 },
  'gate.0': { layers: [L('gate.1', 45), L('gate.2', 45, 0.5)], max: 3.1, level: 1 },
  // auman: .0 panjang untuk ultimate, .1 pendek untuk special
  'cry-ragnar.0': { layers: [L('cry-ragnar.1')], max: 1.3, level: 1.1 }, 'cry-ragnar.1': { layers: [L('cry-ragnar.3')], max: 0.62 },
  'cry-fenrir.0': { layers: [L('cry-fenrir.1')], max: 1.6 }, 'cry-fenrir.1': { layers: [L('cry-fenrir.0')], max: 0.6 },
  'cry-brutus.0': { layers: [L('cry-brutus.1', 45, 1, 0.92)], max: 1.4, level: 1.1 }, 'cry-brutus.1': { layers: [L('cry-brutus.0', 45, 1, 0.92)], max: 0.62 },
  'cry-kitsune.0': { layers: [L('cry-kitsune.0')], max: 1, level: 0.85 }, 'cry-kitsune.1': { layers: [L('cry-kitsune.1')], max: 0.5, level: 0.75 },
  'cry-nox.0': { layers: [L('cry-nox.0')], max: 1.4 }, 'cry-nox.1': { layers: [L('cry-nox.1')], max: 0.6 },
  'cry-aeris.0': { layers: [L('cry-aeris.1')], max: 1.2, level: 0.7 }, 'cry-aeris.1': { layers: [L('cry-aeris.0')], max: 0.55, level: 0.6 },
  'cry-krok.0': { layers: [L('cry-krok.1', 45, 1, 0.85)], max: 1.6, level: 1.1 }, 'cry-krok.1': { layers: [L('cry-krok.2', 45, 1, 0.85)], max: 0.7 },
  'cry-komo.0': { layers: [L('cry-komo.0', 45, 1, 0.92)], max: 1.6, level: 1.05 }, 'cry-komo.1': { layers: [L('cry-komo.2')], max: 0.66, level: 0.95 },
  'cry-badra.0': { layers: [L('cry-badra.3', 45, 1, 0.86)], max: 1.4, level: 1.1 }, 'cry-badra.1': { layers: [L('cry-badra.0', 45, 1, 0.9)], max: 0.7 },
  'cry-mao.0': { layers: [L('cry-mao.3', 45, 1, 0.92)], max: 1.8, level: 1.1 }, 'cry-mao.1': { layers: [L('cry-mao.2')], max: 0.7 },
  'cry-king.0': { layers: [L('cry-king.1')], max: 1.3, level: 0.9 }, 'cry-king.1': { layers: [L('cry-king.3')], max: 0.62, level: 0.8 },
  'cry-sisik.0': { layers: [L('cry-sisik.1', 45, 1, 0.92, 0, 1.12), L('cry-sisik.2', 160, 0.5)], max: 1.4, level: 1.05 }, 'cry-sisik.1': { layers: [L('cry-sisik.2')], max: 0.62, level: 0.95 },
  'cry-cili.0': { layers: [L('cry-cili.2')], max: 1.2, level: 0.8 }, 'cry-cili.1': { layers: [L('cry-cili.0')], max: 0.5, level: 0.75 },
  'cry-kasu.0': { layers: [L('cry-kasu.2', 40, 1, 0.9)], max: 1.8, level: 1.15 }, 'cry-kasu.1': { layers: [L('cry-kasu.1', 45, 1, 1, 0, 0.3)], max: 0.72, level: 1.05 },
  // bola sisik menggelinding di lantai batu
  'roll.0': { layers: [L('roll.0', 90)], max: 1.1, level: 0.9 }, 'roll.1': { layers: [L('roll.1', 90)], max: 1.1, level: 0.9 },
  // telapak menepis pukulan, dan gada King menghantam lantai
  'parry.0': { layers: [L('parry.0', 120)], max: 0.4, level: 0.95 }, 'parry.1': { layers: [L('parry.1', 120)], max: 0.4, level: 0.95 },
  'mace.0': { layers: [L('mace.0'), L('quake.1', 60, 0.45)], max: 1, level: 1.2 }, 'mace.1': { layers: [L('mace.1'), L('quake.3', 60, 0.45)], max: 1, level: 1.2 },
  // racun menyembur, dan pukulan yang ditahan kulit badak
  'spit.0': { layers: [L('spit.0', 160)], max: 0.4, level: 0.75 }, 'spit.1': { layers: [L('spit.2', 160), L('spit.1', 300, 0.4)], max: 0.4, level: 0.75 },
  'armor.0': { layers: [L('armor.1'), L('down.1', 60, 0.5, 1.2)], max: 0.28 }, 'armor.1': { layers: [L('armor.3'), L('down.2', 60, 0.5, 1.2)], max: 0.28 },
  'cry-pandu.0': { layers: [L('cry-pandu.3')], max: 1, level: 0.85 }, 'cry-pandu.1': { layers: [L('cry-pandu.2')], max: 0.5, level: 0.75 },
};

/** Suasana wilayah yang berulang: berkas mentah, potong rumble, dan keras relatif. */
const AMBIENCE: Record<string, { from: string; hp: number; level: number }> = {
  'amb-jungle-temple': { from: 'amb-jungle-temple.1', hp: 90, level: 0.8 }, 'amb-neon-city': { from: 'amb-neon-city.1', hp: 90, level: 0.9 },
  'amb-frozen-mountain': { from: 'amb-frozen-mountain.0', hp: 110, level: 1 }, 'amb-lava-kingdom': { from: 'amb-lava-kingdom.0', hp: 70, level: 1 },
};
/** Panjang putaran suasana (detik); sama dengan AMB_LOOP di client/src/game/audio.ts. */
const LOOP = 13.4, PAD = 0.12;

const ff = (args: string[], input?: Buffer) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 26 });
  if (r.status) throw new Error(`ffmpeg: ${r.stderr}`);
  return r.stdout;
};
/** Baca mono, buang rumble, geser ke hentakan pertama. */
function read(l: Layer) {
  const rate = l.rate ?? 1, b = ff(['-i', `${RAW}/${l.from}.mp3`, '-af', `highpass=f=${l.hp}:p=2,highpass=f=${l.hp}:p=2,asetrate=${Math.round(SR * rate)},aresample=${SR}`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  const x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2).slice((l.skip ?? 0) * SR | 0);
  const pk = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (pk < 0.02) throw new Error(`${l.from} hampir tanpa suara`);
  let on = x.findIndex((v) => Math.abs(v) > pk * 0.09);
  on = Math.max(0, on - 80);
  const y = x.slice(on), g = 1 / loud(y);
  return y.map((v) => v * g);
}
/** RMS jendela 40 ms paling keras: ukuran keras yang adil untuk hentakan maupun auman. */
function loud(x: Float32Array) {
  const w = (SR * 0.04) | 0; let s = 0, m = 0;
  for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i >= w) s -= x[i - w] * x[i - w]; if (s > m) m = s; }
  return Math.sqrt(m / Math.min(w, x.length)) + 1e-6;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [name, r] of Object.entries(RECIPES)) {
  const n = (r.max * SR) | 0, mix = new Float32Array(n);
  for (const l of r.layers) { const x = read(l), o = ((l.at ?? 0) * SR) | 0; for (let i = 0; i + o < n && i < x.length; i++) mix[i + o] += x[i] * (l.mix ?? 1); }
  const g = (0.26 * (r.level ?? 1)) / loud(mix), fade = Math.min(n * 0.5, SR * (r.max > 1 ? 0.5 : 0.1));
  for (let i = 0; i < n; i++) { const e = Math.min(1, i / 40) * Math.min(1, (n - i) / fade); mix[i] = Math.tanh(mix[i] * g * 1.15) * 0.92 * e; }
  ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', r.max > 1 ? '80k' : '96k', '-write_xing', '1', `${OUT}/${name}.mp3`], Buffer.from(mix.buffer));
}
// Ujung dilebur ke awal, lalu ditambah bantalan di kedua sisi: putaran tetap mulus walau MP3 menyisipkan sela di awalnya.
for (const [name, a] of Object.entries(AMBIENCE)) {
  const b = ff(['-i', `${RAW}/${a.from}.mp3`, '-af', `highpass=f=${a.hp}:p=2,highpass=f=${a.hp}:p=2`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']), x = new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
  const n = (LOOP * SR) | 0, f = Math.min(x.length - n, SR >> 1), p = (PAD * SR) | 0, y = new Float32Array(n);
  if (f < SR * 0.2) throw new Error(`${a.from} terlalu pendek`);
  for (let i = 0; i < n; i++) y[i] = i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i];
  const g = (0.085 * a.level) / Math.sqrt(y.reduce((s, v) => s + v * v, 0) / n), out = new Float32Array(n + 2 * p);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(y[(i - p + n) % n] * g);
  ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', `${OUT}/${name}.mp3`], Buffer.from(out.buffer));
}
const files = readdirSync(OUT);
console.log(`${files.length} berkas, ${(files.reduce((s, f) => s + statSync(`${OUT}/${f}`).size, 0) / 1024).toFixed(0)} KB`);
