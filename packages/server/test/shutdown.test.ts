/** Match yang dihentikan server (dimatikan atau room error) tidak boleh tercatat sebagai kekalahan siapa pun. */
import { Client } from '@colyseus/sdk';
import { expect, it, vi } from 'vitest';
process.env.LOG = 'off';
const { createApp } = await import('../src/app.ts');
const { MatchRunner } = await import('@wild-clash/shared');

it('room error dan server dimatikan: match dibatalkan tanpa hasil', async () => {
  const store = { visit: async (g: { name: string }) => g.name, record: vi.fn(), close: vi.fn(async () => {}) };
  const app = createApp(store as never), port = 42000 + (process.pid % 2000), base = `http://localhost:${port}`;
  await app.listen(port);
  const seat = async () => { const g = await (await fetch(`${base}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); const c = new Client(base); c.auth.token = g.token; return c; };
  const fight = async () => {
    const got = { snaps: 0, results: 0, closed: 0 };
    const a = await (await seat()).create('private', {}), b = await (await seat()).joinById(a.roomId, {});
    for (const r of [a, b]) {
      r.reconnection.enabled = false;
      r.onMessage('*', (t) => { if (t === 'snap') got.snaps++; if (t === 'result') got.results++; if (t === 'start') r.send('loaded'); });
      r.onLeave(() => { got.closed++; });
      r.send('ready', true);
    }
    await vi.waitFor(() => { a.send('start'); expect(got.snaps).toBeGreaterThan(6); }, { timeout: 6000 });
    return got;
  };
  const one = await fight();
  const boom = vi.spyOn(MatchRunner.prototype, 'tick').mockImplementation(() => { throw new Error('rusak'); });
  await vi.waitFor(() => expect(one.closed).toBe(2), { timeout: 6000 });
  boom.mockRestore();
  const two = await fight();
  await app.gracefullyShutdown(false);
  await vi.waitFor(() => expect(two.closed).toBe(2), { timeout: 6000 });
  expect([one.results, two.results]).toEqual([0, 0]);
  expect(store.record).not.toHaveBeenCalled();
  expect(store.close).toHaveBeenCalledOnce();
});
