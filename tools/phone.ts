/**
 * HP lawan HP tanpa komputer: dua browser terpisah saling menemukan lewat kode, lalu bertanding langsung.
 * Yang dijalankan di sini hanya hosting berkas dan titik temu, persis seperti di Vercel. Tidak ada server game.
 * Pakai: npm run build:phone, lalu npx tsx tools/phone.ts [match|room]. Tiap bagian membuka dua atau tiga browser: jalankan bergantian bila RAM pas-pasan.
 */
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright-core';

const PART = process.argv[2], PORT = PART === 'room' ? 5192 : 5191, ROOT = '.data/phone-dist/static', SHOTS = '.data/phone', URL0 = `http://localhost:${PORT}`;
const TYPE: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff' };
mkdirSync(SHOTS, { recursive: true });
const { default: meet } = await import(pathToFileURL(resolve('.data/phone-dist/functions/api/meet.func/index.mjs')).href);
let asked = 0;
await new Promise<void>((up) => createServer((q, r) => {
  const path = new URL(q.url!, URL0).pathname;
  if (path === '/api/meet') { asked++; void meet(q, r); return; }
  const f = join(ROOT, path.replace(/\/$/, '/index.html'));
  if (!existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
}).listen(PORT, up));

const errors: string[] = [], t0 = Date.now();
const ok = (name: string, v: unknown, info: unknown = '') => { console.log(`${v ? 'LULUS' : 'GAGAL'}  ${name}${info !== '' ? `  (${info})` : ''}`); if (!v) process.exitCode = 1; };
const open = async (who: string, url: string, width: number, height: number) => {
  const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`)); p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`)); p.on('crash', () => console.log(`${who}: halaman mati di detik ${Math.round((Date.now() - t0) / 1000)}`));
  await p.addInitScript('globalThis.__name = (f) => f'); // tsx menamai fungsi di dalam evaluate
  await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true })));
  await p.goto(url); await booted(p);
  return p;
};
const booted = (p: Page) => p.waitForFunction(() => !['boot', undefined].includes((window as any).wc?.state.screen), null, { timeout: 40000 });
const screen = (p: Page, s: string, ms = 15000) => p.waitForFunction((x) => (window as any).wc.state.screen === x, s, { timeout: ms });
const btn = (p: Page, n: string | RegExp) => p.getByRole('button', { name: n });
const shot = (p: Page, n: string) => p.screenshot({ path: `${SHOTS}/${n}.png` });
const look = (p: Page) => p.evaluate(() => { const w = (window as any).wc, s = w.stage.session.state; return { tick: s.tick, hp: s.f.map((f: any) => f.hp), char: s.f.map((f: any) => f.char).join(), arena: w.stage.arena.id, ping: w.state.ping, phase: s.phase }; });
const spill = (p: Page, sel: string) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { const r = e.getBoundingClientRect(), up = innerHeight > innerWidth, [from, to, max] = up ? [r.top, r.bottom, innerHeight] : [r.left, r.right, innerWidth]; return r.width > 0 && (from < -1 || to > max + 1 || e.scrollWidth > e.clientWidth + 2); }).map((e) => e.textContent!.slice(0, 40)), sel);
const fight = (...ps: Page[]) => Promise.all(ps.map(async (p) => { await screen(p, 'battle', 30000); await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight', null, { timeout: 20000 }); }));
/** Mendorong stik sampai dekat, lalu menekan X. */
const attack = async (p: Page, times: number) => {
  const c = await p.context().newCDPSession(p), s = (await p.locator('.stick').boundingBox())!, x = s.x + s.width / 2, y = s.y + s.height / 2;
  const up = await p.evaluate(() => matchMedia('(orientation: portrait)').matches), dir = await p.evaluate(() => { const q = (window as any).wc.stage.session; return Math.sign(q.state.f[1 - q.localSlot].x - q.state.f[q.localSlot].x); });
  const touch = (type: string, dx: number) => c.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: up ? x : x + dx, y: up ? y + dx : y }] });
  await touch('touchStart', 0); await touch('touchMove', dir * s.width * 0.45);
  await p.waitForFunction(() => { const q = (window as any).wc.stage.session.state.f; return Math.abs(q[0].x - q[1].x) < 1.1; }, null, { timeout: 8000 });
  await touch('touchEnd', 0);
  for (let i = 0; i < times; i++) { await p.locator('.pad.l').tap(); await p.waitForTimeout(200); }
};
/** Pemukul otomatis lewat jalur input yang sama dengan tombol, supaya satu match selesai cepat. */
const brawl = (p: Page) => p.evaluate(() => {
  const w = (window as any).wc, was = w.input.sample.bind(w.input); let n = 0; w.calm = () => { w.input.sample = was; };
  w.input.sample = () => { const q = w.stage.session, me = q?.state.f[q.localSlot], foe = q?.state.f[1 - q.localSlot]; if (!me) return was(); const d = foe.x - me.x; n++; return Math.abs(d) > 0.95 ? (d > 0 ? 2 : 1) : n % 12 < 2 ? 16 : 0; };
});

const [a, b] = await Promise.all([open('HP pertama', URL0, 844, 390), open('HP kedua', URL0, 390, 844)]);
/** Wi-Fi buruk: 8% paket hilang dan datang acak; pesan yang pasti sampai pun terlambat, kadang 250 ms. */
const rough = (p: Page, on: boolean) => p.evaluate((v) => {
  const c = RTCDataChannel.prototype as any; c.was ??= c.send;
  let free = 0;
  c.send = !v ? c.was : function (this: RTCDataChannel, d: string) { const now = performance.now(), go = () => { if (this.readyState === 'open') c.was.call(this, d); }; if (this.label === 'fast') { if (Math.random() > 0.08) setTimeout(go, 15 + Math.random() * 45); return; } free = Math.max(free, now + (Math.random() < 0.08 ? 250 : 30)); setTimeout(go, free - now); };
}, on);

if (PART !== 'room') {
ok('Menu Vercel: HP vs HP bisa dipilih', await btn(a, /^HP vs HP/).isEnabled(), (await btn(a, /^HP vs HP/).innerText()).replace(/\n/g, ': '));
await shot(a, 'menu');
await btn(a, /^HP vs HP/).tap(); await btn(b, /^HP vs HP/).tap(); await screen(b, 'phone');
for (const [n, w, h] of [['hp', 844, 390], ['hp-kecil', 667, 375]] as const) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(250); await shot(a, `layar-${n}`); const bad = await spill(a, '.lan p, .lan button, .lan input'); ok(`${w}×${h}: teks tidak terpotong`, !bad.length, bad.join('; ')); }
await a.setViewportSize({ width: 844, height: 390 }); await shot(b, 'layar-hp-tegak');
await a.getByLabel('Nama tampilan').fill('<b>'); await btn(a, 'Simpan').tap();
ok('Nama yang tidak pantas ditolak dengan alasan', await a.getByRole('alert').isVisible(), await a.getByRole('alert').innerText());
await a.getByLabel('Nama tampilan').fill('Tuan Rumah'); await btn(a, 'Simpan').tap();
await b.getByLabel('Kode room').fill('ZZZZZ'); await btn(b, 'Gabung').tap();
ok('Kode yang salah diberi tahu', /tidak ditemukan/.test(await b.locator('.toast span').innerText()), await b.locator('.toast span').innerText());

await btn(a, 'Buat room').tap(); await screen(a, 'lobby');
const link = (await a.locator('.invite svg').getAttribute('data-link'))!, code = link.slice(-5);
await a.waitForTimeout(400); await shot(a, 'lobby-menunggu');
ok('HP pertama membuat room sendiri: kode dan QR muncul', new RegExp(`^${URL0}/\\?hp=[A-Z0-9]{5}$`).test(link) && (await a.locator('.share').innerText()).includes(code), link);
const over = await a.evaluate(() => { const box = document.querySelector('.invite')!.getBoundingClientRect(); return [...document.querySelectorAll('.invite button, .invite p')].filter((e) => e.getBoundingClientRect().right > box.right + 1).length; });
ok('Kotak undangan memuat semua isinya', !over);
await b.getByLabel('Kode room').fill(code.toLowerCase()); await btn(b, 'Gabung').tap(); const t1 = Date.now(); await screen(b, 'lobby');
ok('HP kedua mengetik kode dan tersambung langsung', await a.waitForFunction(() => (window as any).wc.state.lobby.players.length === 2).then(() => true), `${((Date.now() - t1) / 1000).toFixed(1)} dtk`);
await a.getByRole('radio', { name: /^Krok/ }).tap(); await a.getByRole('radio', { name: 'Neon City' }).tap(); await b.getByRole('radio', { name: /^Aeris/ }).tap();
await b.getByText('Arena: Neon City, dipilih host').waitFor({ timeout: 6000 }); await shot(b, 'lobby-berdua');
await btn(b, 'Siap').tap(); await btn(a, 'Siap').tap(); await btn(a, 'Mulai match').tap();
await fight(a, b);
const before = asked;
await attack(b, 6); await b.waitForTimeout(500);
const [s1, s2] = await Promise.all([look(a), look(b)]);
ok('Pukulan dari HP kedua kena; HP keduanya sama di dua layar', s1.hp[0] < 1000 && s1.hp.join() === s2.hp.join(), `${s1.hp.join(' / ')}, ${s1.char}, ${s1.arena}, ping ${s2.ping} ms`);
ok('Pertandingan tidak lewat internet: titik temu tidak dihubungi lagi', asked === before, `${asked} permintaan sejak awal`);
await Promise.all([shot(a, 'tarung-1'), shot(b, 'tarung-2')]);

// Halaman HP kedua dimuat ulang di tengah pertandingan.
await b.reload(); await booted(b); await fight(a, b);
const [r1, r2] = await Promise.all([look(a), look(b)]);
ok('HP kedua memuat ulang halaman: kembali ke pertandingan yang sama', r2.char === s1.char && Math.abs(r1.tick - r2.tick) < 30, `tick ${r1.tick} dan ${r2.tick}`);

// Sampai selesai: ronde demi ronde.
await brawl(b);
await Promise.all([a, b].map((p) => p.locator('.result').waitFor({ timeout: 70000 })));
const title = (p: Page) => p.locator('.result h1').textContent();
await b.evaluate(() => (window as any).wc.calm());
ok('Match selesai sampai KO, hasilnya saling melengkapi', (await title(b)) === 'Menang' && (await title(a)) === 'Kalah');
await shot(a, 'hasil');
await btn(a, /main lagi|rematch|tanding ulang/i).tap(); await btn(b, /main lagi|rematch|tanding ulang/i).tap();
await fight(a, b);
ok('Tanding ulang langsung berjalan', (await look(b)).hp.every((v: number) => v > 0));

// Tombol tidak boleh tertelan: sepuluh ketukan X harus menjadi sepuluh serangan di HP yang menghitung.
await Promise.all([rough(a, true), rough(b, true)]);
const flow = await b.evaluate(() => new Promise<{ worst: number; ticks: number; ping: number }>((done) => {
  const w = (window as any).wc, was = w.net.onSnap; let last = performance.now(), worst = 0, first = 0, tick = 0;
  w.net.onSnap = (s: any) => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; tick = s.s[0]; first ||= tick; was(s); };
  setTimeout(() => { w.net.onSnap = was; done({ worst, ticks: tick - first, ping: w.state.ping }); }, 4000);
}));
ok('Wi-Fi buruk: pertandingan tetap mengalir', flow.worst < 400 && flow.ticks > 180 && flow.ping > 40, `jeda terlama ${Math.round(flow.worst)} ms, ${flow.ticks} tick dalam 4 dtk, ping ${flow.ping} ms`);
await a.evaluate(() => { const w = (window as any).wc, was = w.net.onSnap; w.seen = 0; let old: string | null = null; w.net.onSnap = (s: any) => { was(s); const f = w.stage.session.state.f[1], now = f.move; if (now !== old && /^light/.test(now ?? '')) w.seen++; old = now; }; });
for (let i = 0; i < 10; i++) { await b.locator('.pad.l').tap(); await b.waitForTimeout(520); }
await b.waitForTimeout(500);
const [seen, n1, n2] = await Promise.all([a.evaluate(() => (window as any).wc.seen as number), look(a), look(b)]);
ok('Wi-Fi buruk: tidak ada ketukan yang tertelan, HP tetap sama', seen === 10 && n1.hp.join() === n2.hp.join(), `${seen} dari 10, ${n1.hp.join('/')} dan ${n2.hp.join('/')}`);
}

if (PART !== 'match') {
if (!PART) await Promise.all([a, b].map(async (p) => { await p.goto('about:blank'); await p.goto(URL0); await booted(p); }));
await btn(a, /^HP vs HP/).tap(); await btn(a, 'Buat room').tap(); await screen(a, 'lobby');
const link = (await a.locator('.invite svg').getAttribute('data-link'))!;
await b.goto(link); await booted(b); await screen(b, 'lobby');
ok('Scan QR langsung masuk room', (await b.evaluate(() => (window as any).wc.state.lobby.players.length)) === 2 && new URL(b.url()).search === '');
await btn(b, 'Siap').tap(); await btn(a, 'Siap').tap(); await btn(a, 'Mulai match').tap(); await fight(a, b);
// HP pertama pindah aplikasi sebentar: pertandingan dijeda, lalu lanjut.
const hide = (p: Page, v: boolean) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
await hide(a, true); await b.waitForFunction(() => (window as any).wc.state.lobby.paused); const p0 = (await look(b)).tick; await b.waitForTimeout(900); const p1 = (await look(b)).tick; await shot(b, 'dijeda');
await hide(a, false); await b.waitForFunction((t) => (window as any).wc.stage.session.state.tick > t + 20, p1, { timeout: 8000 });
ok('Pembuat room pindah aplikasi: pertandingan menunggu, lalu lanjut', p1 - p0 < 12, `tick ${p0} → ${p1}`);

// Orang ketiga, lalu pembuat room keluar.
const g = await open('Tamu', link, 844, 390); await g.locator('.toast').waitFor({ timeout: 9000 });
ok('Orang ketiga lewat tautan ditolak dengan alasan', /penuh/.test(await g.locator('.toast span').innerText()), await g.locator('.toast span').innerText());
await g.context().browser()!.close();
await a.evaluate(() => (window as any).wc.actions.leaveRoom('phone')); await screen(b, 'menu');
ok('Pembuat room keluar: lawannya diberi tahu', /Kamu menang/.test(await b.locator('.toast span').innerText()), await b.locator('.toast span').innerText());

// HP kedua keluar dengan tombol Kembali saat Wi-Fi sedang buruk, lalu masuk lagi.
await btn(a, 'Buat room').tap(); await screen(a, 'lobby');
const next = (await a.locator('.invite svg').getAttribute('data-link'))!, seats = (n: number) => a.waitForFunction((k) => (window as any).wc.state.lobby.players.length === k, n, { timeout: 6000 }).then(() => true, () => false);
await btn(b, 'Tutup').tap(); await btn(b, /^HP vs HP/).tap(); await b.getByLabel('Kode room').fill(next.slice(-5)); await btn(b, 'Gabung').tap(); await screen(b, 'lobby'); await seats(2);
await rough(b, true); await btn(b, 'Kembali').tap();
ok('HP kedua keluar: kursinya langsung kosong', await seats(1)); await rough(b, false);
await btn(b, 'Gabung').waitFor(); await b.getByLabel('Kode room').fill(next.slice(-5)); await a.waitForTimeout(1500); await btn(b, 'Gabung').tap(); await screen(b, 'lobby');
ok('Masuk lagi dengan kode yang sama', await seats(2));
}
const real = errors.filter((e) => !/status of 404/.test(e));
ok('Tidak ada error', !real.length, real.slice(0, 4).join(' | '));
console.log(`${process.exitCode ? 'Ada yang gagal' : 'Semua lulus'}, ${Math.round((Date.now() - t0) / 1000)} dtk`);
await Promise.all([a, b].map((p) => p.context().browser()!.close())); process.exit();
