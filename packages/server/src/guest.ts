/** Identitas guest dikeluarkan dan ditandatangani server. Token tidak memuat data pribadi. */
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME_MAX, NAME_MIN } from '@wild-clash/shared';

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

const A = ['Cakar', 'Taring', 'Rimba', 'Badai', 'Bara', 'Kilat', 'Karang', 'Senja', 'Guntur', 'Embun'];
const B = ['Sigap', 'Liar', 'Tangguh', 'Senyap', 'Perkasa', 'Gesit', 'Berani', 'Tajam'];
export const newGuest = () => ({ id: randomUUID(), name: `${A[randomInt(A.length)]}${B[randomInt(B.length)]}${randomInt(10, 99)}` });

const BANNED = ['anjing', 'bangsat', 'kontol', 'memek', 'ngentot', 'jancok', 'babi', 'asu', 'fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'rape', 'hitler'];
const RESERVED = /^(ai|admin|administrator|moderator|server|system|sistem|wildclash)\b/i;
const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
/** Mengembalikan nama bersih, atau alasan penolakan. */
export function checkName(raw: unknown): { name: string } | { error: string } {
  if (typeof raw !== 'string') return { error: 'Nama tidak valid.' };
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { error: `Nama harus ${NAME_MIN} sampai ${NAME_MAX} karakter.` };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(name)) return { error: 'Pakai huruf, angka, spasi, _ atau - saja.' };
  if (RESERVED.test(name)) return { error: 'Nama itu dicadangkan.' };
  const words = name.toLowerCase().replace(/[013457]/g, (d) => LEET[d]).split(/[ _-]+/);
  const joined = words.join('');
  // Kata pendek hanya dicek utuh supaya nama biasa seperti "Kasuari" tetap boleh.
  if (BANNED.some((b) => (b.length <= 4 ? words.includes(b) || joined === b : joined.includes(b)))) return { error: 'Pilih nama lain yang lebih sopan.' };
  return { name };
}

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
