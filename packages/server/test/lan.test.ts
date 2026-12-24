import { Client } from '@colyseus/sdk';
import { afterEach, describe, expect, it } from 'vitest';
process.env.LOG = 'off';
const { createApp } = await import('../src/app.ts');
const { lanDefault, lanHosts } = await import('../src/lan.ts');

const v4 = (address: string, internal = false) => ({ address, internal, family: 'IPv4' as const });
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe('alamat jaringan lokal', () => {
  it('Wi-Fi didahulukan; loopback, IPv6, alamat publik, dan adaptor buatan dibuang', () => {
    expect(lanHosts({
      'Loopback Pseudo-Interface 1': [v4('127.0.0.1', true)],
      'vEthernet (WSL)': [v4('172.20.0.1')],
      'VirtualBox Host-Only Network': [v4('192.168.56.1')],
      Tailscale: [v4('100.90.1.2')],
      'Local Area Connection* 10': [v4('192.168.137.1')],
      'Wi-Fi': [{ address: 'fe80::1', internal: false, family: 'IPv6' }, v4('192.168.1.5')],
      Bluetooth: [v4('169.254.3.4')],
      Ethernet: [v4('8.8.4.4')],
    })).toEqual(['192.168.1.5', '192.168.137.1']);
    expect(lanHosts({})).toEqual([]);
  });
  it('server publik tidak membuka alamat dalamnya kecuali diminta', () => {
    delete process.env.LAN; process.env.NODE_ENV = 'production';
    expect(lanDefault()).toBe(false);
    process.env.LAN = '1'; expect(lanDefault()).toBe(true);
    process.env.LAN = '0'; process.env.NODE_ENV = 'development'; expect(lanDefault()).toBe(false);
    delete process.env.LAN; expect(lanDefault()).toBe(true);
  });
  it('tanpa mode lokal tidak ada daftar room; situs lain hanya bisa membaca jawaban bila diizinkan', async () => {
    const store = { visit: async (g: { name: string }) => g.name, record() {}, close: async () => {} };
    const app = createApp(store as never, undefined, false), port = 44100 + (process.pid % 2000), base = `http://localhost:${port}`;
    await app.listen(port);
    const post = (path: string, origin?: string) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin && { origin }) }, body: '{}' });
    expect((await fetch(`${base}/api/lan`)).status).toBe(404);
    const c = new Client(base); c.auth.token = (await (await post('/api/guest')).json()).token;
    await expect(c.create('lan', {})).rejects.toThrow();
    const seen = async (allow: string | undefined, origin: string) => {
      if (allow === undefined) delete process.env.ALLOWED_ORIGIN; else process.env.ALLOWED_ORIGIN = allow;
      return Promise.all([
        ...['/health', '/api/guest', '/matchmake/create/private'].map(async (p) => (await (p === '/health' ? fetch(base + p, { headers: { origin } }) : post(p, origin))).headers.get('access-control-allow-origin')),
        fetch(`${base}/matchmake/create/private`, { method: 'OPTIONS', headers: { origin } }).then((r) => r.headers.get('access-control-allow-origin')),
      ]);
    };
    const mine = 'https://game.contoh.id', other = 'https://situs-lain.example';
    expect(await seen('', other)).toEqual([null, null, null, null]);
    expect(await seen(mine, other)).toEqual([null, null, null, null]);
    expect(await seen(mine, mine)).toEqual([mine, mine, mine, mine]);
    expect(await seen(undefined, other)).toEqual([other, other, other, other]); // komputer pengembang: halaman di port 5180
    process.env.NODE_ENV = 'production';
    expect(await seen(undefined, other)).toEqual([null, null, null, null]);
    process.env.NODE_ENV = 'test';
    await app.gracefullyShutdown(false);
  });
});
