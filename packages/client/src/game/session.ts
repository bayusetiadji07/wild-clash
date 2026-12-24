/** Sumber state pertandingan untuk renderer. Lokal menjalankan simulasi sendiri; online memprediksi. */
import {
  AiController, DT, TICK_RATE, cloneMatch, createMatch, step, type Difficulty, type MatchState, type SimEvent,
} from '@wild-clash/shared';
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

  constructor(a: string, b: string, name: string, level: Difficulty) {
    this.state = createMatch(a, b);
    this.prev = cloneMatch(this.state);
    this.ai = new AiController(1, level);
    this.names = [name, `AI ${{ dummy: 'Diam', easy: 'Mudah', normal: 'Sedang', hard: 'Sulit' }[level]}`];
  }
  update(dt: number) {
    const ev: SimEvent[] = [];
    if (this.paused) return ev;
    this.acc = Math.min(this.acc + dt, 6 * DT); // tab yang macet tidak memicu lompatan panjang
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = cloneMatch(this.state);
      ev.push(...step(this.state, [input.sample(), this.ai.input(this.state)]));
    }
    this.alpha = this.acc * TICK_RATE;
    return ev;
  }
  dispose() {}
}
