import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkName, type LanInfo } from '@wild-clash/shared';
import { ServerError, defineRoom, defineServer, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express, { type Request, type Response } from 'express';
import { RateLimit, newGuest, sign, verify } from './guest.ts';
import { lanDefault, lanUrls } from './lan.ts';
import { log } from './log.ts';
import { meet, memory } from './meet.ts';
import { FightRoom } from './room.ts';
import type { Store } from './store.ts';

/** WC_DIST: build lain, dipakai tes browser supaya build yang sedang dimainkan tidak terganggu. */
const DIST = process.env.WC_DIST ?? join(dirname(fileURLToPath(import.meta.url)), '../../client/dist');

/** Colyseus mengizinkan semua situs membaca jawabannya, untuk semua alamat. Di sini hanya ALLOWED_ORIGIN; saat mengembangkan game, semuanya. */
function limitOrigins() {
  const c = matchMaker.controller;
  delete (c.DEFAULT_CORS_HEADERS as Record<string, string>)['Access-Control-Allow-Origin'];
  c.getCorsHeaders = (headers) => {
    const from = headers.get('origin'), allow = process.env.ALLOWED_ORIGIN ?? (process.env.NODE_ENV === 'production' ? '' : '*');
    return from && (allow === '*' || allow === from) ? { 'Access-Control-Allow-Origin': from, Vary: 'Origin' } : {} as Record<string, string>;
  };
}

/** Permintaan per menit untuk satu alamat. */
type Limits = Partial<typeof LIMITS>;
const LIMITS = { guest: 30, rename: 10, join: 40, profile: 60, lan: 90, meet: 240 };

export function createApp(store: Store, limits: Limits = {}, lan = lanDefault()) {
  limitOrigins();
  FightRoom.record = (m) => void store.record(m);
  const [guestLimit, nameLimit, joinLimit, profileLimit, lanLimit, meetLimit] = (['guest', 'rename', 'join', 'profile', 'lan', 'meet'] as const).map((k) => new RateLimit(limits[k] ?? LIMITS[k], 60_000));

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
      ...(lan && { lan: defineRoom(FightRoom, { mode: 'lan' }) }),
    },
    express: (app) => {
      app.disable('x-powered-by');
      // Hanya percayai X-Forwarded-For bila memang ada proxy di depan.
      app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || true : false);
      app.use('/api/meet', express.json({ limit: '16kb' }));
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
      if (lan) app.get('/api/lan', async (req, res) => {
        if (limited(lanLimit, req, res)) return;
        const rooms = (await matchMaker.query({ name: 'lan' })).filter((r) => r.metadata?.open && !r.locked);
        res.setHeader('Cache-Control', 'no-store');
        res.json({ urls: lanUrls(req.socket.localPort ?? 0), rooms: rooms.map(({ metadata: { code, host, char, arena } }) => ({ code, host, char, arena })) } satisfies LanInfo);
      });
      const places = memory();
      app.post('/api/meet', async (req, res) => { if (limited(meetLimit, req, res)) return; const r = await meet(places, req.body); res.status(r.status).json(r.body); });
      app.get('/health', (_req, res) => { res.json({ ok: true, uptime: Math.round(process.uptime()) }); });
      if (existsSync(DIST)) {
        // Nama berkas yang memuat hash aman disimpan selamanya. Sisanya selalu diperiksa ulang, supaya HP tidak menjalankan versi lama.
        app.use(express.static(DIST, { setHeaders: (res, file) => res.setHeader('Cache-Control', /-[\w-]{8}\.(js|css|woff2?)$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache') }));
      }
    },
  });
  server.onShutdown(() => store.close()); // sesudah semua room selesai
  return server;
}
