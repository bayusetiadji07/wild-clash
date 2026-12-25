/** Identitas guest dikeluarkan dan ditandatangani server. Token tidak memuat data pribadi. */
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guestName } from '@wild-clash/shared';

export interface GuestClaims { id: string; name: string; exp: number }
const TTL = 60 * 60 * 24 * 30;

function loadSecret(): string {
  const env = process.env.GUEST_SECRET;
  if (env) { if (env.length < 32) throw new Error('GUEST_SECRET minimal 32 karakter'); return env; }
  if (process.env.NODE_ENV === 'production') throw new Error('GUEST_SECRET wajib diisi di produksi');
  const file = join(dirname(fileURLToPath(import.meta.url)), '../../../.data/dev-secret');
  if (!existsSync(file)) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, randomBytes(48).toString('base64url')); }
  return readFileSync(file, 'utf8').trim();
}
let secret: string | null = null;
const mac = (body: string) => createHmac('sha256', (secret ??= loadSecret())).update(body).digest();

export function sign(c: Omit<GuestClaims, 'exp'>, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ id: c.id, name: c.name, exp: Math.floor(now / 1000) + TTL })).toString('base64url');
  return `${body}.${mac(body).toString('base64url')}`;
}
export function verify(token: unknown, now = Date.now()): GuestClaims | null {
  if (typeof token !== 'string' || token.length > 600) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const a = Buffer.from(sig, 'base64url'), b = mac(body);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString()) as GuestClaims;
    return typeof c.id === 'string' && typeof c.name === 'string' && c.exp > now / 1000 ? c : null;
  } catch { return null; }
}

export const newGuest = () => ({ id: randomUUID(), name: guestName(randomInt) });

/** Pembatas laju sederhana per kunci (IP), jendela tetap. */
export class RateLimit {
  private hits = new Map<string, { n: number; reset: number }>();
  private max: number;
  private windowMs: number;
  constructor(max: number, windowMs: number) { this.max = max; this.windowMs = windowMs; }
  allow(key: string, now = Date.now()): boolean {
    const h = this.hits.get(key);
    if (!h || h.reset <= now) {
      if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
      this.hits.set(key, { n: 1, reset: now + this.windowMs });
      return true;
    }
    return ++h.n <= this.max;
  }
}
