/** Integrasi: server sungguhan di port acak, dua SDK client lewat WebSocket. */
import { Client, type Room } from '@colyseus/sdk';
import { IN, TIMES, isArena, unpackMatch, type LanInfo, type LobbyState, type MatchResult, type MatchState, type Profile, type Snapshot } from '@wild-clash/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
process.env.LOG = 'off';
const { createApp } = await import('../src/app.ts');
const { embedded } = await import('../src/db.ts');
const { FightRoom } = await import('../src/room.ts');
const { Store } = await import('../src/store.ts');
type Record = Parameters<typeof FightRoom.record>[0];
const recorded: Record[] = [];

let app: ReturnType<typeof createApp>, base = '';
beforeAll(async () => {
  const port = 21000 + (process.pid % 20000);
  app = createApp(await Store.open(await embedded()), { guest: 500, rename: 500, join: 500, profile: 500, lan: 5000 });
  const keep = FightRoom.record;
  FightRoom.record = (m) => { recorded.push(m); keep(m); };
  await app.listen(port);
  base = `http://localhost:${port}`;
});
afterAll(async () => { await app.gracefullyShutdown(false); });

const post = async (p: string, b: unknown) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
const wait = async (f: () => unknown, ms = 6000, what = f.toString()) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`Batas waktu: ${what}`); await new Promise((r) => setTimeout(r, 8)); } };

class P {
  room!: Room; lobby: LobbyState | null = null; slot = -1; starts: { matchId: string; slot: number; arena: string }[] = []; result: MatchResult | null = null; snap: Snapshot | null = null; closed = false; seq = 0; client!: Client; name = '';
  async guest(token?: string) { const g = token ? { token, name: '' } : (await post('/api/guest', {})).body; this.client = new Client(base); this.client.auth.token = g.token; this.name = g.name; return this; }
  bind(r: Room) {
    this.room = r;
    r.onMessage('lobby', (m: { l: LobbyState; slot: number }) => { this.lobby = m.l; this.slot = m.slot; });
    r.onMessage('start', (m) => { this.starts.push(m); r.send('loaded'); });
    r.onMessage('snap', (m) => { this.snap = m; });
    r.onMessage('result', (m) => { this.result = m; });
    r.onMessage('p', () => {}); r.onMessage('bye', () => {});
    r.onLeave(() => { this.closed = true; });
    r.send('hello');
    return this;
  }
  get state(): MatchState { return unpackMatch(this.snap!.s); }
  input(bits: number) { this.room.send('i', [++this.seq, bits]); }
}
const pair = async () => {
  const a = await new P().guest(), b = await new P().guest();
  a.bind(await a.client.create('private', {}));
  b.bind(await b.client.joinById(a.room.roomId, {}));
  await wait(() => a.lobby?.players.length === 2 && b.lobby?.players.length === 2);
  return [a, b] as const;
};
const begin = async (a: P, b: P) => {
  a.room.send('ready', true); b.room.send('ready', true);
  await wait(() => a.lobby!.players.every((p) => p.ready));
  a.room.send('start');
  await wait(() => a.snap && b.snap && a.state.tick > 2);
};

describe.concurrent('room', () => {
  it('private room: kode, pilih, siap, mulai, state identik di dua client, hasil sama', async () => {
    const [a, b] = await pair();
    expect(a.room.roomId).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
    b.room.send('start'); // bukan host dan belum siap
    a.room.send('select', 'fenrir'); a.room.send('select', 'naga'); b.room.send('select', 'ragnar');
    await wait(() => b.lobby!.players.find((p) => p.slot === 0)!.char === 'fenrir' && a.lobby!.players[1].char === 'ragnar');
    expect(a.lobby!.phase).toBe('lobby');
    await begin(a, b);
    expect(a.starts[0].matchId).toBe(b.starts[0].matchId);
    expect(a.state.f.map((f) => f.char)).toEqual(['fenrir', 'ragnar']);
    const seen = new Map<number, string>();
    let same = 0;
    a.room.onMessage('snap', () => {}); // tidak mengganti handler utama
    await wait(() => {
      seen.set(a.snap!.s[0], JSON.stringify(a.snap!.s));
      const other = seen.get(b.snap!.s[0]);
      if (other) { expect(JSON.stringify(b.snap!.s)).toBe(other); same++; }
      return same > 40;
    });
    a.room.send('surrender');
    await wait(() => a.result && b.result);
    expect(a.result).toEqual(b.result);
    expect(a.result).toMatchObject({ winner: 1, reason: 'surrender' });
  });

  it('VS Lokal: room terbuka muncul di daftar, hilang saat penuh, dan muncul lagi saat lawannya keluar', async () => {
    const list = async (code: string) => ((await (await fetch(base + '/api/lan')).json()) as LanInfo).rooms.find((r) => r.code === code);
    const until = async (code: string, f: (r: LanInfo['rooms'][number] | undefined) => boolean) => { for (let i = 0; i < 200; i++) { const r = await list(code); if (f(r)) return r; await new Promise((ok) => setTimeout(ok, 15)); } throw new Error('Batas waktu: daftar room'); };
    const a = await new P().guest(), b = await new P().guest(), c = await new P().guest();
    a.bind(await a.client.create('lan', {}));
    const code = a.room.roomId;
    a.room.send('select', 'krok'); a.room.send('arena', 'neon-city');
    expect(await until(code, (r) => r?.char === 'krok' && r.arena === 'neon-city')).toEqual({ code, host: a.name, char: 'krok', arena: 'neon-city' });
    b.bind(await b.client.joinById(code, {}));
    await until(code, (r) => !r);
    await expect(c.client.joinById(code, {})).rejects.toThrow();
    expect(a.lobby).toMatchObject({ mode: 'lan', code });
    await begin(a, b);
    expect(a.starts[0].arena).toBe('neon-city');
    expect(await list(code)).toBeUndefined();
    b.room.leave();
    await wait(() => a.result);
    expect(await until(code, (r) => !!r)).toMatchObject({ host: a.name }); // host masih di layar hasil
    c.bind(await c.client.joinById(code, {}));
    await wait(() => a.lobby!.phase === 'lobby' && a.lobby!.players.length === 2 && c.lobby?.players.length === 2);
    await wait(() => recorded.some((r) => r.id === a.starts[0].matchId));
    expect(recorded.find((r) => r.id === a.starts[0].matchId)!.mode).toBe('lan');
    await a.room.leave(); await c.room.leave();
    await until(code, (r) => !r);
  });

  it('Private Room tidak pernah muncul di daftar VS Lokal', async () => {
    const a = await new P().guest();
    a.bind(await a.client.create('private', { mode: 'lan' }));
    await wait(() => a.lobby);
    expect(a.lobby!.mode).toBe('private');
    const info = (await (await fetch(base + '/api/lan')).json()) as LanInfo;
    expect(info.rooms.some((r) => r.code === a.room.roomId)).toBe(false);
    for (const u of info.urls) expect(u).toBe(`${new URL(u).origin}`);
    await a.room.leave();
  });

  it('arena: hanya host yang memilih, ID asing ditolak, terkunci saat siap, tercatat di riwayat', async () => {
    const [a, b] = await pair(), [host, other] = a.lobby!.host === a.slot ? [a, b] : [b, a];
    expect(host.lobby!.arena).toBe('jungle-temple');
    other.room.send('arena', 'lava-kingdom'); // bukan host
    for (const bad of ['bulan', '../x', 'toString', 7, null, { id: 'lava-kingdom' }]) host.room.send('arena', bad);
    other.room.send('select', 'kitsune'); host.room.send('select', 'brutus'); // penanda: pesan sebelumnya sudah diproses
    await wait(() => host.lobby!.players.map((p) => p.char).sort().join() === 'brutus,kitsune');
    expect(host.lobby!.arena).toBe('jungle-temple');
    host.room.send('arena', 'lava-kingdom');
    await wait(() => other.lobby!.arena === 'lava-kingdom');
    host.room.send('ready', true); host.room.send('arena', 'jungle-temple'); // terkunci
    await begin(a, b);
    expect([a.starts[0].arena, b.starts[0].arena]).toEqual(['lava-kingdom', 'lava-kingdom']);
    expect(a.state.f.map((f) => f.char).sort()).toEqual(['brutus', 'kitsune']);
    a.room.send('surrender');
    await wait(() => b.result && recorded.some((r) => r.id === a.starts[0].matchId));
    expect(recorded.find((r) => r.id === a.starts[0].matchId)!.arena).toBe('lava-kingdom');
    await a.room.leave(); await b.room.leave();
  });

  it('client tidak bisa memalsukan damage, HP, atau hasil', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    for (const [t, m] of [['damage', { to: 1, amount: 999 }], ['result', { winner: 0 }], ['snap', { s: [] }], ['hp', 0], ['i', { hp: 0 }], ['i', [1, 4096]], ['i', 'x'], ['finish', 0]] as const) a.room.send(t, m as never);
    const t0 = a.state.tick;
    await wait(() => a.state.tick > t0 + 40);
    expect(a.state.f.map((f) => f.hp)).toEqual([1000, 1000]);
    expect(b.result).toBeNull();
    expect(a.closed).toBe(false);
    a.room.send('surrender'); a.room.send('surrender'); b.room.send('surrender');
    await wait(() => b.result);
    await new Promise((r) => setTimeout(r, 150));
    expect(recorded.filter((r) => r.id === b.result!.matchId)).toHaveLength(1); // hasil ganda dicegah
  });

  it('serangan divalidasi server: pemain mendekat, memukul, HP lawan turun di kedua client', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    await wait(() => a.state.phase === 'fight', 8000);
    const t = setInterval(() => { const s = a.state, near = Math.abs(s.f[1].x - s.f[0].x) < 1; a.input(near ? (a.seq % 8 < 4 ? IN.LIGHT : 0) : IN.RIGHT); }, 16);
    await wait(() => a.state.f[1].hp < 900 && b.state.f[1].hp < 900, 8000);
    clearInterval(t);
    a.room.leave(); // keluar di tengah match = kalah
    await wait(() => b.result);
    expect(b.result).toMatchObject({ winner: 1, reason: 'disconnect' });
  });

  it('terputus: match dijeda, menyambung lagi melanjutkan match yang sama', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    const token = a.room.reconnectionToken;
    a.room.reconnection.enabled = false;
    a.room.connection.close(3001);
    await wait(() => b.lobby!.paused);
    const at = b.state.tick;
    await new Promise((r) => setTimeout(r, 300));
    expect(b.state.tick - at).toBeLessThanOrEqual(2);
    const id = a.starts[0].matchId;
    a.bind(await a.client.reconnect(token));
    await wait(() => !b.lobby!.paused && a.starts.length === 2 && b.state.tick > at + 20);
    expect(a.starts[1].matchId).toBe(id);
    b.room.send('surrender');
    await wait(() => a.result);
    expect(a.result!.winner).toBe(0);
  });

  it('tidak menyambung lagi: lawan menang setelah batas waktu', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    const keep = TIMES.reconnect;
    TIMES.reconnect = 1;
    a.room.reconnection.enabled = false;
    a.room.connection.close(3001);
    await wait(() => b.lobby!.paused);
    TIMES.reconnect = keep;
    await wait(() => b.result, 5000);
    expect(b.result).toMatchObject({ winner: 1, reason: 'disconnect' });
  });

  it('rematch butuh persetujuan keduanya dan memakai match baru', async () => {
    const [a, b] = await pair();
    await begin(a, b);
    a.room.send('surrender');
    await wait(() => a.result && b.result);
    a.room.send('rematch');
    await wait(() => b.lobby!.players.find((p) => p.slot === a.slot)!.rematch);
    expect(b.starts).toHaveLength(1);
    b.room.send('rematch');
    await wait(() => b.starts.length === 2 && a.starts.length === 2);
    expect(b.starts[1].matchId).not.toBe(b.starts[0].matchId);
    b.room.send('surrender');
    await wait(() => a.lobby!.phase === 'result');
    a.room.send('toLobby');
    await wait(() => b.lobby!.phase === 'lobby');
  });

  it('akses: tanpa token, token palsu, guest yang sama, room penuh, kode salah', async () => {
    const [a, b] = await pair();
    const c = await new P().guest(), none = new Client(base), fake = new Client(base);
    fake.auth.token = 'abc.def';
    await expect(none.joinById(a.room.roomId)).rejects.toThrow();
    await expect(fake.create('private', {})).rejects.toThrow(/guest/i);
    await expect(c.client.joinById(a.room.roomId)).rejects.toThrow();
    await expect(c.client.joinById('ZZZZZ')).rejects.toThrow();
    b.room.leave();
    await wait(() => a.lobby!.players.length === 1);
    const twin = new Client(base);
    twin.auth.token = a.client.auth.token!;
    await expect(twin.joinById(a.room.roomId)).rejects.toThrow(/sudah ada/);
    await expect(c.client.joinById(a.room.roomId)).resolves.toBeTruthy(); // kursi kosong terbuka lagi
  });

  it('quick match: menunggu, batal, dipasangkan dengan guest lain, mulai otomatis saat siap', async () => {
    const a = await new P().guest(), b = await new P().guest(), c = await new P().guest();
    a.bind(await a.client.joinOrCreate('quick', {}));
    await wait(() => a.lobby);
    expect(a.lobby!.players).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 300));
    expect(a.starts).toHaveLength(0); // tidak pernah diganti AI
    await a.room.leave();
    b.bind(await b.client.joinOrCreate('quick', {}));
    await wait(() => b.lobby);
    expect(b.room.roomId).not.toBe(a.room.roomId);
    c.bind(await c.client.joinOrCreate('quick', {}));
    await wait(() => b.lobby!.players.length === 2 && c.lobby?.players.length === 2);
    expect(c.room.roomId).toBe(b.room.roomId);
    b.room.send('ready', true); c.room.send('ready', true);
    b.room.send('arena', 'bulan');
    await wait(() => b.starts.length && c.starts.length);
    expect(isArena(b.starts[0].arena) && b.starts[0].arena === c.starts[0].arena && b.lobby!.arena === b.starts[0].arena).toBe(true);
    c.room.leave();
    await wait(() => b.result);
  });

  it('hasil match masuk ke profil kedua pemain, termasuk yang sudah keluar', async () => {
    const [a, b] = await pair();
    const tokens = [a, b].map((p) => p.client.auth.token!);
    const prof = async (t: string) => (await post('/api/profile', { token: t })).body as Profile;
    expect(await prof(tokens[0])).toMatchObject({ name: a.name, total: 0, chars: [], history: { items: [], more: false } });
    await begin(a, b);
    a.room.leave();
    await wait(() => b.result);
    let pa = await prof(tokens[0]);
    for (let i = 0; i < 50 && !pa.total; i++) { await new Promise((r) => setTimeout(r, 20)); pa = await prof(tokens[0]); }
    const pb = await prof(tokens[1]);
    expect(pa).toMatchObject({ total: 1, wins: 0, losses: 1, draws: 0 });
    expect(pb).toMatchObject({ total: 1, wins: 1, losses: 0 });
    expect(pa.history.items[0]).toMatchObject({ matchId: b.result!.matchId, outcome: 'loss', reason: 'disconnect', mode: 'private', me: { name: a.name }, foe: { name: b.name } });
    expect(pb.history.items[0]).toMatchObject({ matchId: b.result!.matchId, outcome: 'win', me: { name: b.name }, foe: { name: a.name } });
    expect(JSON.stringify(pa)).not.toContain(recorded.find((r) => r.id === b.result!.matchId)!.players[1].guestId); // ID lawan tidak bocor
  });

  it('profil: butuh token sah, halaman riwayat diperiksa', async () => {
    const g = (await post('/api/guest', {})).body;
    expect((await post('/api/profile', {})).status).toBe(401);
    expect((await post('/api/profile', { token: g.token + 'x' })).status).toBe(401);
    expect((await post('/api/history', { token: 'palsu', before: 5 })).status).toBe(401);
    for (const before of [0, -1, 1.5, '5', null, 1e12]) expect((await post('/api/history', { token: g.token, before })).status).toBe(400);
  });

  it('API guest: identitas bertahan, ganti nama, nama ditolak', async () => {
    const g = (await post('/api/guest', {})).body;
    expect((await post('/api/guest', { token: g.token })).body.id).toBe(g.id);
    const n = await post('/api/guest/name', { token: g.token, name: 'Raja Rimba' });
    expect(n.body).toMatchObject({ id: g.id, name: 'Raja Rimba' });
    expect((await post('/api/guest', { token: g.token })).body.name).toBe('Raja Rimba'); // token lama tetap mendapat nama terbaru
    expect((await post('/api/guest/name', { token: g.token, name: '<script>' })).status).toBe(400);
    expect((await post('/api/guest/name', { token: 'palsu', name: 'Halo' })).status).toBe(401);
  });
});
