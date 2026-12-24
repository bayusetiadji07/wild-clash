import { randomInt, randomUUID } from 'node:crypto';
import { Room, ServerError, matchMaker, type AuthContext, type Client } from '@colyseus/core';
import {
  ARENA_IDS, CHARACTER_IDS, SNAPSHOT_EVERY, TICK_RATE, isArena, isCharacter, type EndReason, type LanRoom, type LobbyState, type MatchResult, type RoomMode, type RoomPhase,
} from '@wild-clash/shared';
import { verify, type GuestClaims } from './guest.ts';
import { log } from './log.ts';
import { MatchRunner } from './runner.ts';
import type { MatchRecord } from './store.ts';

interface Player { slot: 0 | 1; guest: GuestClaims; client: Client; connected: boolean; char: string; ready: boolean; rematch: boolean; loaded: boolean; ping: number; dropAt: number }
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa I, L, O, 0, 1

/** Detik. Dapat diubah oleh tes. */
export const TIMES = { reconnect: 20, lobbyReconnect: 15, pick: 40, load: 25, idle: 600 };

/** Satu siklus hidup untuk Private Room, VS Lokal, dan Quick Match: lobby → match → result → (rematch | lobby). */
export class FightRoom extends Room<{ metadata: LanRoom & { open: boolean } }> {
  /** Diisi createApp. */
  static record: (m: MatchRecord) => void = () => {};
  maxClients = 2;
  maxMessagesPerSecond = 240;
  patchRate = null;
  private mode: RoomMode = 'private';
  private phase: RoomPhase = 'lobby';
  private players: Player[] = [];
  private host = 0;
  private arena = ARENA_IDS[0];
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
  private timers: NodeJS.Timeout[] = [];

  async onCreate(options: { mode?: RoomMode }) {
    this.mode = options.mode ?? 'private';
    if (this.hosted) {
      for (let i = 0; i < 8; i++) {
        const code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
        if ((await matchMaker.query({ roomId: code })).length === 0) { this.roomId = code; break; }
      }
      if (this.mode === 'private') await this.setPrivate(true);
    }
    this.onMessage('hello', (c) => this.sendLobby(c));
    this.onMessage('select', (c, char: unknown) => { const p = this.of(c); if (this.phase === 'lobby' && p && !p.ready && isCharacter(char)) { p.char = char; this.changed(); } });
    this.onMessage('arena', (c, id: unknown) => { const p = this.of(c); if (this.phase === 'lobby' && this.hosted && p?.slot === this.host && !p.ready && isArena(id)) { this.arena = id; this.changed(); } });
    this.onMessage('ready', (c, v: unknown) => {
      const p = this.of(c);
      if (this.phase !== 'lobby' || !p || typeof v !== 'boolean') return;
      p.ready = v;
      this.changed();
      if (this.mode === 'quick' && this.bothReady()) this.begin();
    });
    this.onMessage('start', (c) => { const p = this.of(c); if (this.phase === 'lobby' && this.hosted && p?.slot === this.host && this.bothReady()) this.begin(); });
    this.onMessage('loaded', (c) => { const p = this.of(c); if (p) p.loaded = true; });
    this.onMessage('i', (c, m: unknown) => { const p = this.of(c); if (p && this.running && !this.finished) this.runner!.push(p.slot, m); });
    this.onMessage('p', (c, m: unknown) => {
      if (!Array.isArray(m) || typeof m[0] !== 'number') return;
      c.send('p', m[0]);
      const p = this.of(c); // hanya untuk tampilan
      if (p && typeof m[1] === 'number' && m[1] >= 0) p.ping = Math.min(999, Math.round(m[1]));
    });
    this.onMessage('rematch', (c) => {
      const p = this.of(c);
      if (this.phase !== 'result' || !p) return;
      p.rematch = true;
      this.changed();
      if (this.players.length === 2 && this.players.every((q) => q.rematch && q.connected)) this.begin();
    });
    this.onMessage('toLobby', (c) => { if (this.phase === 'result' && this.hosted && this.of(c)) this.toLobby(); });
    this.onMessage('surrender', (c) => { const p = this.of(c); if (this.phase === 'match' && p) this.finish(1 - p.slot, 'surrender'); });
    this.onMessage('*', (c, type) => log('unknown_message', { room: this.roomId, session: c.sessionId, type: String(type).slice(0, 40) }));
    // Jam sendiri: clock.deltaTime milik Colyseus bisa bernilai 0 terus bila banyak room aktif di satu proses.
    let last = performance.now();
    this.timers = [
      setInterval(() => { const now = performance.now(), dt = now - last; last = now;
        try { this.advance(dt); } catch (e) { // satu room yang rusak tidak boleh menjatuhkan server
          this.finished = true; // tidak ada pemenang, dan onLeave tidak boleh mencatat kekalahan
          log('room_crashed', { room: this.roomId, error: String(e) });
          this.broadcast('bye', 'Terjadi kesalahan di server. Match dihentikan.');
          this.timers.forEach(clearInterval);
          void this.disconnect();
        }
      }, 1000 / TICK_RATE),
      setInterval(() => this.second(), 1000),
    ];
    log('room_created', { room: this.roomId, mode: this.mode });
  }

  onAuth(_c: Client, _o: unknown, ctx: AuthContext): GuestClaims {
    const g = verify(ctx.token);
    if (!g) throw new ServerError(401, 'Sesi guest tidak valid. Muat ulang halaman.');
    if (this.players.some((p) => p.guest.id === g.id)) throw new ServerError(409, 'Akun guest ini sudah ada di room. Pakai browser atau perangkat lain.');
    return g;
  }
  onJoin(client: Client, _o: unknown, guest: GuestClaims) {
    if (this.hosted && this.phase === 'result') this.toLobby(); // lawan sebelumnya sudah keluar; yang menunggu diajak kembali ke lobby
    const slot = this.players.some((p) => p.slot === 0) ? 1 : 0;
    this.players.push({ slot, guest, client, connected: true, char: CHARACTER_IDS[slot % CHARACTER_IDS.length], ready: false, rematch: false, loaded: false, ping: 0, dropAt: 0 });
    if (this.players.length === 1) this.host = slot;
    this.notice = null;
    if (this.mode === 'quick' && this.players.length === 2) { this.deadlineAt = Date.now() + TIMES.pick * 1000; this.arena = ARENA_IDS[randomInt(ARENA_IDS.length)]; }
    this.changed();
    log('player_joined', { room: this.roomId, slot });
  }
  onDrop(client: Client) {
    const p = this.of(client);
    if (!p) return;
    p.connected = false;
    const wait = this.phase === 'match' ? TIMES.reconnect : TIMES.lobbyReconnect;
    p.dropAt = Date.now() + wait * 1000;
    if (this.phase === 'lobby') p.ready = false;
    this.runner?.release(p.slot);
    this.changed();
    log('player_dropped', { room: this.roomId, slot: p.slot });
    this.allowReconnection(client, wait).catch(() => {}); // habis waktu → onLeave
  }
  onReconnect(client: Client) {
    const p = this.players.find((q) => q.client.sessionId === client.sessionId);
    if (!p) return;
    p.client = client;
    p.connected = true;
    this.changed();
    if (this.phase === 'match') this.sendStart(p);
    log('player_reconnected', { room: this.roomId, slot: p.slot });
  }
  onLeave(client: Client) {
    const p = this.of(client);
    if (!p) return;
    if (this.phase === 'match') this.finish(1 - p.slot, 'disconnect');
    this.players = this.players.filter((q) => q !== p);
    const rest = this.players[0];
    if (rest) {
      this.host = rest.slot;
      rest.rematch = false;
      if (this.phase === 'lobby') { rest.ready = false; this.notice = this.hosted ? `${p.guest.name} keluar dari room.` : null; }
    }
    if (this.mode === 'quick' && this.phase === 'lobby') this.deadlineAt = 0;
    if (this.mode === 'quick' && this.phase === 'result') void this.lock(); // lawan baru tidak masuk ke layar hasil
    this.changed();
    log('player_left', { room: this.roomId, slot: p.slot });
  }
  /** Server dimatikan: match dibatalkan, bukan kekalahan bagi yang kebetulan terputus lebih dulu. */
  onBeforeShutdown() { this.finished = true; super.onBeforeShutdown(); }
  onDispose() { this.timers.forEach(clearInterval); log('room_disposed', { room: this.roomId }); }

  /** Ada host yang memilih arena dan memulai. */
  private get hosted() { return this.mode !== 'quick'; }
  private of(c: Client) { return this.players.find((p) => p.client.sessionId === c.sessionId); }
  private bothReady() { return this.players.length === 2 && this.players.every((p) => p.ready && p.connected); }
  private paused() { return this.phase === 'match' && !this.finished && this.players.some((p) => !p.connected); }

  private begin() {
    const [a, b] = [0, 1].map((s) => this.players.find((p) => p.slot === s)!);
    this.runner = new MatchRunner(a.char, b.char);
    this.matchId = randomUUID();
    this.startedAt = new Date();
    this.sides = [a, b].map((p) => ({ guestId: p.guest.id, name: p.guest.name }));
    this.phase = 'match';
    this.finished = false; this.running = false; this.acc = 0; this.deadlineAt = 0; this.notice = null;
    this.loadBy = Date.now() + TIMES.load * 1000;
    for (const p of this.players) { p.ready = false; p.rematch = false; p.loaded = false; }
    this.changed();
    for (const p of this.players) this.sendStart(p);
    log('match_started', { room: this.roomId, match: this.matchId, arena: this.arena, chars: [a.char, b.char] });
  }
  private sendStart(p: Player) {
    p.client.send('start', { matchId: this.matchId, arena: this.arena, slot: p.slot, chars: this.runner!.state.f.map((f) => f.char), names: this.sides.map((s) => s.name) });
    p.client.send('snap', this.runner!.snapshot());
  }

  private advance(dt: number) {
    if (this.phase !== 'match' || this.finished || !this.runner) return;
    if (this.paused()) { this.acc = 0; return; }
    if (!this.running) {
      if (!this.players.every((p) => p.loaded) && Date.now() < this.loadBy) return;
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
      if (this.runner.state.phase === 'matchEnd') { this.broadcast('snap', this.runner.snapshot()); this.finish(this.runner.state.winner, 'ko'); return; }
    }
    if (send) this.broadcast('snap', this.runner.snapshot());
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
    FightRoom.record({
      id: r.matchId, mode: this.mode, arena: this.arena, reason, winner, rounds: r.rounds, startedAt: this.startedAt, endedAt: new Date(),
      players: r.stats.map((x, i) => ({ guestId: this.sides[i].guestId, name: x.name, char: x.char, dealt: x.dealt, bestCombo: x.bestCombo })),
    });
    this.changed();
    this.broadcast('result', r);
    log('match_finished', { room: this.roomId, match: r.matchId, winner, reason, ticks: s.tick, rejected: this.runner.rejected });
  }
  private toLobby() {
    this.phase = 'lobby'; this.runner = null; this.notice = null;
    for (const p of this.players) { p.ready = false; p.rematch = false; }
    this.changed();
  }

  private second() {
    const now = Date.now();
    if (this.mode === 'quick' && this.phase === 'lobby' && this.deadlineAt && now >= this.deadlineAt && this.players.length === 2 && this.players.every((p) => p.connected)) {
      this.begin(); // yang belum menekan Siap memakai pilihan terakhirnya
      return;
    }
    if (this.hosted && this.phase !== 'match' && now - this.activeAt > TIMES.idle * 1000) {
      this.broadcast('bye', 'Room kedaluwarsa karena tidak dipakai.');
      log('room_expired', { room: this.roomId });
      void this.disconnect();
      return;
    }
    this.broadcastLobby();
  }
  private changed() { this.activeAt = Date.now(); this.broadcastLobby(); this.advertise(); }
  /** Papan nama di daftar VS Lokal. Hanya room dengan satu kursi kosong dan host yang masih tersambung. */
  private advertise() {
    if (this.mode !== 'lan') return;
    const p = this.players[0], open = this.players.length === 1 && p.connected;
    const next = { code: this.roomId, host: p?.guest.name ?? '', char: p?.char ?? '', arena: this.arena, open };
    if (JSON.stringify(next) !== JSON.stringify(this.metadata)) this.setMetadata(next).catch((e) => log('metadata_failed', { room: this.roomId, error: String(e) }));
  }
  private lobby(): LobbyState {
    const dropped = this.players.filter((p) => !p.connected).map((p) => p.dropAt);
    const at = this.phase === 'match' && dropped.length ? Math.min(...dropped) : this.phase === 'lobby' ? this.deadlineAt : 0;
    return {
      mode: this.mode, code: this.hosted ? this.roomId : '', phase: this.phase, host: this.host, arena: this.arena, paused: this.paused(), notice: this.notice,
      deadline: at ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null,
      players: this.players.map((p) => ({ slot: p.slot, name: p.guest.name, connected: p.connected, char: p.char, ready: p.ready, rematch: p.rematch, ping: p.ping })),
    };
  }
  private sendLobby(c: Client) { const p = this.of(c); if (p) c.send('lobby', { l: this.lobby(), slot: p.slot }); }
  private broadcastLobby() {
    const l = this.lobby(), key = JSON.stringify(l);
    if (key === this.lastSent) return;
    this.lastSent = key;
    for (const p of this.players) if (p.connected) p.client.send('lobby', { l, slot: p.slot });
  }
}
