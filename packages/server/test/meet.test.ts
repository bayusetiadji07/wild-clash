import { describe, expect, it } from 'vitest';
import { meet, memory, steady, type Places } from '../src/meet.ts';

const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n';
const open = async () => { const p = memory(), r = (await meet(p, { do: 'open', sdp: SDP })).body as { code: string; key: string; box: string; n: number }; return { p, r, ask: (q: object) => meet(p, q) }; };

describe('titik temu HP lawan HP', () => {
  it('undangan sampai ke HP kedua, jawabannya kembali ke pembuat room', async () => {
    const { r, ask } = await open();
    expect(r.code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
    const look = (await ask({ do: 'look', code: r.code })).body as { sdp: string; box: string; n: number; key?: string };
    expect(look).toEqual({ sdp: SDP, box: r.box, n: 1 }); // kunci pembuat room tidak ikut
    expect((await ask({ do: 'wait', box: r.box, n: 1 })).body).toEqual({ sdp: null });
    expect((await ask({ do: 'answer', box: look.box, n: 1, sdp: `${SDP}jawaban` })).status).toBe(200);
    expect((await ask({ do: 'wait', box: r.box, n: 1 })).body).toEqual({ sdp: `${SDP}jawaban` });
    expect((await ask({ do: 'answer', box: look.box, n: 1, sdp: SDP })).status).toBe(409); // satu undangan, satu jawaban
  });
  it('hanya pembuat room yang bisa mengganti undangan; null berarti penuh', async () => {
    const { r, ask } = await open();
    expect((await ask({ do: 'offer', code: r.code, key: 'x'.repeat(22), n: 2, sdp: SDP })).status).toBe(403);
    expect((await ask({ do: 'offer', code: r.code, key: r.key, n: 1, sdp: null })).status).toBe(200);
    expect((await ask({ do: 'look', code: r.code })).body).toMatchObject({ sdp: null });
    await ask({ do: 'offer', code: r.code, key: r.key, n: 2, sdp: `${SDP}baru` });
    expect((await ask({ do: 'look', code: r.code })).body).toEqual({ sdp: `${SDP}baru`, box: r.box, n: 2 });
  });
  it('isi yang salah ditolak', async () => {
    const { r, ask } = await open();
    for (const q of [null, 'open', {}, { do: 'hapus', code: r.code }, { do: 'open' }, { do: 'open', sdp: '<b>' }, { do: 'open', sdp: `v=0${'x'.repeat(13_000)}` }, { do: 'wait', box: '../x', n: 1 }, { do: 'answer', box: r.box, n: -1, sdp: SDP }, { do: 'offer', code: r.code, key: r.key, n: 1.5, sdp: SDP }]) expect((await ask(q as object)).status, JSON.stringify(q)?.slice(0, 60)).toBe(400);
    for (const code of ['ZZZZZ', 'ab', 7, undefined]) expect((await ask({ do: 'look', code })).status).toBe(404);
  });
  it('penyimpanan yang sesekali lupa tetap mempertemukan dua HP', async () => {
    const real = memory(); let k = 0; const flaky: Places = { get: async (key) => (k++ % 3 < 2 ? null : real.get(key)), set: async (key, v, s) => { if (k++ % 2) await real.set(key, v, s); } }, p = steady(flaky, 6, 1);
    for (let i = 0; i < 20; i++) {
      const o = (await meet(p, { do: 'open', sdp: SDP })).body as { code: string; key: string; box: string };
      expect((await meet(p, { do: 'look', code: o.code })).body).toEqual({ sdp: SDP, box: o.box, n: 1 });
      expect((await meet(p, { do: 'offer', code: o.code, key: o.key, n: 2, sdp: null })).status).toBe(200); expect((await meet(p, { do: 'look', code: o.code })).body).toMatchObject({ n: 2, sdp: null });
    }
    expect((await meet(p, { do: 'look', code: 'ZZZZZ' })).status).toBe(404);
    await expect(meet(steady({ get: async () => null, set: async () => {} }, 2, 1), { do: 'open', sdp: SDP })).rejects.toThrow('tidak tersimpan');
  });
  it('titipan kedaluwarsa', async () => {
    const p = memory();
    await p.set('a', 1, 0.01); expect(await p.get('a')).toBe(1);
    await new Promise((r) => setTimeout(r, 25)); expect(await p.get('a')).toBeNull();
  });
});
