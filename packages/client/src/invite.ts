/** Undangan bertanding: tautan yang dibuka perangkat lain, dan gambar QR-nya. */
import { encode } from 'uqr';

/** Alamat yang sedang dipakai halaman ini sudah terbukti bisa dibuka, jadi didahulukan. */
export const bestFirst = (urls: string[], here: string) => [...urls].sort((a, b) => Number(new URL(b).hostname === here) - Number(new URL(a).hostname === here));
export const inviteUrl = (base: string, room?: string) => `${base}/?${room ? `room=${room}` : 'vs'}`;
/** Undangan HP lawan HP. */
export const phoneUrl = (origin: string, code: string) => `${origin}/?hp=${code}`;
/** Membaca tautan undangan; null bila halaman dibuka biasa. `phone`: room dijalankan HP, bukan server. */
export function invited(search: string): { room: string | null; phone?: true } | null {
  const q = new URLSearchParams(search), code = /^[A-Z0-9]{5}$/, hp = q.get('hp')?.toUpperCase(), room = q.get('room')?.toUpperCase() ?? '';
  if (hp !== undefined) return { room: code.test(hp) ? hp : null, phone: true };
  return code.test(room) ? { room } : q.has('vs') || q.has('room') ? { room: null } : null;
}
/** Jalur SVG, satu satuan per kotak. Tepi kosong empat kotak dibutuhkan kamera. */
export function qr(text: string): { size: number; d: string } {
  const { data, size } = encode(text, { ecc: 'M', border: 4 });
  let d = '';
  data.forEach((row, y) => { for (let x = 0; x < size; x++) if (row[x]) { const from = x; while (row[x + 1]) x++; d += `M${from} ${y}h${x - from + 1}v1h${from - x - 1}z`; } });
  return { size, d };
}
/** Clipboard hanya ada di halaman aman; lewat http di jaringan lokal dipakai cara lama. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* lanjut */ }
  const t = document.createElement('textarea');
  t.value = text; t.className = 'offscreen'; t.readOnly = true;
  document.body.append(t); t.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}
