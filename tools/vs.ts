/**
 * VS Lokal lewat alamat Wi-Fi sungguhan: komputer tuan rumah lawan HP, lalu HP lawan HP.
 * Pakai: npm run build:e2e, lalu npx tsx tools/vs.ts. Komputer harus tersambung ke Wi-Fi atau hotspot.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';

const PORT = 2797, SHOTS = process.env.SHOTS ?? '.data/vs';
mkdirSync(SHOTS, { recursive: true });
process.env.LOG = 'off'; process.env.LAN = '1';
process.env.WC_DIST ??= resolve('.data/e2e-dist');
const { createApp } = await import('../packages/server/src/app.ts');
const { embedded } = await import('../packages/server/src/db.ts');
const { Store } = await import('../packages/server/src/store.ts');
await createApp(await Store.open(await embedded())).listen(PORT);

const errors: string[] = [], t0 = Date.now();
const ok = (name: string, v: unknown, info = '') => { console.log(`${v ? 'LULUS' : 'GAGAL'}  ${name}${info ? `  (${info})` : ''}`); if (!v) process.exitCode = 1; };
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const PC: BrowserContextOptions = { viewport: { width: 1280, height: 720 } };
const phone = (width: number, height: number): BrowserContextOptions => ({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const open = async (who: string, url: string, o: BrowserContextOptions) => {
  const p = await (await b.newContext(o)).newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true })));
  await p.goto(url);
  await p.waitForFunction(() => !['boot', undefined].includes((window as any).wc?.state.screen), null, { timeout: 40000 });
  return p;
};
const screen = (p: Page, s: string, ms = 15000) => p.waitForFunction((x) => (window as any).wc.state.screen === x, s, { timeout: ms });
const btn = (p: Page, n: string | RegExp) => p.getByRole('button', { name: n });
const link = (p: Page) => p.locator('.invite svg').getAttribute('data-link');
const seats = (p: Page) => p.evaluate(() => (window as any).wc.state.lobby?.players.map((x: any) => x.name).join(' / '));
const shot = (p: Page, n: string) => p.screenshot({ path: `${SHOTS}/${n}.png` });
const look = (p: Page) => p.evaluate(() => { const w = (window as any).wc, s = w.stage.session.state; return { tick: s.tick, hp: s.f.map((f: any) => f.hp), char: s.f.map((f: any) => f.char).join(), arena: w.stage.arena.id, ping: w.state.ping }; });
/** Teks yang keluar dari layar atau dari kotaknya. */
const spill = (p: Page, sel: string) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { const r = e.getBoundingClientRect(), up = innerHeight > innerWidth, [from, to, max] = up ? [r.top, r.bottom, innerHeight] : [r.left, r.right, innerWidth]; return r.width > 0 && (from < -1 || to > max + 1 || e.scrollWidth > e.clientWidth + 2); }).map((e) => e.textContent!.slice(0, 40)), sel);
const fight = async (x: Page, y: Page) => {
  await Promise.all([x, y].map((p) => screen(p, 'battle', 30000)));
  await Promise.all([x, y].map((p) => p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight', null, { timeout: 20000 })));
};
/** Mendorong stik ke kanan sampai dekat, lalu menekan X berulang kali. */
const attack = async (p: Page) => {
  const c = await p.context().newCDPSession(p), s = (await p.locator('.stick').boundingBox())!, x = s.x + s.width / 2, y = s.y + s.height / 2;
  const up = await p.evaluate(() => matchMedia('(orientation: portrait)').matches), dir = await p.evaluate(() => { const w = (window as any).wc, q = w.stage.session; return Math.sign(q.state.f[1 - q.localSlot].x - q.state.f[q.localSlot].x); });
  const touch = (type: string, dx: number) => c.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: up ? x : x + dx, y: up ? y + dx : y }] });
  await touch('touchStart', 0); await touch('touchMove', dir * s.width * 0.45);
  await p.waitForFunction(() => { const q = (window as any).wc.stage.session.state.f; return Math.abs(q[0].x - q[1].x) < 1.1; }, null, { timeout: 8000 });
  await touch('touchEnd', 0);
  for (let i = 0; i < 6; i++) { await p.locator('.pad.l').tap(); await p.waitForTimeout(220); }
};

/* ---- Komputer lawan HP ---- */
const a = await open('Komputer', `http://localhost:${PORT}/?vs`, PC);
await screen(a, 'lan'); await a.locator('.invite svg').waitFor();
const vs = (await link(a))!, host = new URL(vs).hostname;
ok('Komputer: ?vs langsung membuka VS Lokal, QR memakai alamat Wi-Fi', /^(10|172|192)\./.test(host) && vs.endsWith('/?vs'), vs);
await shot(a, 'komputer-daftar');
const h = await open('HP', vs, phone(844, 390));
await screen(h, 'lan');
ok('HP: tautan QR membuka VS Lokal lewat Wi-Fi, tanpa HTTPS', await h.evaluate(() => !isSecureContext && location.search === ''), h.url());
await h.locator('.panel [role=status]').waitFor(); await shot(h, 'hp-daftar-kosong');
for (const [n, w, t] of [['hp', 844, 390], ['hp-kecil', 667, 375], ['hp-tegak', 390, 844]] as const) {
  await h.setViewportSize({ width: w, height: t }); await h.waitForTimeout(250); await shot(h, `${n}-vs`);
  const bad = await spill(h, '.lan p, .lan b, .lan button, .addr');
  await btn(h, 'Kembali').tap(); await screen(h, 'menu'); await h.waitForTimeout(250); await shot(h, `${n}-menu`);
  const nav = await h.evaluate(() => { const m = document.querySelector('.menu')!; return { over: m.scrollHeight - m.clientHeight, small: [...m.querySelectorAll('.item')].filter((e) => Math.min(e.clientWidth, e.clientHeight) < 40).length }; });
  ok(`${w}×${t}: layar VS dan menu muat`, !bad.length && nav.over <= 0 && !nav.small, `${bad.join('; ')} sisa ${nav.over} px, tombol kecil ${nav.small}`);
  await btn(h, /VS Lokal/).tap(); await screen(h, 'lan');
}
await h.setViewportSize({ width: 844, height: 390 });
await btn(a, 'Buat room').click(); await screen(a, 'lobby');
const join = (await link(a))!;
ok('Lobby tuan rumah menampilkan QR ke room itu', /\/\?room=[A-Z0-9]{5}$/.test(join), join);
await shot(a, 'komputer-lobby');
await btn(h, /^Lawan /).waitFor({ timeout: 6000 }); await shot(h, 'hp-daftar');
ok('HP: teks daftar tidak terpotong', !(await spill(h, '.lan p, .lan b, .lan button')).length, (await spill(h, '.lan p, .lan b, .lan button')).join('; '));
await btn(h, /^Lawan /).tap(); await screen(h, 'lobby');
await a.waitForFunction(() => (window as any).wc.state.lobby.players.length === 2);
ok('HP memilih room dari daftar, tanpa kode', (await seats(a)) === (await seats(h)) && !(await a.locator('.invite').count()), await seats(a));
await a.getByRole('radio', { name: /^Krok/ }).click(); await a.getByRole('radio', { name: 'Neon City' }).click(); await h.getByRole('radio', { name: /^Aeris/ }).tap();
await h.getByText('Arena: Neon City, dipilih host').waitFor({ timeout: 6000 }); await shot(h, 'hp-lobby');
await btn(a, 'Siap').click(); await btn(h, 'Siap').tap(); await btn(a, 'Mulai match').click();
await fight(a, h);
await attack(h);
await h.waitForTimeout(500);
const [sa, sh] = await Promise.all([look(a), look(h)]);
ok('Stik dan tombol X di HP mengenai lawan; HP lawan sama di kedua layar', sa.hp[0] < 1000 && sa.hp.join() === sh.hp.join(), `${sa.hp.join(' / ')}, ${sa.char}, ${sa.arena}, ping HP ${sh.ping} ms`);
await a.keyboard.press('k', { delay: 40 }); await shot(h, 'hp-tarung'); await shot(a, 'komputer-tarung');
await a.keyboard.press('Escape'); await btn(a, 'Menyerah').click();
await Promise.all([a, h].map((p) => p.locator('.result').waitFor()));
ok('Hasil saling melengkapi', (await h.locator('.result h1').textContent()) === 'Menang' && (await a.locator('.result h1').textContent()) === 'Kalah');
await btn(a, 'Ke lobby').click(); await screen(h, 'lobby');
const full = await open('Tamu', join, phone(844, 390));
await full.locator('.toast').waitFor({ timeout: 8000 });
ok('Orang ketiga ditolak dengan alasan, lalu melihat daftar', /penuh|tidak ditemukan/.test((await full.locator('.toast').textContent())!) && (await full.evaluate(() => (window as any).wc.state.screen)) === 'lan', (await full.locator('.toast span').textContent())!);
await full.context().close(); await a.context().close();

/* ---- HP lawan HP; komputer hanya menjadi server ---- */
await h.waitForFunction(() => (window as any).wc.state.lobby?.players.length === 1, null, { timeout: 25000 });
const inv = h.locator('.invite svg'); await inv.waitFor(); await shot(h, 'hp-tuan-rumah');
ok('Tuan rumah keluar: room pindah ke HP, QR muncul di sana', (await link(h)) === join.replace(/\/\/[^/]+/, `//${new URL(h.url()).host}`), (await link(h))!);
const box = (await inv.boundingBox())!;
ok('QR di HP cukup besar dan tidak tertutup', box.width >= 130 && box.y >= 0 && box.y + box.height <= 390 && box.x + box.width <= 844, `${Math.round(box.width)} px`);
await btn(h, 'Salin tautan').tap();
ok('Salin tautan berfungsi tanpa HTTPS', await btn(h, 'Tersalin').waitFor({ timeout: 1500 }).then(() => true, () => false));
const g = await open('HP tegak', (await link(h))!, phone(390, 844));
await screen(g, 'lobby');
ok('HP kedua: scan QR langsung masuk room', (await seats(g)) === (await seats(h)) && (await seats(g))!.includes(' / '), await seats(g));
await btn(g, 'Siap').tap(); await btn(h, 'Siap').tap(); await btn(h, 'Mulai match').tap();
await fight(h, g);
await attack(g);
await h.waitForTimeout(500);
const [s1, s2] = await Promise.all([look(h), look(g)]);
ok('HP lawan HP: pukulan kena dan kedua layar sama', Math.min(...s1.hp) < 1000 && s1.hp.join() === s2.hp.join(), `${s1.hp.join(' / ')}, ping ${s1.ping} dan ${s2.ping} ms`);
await shot(g, 'hp-tegak-tarung');
await g.reload(); await fight(h, g);
ok('Halaman termuat ulang di tengah match: kembali ke match yang sama', (await look(g)).char === s1.char);
const real = errors.filter((e) => !/Tamu:.*status of 522/.test(e));
ok('Tidak ada error', !real.length, real.slice(0, 4).join(' | '));
console.log(`${process.exitCode ? 'Ada yang gagal' : 'Semua lulus'}, ${Math.round((Date.now() - t0) / 1000)} dtk`);
await b.close(); process.exit();
