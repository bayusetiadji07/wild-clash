import { Client, type Room } from '@colyseus/sdk';
import {
  type HistoryPage, type LanInfo, type Profile,
  DT, TICK_RATE, cloneMatch, createMatch, packMatch, step, unpackMatch, type LobbyState, type MatchResult, type MatchState,
  type SimEvent, type Snapshot,
} from '@wild-clash/shared';
import { input } from './game/input.ts';
import type { Session } from './game/session.ts';

/** Dev: server di port 2567 pada host yang sama. Produksi: satu origin, kecuali VITE_SERVER_URL diisi. */
export const SERVER: string = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2567` : location.origin);

/** false = versi khusus Training di hosting statis: tidak ada server yang dihubungi sama sekali. */
export const ONLINE = import.meta.env.VITE_ONLINE !== '0';

export interface Guest { id: string; name: string; token: string }
const GUEST_KEY = 'wc.guest', RECON_KEY = 'wc.reconnect';

async function api<T>(path: string, body: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }); }
  catch { throw new Error('Server tidak bisa dihubungi.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Server menjawab ${r.status}`);
  return j as T;
}
export async function guestSession(): Promise<Guest> {
  const g = await api<Guest>('/api/guest', { token: localStorage.getItem(GUEST_KEY) ?? undefined });
  localStorage.setItem(GUEST_KEY, g.token);
  return g;
}
export async function renameGuest(token: string, name: string): Promise<Guest> {
  const g = await api<Guest>('/api/guest/name', { token, name });
  localStorage.setItem(GUEST_KEY, g.token);
  return g;
}

export const fetchProfile = (token: string) => api<Profile>('/api/profile', { token });
export const fetchHistory = (token: string, before: number) => api<HistoryPage>('/api/history', { token, before });

/** null = server ini bukan tuan rumah jaringan lokal. Melempar bila server tidak menjawab. */
export async function fetchLan(): Promise<LanInfo | null> {
  let r: Response;
  try { r = await fetch(`${SERVER}/api/lan`, { signal: AbortSignal.timeout(4000) }); } catch { throw new Error('Server tidak bisa dihubungi.'); }
  if (r.status === 429) throw new Error('Terlalu banyak permintaan. Tunggu sebentar.');
  return r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null;
}

export interface NetHandlers {
  lobby(l: LobbyState, slot: number): void;
  start(m: { matchId: string; arena: string; chars: [string, string]; names: [string, string]; slot: 0 | 1 }): void;
  result(r: MatchResult): void;
  status(s: 'ok' | 'reconnecting'): void;
  ping(ms: number): void;
  closed(reason: string): void;
}

/** Sambungan ke room, lewat server atau langsung antar HP. */
export interface Wire {
  send(type: string, payload?: unknown): void;
  /** Keluar dengan sengaja. */
  leave(): Promise<unknown>;
}
export interface WireEvents {
  message(type: string, payload: unknown): void;
  status(s: 'ok' | 'reconnecting'): void;
  closed(reason: string): void;
}
const TYPES = ['lobby', 'start', 'snap', 'result', 'p', 'bye'];
/** Room di server, lewat Colyseus. */
function serverWire(room: Room, on: WireEvents): Wire {
  const save = () => sessionStorage.setItem(RECON_KEY, room.reconnectionToken);
  save();
  for (const t of TYPES) room.onMessage(t, (m: unknown) => on.message(t, m));
  room.onDrop(() => on.status('reconnecting'));
  room.onReconnect(() => { save(); on.status('ok'); });
  room.onLeave(() => { sessionStorage.removeItem(RECON_KEY); on.closed(''); });
  return {
    send(type, payload) { if (room.connection?.isOpen) room.send(type, payload); },
    leave() { sessionStorage.removeItem(RECON_KEY); return room.leave(true).catch(() => {}); },
  };
}

export class Net {
  wire: Wire | null = null;
  rtt = 0;
  onSnap: (s: Snapshot) => void = () => {};
  private timer = 0;
  private h: NetHandlers;
  constructor(h: NetHandlers) { this.h = h; }

  private client(token: string) { const c = new Client(SERVER); c.auth.token = token; return c; }
  create(g: Guest, room: 'private' | 'lan' = 'private') { return this.online(() => this.client(g.token).create(room, {})); }
  join(g: Guest, code: string) { return this.online(() => this.client(g.token).joinById(code, {})); }
  quick(g: Guest) { return this.online(() => this.client(g.token).joinOrCreate('quick', {})); }

  /** Setelah refresh halaman di tengah match. */
  async resume(g: Guest): Promise<boolean> {
    const t = sessionStorage.getItem(RECON_KEY);
    if (!t) return false;
    sessionStorage.removeItem(RECON_KEY);
    try { await this.online(() => this.client(g.token).reconnect(t)); return true; } catch { return false; }
  }

  private online(open: () => Promise<Room>) {
    return this.enter(async (on) => { let room: Room; try { room = await open(); } catch (e) { throw new Error(explain(e)); } return serverWire(room, on); });
  }
  /** Memasang sambungan apa pun: yang datang dari sambungan lama sesudah ini diabaikan. */
  async enter(open: (on: WireEvents) => Promise<Wire>) {
    let wire: Wire | null = null, bye = '';
    const mine = () => !!wire && this.wire === wire, early: [string, unknown][] = [];
    const message = (type: string, m: unknown) => {
      switch (type) {
        case 'lobby': { const { l, slot } = m as { l: LobbyState; slot: number }; this.h.lobby(l, slot); break; }
        case 'start': this.h.start(m as Parameters<NetHandlers['start']>[0]); break;
        case 'snap': this.onSnap(m as Snapshot); break;
        case 'result': this.h.result(m as MatchResult); break;
        case 'p': { const ms = performance.now() - (m as number); this.rtt = this.rtt ? this.rtt * 0.7 + ms * 0.3 : ms; this.h.ping(Math.round(this.rtt)); break; }
        case 'bye': bye = String(m); break;
      }
    };
    wire = await open({
      message: (type, m) => { if (mine()) message(type, m); else if (!wire) early.push([type, m]); },
      status: (s) => { if (mine()) this.h.status(s); },
      closed: (reason) => { if (!mine()) return; this.drop(); this.h.closed(bye || reason || 'Koneksi ke room terputus.'); },
    });
    this.wire = wire;
    for (const [t, m] of early) message(t, m);
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.send('p', [performance.now(), Math.round(this.rtt)]), 1000);
    this.send('hello');
  }
  send(type: string, payload?: unknown) { this.wire?.send(type, payload); }
  private drop() { const w = this.wire; this.wire = null; clearInterval(this.timer); this.rtt = 0; return w; }
  async leave() { await this.drop()?.leave(); }
}

function explain(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/not found|no rooms|invalid.*room|expired/i.test(m)) return 'Room tidak ditemukan atau sudah kedaluwarsa.';
  if (/locked|full/i.test(m)) return 'Room sudah penuh.';
  if (/fetch|network|refused|offline|ProgressEvent/i.test(m)) return 'Server tidak bisa dihubungi.';
  return m || 'Gagal masuk room.';
}

/**
 * Prediksi + rekonsiliasi: setiap snapshot server menjadi dasar baru, lalu input lokal yang belum
 * diakui diputar ulang. HP, timer, dan pemenang selalu berasal dari snapshot.
 */
export class OnlineSession implements Session {
  state: MatchState;
  prev: MatchState;
  alpha = 0;
  localSlot: 0 | 1;
  names: [string, string];
  offset: [number, number][] = [[0, 0], [0, 0]];
  corrections = 0;
  private net: Net;
  private acc = 0;
  private seq = 0;
  private live = false;
  private pending: { seq: number; bits: number }[] = [];
  private latest: Snapshot | null = null;
  private recent: { key: string; tick: number }[] = [];
  private _paused = false;

  constructor(net: Net, slot: 0 | 1, chars: [string, string], names: [string, string]) {
    this.net = net;
    this.localSlot = slot;
    this.names = names;
    this.state = createMatch(...chars);
    this.prev = cloneMatch(this.state);
    net.onSnap = this.receive;
  }
  private receive = (s: Snapshot) => { this.latest = s; };
  get paused() { return this._paused; }
  set paused(v: boolean) { this._paused = v; if (v) this.pending = []; }

  private advance(bits: number, out: SimEvent[]) {
    this.prev = cloneMatch(this.state);
    const other = this.state.f[1 - this.localSlot].prev; // tebakan: lawan menahan tombol yang sama
    const ev = step(this.state, this.localSlot === 0 ? [bits, other] : [other, bits]);
    for (const e of ev) {
      // Tick yang diputar ulang tidak boleh memunculkan efek dua kali.
      const key = `${e.type}:${'by' in e ? e.by : ''}:${'move' in e ? e.move : ''}`;
      if (this.recent.some((r) => r.key === key && Math.abs(r.tick - this.state.tick) < 10)) continue;
      this.recent.push({ key, tick: this.state.tick });
      out.push(e);
    }
  }

  update(dt: number): SimEvent[] {
    const out: SimEvent[] = [];
    const snap = this.latest;
    if (snap) {
      this.latest = null;
      const ack = snap.a[this.localSlot];
      this.seq = Math.max(this.seq, ack); // setelah refresh, lanjutkan penomoran
      this.pending = this.pending.filter((p) => p.seq > ack).slice(-40);
      const old = this.state;
      this.state = unpackMatch(snap.s);
      this.prev = cloneMatch(this.state);
      for (const p of this.pending) this.advance(p.bits, out);
      if (this.live) this.state.f.forEach((f, i) => {
        const dx = old.f[i].x + this.offset[i][0] - f.x, dy = old.f[i].y + this.offset[i][1] - f.y;
        const drift = Math.abs(this.state.tick - old.tick) <= 3 && Math.hypot(dx, dy) < 1.6;
        if (Math.abs(dx) > 0.02) this.corrections++;
        this.offset[i] = drift ? [dx, dy] : [0, 0];
      });
      this.live = true;
      this.recent = this.recent.filter((r) => r.tick > this.state.tick - 60);
    }
    const k = Math.exp(-dt * 14);
    for (const o of this.offset) { o[0] *= k; o[1] *= k; }
    if (!this.live || this._paused) return out;
    this.acc = Math.min(this.acc + dt, 6 * DT);
    while (this.acc >= DT) {
      this.acc -= DT;
      const bits = input.sample();
      const p = { seq: ++this.seq, bits };
      this.pending.push(p);
      this.net.send('i', [p.seq, p.bits]);
      this.advance(bits, out);
    }
    this.alpha = this.acc * TICK_RATE;
    return out;
  }
  /** Untuk pengujian: state yang sedang ditampilkan. */
  debug() { return { tick: this.state.tick, pending: this.pending.length, corrections: this.corrections, packed: packMatch(this.state) }; }
  /** Saat rematch, sesi baru sudah memasang penerimanya sebelum yang lama dibuang. */
  dispose() { if (this.net.onSnap === this.receive) this.net.onSnap = () => {}; }
}
