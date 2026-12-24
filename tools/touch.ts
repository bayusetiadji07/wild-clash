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
await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true })));
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.getByRole('button', { name: /Training/ }).waitFor();
ok('Semua mesh siap digambar saat menu muncul', await p.evaluate(() => (window as any).wc.stage.scene.meshes.every((m: any) => !m.isEnabled() || !m.getTotalVertices() || m.isReady(true))));
await shot('menu');
await p.getByRole('button', { name: /Training/ }).tap();
await p.waitForTimeout(800);
await shot('training');
await p.getByRole('radio', { name: 'Diam' }).tap();
await p.getByRole('button', { name: 'Mulai latihan' }).tap();
await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight');
const st = () => p.evaluate(() => JSON.parse(JSON.stringify((window as any).wc.stage.session.state)) as { f: { x: number; y: number; hp: number }[] });
type Pt = { x: number; y: number; id: number };
const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
const mid = async (sel: string, id: number, dx = 0): Promise<Pt> => { const r = (await p.locator(sel).boundingBox())!; return { x: r.x + r.width / 2 + dx, y: r.y + r.height / 2, id }; };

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
ok('Tombol Jump', (await st()).f[0].y > 0.1); await touch('touchEnd', []);
const out = await p.evaluate(() => [...document.querySelectorAll('.pad,.stick')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; }).length);
const small = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.pad')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })));
ok('Semua tombol di dalam layar dan cukup besar', out === 0 && small >= 44, `terkecil ${small}px`);
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(700); await shot('tegak');
const clash = await p.evaluate(() => {
  const el = [...document.querySelectorAll('.pad,.stick,.menuBtn')].map((e) => [e.textContent || 'Stik', e.getBoundingClientRect()] as const);
  return el.flatMap(([n, a], i) => el.slice(i + 1).filter(([, b]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(([m]) => `${n}/${m}`));
});
ok('Posisi tegak: tidak ada tombol bertumpuk', clash.length === 0, clash.join(', '));
ok('Tidak ada error', errors.length === 0, errors.join(' | '));
await b.close();
process.exit(fail ? 1 : 0);
