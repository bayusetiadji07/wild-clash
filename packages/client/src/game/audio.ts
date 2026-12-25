import { CHARACTER_IDS } from '@wild-clash/shared';
/**
 * Efek pertarungan memakai rekaman yang dibuat khusus untuk game ini (lihat tools/sfx.ts), musik disintesis di browser.
 * Selama rekaman belum termuat atau gagal dimuat, efek yang sama disintesis, jadi pertarungan tidak pernah bisu.
 */
export type Sfx = 'light' | 'heavy' | 'rise' | 'sweep' | 'grab' | 'block' | 'special' | 'ultimate' | 'swing' | 'swingBig' | 'land' | 'down' | 'ui' | 'back' | 'fight' | 'round' | 'ko' | 'victory' | 'tick' | 'quake' | 'gust' | 'snap' | 'roar' | 'bell' | 'alert' | 'tell' | 'vanish' | 'burn' | 'freed' | 'shard' | 'fruit' | 'gate' | 'spit' | 'armor' | 'parry' | 'mace' | 'roll';

/** Banyaknya variasi per efek di /assets/sfx/<efek>.<n>.mp3; dipilih acak supaya pukulan beruntun tidak terdengar sama. */
const TAKES: Partial<Record<Sfx, number>> = { light: 3, heavy: 3, rise: 3, sweep: 2, grab: 2, swing: 3, swingBig: 3, block: 3, down: 2, land: 2, quake: 2, gust: 2, snap: 2, ko: 1, fight: 1, round: 1, bell: 1, special: 2, roar: 1, alert: 2, tell: 2, vanish: 2, burn: 2, freed: 1, shard: 1, fruit: 2, gate: 1, spit: 2, armor: 2, parry: 2, mace: 2, roll: 2 };
/** Panjang putaran suasana (detik), sama dengan LOOP di tools/sfx.ts. */
const AMB_LOOP = 13.4;
/** Bunyi langkah dan suasana tiap wilayah jelajah; dimuat saat wilayahnya dibuka. */
const STEPS = 3, GROUND: Record<string, string> = { 'jungle-temple': 'grass', 'neon-city': 'wet', 'frozen-mountain': 'snow', 'lava-kingdom': 'ash' };
/** Pengganti sintesis untuk efek yang hanya ada sebagai rekaman. */
const PLAIN: Partial<Record<Sfx, Sfx>> = { rise: 'heavy', sweep: 'light', grab: 'swing', swingBig: 'swing', down: 'land', alert: 'round', tell: 'tick', vanish: 'gust', burn: 'block', freed: 'fight', shard: 'fight', fruit: 'ui', gate: 'quake', spit: 'gust', armor: 'block', parry: 'block', mace: 'quake', roll: 'gust' };

/** Musik per arena: pola yang sama dengan tempo, tangga nada, dan warna bunyi sendiri. */
interface Theme { bpm: number; roots: number[]; bass: number[]; kick: number[]; tune: number[]; lead: OscillatorType; pitch: number; anvil: boolean; wind?: boolean }
const THEMES: Record<string, Theme> = {
  'jungle-temple': { bpm: 124, roots: [55, 55, 65.4, 49], bass: [0, 3, 6, 8, 11, 14], kick: [0, 6, 10], tune: [0, -1, 3, -1, 5, -1, 3, 7, -1, 5, -1, 3, 0, -1, -1, -1], lead: 'triangle', pitch: 220, anvil: false },
  'lava-kingdom': { bpm: 108, roots: [41.2, 43.7, 41.2, 49], bass: [0, 2, 4, 8, 10, 12, 15], kick: [0, 4, 8, 11], tune: [0, -1, -1, 1, -1, -1, 5, -1, 4, -1, 1, -1, -1, 0, -1, -1], lead: 'sawtooth', pitch: 164.8, anvil: true },
  'neon-city': { bpm: 116, roots: [55, 43.7, 65.4, 49], bass: [0, 2, 4, 6, 8, 10, 12, 14], kick: [0, 4, 8, 12], tune: [0, -1, 7, -1, 10, 12, -1, 7, -1, 3, -1, 10, -1, 7, 5, -1], lead: 'square', pitch: 220, anvil: false },
  'frozen-mountain': { bpm: 100, roots: [49, 58.3, 41.2, 55], bass: [0, 5, 8, 13], kick: [0, 7, 10], tune: [0, -1, -1, 7, -1, 5, -1, -1, 10, -1, 7, -1, 3, -1, -1, -1], lead: 'triangle', pitch: 293.7, anvil: false, wind: true },
};

class GameAudio {
  private theme = THEMES['jungle-temple'];
  private ctx: AudioContext | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private vol = { sfx: 0.8, music: 0.5, mute: false };
  private timer = 0;
  private nextNote = 0;
  private beat = 0;
  private intensity = 0;
  private clips = new Map<string, AudioBuffer>();
  private last = new Map<string, number>();

  /** Browser hanya mengizinkan audio setelah gestur pengguna. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.connect(comp);
    this.musicBus = c.createGain(); this.musicBus.connect(comp);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
    this.load();
    this.nextNote = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
    this.ambience(this.scene);
  }
  /** Rekaman dimuat di latar belakang setelah sentuhan pertama; auman: .0 untuk ultimate, .1 untuk special. */
  private load() {
    const c = this.ctx!, names = Object.entries(TAKES).flatMap(([id, n]) => Array.from({ length: n! }, (_, k) => `${id}.${k}`)).concat(CHARACTER_IDS.flatMap((id) => [`cry-${id}.0`, `cry-${id}.1`]));
    for (const n of names) void fetch(`/assets/sfx/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`)))).then((b) => c.decodeAudioData(b)).then((b) => { this.clips.set(n, b); }).catch((e: unknown) => console.warn(`Suara ${n} tidak termuat`, e));
  }
  get loaded() { return this.clips.size; }
  private async fetchClip(n: string) {
    if (this.clips.has(n)) return;
    const r = await fetch(`/assets/sfx/${n}.mp3`); if (!r.ok) throw new Error(`${r.status}`);
    this.clips.set(n, await this.ctx!.decodeAudioData(await r.arrayBuffer()));
  }
  private scene: string | null = null;
  private place: { id: string; gain: GainNode; src: AudioBufferSourceNode | null } | null = null;
  /** Suasana wilayah yang berulang; `null` memudarkannya. */
  ambience(id: string | null) {
    this.scene = id; // diminta sebelum suara dibuka: dimainkan begitu dibuka
    if (!this.ctx || (this.place?.id ?? null) === id) return;
    const c = this.ctx, was = this.place; this.place = null;
    if (was) { was.gain.gain.setTargetAtTime(0, c.currentTime, 0.4); was.src?.stop(c.currentTime + 2.5); }
    if (!id) return;
    const gain = c.createGain(), now = (this.place = { id, gain, src: null as AudioBufferSourceNode | null }), step = GROUND[id];
    gain.gain.value = 0; gain.connect(this.sfxBus);
    for (const n of [...Array.from({ length: STEPS }, (_, k) => `step-${step}.${k}`), ...(id === 'jungle-temple' ? Array.from({ length: STEPS }, (_, k) => `step-water.${k}`) : [])]) void this.fetchClip(n).catch(() => console.warn(`Suara ${n} tidak termuat`));
    void this.fetchClip(`amb-${id}`).then(() => {
      if (this.place !== now) return;
      const s = (now.src = c.createBufferSource()), b = this.clips.get(`amb-${id}`)!;
      s.buffer = b; s.loop = true; s.loopStart = 0.08; s.loopEnd = 0.08 + AMB_LOOP; // berkasnya diberi bantalan di kedua sisi
      s.connect(gain); s.start(0, 0.08); gain.gain.setTargetAtTime(0.5, c.currentTime, 0.8);
    }).catch(() => console.warn(`Suasana ${id} tidak termuat`));
  }
  private foot = 0;
  /** Satu langkah kaki. */
  step(id: string, wade: boolean, run: boolean) {
    if (this.ctx?.state !== 'running') return;
    this.foot = (this.foot + 1 + Math.floor(Math.random() * (STEPS - 1))) % STEPS;
    this.clip(`step-${wade ? 'water' : GROUND[id]}.${this.foot}`, run ? 1 : 0.6, 0.09);
  }
  private clip(name: string, gain = 1, spread = 0.05) {
    const b = this.clips.get(name);
    if (!b) return false;
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * spread; g.gain.value = gain;
    s.connect(g).connect(this.sfxBus);
    s.start();
    return true;
  }
  /** Variasi acak yang tidak mengulang variasi terakhir. */
  private take(id: Sfx, gain = 1) {
    const n = TAKES[id];
    if (!n) return false;
    const was = this.last.get(id) ?? -1, k = n === 1 ? 0 : (was + 1 + Math.floor(Math.random() * (was < 0 ? n : n - 1))) % n;
    if (!this.clip(`${id}.${k}`, gain, id === 'bell' || id === 'round' || id === 'fight' ? 0 : 0.05)) return false;
    this.last.set(id, k);
    return true;
  }
  setVolumes(v: { sfx: number; music: number; mute: boolean }) { this.vol = v; this.apply(); }
  private apply() {
    if (!this.ctx) return;
    this.sfxBus.gain.value = this.vol.mute ? 0 : this.vol.sfx;
    this.musicBus.gain.value = this.vol.mute ? 0 : this.vol.music * 0.5;
  }
  setTheme(arena: string) { this.theme = THEMES[arena] ?? THEMES['jungle-temple']; }
  setIntensity(v: number) { this.intensity = v; }
  get running() { return this.ctx?.state === 'running' && !!this.timer; }

  private tone(bus: GainNode, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at = 0) {
    const c = this.ctx!, t = Math.max(c.currentTime, at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private hiss(bus: GainNode, type: BiquadFilterType, f0: number, f1: number, q: number, dur: number, gain: number, at = 0) {
    const c = this.ctx!, t = Math.max(c.currentTime, at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }

  /** @param char pemilik jurus: auman special dan ultimate mengikuti hewannya. @param voice pengali nada untuk versi sintesis. */
  play(id: Sfx, voice = 1, char?: string) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (char && id === 'special' && this.clip(`cry-${char}.1`, 0.8)) { this.take('special', 0.8); return; }
    if (char && id === 'ultimate' && this.clip(`cry-${char}.0`, 1.05, 0.02)) return;
    if (this.take(id)) return;
    id = PLAIN[id] ?? id;
    const b = this.sfxBus, now = this.ctx.currentTime, v = (0.94 + Math.random() * 0.12) * voice;
    switch (id) {
      case 'swing': this.hiss(b, 'bandpass', 700 * v, 2400, 1.4, 0.13, 0.22); break;
      case 'light': this.hiss(b, 'lowpass', 3800 * v, 500, 0.8, 0.09, 0.8); this.tone(b, 'sine', 210 * v, 70, 0.12, 0.7); break;
      case 'heavy': this.hiss(b, 'lowpass', 5200, 260, 0.9, 0.2, 1); this.tone(b, 'sine', 170 * v, 38, 0.3, 1); this.tone(b, 'square', 90, 40, 0.07, 0.3); break;
      case 'block': this.tone(b, 'triangle', 520 * v, 240, 0.09, 0.5); this.hiss(b, 'bandpass', 1700, 900, 3, 0.09, 0.6); break;
      case 'special': this.hiss(b, 'bandpass', 300, 3200, 0.9, 0.42, 0.7); this.tone(b, 'sawtooth', 90 * v, 330 * v, 0.36, 0.22); break;
      case 'ultimate': // geraman
        for (let i = 0; i < 4; i++) this.tone(b, 'sawtooth', (72 + i * 19) * v, (48 + i * 9) * v, 0.85, 0.24);
        this.hiss(b, 'bandpass', 420 * v, 190 * v, 1.6, 0.9, 1); break;
      case 'quake': this.tone(b, 'sine', 95, 24, 0.7, 1); this.hiss(b, 'lowpass', 1400, 90, 0.8, 0.6, 1); break;
      case 'gust': this.hiss(b, 'bandpass', 2600, 380, 1.1, 0.34, 0.75); this.hiss(b, 'highpass', 5200, 2400, 0.7, 0.16, 0.3); break;
      case 'snap': this.tone(b, 'square', 190, 60, 0.05, 0.5); this.hiss(b, 'bandpass', 2900, 1200, 2.4, 0.06, 1); this.tone(b, 'sine', 120, 42, 0.16, 0.8); break; // rahang mengatup
      case 'roar': // raungan roh naga: naik lalu meluncur turun
        [1, 1.5, 2.02].forEach((r, i) => { this.tone(b, 'sawtooth', 130 * r, 300 * r, 0.28, 0.16 / (i + 1)); this.tone(b, 'sawtooth', 300 * r, 82 * r, 0.7, 0.2 / (i + 1), now + 0.26); });
        this.hiss(b, 'bandpass', 700, 2400, 1.2, 0.8, 0.8); break;
      case 'bell': [1, 2, 2.4, 3, 4.5].forEach((r, i) => this.tone(b, 'sine', 131 * r, 130.4 * r, 3.2 - i * 0.5, 0.5 / (i + 1), now)); break; // lonceng besar, berdengung lama
      case 'land': this.hiss(b, 'lowpass', 900, 200, 0.6, 0.12, 0.5); this.tone(b, 'sine', 95, 45, 0.12, 0.4); break;
      case 'ui': this.tone(b, 'triangle', 420, 640, 0.07, 0.28); break;
      case 'back': this.tone(b, 'triangle', 460, 300, 0.08, 0.24); break;
      case 'tick': this.tone(b, 'square', 900, 880, 0.04, 0.12); break;
      case 'round': this.gong(110, now); break;
      case 'fight': this.gong(165, now); this.hiss(b, 'bandpass', 500, 2600, 0.8, 0.3, 0.5); break;
      case 'ko': this.tone(b, 'sine', 140, 26, 1.1, 1); this.hiss(b, 'lowpass', 6000, 120, 0.7, 0.9, 0.9); break;
      case 'victory': [0, 0.13, 0.26, 0.46].forEach((t, i) => { this.tone(b, 'sawtooth', [220, 277, 330, 440][i], [220, 277, 330, 440][i], i === 3 ? 0.9 : 0.2, 0.18, now + t); this.tone(b, 'triangle', [110, 138, 165, 220][i], [110, 138, 165, 220][i], 0.4, 0.3, now + t); }); break;
    }
  }
  private gong(f: number, at: number) { [1, 1.48, 2.1, 2.76].forEach((r, i) => this.tone(this.sfxBus, 'sine', f * r, f * r * 0.985, 1.3 - i * 0.22, 0.4 / (i + 1), at)); }

  /** Pola perkusi 16 langkah dengan bas pentatonik; makin rapat saat bertarung. */
  private schedule() {
    const c = this.ctx!;
    if (c.state !== 'running') return;
    if (this.nextNote < c.currentTime - 0.5) this.nextNote = c.currentTime + 0.05;
    const th = this.theme, step = 60 / th.bpm / 4, m = this.musicBus, hot = this.intensity;
    while (this.nextNote < c.currentTime + 0.18) {
      const s = this.beat % 16, bar = Math.floor(this.beat / 16) % 8, t = this.nextNote;
      if (th.kick.includes(s)) { this.tone(m, 'sine', 118, 44, 0.24, 0.9, t); }
      if ((hot > 0 && [3, 7, 11, 14].includes(s)) || s === 12) this.tone(m, 'sine', [262, 196, 233, 175][s % 4], 120, 0.11, 0.32, t);
      if (hot > 0 && s % 2 === 0) this.hiss(m, 'highpass', 7000, 9000, 0.7, 0.03, s % 4 === 2 ? 0.16 : 0.08, t);
      if (hot > 0 && (s === 4 || s === 12)) this.hiss(m, 'bandpass', 1700, 900, 0.9, 0.14, 0.42, t);
      if (th.anvil && hot > 0 && (s === 4 || (s === 14 && bar % 2))) { this.tone(m, 'square', 1240, 1180, 0.16, 0.05, t); this.tone(m, 'triangle', 830, 800, 0.3, 0.1, t); }
      if (th.wind && s === 0 && bar % 2 === 0) { this.hiss(m, 'bandpass', 340, 720, 1.8, 3.6, 0.34, t); [1, 2.76, 5.4].forEach((r, i) => this.tone(m, 'sine', 196 * r, 195 * r, 2.4 - i * 0.6, 0.13 / (i + 1), t)); } // desau angin dan genta biara
      const root = th.roots[bar >> 1];
      if (th.bass.includes(s) && (hot > 0 || s % 8 === 0)) this.tone(m, 'sawtooth', root * (s === 11 ? 1.5 : s === 14 ? 1.335 : 1), root, 0.17, 0.2, t);
      const mel = th.tune[(s + bar * 3) % 16];
      if (mel >= 0 && bar % 4 !== 3 && (hot > 0 ? true : s % 4 === 0)) this.tone(m, th.lead, th.pitch * 2 ** (mel / 12), th.pitch * 2 ** (mel / 12), 0.22, th.lead === 'triangle' ? 0.16 : th.lead === 'sawtooth' ? 0.09 : 0.06, t);
      this.beat++;
      this.nextNote += step;
    }
  }
}
export const audio = new GameAudio();
