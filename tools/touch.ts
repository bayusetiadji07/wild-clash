/**
 * Uji kontrol sentuh pada layar ponsel mendatar dan tegak, termasuk dua jari sekaligus. Tidak butuh server game.
 * Pakai: npm run dev, lalu npx tsx tools/touch.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const SHOTS = '.data/touch';
mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
p.setDefaultTimeout(20000);
const errors: string[] = [];
p.on('pageerror', (e) => errors.push(e.message));
let fail = 0;
const ok = (name: string, pass: boolean, note = '') => { if (!pass) fail++; console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}${note ? `  (${note})` : ''}`); };
const shot = (n: string) => p.screenshot({ path: `${SHOTS}/${n}.png` });
await p.addInitScript('globalThis.__name = (f) => f');
await p.addInitScript(() => {
  localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true }));
  // Emulasi tidak bisa mengunci arah layar. Yang diperiksa adalah permintaannya; hasilnya dibuat gagal, seperti di iPhone.
  const asked: string[] = ((window as any).asked = []);
  Element.prototype.requestFullscreen = async () => { asked.push('layar penuh'); };
  (ScreenOrientation.prototype as any).lock = async (o: string) => { asked.push(o); throw new Error('ditolak'); };
});
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.getByRole('button', { name: /Training/ }).waitFor();
ok('Semua mesh siap digambar saat menu muncul', await p.evaluate(() => (window as any).wc.stage.scene.meshes.every((m: any) => !m.isEnabled() || !m.getTotalVertices() || m.isReady(true))));
await shot('menu');
await p.getByRole('button', { name: /Training/ }).tap();
await p.waitForTimeout(800);
const asked = await p.evaluate(() => (window as any).asked.join(', '));
ok('Ketukan pertama meminta layar penuh dan arah mendatar', asked === 'layar penuh, landscape', asked);
await shot('training');
await p.getByRole('radio', { name: 'Diam' }).tap();
await p.getByRole('button', { name: 'Mulai latihan' }).tap();
await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight');
const st = () => p.evaluate(() => JSON.parse(JSON.stringify((window as any).wc.stage.session.state)) as { f: { x: number; y: number; hp: number }[] });
type Pt = { x: number; y: number; id: number };
const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
const mid = async (sel: string, id: number, dx = 0, dy = 0): Promise<Pt> => { const r = (await p.locator(sel).boundingBox())!; return { x: r.x + r.width / 2 + dx, y: r.y + r.height / 2 + dy, id }; };
/**
 * Mendorong stik ke arah game [kanan, atas], lalu menekan tombol selagi stik ditahan. Yang dicatat adalah semua keadaan
 * petarung selama itu, dibaca tiap frame. Pada HP tegak arah game diputar: kanan game = bawah layar, atas game = kanan layar.
 */
async function combo([gx, gy]: [number, number], pad: string | null, up = false) {
  await p.evaluate(() => { const w = window as any, s = w.wc.stage.session.state; s.f[0].x = -0.55; s.f[1].x = 0.55; s.f[1].hp = 1000; w.seen = new Set(); w.rec = true; const go = () => { const f = w.wc.stage.session.state.f[0]; w.seen.add(f.move ?? f.status); if (f.low) w.seen.add('rendah'); if (w.rec) requestAnimationFrame(go); }; go(); });
  const c = await mid('.stick', 7), at = up ? { x: c.x + gy * 60, y: c.y + gx * 60, id: 7 } : { x: c.x + gx * 60, y: c.y - gy * 60, id: 7 };
  await touch('touchStart', [c]); await touch('touchMove', [at]); await p.waitForTimeout(pad ? 40 : 160);
  if (pad) { const b = await mid(`.pad.${pad}`, 8); await touch('touchStart', [at, b]); await p.waitForTimeout(80); await touch('touchEnd', [at]); await p.waitForTimeout(200); }
  await touch('touchEnd', []);
  await p.waitForFunction(() => { const f = (window as any).wc.stage.session.state.f; return f[0].status === 'idle' && f[0].y <= 0 && f[1].status === 'idle'; }, null, { timeout: 8000 });
  return p.evaluate(() => { const w = window as any; w.rec = false; return [...w.seen] as string[]; });
}
const WAYS: [string, [number, number], string | null, string[]][] = [
  ['atas: melompat', [0, 1], null, ['jump']], ['bawah: jongkok', [0, -1], null, ['crouch', 'rendah']], ['bawah + L: tangkis jongkok', [0, -1], 'b', ['block', 'rendah']],
  ['bawah + X: pukulan bawah', [0, -1], 'l', ['low']], ['bawah + Y: sapuan', [0, -1], 'h', ['sweep']], ['atas + X: pukulan naik', [0, 1], 'l', ['rise']], ['atas + Y: tendangan udara', [0, 1], 'h', ['airKick']],
];

const x0 = (await st()).f[0].x;
const c = await mid('.stick', 1), right = await mid('.stick', 1, 45);
await touch('touchStart', [c]); await touch('touchMove', [right]); await p.waitForTimeout(350);
const x1 = (await st()).f[0].x;
ok('Stik kanan menggerakkan petarung', x1 > x0 + 0.3, `${x0.toFixed(2)} → ${x1.toFixed(2)}`);
const light = await mid('.pad.l', 2), hp0 = (await st()).f[1].hp;
await p.waitForTimeout(700);
await shot('battle');
await touch('touchStart', [right, light]); await p.waitForTimeout(60); await touch('touchEnd', [right]);
await p.waitForTimeout(400);
const hp1 = (await st()).f[1].hp;
ok('Jari kedua memukul saat stik ditahan', hp1 < hp0, `HP lawan ${hp0} → ${hp1}`);
await touch('touchEnd', []); await p.waitForTimeout(400);
const s1 = (await st()).f[0].x; await p.waitForTimeout(300);
ok('Lepas stik menghentikan gerak', Math.abs((await st()).f[0].x - s1) < 0.02);
const jump = await mid('.pad.j', 3); await touch('touchStart', [jump]); await p.waitForTimeout(200);
ok('Tombol A melompat', (await st()).f[0].y > 0.1); await touch('touchEnd', []);
const out = await p.evaluate(() => [...document.querySelectorAll('.pad,.stick')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).length);
for (const [name, dir, pad, want] of WAYS) { const seen = await combo(dir, pad); ok(`Stik ${name}`, want.every((w) => seen.includes(w)), seen.join(' ')); }
await p.evaluate(() => { const s = (window as any).wc.stage.session.state; s.f[0].x = -2.4; s.f[1].x = 2; });
const diag = await mid('.stick', 9, 46, -46); await touch('touchStart', [await mid('.stick', 9)]); await touch('touchMove', [diag]); await p.waitForTimeout(200); const leap = (await st()).f[0]; await touch('touchEnd', []); await p.waitForTimeout(900);
ok('Stik serong kanan atas melompat maju', leap.y > 0.1 && leap.x > -2.3, `x ${leap.x.toFixed(2)}, y ${leap.y.toFixed(2)}`);
const small = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.pad')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })));
ok('Semua tombol di dalam layar dan cukup besar', out === 0 && small >= 44, `terkecil ${small}px`);
const pads = await p.locator('.pad').allTextContents();
ok('Tombol hanya berisi satu huruf, semuanya berbeda', pads.length === 7 && new Set(pads).size === 7 && pads.every((x) => /^[A-Z]$/.test(x)), pads.join(' '));

// HP dipegang tegak: game tetap mendatar, diputar 90°. Sumbu mendatar game menjadi sumbu tegak layar.
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(700); await shot('tegak');
const size = await p.evaluate(() => { const c = document.getElementById('stage') as HTMLCanvasElement, r = c.getBoundingClientRect(), e = (window as any).wc.stage.engine; return { css: [c.clientWidth, c.clientHeight], box: [r.left, r.top, r.width, r.height].map(Math.round), ratio: e.getRenderWidth() / e.getRenderHeight() }; });
ok('HP tegak: game tampil mendatar dan memenuhi layar', size.css.join() === '844,390' && size.box.join() === '0,0,390,844' && Math.abs(size.ratio - 844 / 390) < 0.02, `${size.css.join('×')}, rasio ${size.ratio.toFixed(2)}`);
const midV = async (sel: string, id: number, dy = 0) => { const a = await mid(sel, id); return { ...a, y: a.y + dy }; };
await p.evaluate(() => { const s = (window as any).wc.stage.session.state; s.f[0].x = -2; s.f[1].x = 2; });
const y0 = (await st()).f[0].x;
await touch('touchStart', [await midV('.stick', 4)]); await touch('touchMove', [await midV('.stick', 4, 45)]); await p.waitForTimeout(350); const y1 = (await st()).f[0].x; await touch('touchEnd', []);
ok('HP tegak: stik ke kanan game menggerakkan petarung ke kanan', y1 > y0 + 0.3, `${y0.toFixed(2)} → ${y1.toFixed(2)}`);
for (const [name, dir, pad, want] of WAYS) { const seen = await combo(dir, pad, true); ok(`HP tegak, stik ${name}`, want.every((w) => seen.includes(w)), seen.join(' ')); }
const cut = await p.evaluate(() => [...document.querySelectorAll('.pad,.stick,.menuBtn,.hud')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).length);
ok('HP tegak: semua kontrol di dalam layar', cut === 0);
const clash = await p.evaluate(() => {
  const el = [...document.querySelectorAll('.pad,.stick,.menuBtn')].map((e) => [e.textContent || 'Stik', e.getBoundingClientRect()] as const);
  return el.flatMap(([n, a], i) => el.slice(i + 1).filter(([, b]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(([m]) => `${n}/${m}`));
});
ok('HP tegak: tidak ada tombol bertumpuk', clash.length === 0, clash.join(', '));
const tap = (sel: string) => p.locator(sel).first().tap();
await tap('.menuBtn');
const vol = p.locator('.modal .range input').first(), v = (await vol.boundingBox())!, was = await vol.inputValue();
await shot('tegak-jeda');
const vx = v.x + v.width / 2; await touch('touchStart', [{ x: vx, y: v.y + v.height * 0.8, id: 5 }]); for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: vx, y: v.y + v.height * (0.8 - i * 0.1), id: 5 }]); await touch('touchEnd', []);
ok('HP tegak: penggeser volume mengikuti jari', Number(await vol.inputValue()) < Number(was) - 0.2, `${was} → ${await vol.inputValue()}`);
await p.waitForTimeout(700); // Chrome mengabaikan ketukan yang datang seketika sesudah geseran cepat
await p.getByRole('button', { name: 'Keluar' }).tap(); await p.locator('.menu').waitFor(); await p.waitForTimeout(500); await shot('tegak-menu');
await p.getByRole('button', { name: /^Petualangan/ }).tap(); await p.waitForTimeout(700); await shot('tegak-cerita');
const side = (await p.locator('.side').boundingBox())!, scroll = () => p.locator('.side').evaluate((e) => e.scrollTop), sy = side.y + side.height / 2; // atas game = kanan layar
await touch('touchStart', [{ x: 130, y: sy, id: 6 }]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: 130 + i * 16, y: sy, id: 6 }]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(300);
ok('HP tegak: daftar bisa digulir dengan jari', await scroll() > 60, `${Math.round(await scroll())}px`);
ok('Tidak ada error', errors.length === 0, errors.join(' | '));
await b.close();
process.exit(fail ? 1 : 0);
