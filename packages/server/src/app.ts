import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ServerError, defineRoom, defineServer, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express, { type Request, type Response } from 'express';
import { RateLimit, checkName, newGuest, sign, verify } from './guest.ts';
import { log } from './log.ts';
import { FightRoom } from './room.ts';
import type { Store } from './store.ts';

/** WC_DIST: build lain, dipakai tes browser supaya build yang sedang dimainkan tidak terganggu. */
const DIST = process.env.WC_DIST ?? join(dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp(store: Store, limits = { guest: 30, rename: 10, join: 40, profile: 60 }) {
  FightRoom.record = (m) => void store.record(m);
  const guestLimit = new RateLimit(limits.guest, 60_000), nameLimit = new RateLimit(limits.rename, 60_000), joinLimit = new RateLimit(limits.join, 60_000), profileLimit = new RateLimit(limits.profile, 60_000);

  // Semua create/join/reconnect lewat sini, termasuk tebakan kode yang salah.
  const invoke = matchMaker.controller.invokeMethod.bind(matchMaker.controller);
  matchMaker.controller.invokeMethod = (async (...a: Parameters<typeof invoke>) => {
    const ip = String((a[3] as { ip?: unknown } | undefined)?.ip ?? 'unknown');
    if (!joinLimit.allow(ip)) throw new ServerError(429, 'Terlalu banyak percobaan. Tunggu satu menit.');
    return invoke(...a);
  }) as typeof invoke;

  const server = defineServer({
    greet: false,
    transport: new WebSocketTransport({ pingInterval: 3000, pingMaxRetries: 2, maxPayload: 2048 }),
    rooms: {
      private: defineRoom(FightRoom, { mode: 'private' }),
      quick: defineRoom(FightRoom, { mode: 'quick' }),
    },
    express: (app) => {
      app.disable('x-powered-by');
      // Hanya percayai X-Forwarded-For bila memang ada proxy di depan.
      app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || true : false);
      app.use('/api', (req, res, next) => {
        const allow = process.env.ALLOWED_ORIGIN ?? (process.env.NODE_ENV === 'production' ? '' : '*');
        if (allow) { res.setHeader('Access-Control-Allow-Origin', allow); res.setHeader('Access-Control-Allow-Headers', 'content-type'); }
        if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
        next();
      });
      app.use('/api', express.json({ limit: '2kb' }));
      const reply = (res: Response, c: { id: string; name: string }) => res.json({ id: c.id, name: c.name, token: sign(c) });
      const limited = (l: RateLimit, req: Request, res: Response) => l.allow(req.ip ?? '') ? false : (res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' }), true);
      const dbDown = (res: Response, what: string, e: unknown) => { log('db_error', { what, error: String(e) }); res.status(503).json({ error: 'Data pemain sedang tidak bisa dibuka. Coba lagi sebentar.' }); };
      app.post('/api/guest', async (req, res) => {
        if (limited(guestLimit, req, res)) return;
        const c = verify(req.body?.token) ?? newGuest();
        // Database mati tidak boleh menghalangi orang bermain.
        const name = await store.visit(c).catch((e) => { log('db_error', { what: 'visit', error: String(e) }); return c.name; });
        reply(res, { id: c.id, name });
      });
      app.post('/api/profile', async (req, res) => {
        if (limited(profileLimit, req, res)) return;
        const c = verify(req.body?.token);
        if (!c) { res.status(401).json({ error: 'Sesi guest tidak valid.' }); return; }
        try {
          let p = await store.profile(c.id);
          if (!p) { await store.visit(c); p = await store.profile(c.id); }
          res.json(p);
        } catch (e) { dbDown(res, 'profile', e); }
      });
      app.post('/api/history', async (req, res) => {
        if (limited(profileLimit, req, res)) return;
        const c = verify(req.body?.token), before = req.body?.before;
        if (!c) { res.status(401).json({ error: 'Sesi guest tidak valid.' }); return; }
        if (!Number.isInteger(before) || before < 1 || before > 2147483647) { res.status(400).json({ error: 'Halaman riwayat tidak valid.' }); return; }
        try { res.json(await store.history(c.id, before)); } catch (e) { dbDown(res, 'history', e); }
      });
      app.post('/api/guest/name', async (req, res) => {
        if (limited(nameLimit, req, res)) return;
        const c = verify(req.body?.token);
        if (!c) { res.status(401).json({ error: 'Sesi guest tidak valid.' }); return; }
        const n = checkName(req.body?.name);
        if ('error' in n) { res.status(400).json(n); return; }
        try { await store.rename(c.id, n.name); } catch (e) { dbDown(res, 'rename', e); return; }
        reply(res, { id: c.id, name: n.name });
      });
      app.get('/health', (_req, res) => { res.json({ ok: true, uptime: Math.round(process.uptime()) }); });
      if (existsSync(DIST)) {
        app.use(express.static(DIST, { maxAge: '1h' }));
      }
    },
  });
  server.onShutdown(() => store.close()); // sesudah semua room selesai
  return server;
}
