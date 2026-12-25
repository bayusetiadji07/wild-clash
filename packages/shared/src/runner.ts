/** Menjalankan satu match di tempat yang berwenang: server, atau HP pembuat room. Satu-satunya masukan dari pemain adalah [seq, bit tombol]. */
import { IN, INPUT_MASK } from './config.ts';
import { packMatch } from './pack.ts';
import type { Snapshot } from './protocol.ts';
import { createMatch, step, type MatchState } from './sim.ts';

const MAX_QUEUE = 24;
const CATCH_UP = 6; // antrean lebih panjang dari ini berarti latensi menumpuk
const RELEASE_AFTER = 20; // tick tanpa input sebelum tombol dianggap dilepas
const PRESS = IN.LIGHT | IN.HEAVY | IN.SPECIAL | IN.ULT | IN.GRAB;

export class MatchRunner {
  readonly state: MatchState;
  private queues: { seq: number; bits: number }[][] = [[], []];
  private last = [0, 0];
  private starved = [0, 0];
  ack: [number, number] = [0, 0];
  rejected = [0, 0];

  constructor(charA: string, charB: string) { this.state = createMatch(charA, charB); }

  /** Nomor input terbaru yang sudah diterima. */
  newest(slot: 0 | 1) { return this.queues[slot].at(-1)?.seq ?? this.ack[slot]; }
  /** Pesan yang bentuknya salah ditolak seluruhnya; tidak pernah diperbaiki diam-diam. */
  push(slot: 0 | 1, msg: unknown): boolean {
    const q = this.queues[slot], newest = this.newest(slot);
    const ok = Array.isArray(msg) && msg.length === 2 && Number.isSafeInteger(msg[0]) && Number.isInteger(msg[1])
      && msg[1] >= 0 && (msg[1] & ~INPUT_MASK) === 0 && msg[1] <= INPUT_MASK && msg[0] > newest && msg[0] <= newest + 600;
    if (!ok) { this.rejected[slot]++; return false; }
    q.push({ seq: msg[0], bits: msg[1] });
    if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
    return true;
  }

  private take(slot: 0 | 1): number {
    const q = this.queues[slot];
    if (!q.length) {
      if (++this.starved[slot] > RELEASE_AFTER) this.last[slot] = 0;
      return this.last[slot];
    }
    this.starved[slot] = 0;
    let bits = 0;
    // Mengejar: gabungkan beberapa input jadi satu tick. Mengirim lebih cepat tidak memberi aksi tambahan.
    do {
      const n = q.shift()!;
      bits = (bits & PRESS) | n.bits;
      this.ack[slot] = n.seq;
      this.last[slot] = n.bits;
    } while (q.length > CATCH_UP);
    return bits;
  }

  tick() { return step(this.state, [this.take(0), this.take(1)]); }
  /** Dipanggil saat pemain terputus: input lama tidak boleh ikut terpakai. */
  release(slot: 0 | 1) { this.queues[slot] = []; this.last[slot] = 0; }
  snapshot(): Snapshot { return { a: [...this.ack], s: packMatch(this.state).map((v) => (Number.isInteger(v) ? v : Math.fround(v))) }; }
}
