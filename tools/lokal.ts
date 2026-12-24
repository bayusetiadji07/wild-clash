/**
 * Tuan rumah VS Lokal: komputer ini menjalankan server, perangkat lain di jaringan yang sama ikut bermain lewat browser.
 * Pakai: klik dua kali MAIN-LOKAL.cmd, atau npm run lokal. PORT=... untuk port lain, BUKA=0 supaya browser tidak dibuka.
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { LanInfo } from '@wild-clash/shared';
import { lanUrls } from '../packages/server/src/lan.ts';

const PORT = Number(process.env.PORT ?? 2567), HERE = `http://localhost:${PORT}`;
const say = (t = '') => console.log(t ? `  ${t}` : '');

/** Waktu perubahan terakhir sebuah berkas atau seisi folder; 0 bila tidak ada. */
function newest(path: string): number {
  let s; try { s = statSync(path); } catch { return 0; }
  return s.isDirectory() ? Math.max(0, ...readdirSync(path).map((f) => newest(join(path, f)))) : s.mtimeMs;
}
async function running(): Promise<'game' | 'lain' | null> {
  try {
    const r = await fetch(`${HERE}/api/lan`, { signal: AbortSignal.timeout(3000) });
    return r.ok && Array.isArray((await r.json().catch(() => null) as LanInfo | null)?.urls) ? 'game' : 'lain';
  } catch (e) { return (e as Error).name === 'TimeoutError' ? 'lain' : null; }
}
function open() {
  if (process.env.BUKA === '0') return;
  const cmd = { win32: 'explorer.exe', darwin: 'open' }[process.platform as string] ?? 'xdg-open';
  execFile(cmd, [`${HERE}/?vs`], () => {}); // gagal pun tidak apa-apa: alamatnya sudah tertulis
}
function invite() {
  const urls = lanUrls(PORT);
  say(); say('WILD CLASH siap untuk VS Lokal.'); say();
  say(`Di komputer ini      ${HERE}`);
  if (urls.length) { say(`Di HP dan komputer   ${urls[0]}`); urls.slice(1).forEach((u) => say(`atau                 ${u}`)); }
  else say('Komputer ini belum tersambung ke Wi-Fi atau hotspot. Sambungkan dulu supaya perangkat lain bisa ikut.');
  say(); say('Semua perangkat harus memakai Wi-Fi atau hotspot yang sama.');
  say('Kalau Windows bertanya soal firewall, pilih Izinkan (Allow).');
}

const there = await running();
if (there === 'lain') { say(`Port ${PORT} sedang dipakai program lain. Tutup program itu dulu, lalu coba lagi.`); process.exit(1); }
if (there === 'game') { invite(); say('Servernya sudah menyala sebelumnya, jadi jendela ini boleh ditutup.'); open(); } else {
  const web = 'packages/client', built = newest(`${web}/dist/index.html`);
  if (built < Math.max(...[`${web}/src`, `${web}/public`, `${web}/index.html`, `${web}/package.json`, 'packages/shared/src'].map(newest))) {
    say('Menyiapkan game, tunggu sebentar. Hanya saat pertama kali atau sesudah kodenya berubah.');
    // Proses terpisah: Vite mengubah NODE_ENV menjadi production, dan server di sini harus tetap mode komputer sendiri.
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', web, '--logLevel', 'error'], { stdio: 'inherit' });
  }
  process.env.PORT = String(PORT); process.env.LAN = '1'; process.env.LOG ??= 'off'; process.env.ALLOWED_ORIGIN ??= '';
  await import('../packages/server/src/index.ts');
  invite(); say('Biarkan jendela ini terbuka selama bermain. Tutup untuk mematikan server.');
  open();
}
