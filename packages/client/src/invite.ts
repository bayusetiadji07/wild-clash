/** Undangan VS Lokal: tautan yang dibuka perangkat lain, dan gambar QR-nya. */
import { encode } from 'uqr';

/** Alamat yang sedang dipakai halaman ini sudah terbukti bisa dibuka, jadi didahulukan. */
export const bestFirst = (urls: string[], here: string) => [...urls].sort((a, b) => Number(new URL(b).hostname === here) - Number(new URL(a).hostname === here));
export const inviteUrl = (base: string, room?: string) => `${base}/?${room ? `room=${room}` : 'vs'}`;
/** Membaca tautan undangan; null bila halaman dibuka biasa. */
export function invited(search: string): { room: string | null } | null {
  const q = new URLSearchParams(search), room = q.get('room')?.toUpperCase() ?? '';
  return /^[A-Z0-9]{5}$/.test(room) ? { room } : q.has('vs') || q.has('room') ? { room: null } : null;
}
/** Alamat komputer tuan rumah yang diketik pemain. Hanya alamat jaringan sendiri yang diterima; lainnya null. */
export function hostUrl(typed: string): string | null {
  const m = /^(?:https?:\/\/)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{2,5}))?(?:\/.*)?$/i.exec(typed.trim().replace(/,/g, '.'));
  if (!m) return null;
  const [a, b, c, d] = m.slice(1, 5).map(Number), port = Number(m[5] ?? 2567);
  const near = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  return near && [b, c, d].every((n) => n <= 255) && port <= 65535 ? inviteUrl(`http://${a}.${b}.${c}.${d}:${port}`) : null;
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
