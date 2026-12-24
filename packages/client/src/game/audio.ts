/** SFX dan musik disintesis di browser: orisinal, tanpa berkas audio pihak ketiga. */
export type Sfx = 'light' | 'heavy' | 'block' | 'special' | 'ultimate' | 'swing' | 'land' | 'ui' | 'back' | 'fight' | 'round' | 'ko' | 'victory' | 'tick' | 'quake';

/** Musik per arena: pola yang sama dengan tempo, tangga nada, dan warna bunyi sendiri. */
interface Theme { bpm: number; roots: number[]; bass: number[]; kick: number[]; tune: number[]; lead: OscillatorType; pitch: number; anvil: boolean }
const THEMES: Record<string, Theme> = {
  'jungle-temple': { bpm: 124, roots: [55, 55, 65.4, 49], bass: [0, 3, 6, 8, 11, 14], kick: [0, 6, 10], tune: [0, -1, 3, -1, 5, -1, 3, 7, -1, 5, -1, 3, 0, -1, -1, -1], lead: 'triangle', pitch: 220, anvil: false },
  'lava-kingdom': { bpm: 108, roots: [41.2, 43.7, 41.2, 49], bass: [0, 2, 4, 8, 10, 12, 15], kick: [0, 4, 8, 11], tune: [0, -1, -1, 1, -1, -1, 5, -1, 4, -1, 1, -1, -1, 0, -1, -1], lead: 'sawtooth', pitch: 164.8, anvil: true },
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
    this.nextNote = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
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

  /** @param voice pengali nada; tiap petarung punya suara sendiri. */
  play(id: Sfx, voice = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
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
      const root = th.roots[bar >> 1];
      if (th.bass.includes(s) && (hot > 0 || s % 8 === 0)) this.tone(m, 'sawtooth', root * (s === 11 ? 1.5 : s === 14 ? 1.335 : 1), root, 0.17, 0.2, t);
      const mel = th.tune[(s + bar * 3) % 16];
      if (mel >= 0 && bar % 4 !== 3 && (hot > 0 ? true : s % 4 === 0)) this.tone(m, th.lead, th.pitch * 2 ** (mel / 12), th.pitch * 2 ** (mel / 12), 0.22, th.lead === 'sawtooth' ? 0.09 : 0.16, t);
      this.beat++;
      this.nextNote += step;
    }
  }
}
export const audio = new GameAudio();
