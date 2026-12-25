/**
 * Satu room dari awal sampai akhir: lobby → match → result → (rematch | lobby).
 * Tidak tahu apa pun soal jaringan. Server memakainya lewat Colyseus, HP pembuat room lewat sambungan langsung,
 * jadi aturan dan urutan pesannya sama persis di keduanya.
 */
import { ARENA_IDS, isArena } from './arenas.ts';
import { CHARACTER_IDS, isCharacter } from './characters.ts';
import { SNAPSHOT_EVERY, TICK_RATE } from './config.ts';
import type { EndReason, LobbyState, MatchResult, RoomMode, RoomPhase } from './protocol.ts';
import { MatchRunner } from './runner.ts';

/** `sure`: harus sampai. Snapshot biasa boleh hilang karena yang berikutnya sudah menyusul. */
export type Send = (type: string, payload: unknown, sure: boolean) => void;
export interface Seat { slot: 0 | 1; id: string; name: string; send: Send; connected: boolean; char: string; ready: boolean; rematch: boolean; loaded: boolean; ping: number; dropAt: number }
export interface DuelRecord {
  id: string; mode: RoomMode; arena: string; reason: EndReason; winner: number; rounds: number[]; startedAt: Date; endedAt: Date;
  players: { guestId: string; name: string; char: string; dealt: number; bestCombo: number }[];
}
export interface DuelHooks {
  /** Bilangan acak 0..n-1. */
  pick(n: number): number;
  matchId(): string;
  log?(event: string, data: Record<string, unknown>): void;
  record?(m: DuelRecord): void;
  /** Isi room berubah. */
  changed?(): void;
  /** Room tidak dipakai terlalu lama. */
  expired?(): void;
  /** Lawan Quick Match keluar di layar hasil. */
  lock?(): void;
}
/** Detik. Dapat diubah oleh tes. */
export const TIMES = { reconnect: 20, lobbyReconnect: 15, pick: 40, load: 25, idle: 600 };

export class Duel {
  phase: RoomPhase = 'lobby';
  seats: Seat[] = [];
  arena = ARENA_IDS[0];
  private host = 0;
  private runner: MatchRunner | null = null;
  private matchId = '';
  private startedAt = new Date();
  private sides: { guestId: string; name: string }[] = []; // tetap diingat walau pemainnya sudah keluar
  private finished = false;
  private running = false;
  private acc = 0;
  private deadlineAt = 0;
  private loadBy = 0;
  private activeAt = Date.now();
  private notice: string | null = null;
  private lastSent = '';
  readonly mode: RoomMode;
  code: string;
  private hooks: DuelHooks;
  constructor(mode: RoomMode, code: string, hooks: DuelHooks) { this.mode = mode; this.code = code; this.hooks = hooks; }

  /* ---------- keluar masuk ---------- */
  join(id: string, name: string, send: Send): Seat {
    if (this.hosted && this.phase === 'result') this.toLobby(); // lawan sebelumnya sudah keluar; yang menunggu diajak kembali ke lobby
    const slot = this.seats.some((p) => p.slot === 0) ? 1 : 0;
    const p: Seat = { slot, id, name, send, connected: true, char: CHARACTER_IDS[slot % CHARACTER_IDS.length], ready: false, rematch: false, loaded: false, ping: 0, dropAt: 0 };
    this.seats.push(p);
    if (this.seats.length === 1) this.host = slot;
    this.notice = null;
    if (this.mode === 'quick' && this.seats.length === 2) { this.deadlineAt = Date.now() + TIMES.pick * 1000; this.arena = ARENA_IDS[this.hooks.pick(ARENA_IDS.length)]; }
    this.changed();
    this.log('player_joined', { slot });
    return p;
  }
  /** Sambungan putus; kursinya disimpan selama angka yang dikembalikan (detik). Sesudah itu panggil leave. */
  drop(p: Seat): number {
    p.connected = false;
    const wait = this.phase === 'match' ? TIMES.reconnect : TIMES.lobbyReconnect;
    p.dropAt = Date.now() + wait * 1000;
    if (this.phase === 'lobby') p.ready = false;
    this.runner?.release(p.slot);
    this.changed();
    this.log('player_dropped', { slot: p.slot });
    return wait;
  }
  back(p: Seat, send: Send) {
    p.send = send;
    p.connected = true;
    this.changed();
    if (this.phase === 'match') this.sendStart(p);
    this.log('player_reconnected', { slot: p.slot });
  }
  leave(p: Seat) {
    if (!this.seats.includes(p)) return;
    if (this.phase === 'match') this.finish(1 - p.slot, 'disconnect');
    this.seats = this.seats.filter((q) => q !== p);
    const rest = this.seats[0];
    if (rest) {
      this.host = rest.slot;
      rest.rematch = false;
      if (this.phase === 'lobby') { rest.ready = false; this.notice = this.hosted ? `${p.name} keluar dari room.` : null; }
    }
    if (this.mode === 'quick' && this.phase === 'lobby') this.deadlineAt = 0;
    if (this.mode === 'quick' && this.phase === 'result') this.hooks.lock?.(); // lawan baru tidak masuk ke layar hasil
    this.changed();
    this.log('player_left', { slot: p.slot });
  }
  /** Berhenti tanpa pemenang; tidak ada yang tercatat kalah. */
  abandon() { this.finished = true; }

  /* ---------- pesan pemain ---------- */
  /** false = jenis pesan tidak dikenal. Isi yang salah diabaikan. */
  message(p: Seat, type: string, m: unknown): boolean {
    const lobby = this.phase === 'lobby', lead = this.hosted && p.slot === this.host;
    switch (type) {
      case 'hello': p.send('lobby', { l: this.lobby(), slot: p.slot }, true); break;
      case 'select': if (lobby && !p.ready && isCharacter(m)) { p.char = m; this.changed(); } break;
      case 'arena': if (lobby && lead && !p.ready && isArena(m)) { this.arena = m; this.changed(); } break;
      case 'ready':
        if (!lobby || typeof m !== 'boolean') break;
        p.ready = m;
        this.changed();
        if (this.mode === 'quick' && this.bothReady()) this.begin();
        break;
      case 'start': if (lobby && lead && this.bothReady()) this.begin(); break;
      case 'loaded': p.loaded = true; break;
      case 'i': {
        if (!this.running || this.finished) break;
        // Sambungan langsung mengirim ulang beberapa input terakhir di tiap paket, supaya paket yang hilang tidak menelan tombol.
        if (Array.isArray(m) && Array.isArray(m[0])) { for (const x of m.slice(0, 16)) if (x?.[0] > this.runner!.newest(p.slot)) this.runner!.push(p.slot, x); } else this.runner!.push(p.slot, m);
        break;
      }
      case 'p':
        if (!Array.isArray(m) || typeof m[0] !== 'number') break;
        p.send('p', m[0], false);
        if (typeof m[1] === 'number' && m[1] >= 0) p.ping = Math.min(999, Math.round(m[1])); // hanya untuk tampilan
        break;
      case 'rematch':
        if (this.phase !== 'result') break;
        p.rematch = true;
        this.changed();
        if (this.seats.length === 2 && this.seats.every((q) => q.rematch && q.connected)) this.begin();
        break;
      case 'toLobby': if (this.phase === 'result' && this.hosted) this.toLobby(); break;
      case 'surrender': if (this.phase === 'match') this.finish(1 - p.slot, 'surrender'); break;
      default: return false;
    }
    return true;
  }

  /* ---------- match ---------- */
  /** Ada host yang memilih arena dan memulai. */
  get hosted() { return this.mode !== 'quick'; }
  private bothReady() { return this.seats.length === 2 && this.seats.every((p) => p.ready && p.connected); }
  private paused() { return this.phase === 'match' && !this.finished && this.seats.some((p) => !p.connected); }
  private all(type: string, payload: unknown, sure = true) { for (const p of this.seats) if (p.connected) p.send(type, payload, sure); }
  private log(event: string, data: Record<string, unknown>) { this.hooks.log?.(event, data); }

  private begin() {
    const [a, b] = [0, 1].map((s) => this.seats.find((p) => p.slot === s)!);
    this.runner = new MatchRunner(a.char, b.char);
    this.matchId = this.hooks.matchId();
    this.startedAt = new Date();
    this.sides = [a, b].map((p) => ({ guestId: p.id, name: p.name }));
    this.phase = 'match';
    this.finished = false; this.running = false; this.acc = 0; this.deadlineAt = 0; this.notice = null;
    this.loadBy = Date.now() + TIMES.load * 1000;
    for (const p of this.seats) { p.ready = false; p.rematch = false; p.loaded = false; }
    this.changed();
    for (const p of this.seats) this.sendStart(p);
    this.log('match_started', { match: this.matchId, arena: this.arena, chars: [a.char, b.char] });
  }
  private sendStart(p: Seat) {
    p.send('start', { matchId: this.matchId, arena: this.arena, slot: p.slot, chars: this.runner!.state.f.map((f) => f.char), names: this.sides.map((s) => s.name) }, true);
    p.send('snap', this.runner!.snapshot(), true);
  }

  /** Dipanggil sesering mungkin dengan waktu yang berlalu (ms). */
  advance(dt: number) {
    if (this.phase !== 'match' || this.finished || !this.runner) return;
    if (this.paused()) { this.acc = 0; return; }
    if (!this.running) {
      if (!this.seats.every((p) => p.loaded) && Date.now() < this.loadBy) return;
      this.running = true;
      this.acc = 0;
    }
    this.acc = Math.min(this.acc + dt, 100);
    const step = 1000 / TICK_RATE;
    let send = false;
    while (this.acc >= step) {
      this.acc -= step;
      this.runner.tick();
      send ||= this.runner.state.tick % SNAPSHOT_EVERY === 0;
      if (this.runner.state.phase === 'matchEnd') { this.all('snap', this.runner.snapshot()); this.finish(this.runner.state.winner, 'ko'); return; }
    }
    if (send) this.all('snap', this.runner.snapshot(), false);
  }

  /** Hanya jalan sekali per match, apa pun pemicunya. */
  private finish(winner: number, reason: EndReason) {
    if (this.finished || !this.runner) return;
    this.finished = true;
    this.phase = 'result';
    const s = this.runner.state;
    const r: MatchResult = {
      matchId: this.matchId, winner, reason, rounds: s.history.slice(),
      stats: s.f.map((f, i) => ({ dealt: f.dealt, bestCombo: f.bestCombo, char: f.char, name: this.sides[i].name })),
    };
    this.hooks.record?.({
      id: r.matchId, mode: this.mode, arena: this.arena, reason, winner, rounds: r.rounds, startedAt: this.startedAt, endedAt: new Date(),
      players: r.stats.map((x, i) => ({ guestId: this.sides[i].guestId, name: x.name, char: x.char, dealt: x.dealt, bestCombo: x.bestCombo })),
    });
    this.changed();
    this.all('result', r);
    this.log('match_finished', { match: r.matchId, winner, reason, ticks: s.tick, rejected: this.runner.rejected });
  }
  private toLobby() {
    this.phase = 'lobby'; this.runner = null; this.notice = null;
    for (const p of this.seats) { p.ready = false; p.rematch = false; }
    this.changed();
  }

  /** Dipanggil sekali per detik: hitung mundur dan room yang ditinggalkan. */
  second() {
    const now = Date.now();
    if (this.mode === 'quick' && this.phase === 'lobby' && this.deadlineAt && now >= this.deadlineAt && this.seats.length === 2 && this.seats.every((p) => p.connected)) {
      this.begin(); // yang belum menekan Siap memakai pilihan terakhirnya
      return;
    }
    if (this.hosted && this.phase !== 'match' && now - this.activeAt > TIMES.idle * 1000) {
      this.all('bye', 'Room kedaluwarsa karena tidak dipakai.');
      this.log('room_expired', {});
      this.hooks.expired?.();
      return;
    }
    this.broadcastLobby();
  }
  private changed() { this.activeAt = Date.now(); this.broadcastLobby(); this.hooks.changed?.(); }
  private lobby(): LobbyState {
    const dropped = this.seats.filter((p) => !p.connected).map((p) => p.dropAt);
    const at = this.phase === 'match' && dropped.length ? Math.min(...dropped) : this.phase === 'lobby' ? this.deadlineAt : 0;
    return {
      mode: this.mode, code: this.hosted ? this.code : '', phase: this.phase, host: this.host, arena: this.arena, paused: this.paused(), notice: this.notice,
      deadline: at ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null,
      players: this.seats.map((p) => ({ slot: p.slot, name: p.name, connected: p.connected, char: p.char, ready: p.ready, rematch: p.rematch, ping: p.ping })),
    };
  }
  private broadcastLobby() {
    const l = this.lobby(), key = JSON.stringify(l);
    if (key === this.lastSent) return;
    this.lastSent = key;
    for (const p of this.seats) if (p.connected) p.send('lobby', { l, slot: p.slot }, true);
  }
}
