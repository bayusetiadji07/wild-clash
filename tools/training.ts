/**
 * Uji versi Vercel seperti pemain di HP yang dipegang tegak (tampilannya diputar mendatar), hanya lewat layar: tidak butuh window.wc.
 * Bagian terakhir memainkan HP vs HP dengan dua pemain, jadi dengan alamat situs publik titik temunya ikut teruji.
 * Pakai: npm run build:training, lalu npx tsx tools/training.ts [alamat]. Tanpa alamat, build lokal yang diuji.
 */
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright-core';

const SHOTS = '.data/training-shots', OUT = '.data/training/.vercel/output', ROOT = `${OUT}/static`, TYPE: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff' };
mkdirSync(SHOTS, { recursive: true });
let url = process.argv[2];
if (!url) {
  const { default: meet } = await import(pathToFileURL(resolve(`${OUT}/functions/api/meet.func/index.mjs`)).href);
  const s = createServer((q, r) => { if (q.url!.startsWith('/api/meet')) { void meet(q, r); return; } const f = join(ROOT, new URL(q.url!, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); });
  await new Promise<void>((ok) => s.listen(5190, ok));
  url = 'http://localhost:5190';
}
const ok = (name: string, v: unknown, info: unknown = '') => { console.log(`${v ? 'LULUS' : 'GAGAL'}  ${name}${info !== '' ? `  (${info})` : ''}`); if (!v) process.exitCode = 1; };
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p: Page = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
p.setDefaultTimeout(45000);
const errors: string[] = [], calls: string[] = [];
let bytes = 0;
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
p.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && (u.origin !== new URL(url!).origin || u.pathname.startsWith('/api'))) calls.push(r.url()); });
// Ukuran yang benar-benar lewat jaringan. content-length tidak dikirim untuk berkas yang dikompresi saat itu juga.
await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });

const t0 = Date.now();
await p.goto(url);
const training = p.getByRole('button', { name: /^Training/ });
await training.waitFor();
ok('Sampai ke menu', true, `${((Date.now() - t0) / 1000).toFixed(1)} dtk, ${(bytes / 1048576).toFixed(1)} MB`);
await p.screenshot({ path: `${SHOTS}/menu.png` });
const off = await Promise.all(['Quick Match', 'Private Room', 'Profil'].map(async (n) => { const x = p.getByRole('button', { name: new RegExp(`^${n}`) }); return await x.isDisabled() && /Belum tersedia di versi ini/.test(await x.innerText()); }));
ok('Quick Match, Private Room, dan Profil nonaktif dan diberi keterangan', off.every(Boolean));
ok('Tidak ada tombol "Coba lagi" yang sia-sia', await p.getByRole('button', { name: 'Coba lagi' }).count() === 0);

// Petualangan ikut di versi tanpa server: pilih petarung, baca pembuka, jelajahi wilayah pertama, lalu kembali ke menu.
await p.getByRole('button', { name: /^Petualangan/ }).tap();
await p.getByRole('radio', { name: /^Nox/ }).tap();
await p.getByRole('button', { name: 'Mulai sebagai Nox' }).tap();
for (let i = 0; i < 5; i++) { await p.locator('.talk').waitFor(); await p.waitForTimeout(260); await p.getByRole('button', { name: 'Lanjut' }).tap(); }
await p.locator('.world').waitFor();
const loaded = bytes, far = () => p.locator('.far').textContent().then((t) => parseInt(t!)), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
await p.waitForFunction(() => document.querySelector('.far')?.textContent); await p.waitForTimeout(600);
const d0 = await far(), k = (await p.locator('.stick').boundingBox())!, mid = { x: k.x + k.width / 2, y: k.y + k.height / 2, id: 1 };
await touch('touchStart', [mid]); await touch('touchMove', [{ ...mid, x: mid.x + 60 }]); await p.waitForTimeout(1800); await touch('touchEnd', []); // atas game = kanan layar
await p.screenshot({ path: `${SHOTS}/jelajah.png` });
ok('Petualangan: dari menu langsung ke dunia jelajah, stik menggerakkan pemain', d0 > 10 && await far() !== d0, `tujuan ${d0} m → ${await far()} m, ${(loaded / 1048576).toFixed(1)} MB sejak dibuka`);
await p.getByRole('button', { name: 'Menu penjelajahan' }).tap(); await p.getByRole('button', { name: 'Ke peta' }).tap();
await p.locator('.route').waitFor();
for (let i = 0; i < 2; i++) await p.getByRole('button', { name: 'Kembali' }).tap();

await training.tap();
await p.getByRole('radio', { name: /^Krok/ }).first().tap();
await p.getByRole('radio', { name: 'Frozen Mountain' }).tap();
await p.getByRole('radio', { name: 'Diam' }).tap();
await p.waitForTimeout(1500);
await p.screenshot({ path: `${SHOTS}/pilih.png` });
await p.getByRole('button', { name: 'Mulai latihan' }).tap();
await p.locator('.battle .stick').waitFor();
await p.getByText('Tarung!').waitFor();
const hp = () => p.evaluate(() => Number(/scaleX\(([\d.]+)\)/.exec(document.querySelector<HTMLElement>('.p1 .hp i')!.style.transform)?.[1] ?? 1));
const s = (await p.locator('.stick').boundingBox())!, j = (await p.locator('.pad.l').boundingBox())!;
const stick = { x: s.x + s.width / 2, y: s.y + s.height / 2 + 45, id: 1 }, pad = { x: j.x + j.width / 2, y: j.y + j.height / 2, id: 2 };
const before = await hp();
await touch('touchStart', [{ ...stick, y: s.y + s.height / 2 }]); await touch('touchMove', [stick]);
await p.waitForTimeout(1500);
for (let i = 0; i < 6; i++) { await touch('touchStart', [stick, pad]); await p.waitForTimeout(70); await touch('touchEnd', [stick]); await p.waitForTimeout(260); }
await p.screenshot({ path: `${SHOTS}/tarung.png` });
await touch('touchEnd', []);
ok('Dua jari: stik maju dan tombol Light mengenai lawan', await hp() < before, `HP lawan ${Math.round(before * 1000)} → ${Math.round(await hp() * 1000)}`);
const wide = () => p.evaluate(() => { const c = document.getElementById('stage')!; return c.clientWidth > c.clientHeight; });
const upright = await wide();
await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/mendatar.png` });
ok('Game mendatar, baik HP dipegang tegak maupun mendatar', upright && await wide());
ok('Tombol berisi satu huruf', (await p.locator('.pad').allTextContents()).join('') === 'YXBAZRL');
ok('Tidak menghubungi server lain', calls.length === 0, calls.slice(0, 3).join(' '));

// HP vs HP: dua pemain bertemu lewat kode, lalu bertanding langsung tanpa server game.
await p.setViewportSize({ width: 390, height: 844 });
const p2 = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage();
p2.setDefaultTimeout(45000); p2.on('pageerror', (e) => errors.push(`HP kedua: ${e.message}`)); p2.on('console', (m) => m.type() === 'error' && errors.push(`HP kedua: ${m.text()}`));
await p.goto(url); const duo = [p, p2] as const, item = (x: Page) => x.getByRole('button', { name: /^HP vs HP/ });
await item(p).tap(); await p.getByRole('button', { name: 'Buat room' }).tap();
const link = (await p.locator('.invite svg').getAttribute('data-link'))!;
await p.screenshot({ path: `${SHOTS}/hp-vs-hp.png` });
await p2.goto(link); await p2.getByRole('button', { name: 'Siap' }).tap(); await p.getByRole('button', { name: 'Siap' }).tap(); await p.getByRole('button', { name: 'Mulai match' }).tap();
await Promise.all(duo.map((x) => x.locator('.battle .stick').waitFor())); await p.getByText('Tarung!').waitFor();
await touch('touchStart', [{ ...stick, y: s.y + s.height / 2 }]); await touch('touchMove', [stick]); await p.waitForTimeout(1500);
for (let i = 0; i < 5; i++) { await touch('touchStart', [stick, pad]); await p.waitForTimeout(70); await touch('touchEnd', [stick]); await p.waitForTimeout(260); }
await touch('touchEnd', []); await p.waitForTimeout(900);
const bars = await Promise.all(duo.map((x) => x.evaluate(() => [...document.querySelectorAll<HTMLElement>('.battle .hp i')].map((e) => Math.round(Number(/scaleX\(([\d.]+)\)/.exec(e.style.transform)?.[1] ?? 1) * 1000)).sort((a, b) => a - b).join(' / '))));
await p2.screenshot({ path: `${SHOTS}/hp-vs-hp-tarung.png` });
ok('HP vs HP: tautan undangan mempertemukan dua HP, pukulan kena, HP di kedua layar sama', bars[0] === bars[1] && bars[0] !== '1000 / 1000', `${new URL(link).search}, ${bars.join(' dan ')}`);
ok('Tidak ada error', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
process.exit();
