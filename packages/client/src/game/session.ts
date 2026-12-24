/** Sumber state pertandingan untuk renderer. Lokal menjalankan simulasi sendiri; online memprediksi. */
import {
  AiController, DT, TICK_RATE, cloneMatch, createMatch, step, type Difficulty, type MatchState, type SimEvent,
} from '@wild-clash/shared';
import { applyRules, galeAt, type Rule } from '../story/story.ts';
import { input } from './input.ts';

export interface Session {
  state: MatchState;
  prev: MatchState;
  alpha: number;
  localSlot: 0 | 1;
  names: [string, string];
  paused: boolean;
  /** Koreksi visual per petarung (online). */
  offset: [number, number][];
  /** Aturan khusus Petualangan. Kosong di Training dan online. */
  rules?: readonly Rule[];
  gale?: number;
  update(dt: number): SimEvent[];
  dispose(): void;
}

export class LocalSession implements Session {
  state: MatchState;
  prev: MatchState;
  alpha = 0;
  localSlot = 0 as const;
  names: [string, string];
  paused = false;
  offset: [number, number][] = [[0, 0], [0, 0]];
  private acc = 0;
  private ai: AiController;

  constructor(a: string, b: string, names: [string, string], level: Difficulty | number, readonly rules: readonly Rule[] = []) {
    this.state = createMatch(a, b);
    this.prev = cloneMatch(this.state);
    this.ai = new AiController(1, level);
    this.names = names;
  }
  update(dt: number) {
    const ev: SimEvent[] = [];
    if (this.paused) return ev;
    this.acc = Math.min(this.acc + dt, 6 * DT); // tab yang macet tidak memicu lompatan panjang
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = cloneMatch(this.state);
      applyRules(this.rules, this.state);
      ev.push(...step(this.state, [input.sample(), this.ai.input(this.state)]));
    }
    this.alpha = this.acc * TICK_RATE;
    return ev;
  }
  get gale() { return this.rules.includes('wind') ? galeAt(this.state) : 0; }
  dispose() {}
}
