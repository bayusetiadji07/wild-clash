/** AI Training. Hanya menghasilkan input tombol yang sama dengan pemain; tidak menyentuh state. */
import type { Move } from './characters.ts';
import { DT, IN } from './config.ts';
import { defOf, isFree, moveOf, type MatchState } from './sim.ts';

export type Difficulty = 'dummy' | 'easy' | 'normal' | 'hard';
const TUNE = {
  easy: { think: 26, block: 0.18, aggro: 0.4, combo: 0.15, grab: 0.05 },
  normal: { think: 15, block: 0.5, aggro: 0.62, combo: 0.55, grab: 0.12 },
  hard: { think: 8, block: 0.8, aggro: 0.78, combo: 0.92, grab: 0.2 },
};

/** Jarak antar petarung yang masih terjangkau jurus ini: dorongan maju + kotak pukul + badan lawan. */
const reach = (m: Move) => {
  const h = m.hits[0], go = (m.drive ?? []).reduce((sum, [a, b, v]) => sum + Math.max(0, Math.min(b, h.from) - a + 1) * v * DT, 0);
  return go + h.box.x + h.box.hx + 0.2;
};

export class AiController {
  private hold = 0;
  private until = 0;
  private queue: number[] = [];
  private guard = false;
  private sawAttack = -1;
  private me: 0 | 1;
  private level: Difficulty;
  private rng: () => number;

  constructor(me: 0 | 1, level: Difficulty, rng: () => number = Math.random) {
    this.me = me;
    this.level = level;
    this.rng = rng;
  }

  input(s: MatchState): number {
    if (this.level === 'dummy' || s.phase !== 'fight') return 0;
    const k = TUNE[this.level];
    const f = s.f[this.me], o = s.f[1 - this.me];
    const toward = o.x >= f.x ? IN.RIGHT : IN.LEFT;
    const away = toward === IN.RIGHT ? IN.LEFT : IN.RIGHT;
    const dist = Math.abs(o.x - f.x);

    // Sekali keputusan per serangan lawan, bukan per tick, supaya peluang blok sesuai angka.
    const om = moveOf(o);
    if (om && o.t <= 2 && this.sawAttack !== s.tick - o.t) {
      this.sawAttack = s.tick - o.t;
      this.guard = this.rng() < k.block;
    }
    if (om && this.guard && dist < 2 && o.t < om.hits.at(-1)!.to + 2 && om.id !== 'grab') return IN.BLOCK;

    // Lepaskan tombol di antara dua tekanan agar terbaca sebagai tekanan baru.
    if (this.queue.length) return this.queue.shift()!;

    if (f.status === 'attack' && f.contact && f.t > 2) {
      const m = moveOf(f)!;
      if (this.rng() < k.combo * 0.25) {
        if (m.cancels.includes('ultimate') && f.meter >= 100) return this.tap(IN.ULT);
        if (f.move === 'light') return this.tap(IN.LIGHT);
        if (m.cancels.includes('special') && f.meter >= 25 && f.move === 'heavy') return this.tap(IN.SPECIAL);
        if (m.cancels.includes('heavy')) return this.tap(IN.HEAVY);
      }
      return 0;
    }

    if (s.tick < this.until) return this.hold;
    this.until = s.tick + k.think + Math.floor(this.rng() * k.think);
    this.hold = 0;
    if (!isFree(f)) return 0;
    const r = this.rng();
    const vulnerable = o.status === 'knockdown' || o.status === 'getup';
    if (vulnerable) return (this.hold = dist < 1.6 ? away : 0);
    if (dist > 1.25) {
      if (dist < reach(defOf(f).moves.special) && f.meter >= 25 && r < k.aggro * 0.2) return this.tap(IN.SPECIAL);
      if (dist < 2.4 && r > 0.94) return (this.hold = toward | IN.JUMP);
      if (r < k.aggro + 0.15) return (this.hold = toward);
      return (this.hold = r > 0.9 ? away : 0);
    }
    if (o.status === 'block' && r < k.grab * 2.5) return this.tap(IN.GRAB);
    if (r < k.aggro) {
      if (f.meter >= 100 && this.rng() < k.combo) return this.tap(IN.ULT);
      const q = this.rng();
      return this.tap(q < k.grab ? IN.GRAB : q < 0.72 ? IN.LIGHT : IN.HEAVY);
    }
    if (r > 0.88) return (this.hold = away);
    if (r > 0.88 - k.block * 0.2) return (this.hold = IN.BLOCK);
    return 0;
  }

  private tap(bit: number) {
    this.queue = [bit, 0];
    return bit;
  }

  /** Dipakai UI untuk menampilkan nama lawan. */
  describe(s: MatchState) { return `AI ${defOf(s.f[this.me]).name}`; }
}
