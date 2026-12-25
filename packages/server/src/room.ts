/** Room di server: sambungan Colyseus di luar, aturan room bersama (Duel) di dalam. */
import { randomInt, randomUUID } from 'node:crypto';
import { Room, ServerError, matchMaker, type AuthContext, type Client } from '@colyseus/core';
import { Duel, TICK_RATE, newCode, type LanRoom, type RoomMode, type Seat, type Send } from '@wild-clash/shared';
import { verify, type GuestClaims } from './guest.ts';
import { log } from './log.ts';
import type { MatchRecord } from './store.ts';

const MESSAGES = ['hello', 'select', 'arena', 'ready', 'start', 'loaded', 'i', 'p', 'rematch', 'toLobby', 'surrender'];
const to = (c: Client): Send => (type, payload) => c.send(type, payload);

export class FightRoom extends Room<{ metadata: LanRoom & { open: boolean } }> {
  /** Diisi createApp. */
  static record: (m: MatchRecord) => void = () => {};
  maxClients = 2;
  maxMessagesPerSecond = 240;
  patchRate = null;
  private duel!: Duel;
  private at = new Map<string, Seat>(); // sessionId → kursi
  private timers: NodeJS.Timeout[] = [];

  async onCreate(options: { mode?: RoomMode }) {
    const mode = options.mode ?? 'private';
    if (mode !== 'quick') {
      for (let i = 0; i < 8; i++) {
        const code = newCode(randomInt);
        if ((await matchMaker.query({ roomId: code })).length === 0) { this.roomId = code; break; }
      }
      if (mode === 'private') await this.setPrivate(true);
    }
    this.duel = new Duel(mode, this.roomId, {
      pick: randomInt, matchId: randomUUID,
      log: (event, data) => log(event, { room: this.roomId, ...data }),
      record: (m) => FightRoom.record(m),
      changed: () => this.advertise(),
      expired: () => void this.disconnect(),
      lock: () => void this.lock(),
    });
    for (const type of MESSAGES) this.onMessage(type, (c, m: unknown) => { const p = this.at.get(c.sessionId); if (p) this.duel.message(p, type, m); });
    this.onMessage('*', (c, type) => log('unknown_message', { room: this.roomId, session: c.sessionId, type: String(type).slice(0, 40) }));
    // Jam sendiri: clock.deltaTime milik Colyseus bisa bernilai 0 terus bila banyak room aktif di satu proses.
    let last = performance.now();
    this.timers = [
      setInterval(() => { const now = performance.now(), dt = now - last; last = now;
        try { this.duel.advance(dt); } catch (e) { // satu room yang rusak tidak boleh menjatuhkan server
          this.duel.abandon(); // tidak ada pemenang, dan onLeave tidak boleh mencatat kekalahan
          log('room_crashed', { room: this.roomId, error: String(e) });
          this.broadcast('bye', 'Terjadi kesalahan di server. Match dihentikan.');
          this.timers.forEach(clearInterval);
          void this.disconnect();
        }
      }, 1000 / TICK_RATE),
      setInterval(() => this.duel.second(), 1000),
    ];
    log('room_created', { room: this.roomId, mode });
  }

  onAuth(_c: Client, _o: unknown, ctx: AuthContext): GuestClaims {
    const g = verify(ctx.token);
    if (!g) throw new ServerError(401, 'Sesi guest tidak valid. Muat ulang halaman.');
    if (this.duel.seats.some((p) => p.id === g.id)) throw new ServerError(409, 'Akun guest ini sudah ada di room. Pakai browser atau perangkat lain.');
    return g;
  }
  onJoin(client: Client, _o: unknown, guest: GuestClaims) { this.at.set(client.sessionId, this.duel.join(guest.id, guest.name, to(client))); }
  onDrop(client: Client) {
    const p = this.at.get(client.sessionId);
    if (p) this.allowReconnection(client, this.duel.drop(p)).catch(() => {}); // habis waktu → onLeave
  }
  onReconnect(client: Client) { const p = this.at.get(client.sessionId); if (p) this.duel.back(p, to(client)); }
  onLeave(client: Client) { const p = this.at.get(client.sessionId); this.at.delete(client.sessionId); if (p) this.duel.leave(p); }
  /** Server dimatikan: match dibatalkan, bukan kekalahan bagi yang kebetulan terputus lebih dulu. */
  onBeforeShutdown() { this.duel.abandon(); super.onBeforeShutdown(); }
  onDispose() { this.timers.forEach(clearInterval); log('room_disposed', { room: this.roomId }); }

  /** Papan nama di daftar VS Lokal. Hanya room dengan satu kursi kosong dan host yang masih tersambung. */
  private advertise() {
    if (this.duel.mode !== 'lan') return;
    const p = this.duel.seats[0], open = this.duel.seats.length === 1 && p.connected;
    const next = { code: this.roomId, host: p?.name ?? '', char: p?.char ?? '', arena: this.duel.arena, open };
    if (JSON.stringify(next) !== JSON.stringify(this.metadata)) this.setMetadata(next).catch((e) => log('metadata_failed', { room: this.roomId, error: String(e) }));
  }
}
