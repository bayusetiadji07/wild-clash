/**
 * Titik temu HP lawan HP. Hanya mempertemukan: HP pembuat room menitipkan undangan (SDP), HP kedua menitipkan
 * jawabannya, lalu keduanya tersambung langsung. Tidak ada satu pun data pertandingan yang lewat sini.
 * Dipakai server komputer, dan di Vercel lewat meet.vercel.ts.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { CODE_ALPHABET, newCode } from '@wild-clash/shared';

/** Titipan sementara; boleh hilang kapan saja. */
/** `must`: isinya diharapkan ada, jadi "tidak ada" patut diragukan. */
export interface Places { get(key: string, must?: boolean): Promise<unknown>; set(key: string, value: unknown, seconds: number): Promise<void> }
/** `box` kotak jawaban, diberikan kepada HP kedua. `key` hanya dimiliki pembuat room. `n` naik setiap kali harus bertemu ulang. */
interface Meeting { key: string; box: string; n: number; offer: string | null }

const TTL = 60 * 60, MAX_SDP = 12_000;
const CODE = new RegExp(`^[${CODE_ALPHABET}]{5}$`);
const isSdp = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_SDP && v.startsWith('v=0');
const isRound = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 10_000;
const isSecret = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{22}$/.test(v);
const secret = () => randomBytes(16).toString('base64url');
const bad = { status: 400, body: { error: 'Permintaan tidak valid.' } }, gone = { status: 404, body: { error: 'Room tidak ditemukan atau sudah kedaluwarsa.' } };

export async function meet(places: Places, q: unknown): Promise<{ status: number; body: object }> {
  if (typeof q !== 'object' || q === null) return bad;
  const { do: what, code, key, box, n, sdp } = q as Record<string, unknown>;
  const ok = (body: object = {}) => ({ status: 200, body });
  if (what === 'open') {
    if (!isSdp(sdp)) return bad;
    for (let i = 0; i < 8; i++) {
      const fresh = newCode(randomInt);
      if (await places.get(`room:${fresh}`)) continue;
      const m: Meeting = { key: secret(), box: secret(), n: 1, offer: sdp };
      await places.set(`room:${fresh}`, m, TTL);
      return ok({ code: fresh, key: m.key, box: m.box, n: 1 });
    }
    return { status: 503, body: { error: 'Belum ada kode kosong. Coba lagi.' } };
  }
  if (what === 'wait') return isSecret(box) && isRound(n) ? ok({ sdp: (await places.get(`answer:${box}:${n}`)) ?? null }) : bad;
  if (what === 'answer') {
    if (!isSecret(box) || !isRound(n) || !isSdp(sdp)) return bad;
    if (await places.get(`answer:${box}:${n}`)) return { status: 409, body: { error: 'Ada HP lain yang sedang masuk ke room itu. Coba lagi sebentar.' } };
    await places.set(`answer:${box}:${n}`, sdp, 120);
    return ok();
  }
  if (what !== 'look' && what !== 'offer') return bad;
  if (typeof code !== 'string' || !CODE.test(code)) return gone;
  const m = (await places.get(`room:${code}`, true)) as Meeting | null | undefined;
  if (!m) return gone;
  if (what === 'look') return ok({ n: m.n, box: m.box, sdp: m.offer });
  // Hanya pembuat room: undangan baru, atau null bila room penuh.
  if (key !== m.key) return { status: 403, body: { error: 'Bukan pembuat room ini.' } };
  if (!isRound(n) || !(sdp === null || isSdp(sdp))) return bad;
  await places.set(`room:${code}`, { ...m, n, offer: sdp } satisfies Meeting, TTL);
  return ok();
}

/**
 * Penyimpanan bersama di Vercel sesekali terlambat, lalu menjawab "tidak ada" untuk titipan yang ada, atau diam-diam gagal menyimpan.
 * Di sini yang seharusnya ada dicari beberapa kali, dan setiap titipan dibaca ulang sebelum dianggap tersimpan.
 */
export function steady(p: Places, tries = 5, gap = 80): Places {
  const nap = () => new Promise((r) => setTimeout(r, gap));
  const get: Places['get'] = async (k, must) => {
    for (let i = 1; ; i++) { const v = await p.get(k); if ((v !== null && v !== undefined) || !must || i >= tries) return v; await nap(); }
  };
  return {
    get,
    async set(k, value, seconds) {
      const want = JSON.stringify(value);
      for (let i = 0; i < tries; i++) { await p.set(k, value, seconds); if (JSON.stringify(await get(k, true)) === want) return; await nap(); }
      throw new Error(`Titipan ${k.split(':')[0]} tidak tersimpan.`);
    },
  };
}

/** Untuk server komputer dan tes. */
export function memory(): Places {
  const all = new Map<string, { value: unknown; until: number }>();
  return {
    async get(k) { const v = all.get(k); return v && v.until > Date.now() ? v.value : null; },
    async set(k, value, seconds) {
      if (all.size > 2000) for (const [q, v] of all) if (v.until <= Date.now()) all.delete(q);
      all.set(k, { value, until: Date.now() + seconds * 1000 });
    },
  };
}
