/** Nama pemain: dipakai server, dan HP pembuat room saat menerima nama lawannya. */
import { NAME_MAX, NAME_MIN } from './protocol.ts';

const A = ['Cakar', 'Taring', 'Rimba', 'Badai', 'Bara', 'Kilat', 'Karang', 'Senja', 'Guntur', 'Embun'];
const B = ['Sigap', 'Liar', 'Tangguh', 'Senyap', 'Perkasa', 'Gesit', 'Berani', 'Tajam'];
/** Nama awal acak. `pick(n)` mengembalikan bilangan 0..n-1. */
export const guestName = (pick: (n: number) => number) => `${A[pick(A.length)]}${B[pick(B.length)]}${10 + pick(89)}`;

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
