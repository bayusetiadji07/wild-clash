/** Titik temu di Vercel: satu fungsi kecil, titipannya di Runtime Cache. Dibundel oleh tools/build-variant.ts. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getCache } from '@vercel/functions';
import { RateLimit } from './guest.ts';
import { meet, steady } from './meet.ts';

const limit = new RateLimit(240, 60_000), MAX = 16_000;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reply = (status: number, body: object) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (req.method !== 'POST') return reply(405, { error: 'Hanya POST.' });
  if (!limit.allow(String(req.headers['x-real-ip'] ?? ''))) return reply(429, { error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
  let text = '';
  for await (const part of req.setEncoding('utf8')) { text += part; if (text.length > MAX) return reply(413, { error: 'Permintaan terlalu besar.' }); }
  let q: unknown;
  try { q = JSON.parse(text); } catch { return reply(400, { error: 'Permintaan tidak valid.' }); }
  const cache = getCache({ namespace: 'wild-clash' });
  try {
    const r = await meet(steady({ get: (k) => cache.get(k), set: (k, v, seconds) => cache.set(k, v, { ttl: seconds, name: 'titik temu' }) }), q);
    reply(r.status, r.body);
  } catch (e) { console.error(e); reply(503, { error: 'Titik temu sedang sibuk. Coba lagi sebentar.' }); }
}
