/** AI Training. Hanya menghasilkan input tombol yang sama dengan pemain; tidak menyentuh state. */
import { CHARACTERS, type Move } from './characters.ts';
import { DT, IN } from './config.ts';
import { answers, defOf, isFree, moveOf, type MatchState } from './sim.ts';

export type Difficulty = 'dummy' | 'easy' | 'normal' | 'hard';
const TUNE = {
  easy: { think: 26, block: 0.18, aggro: 0.4, combo: 0.15, grab: 0.05 },
  normal: { think: 15, block: 0.5, aggro: 0.62, combo: 0.55, grab: 0.12 },
  hard: { think: 8, block: 0.8, aggro: 0.78, combo: 0.92, grab: 0.2 },
};

/** Kekuatan di antara dua tingkat: 0 = mudah, 1 = sedang, 2 = sulit. Di bawah 0 lebih lunak lagi. */
function tuneAt(v: number) {
  const [a, b, u] = v < 1 ? [TUNE.easy, TUNE.normal, v] : [TUNE.normal, TUNE.hard, v - 1];
  const at = (k: keyof typeof a, min: number) => Math.max(min, a[k] + (b[k] - a[k]) * u);
  return { think: Math.round(at('think', 4)), block: at('block', 0), aggro: at('aggro', 0.2), combo: at('combo', 0), grab: at('grab', 0) };
}

/** Jarak antar petarung yang masih terjangkau jurus ini: dorongan maju + kotak pukul terjauh + badan lawan. */
const reach = (m: Move) => Math.max(...m.hits.map((h) => {
  const go = (m.drive ?? []).reduce((sum, [a, b, v]) => sum + Math.max(0, Math.min(b, h.from) - a + 1) * v * DT, 0);
  return go + h.box.x + h.box.hx + 0.2;
}));

export class AiController {
  private hold = 0;
  private until = 0;
  private queue: number[] = [];
  private guard = false;
  private sawAttack = -1;
  /** Serangan yang sedang dilihatnya akan ditepis, bukan diblok. */
  private answer = false;
  private me: 0 | 1;
  private tune: typeof TUNE.easy | null;
  private rng: () => number;

  constructor(me: 0 | 1, level: Difficulty | number, rng: () => number = Math.random) {
    this.me = me;
    this.tune = level === 'dummy' ? null : typeof level === 'number' ? tuneAt(level) : TUNE[level];
    this.rng = rng;
  }

  input(s: MatchState): number {
    const k = this.tune;
    if (!k || s.phase !== 'fight') return 0;
    const f = s.f[this.me], o = s.f[1 - this.me];
    const toward = o.x >= f.x ? IN.RIGHT : IN.LEFT;
    const away = toward === IN.RIGHT ? IN.LEFT : IN.RIGHT;
    const dist = Math.abs(o.x - f.x);

    // Sekali keputusan per serangan lawan, bukan per tick, supaya peluang blok sesuai angka.
    const om = moveOf(o);
    if (om && o.t <= 2 && this.sawAttack !== s.tick - o.t) {
      this.sawAttack = s.tick - o.t;
      this.guard = this.rng() < k.block;
      this.answer = this.guard && !!defOf(f).moves.special.parry && f.meter >= 25 && !om.unblockable && this.rng() < 0.45;
    }
    if (this.answer && om && isFree(f) && dist < 2) { this.answer = false; return this.tap(IN.SPECIAL); }
    // Blok yang baru dipukul dijawab dengan jurus balasan, sekali keputusan per pukulan.
    if (f.status === 'blockstun' && f.t === 1 && dist < 1.8 && answers(f, 'special') && this.rng() < k.combo * 0.4) return this.tap(IN.SPECIAL);
    // Jurus yang menembus blok dihindari dengan melompat, pada saat terakhir yang masih sempat.
    if (om?.unblockable && om.id !== 'grab' && !om.hold) {
      if (this.guard && dist < 2.4 && o.t >= om.startup - 11 && o.t < om.startup - 4 && isFree(f)) return away | IN.JUMP;
    } else if (om && this.guard && dist < 2 && o.t < om.hits.at(-1)!.to + 2 && om.id !== 'grab' && !om.hold) return IN.BLOCK;

    // Lepaskan tombol di antara dua tekanan agar terbaca sebagai tekanan baru.
    if (this.queue.length) return this.queue.shift()!;

    if (f.status === 'attack' && f.contact && f.t > 2) {
      const m = moveOf(f)!;
      if (this.rng() < k.combo * 0.25) {
        if (m.cancels.includes('ultimate') && f.meter >= 100) return this.tap(IN.ULT);
        if (f.move === 'light') return this.tap(IN.LIGHT);
        if (m.cancels.includes('special') && f.meter >= 25 && (f.move === 'heavy' || f.move === 'sweep')) return this.tap(IN.SPECIAL);
        // Sesudah dua pukulan: naik mengejar lawan ke udara, menyapu kaki, atau serangan berat.
        const q = o.status === 'hitstun' ? this.rng() : 1;
        if (m.cancels.includes('rise') && q < 0.3) return this.tap(IN.JUMP | IN.LIGHT);
        if (m.cancels.includes('sweep') && q < 0.5) return this.tap(IN.DOWN | IN.HEAVY);
        if (f.move === 'rise') return this.tap(IN.LIGHT);
        if (m.cancels.includes('airKick') || m.cancels.includes('heavy')) return this.tap(IN.HEAVY);
      }
      return 0;
    }

    // Lompatan yang turun di dekat lawan diakhiri dengan tendangan.
    if (f.status === 'jump' && !f.airActed && f.vy < 1 && dist < 1.2 && this.rng() < k.combo * 0.2) return this.tap(IN.HEAVY);

    if (s.tick < this.until) return this.hold;
    this.until = s.tick + k.think + Math.floor(this.rng() * k.think);
    this.hold = 0;
    if (!isFree(f)) return 0;
    const r = this.rng();
    const vulnerable = o.status === 'knockdown' || o.status === 'getup';
    if (vulnerable) return (this.hold = dist < 1.6 ? away : 0);
    if (dist > this.near(f.char)) {
      if (dist < reach(defOf(f).moves.special) && f.meter >= 25 && r < k.aggro * 0.2) return this.tap(IN.SPECIAL);
      if (dist < 2.4 && r > 0.94) return (this.hold = toward | IN.JUMP);
      if (r < k.aggro + 0.15) return (this.hold = toward);
      return (this.hold = r > 0.9 ? away : 0);
    }
    if (o.status === 'block' && r < k.grab * 2.5) return this.tap(IN.GRAB);
    if (r < k.aggro) {
      if (f.meter >= 100 && this.rng() < k.combo) return this.tap(IN.ULT);
      const q = this.rng();
      if (q < k.grab) return this.tap(IN.GRAB);
      // Pukulan setinggi kepala lewat di atas lawan yang jongkok.
      if (o.low) return this.tap(q < 0.5 ? IN.DOWN | IN.LIGHT : q < 0.8 ? IN.DOWN | IN.HEAVY : IN.HEAVY);
      return this.tap(q < 0.56 ? IN.LIGHT : q < 0.68 ? IN.DOWN | IN.LIGHT : q < 0.8 ? IN.DOWN | IN.HEAVY : IN.HEAVY);
    }
    if (r > 0.88) return (this.hold = away);
    if (r > 0.88 - k.block * 0.2) return (this.hold = IN.BLOCK);
    return 0;
  }

  /** Jarak mulai memukul. Yang kakinya panjang memukul dari lebih jauh. */
  private near(char: string) { return Math.max(1.25, reach(CHARACTERS[char].moves.light) - 0.2); }

  private tap(bit: number) {
    this.queue = [bit, 0];
    return bit;
  }

  /** Dipakai UI untuk menampilkan nama lawan. */
  describe(s: MatchState) { return `AI ${defOf(s.f[this.me]).name}`; }
}
