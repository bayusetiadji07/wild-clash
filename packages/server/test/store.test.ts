/** Penyimpanan: SQL dan migrasi yang sama diuji lewat PGlite langsung dan lewat driver `pg` di jaringan. */
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { embedded, postgres, type Db } from '../src/db.ts';
import { Store, type MatchRecord } from '../src/store.ts';
process.env.LOG = 'off';

const guest = (name: string) => ({ id: randomUUID(), name });
const match = (a: { id: string; name: string }, b: { id: string; name: string }, p: Partial<MatchRecord> = {}, chars = ['ragnar', 'fenrir']): MatchRecord => ({
  id: randomUUID(), mode: 'quick', arena: 'jungle-temple', reason: 'ko', winner: 0, rounds: [0, 1, 0], startedAt: new Date('2026-12-24T10:00:00Z'), endedAt: new Date('2026-12-24T10:01:30Z'),
  players: [a, b].map((g, i) => ({ guestId: g.id, name: g.name, char: chars[i], dealt: 1000 + i, bestCombo: 3 + i })), ...p,
});
const cleanup: (() => unknown)[] = [];
afterAll(async () => { for (const f of cleanup.reverse()) await f(); });

const viaSocket = async (): Promise<Db> => {
  const raw = await PGlite.create(), port = 45000 + (process.pid % 9000);
  const server = new PGLiteSocketServer({ db: raw, port, host: '127.0.0.1', maxConnections: 16 });
  await server.start();
  cleanup.push(async () => { await server.stop(); await raw.close(); });
  return postgres(`postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`);
};

describe.each([['PGlite', () => embedded()], ['driver pg', viaSocket]] as const)('store lewat %s', (_n, make) => {
  let s: Store;
  beforeAll(async () => { s = await Store.open(await make()); cleanup.push(() => s.close()); });
  it('mencatat, menghitung, dan memberi halaman riwayat', async () => {
    const a = guest('Ani'), b = guest('Budi');
    await s.visit(a);
    const first = match(a, b, { arena: 'lava-kingdom' });
    expect(await s.save(first)).toBe(true); // Budi belum pernah tercatat; tetap tersimpan
    expect(await s.save(first)).toBe(false);
    expect(await s.save({ ...first, winner: 1 })).toBe(false); // hasil ganda tidak mengubah apa pun
    expect(await s.save(match(b, a, { winner: 0, reason: 'surrender' }, ['fenrir', 'fenrir']))).toBe(true);
    expect(await s.save(match(a, b, { winner: -1, rounds: [-1, -1, -1, -1, -1] }))).toBe(true);
    expect(await s.profile(a.id)).toMatchObject({ name: 'Ani', total: 3, wins: 1, losses: 1, draws: 1, bestCombo: 4, dealt: 3001, chars: [{ char: 'ragnar', total: 2, wins: 1 }, { char: 'fenrir', total: 1, wins: 0 }] });
    expect(await s.profile(b.id)).toMatchObject({ name: 'Budi', total: 3, wins: 1, losses: 1, draws: 1 });
    const h = await s.history(a.id);
    expect(h.items.map((x) => x.outcome)).toEqual(['draw', 'loss', 'win']);
    expect(h.items[2]).toMatchObject({ matchId: first.id, arena: 'lava-kingdom', seconds: 90, endedAt: '2026-12-24T10:01:30.000Z', me: { name: 'Ani', char: 'ragnar', rounds: 2, dealt: 1000 }, foe: { name: 'Budi', char: 'fenrir', rounds: 1, dealt: 1001 } });

    const c = guest('Citra');
    for (let i = 0; i < 12; i++) await s.save(match(c, a));
    const p1 = await s.history(c.id), p2 = await s.history(c.id, p1.items.at(-1)!.seq);
    expect([p1.items.length, p1.more, p2.items.length, p2.more]).toEqual([10, true, 2, false]);
    expect(new Set([...p1.items, ...p2.items].map((x) => x.matchId)).size).toBe(12);

    await s.rename(a.id, 'Ani Baru');
    expect(await s.visit(a)).toBe('Ani Baru');
    expect((await s.history(b.id)).items.at(-1)!.foe.name).toBe('Ani'); // riwayat menyimpan nama saat match
    expect(await s.profile(randomUUID())).toBeNull();

    await Promise.all(Array.from({ length: 6 }, (_, i) => s.save(i % 2 ? match(a, b) : match(b, a)))); // bersamaan
    expect((await s.profile(a.id))!.total).toBe(3 + 12 + 6);
  });

  it('match setengah jadi dibatalkan seluruhnya', async () => {
    const a = guest('Ani'), bad = match(a, guest('Budi'));
    bad.players[1].dealt = null as never;
    await expect(s.save(bad)).rejects.toThrow();
    expect(await s.profile(a.id)).toBeNull();
    bad.players[1].dealt = 5;
    expect(await s.save(bad)).toBe(true); // boleh diulang setelah gagal
  });
});

describe.concurrent('ketahanan', () => {
  it('mencoba lagi bila database sempat gagal, lalu tetap tercatat satu kali', async () => {
    const real = await embedded();
    let fails = 2;
    const s = await Store.open({ ...real, tx: (f) => (fails-- > 0 && fails < 2 ? Promise.reject(new Error('putus')) : real.tx(f)) } as Db).catch(() => null);
    expect(s).toBeNull(); // migrasi gagal = server menolak menyala
    const ok = await Store.open(real);
    cleanup.push(() => ok.close());
    ok.retryMs = [5, 5, 5];
    const tx = real.tx; let n = 0;
    real.tx = ((f: never) => (++n <= 2 ? Promise.reject(new Error('putus')) : tx(f))) as never;
    const a = guest('Ani');
    await ok.record(match(a, guest('Budi')));
    expect(n).toBe(3);
    expect((await ok.profile(a.id))!.total).toBe(1);
  });

  it('data bertahan setelah server dimatikan paksa; folder yang sedang dipakai ditolak', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wc-db-'));
    cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
    const a = guest('Ani'), b = guest('Budi');
    const child = fork(join(import.meta.dirname, 'db-child.ts'), [dir, JSON.stringify({ ...match(a, b) })], { execArgv: ['--import', 'tsx'], env: { ...process.env, LOG: 'off' } });
    await new Promise<void>((ok, fail) => { child.once('message', () => ok()); child.once('exit', (c) => fail(new Error(`anak berhenti: ${c}`))); });
    await expect(embedded(dir)).rejects.toThrow(/sedang dipakai/);
    child.removeAllListeners('exit');
    const gone = new Promise((r) => child.once('exit', r));
    child.kill('SIGKILL');
    await gone;
    const s = await Store.open(await embedded(dir));
    cleanup.push(() => s.close());
    expect(await s.profile(a.id)).toMatchObject({ name: 'Ani', total: 1, wins: 1 });
  });
});
