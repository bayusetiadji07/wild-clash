/**
 * HP lawan HP tanpa komputer. HP pembuat room menjalankan pertandingannya sendiri (Duel, aturan yang sama dengan server),
 * HP kedua tersambung langsung kepadanya lewat WebRTC. Titik temu (/api/meet) hanya dipakai untuk saling menemukan:
 * sesudah tersambung, seluruh pertandingan lewat jaringan kedua HP itu sendiri.
 */
import { Duel, TICK_RATE, TIMES, checkName, type Seat, type Send, type Snapshot } from '@wild-clash/shared';
import { SERVER, type Wire, type WireEvents } from './net.ts';

export interface Me { id: string; name: string }
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
/** Kedua HP harus menjalankan versi yang sama; hitungan pertandingannya bergantung pada itu. */
const BUILD = String(import.meta.env.VITE_BUILD ?? 'dev');
/** Milidetik. Dapat diubah oleh tes. */
export const PACE = { poll: 1200, gather: 2500, open: 12_000, silent: 5000, retry: 45_000 };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const HELP = 'Pastikan kedua HP memakai Wi-Fi yang sama. Kalau tetap gagal, nyalakan hotspot di satu HP lalu sambungkan HP lainnya ke situ.';

async function meet<T>(q: object): Promise<T> {
  let r: Response;
  try { r = await fetch(`${SERVER}/api/meet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q), signal: AbortSignal.timeout(9000) }); }
  catch { throw new Error('Internet tidak tersambung. Kode room butuh internet sebentar.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Titik temu menjawab ${r.status}.`);
  return j as T;
}

/* ---------- satu sambungan langsung ---------- */
/** Dua jalur: `sure` berurutan dan pasti sampai, `fast` boleh hilang supaya yang terlambat tidak menahan yang baru. */
class Line {
  readonly pc = new RTCPeerConnection(ICE);
  private sure = this.pc.createDataChannel('sure', { negotiated: true, id: 0 });
  private fast = this.pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  private stamp = 0;
  private seen = 0;
  private heard = 0;
  private inputs: [number, number][] = [];
  private watch = 0;
  private dead = false;
  private hear: ((type: string, payload: unknown) => void) | null = null;
  private early: [string, unknown][] = [];
  onLost: () => void = () => {};

  /** Pesan yang datang sebelum ada yang mendengarkan disimpan dulu. */
  listen(f: (type: string, payload: unknown) => void) { this.hear = f; for (const [t, m] of this.early.splice(0)) this.hear(t, m); }
  private got(type: string, m: unknown) { if (this.hear) this.hear(type, m); else if (this.early.length < 50) this.early.push([type, m]); }

  constructor() {
    this.fast.binaryType = 'arraybuffer';
    this.sure.onmessage = (e) => { this.heard = performance.now(); let m: unknown; try { m = JSON.parse(e.data); } catch { return; } if (Array.isArray(m) && typeof m[0] === 'string') this.got(m[0], m[1]); };
    this.fast.onmessage = (e) => {
      this.heard = performance.now();
      if (typeof e.data === 'string') { let m: unknown; try { m = JSON.parse(e.data); } catch { return; } this.got('i', m); return; }
      const a = new Float32Array(e.data as ArrayBuffer);
      if (!(a[0] > this.seen)) return; // paket lama yang menyusul
      this.seen = a[0];
      this.got('snap', { a: [a[1], a[2]], s: [...a.subarray(3)] } satisfies Snapshot);
    };
    this.sure.onclose = this.fast.onclose = () => this.lose();
    this.pc.onconnectionstatechange = () => { if (this.pc.connectionState === 'failed') this.lose(); };
  }
  /** Undangan atau jawaban lengkap dengan semua alamat yang ditemukan, supaya cukup dikirim sekali. */
  private async full(d: RTCSessionDescriptionInit) {
    const done = new Promise<void>((ok) => { this.pc.onicegatheringstatechange = () => { if (this.pc.iceGatheringState === 'complete') ok(); }; });
    await this.pc.setLocalDescription(d);
    await Promise.race([done, nap(PACE.gather)]);
    return this.pc.localDescription!.sdp;
  }
  async offer() { return this.full(await this.pc.createOffer()); }
  async answer(sdp: string) { await this.pc.setRemoteDescription({ type: 'offer', sdp }); return this.full(await this.pc.createAnswer()); }
  accept(sdp: string) { return this.pc.setRemoteDescription({ type: 'answer', sdp }); }
  /** Menunggu kedua jalur terbuka. */
  async ready(): Promise<boolean> {
    for (const until = performance.now() + PACE.open; performance.now() < until && !this.dead; await nap(40)) {
      if (this.sure.readyState !== 'open' || this.fast.readyState !== 'open') continue;
      this.heard = performance.now();
      // Layar yang dikunci atau aplikasi yang ditinggalkan tidak menutup sambungan, hanya membuatnya diam.
      this.watch = window.setInterval(() => { if (performance.now() - this.heard > PACE.silent) this.lose(); }, 500);
      return true;
    }
    return false;
  }
  private lose() { if (this.dead) return; this.close(); this.onLost(); }
  /** Mengirim pesan terakhir, lalu menunggu seberang yang menutup. Paket yang hilang sempat dikirim ulang. */
  farewell(type: string, payload?: unknown) { this.onLost = () => {}; this.send(type, payload); setTimeout(() => { if (!this.dead) this.close(); }, 2000); }
  close() { this.dead = true; clearInterval(this.watch); this.sure.onclose = this.fast.onclose = null; this.pc.close(); }

  send(type: string, payload?: unknown, sure = true) {
    if (this.dead || this.sure.readyState !== 'open') return;
    try { this.push(type, payload, sure); } catch { this.lose(); } // antrean browser penuh: seberang sudah lama diam
  }
  private push(type: string, payload: unknown, sure: boolean) {
    if (type === 'snap' && !sure) {
      const { a, s } = payload as Snapshot;
      if (this.fast.bufferedAmount < 16_000) this.fast.send(new Float32Array([++this.stamp, ...a, ...s]));
    } else if (type === 'i') {
      const [seq, bits] = payload as [number, number];
      if (seq <= (this.inputs.at(-1)?.[0] ?? 0)) this.inputs = []; // match baru, nomor mulai lagi
      this.inputs.push([seq, bits]);
      if (this.inputs.length > 10) this.inputs.shift();
      this.fast.send(JSON.stringify(this.inputs));
    } else this.sure.send(JSON.stringify([type, payload]));
  }
}

/** Layar tidak boleh padam selama menunggu lawan. Tidak semua browser punya. */
function stayAwake() {
  let lock: WakeLockSentinel | null = null, on = true;
  const ask = () => { if (on && !document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (on) lock = l; else void l.release(); }, () => {}); };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => { on = false; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
}

/* ---------- HP pembuat room ---------- */
export async function hostRoom(me: Me, on: WireEvents): Promise<Wire> {
  let line = new Line();
  const first = await line.offer().catch(() => { throw new Error('Browser ini tidak mendukung sambungan langsung antar HP.'); });
  const place = await meet<{ code: string; key: string; box: string }>({ do: 'open', sdp: first });
  let n = 1, over = false, guest: Seat | null = null, reserve = 0;
  const duel = new Duel('phone', place.code, { pick: (k) => Math.floor(Math.random() * k), matchId: () => `${place.code}-${Date.now()}`, expired: () => setTimeout(() => shut(''), 50) });
  // Pesan untuk diri sendiri tetap lewat antrean, supaya urutannya sama seperti lewat jaringan.
  const self: Send = (type, payload) => queueMicrotask(() => { if (!over) on.message(type, payload); });
  const mine = duel.join(me.id, me.name, self);
  const awake = stayAwake();
  const publish = (sdp: string | null) => meet({ do: 'offer', code: place.code, key: place.key, n, sdp }).catch(() => {});

  /** Mengundang sampai ada yang tersambung. Satu undangan hanya bisa dijawab sekali, jadi setiap percobaan memakai yang baru. */
  const invite = async (sdp: string | null) => {
    for (; !over; sdp = null) {
      if (sdp === null) {
        line = new Line(); n++;
        sdp = await line.offer();
        while (!over) { try { await meet({ do: 'offer', code: place.code, key: place.key, n, sdp }); break; } catch { await nap(2000); } } // internet sedang hilang
      }
      let reply: string | null = null;
      while (!over && !reply) { await nap(PACE.poll); reply = await meet<{ sdp: string | null }>({ do: 'wait', box: place.box, n }).then((r) => r.sdp, () => null); }
      if (over) return;
      const l = line;
      if (await l.accept(reply!).then(() => l.ready(), () => false) && !over) { greet(l); return; }
      l.close();
    }
  };
  const greet = (l: Line) => {
    const send: Send = (type, payload, sure) => l.send(type, payload, sure);
    const refuse = (why: string) => { l.farewell('bye', why); void invite(null); };
    l.onLost = () => void invite(null); // belum memperkenalkan diri
    l.listen((type, m) => {
      if (type !== 'hello') return;
      const h = (m ?? {}) as { id?: unknown; name?: unknown; build?: unknown }, id = typeof h.id === 'string' ? h.id.slice(0, 64) : '';
      if (h.build !== BUILD) { refuse('Versi game di kedua HP berbeda. Muat ulang halaman di keduanya.'); return; }
      if (!id || id === me.id || (guest && guest.id !== id)) { refuse('Room sudah penuh.'); return; }
      clearTimeout(reserve);
      const named = checkName(h.name);
      if (guest) duel.back(guest, send); else guest = duel.join(id, 'name' in named ? named.name : 'Lawan', send);
      const seat = guest;
      void publish(null); // penuh
      l.listen((t, x) => { if (t === 'leave') { l.onLost = () => {}; l.close(); part(seat); } else duel.message(seat, t, x); });
      l.onLost = () => { if (over) return; reserve = window.setTimeout(() => part(seat, false), duel.drop(seat) * 1000); void invite(null); };
      duel.message(seat, 'hello', null);
    });
  };
  const part = (seat: Seat, again = true) => { if (guest !== seat || over) return; guest = null; duel.leave(seat); if (again) void invite(null); };

  let last = performance.now(), away = 0;
  const clocks = [
    window.setInterval(() => { const now = performance.now(), dt = now - last; last = now; duel.advance(dt); }, 1000 / TICK_RATE),
    window.setInterval(() => duel.second(), 1000),
  ];
  // Pertandingan berjalan di HP ini. Saat pemainnya pindah aplikasi, jam browser melambat, jadi pertandingannya dijeda.
  const hidden = () => {
    if (document.hidden) { if (duel.phase === 'match' && mine.connected) { duel.drop(mine); away = Date.now(); } }
    else if (!mine.connected) { if (Date.now() - away > TIMES.reconnect * 1000) { farewell(); shut('Kamu terlalu lama meninggalkan pertandingan.'); } else duel.back(mine, self); }
  };
  document.addEventListener('visibilitychange', hidden);
  const stop = () => {
    over = true; clocks.forEach(clearInterval); clearTimeout(reserve); document.removeEventListener('visibilitychange', hidden); awake();
    line.farewell('selesai');
  };
  const farewell = () => { guest?.send('bye', duel.phase === 'match' ? `${me.name} keluar dari pertandingan. Kamu menang.` : `${me.name} menutup room.`, true); void publish(null); };
  const shut = (why: string) => { if (over) return; stop(); on.closed(why); };

  void invite(first);
  return {
    send: (type, payload) => { if (!over) duel.message(mine, type, payload); },
    async leave() {
      if (over) return;
      farewell();
      stop();
    },
  };
}

/* ---------- HP kedua ---------- */
const SEAT_KEY = 'wc.phone.seat';
interface Place { n: number; box: string; sdp: string | null }
/** @param known nomor undangan terakhir yang pernah dipakai; hanya diisi saat kembali sesudah halaman dimuat ulang. */
export async function joinRoom(me: Me, code: string, on: WireEvents, known = 0): Promise<Wire> {
  let line: Line | null = null, n = known, over = false;
  const connect = async (p: Place) => {
    const l = new Line();
    n = p.n;
    try { await meet({ do: 'answer', box: p.box, n, sdp: await l.answer(p.sdp!) }); } catch (e) { l.close(); throw e; }
    if (!(await l.ready())) { l.close(); throw new Error(`Kedua HP tidak bisa tersambung langsung. ${HELP}`); }
    line = l;
    l.listen((type, m) => { on.message(type, m); if (type === 'bye') end(''); });
    l.onLost = () => { if (!over) { on.status('reconnecting'); void again(); } };
    l.send('hello', { id: me.id, name: me.name, build: BUILD });
    sessionStorage.setItem(SEAT_KEY, JSON.stringify({ code, n }));
  };
  /** Mencari undangan yang lebih baru dari yang terakhir dipakai. */
  const seek = async () => {
    for (const until = Date.now() + PACE.retry; Date.now() < until && !over; await nap(PACE.poll)) {
      const p = await meet<Place>({ do: 'look', code }).catch(() => null);
      if (p?.sdp && p.n > n) try { await connect(p); return true; } catch { /* undangan berikutnya */ }
    }
    return false;
  };
  const again = async () => { if (await seek()) on.status('ok'); else end('HP pembuat room tidak terhubung lagi.'); };
  const awake = stayAwake();
  const quit = () => { over = true; awake(); sessionStorage.removeItem(SEAT_KEY); };
  const end = (why: string) => { if (over) return; quit(); line?.close(); on.closed(why); };
  try {
    if (known) { if (!(await seek())) throw new Error('HP pembuat room tidak terhubung lagi.'); }
    else {
      const p = await meet<Place>({ do: 'look', code });
      if (!p.sdp) throw new Error('Room sudah penuh.');
      await connect(p);
    }
  } catch (e) { quit(); throw e; }
  return {
    // `hello` sudah dikirim saat tersambung; `i` dan `p` boleh hilang.
    send: (type, payload) => { if (type !== 'hello') line?.send(type, payload); },
    async leave() { const l = line; quit(); l?.farewell('leave'); },
  };
}
/** Sesudah halaman dimuat ulang di tengah room. */
export function lastSeat(): { code: string; n: number } | null {
  try { const s = JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null'); sessionStorage.removeItem(SEAT_KEY); return s && typeof s.code === 'string' && Number.isInteger(s.n) ? s : null; } catch { return null; }
}
