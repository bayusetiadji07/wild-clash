/**
 * Uji kontrol sentuh di dunia jelajah pada HP mendatar dan tegak: jalan, putar kamera, pukul, kombo, bicara, dan letak tombol.
 * Tidak butuh server game. Pakai: npm run dev, lalu npx tsx tools/roam.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const SHOTS = '.data/touch';
mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fail = 0;
const ok = (name: string, pass: unknown, note = '') => { if (!pass) fail++; console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}${note ? `  (${note})` : ''}`); };

async function phone(label: string, width: number, height: number) {
  const up = height > width, ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), errors: string[] = [];
  p.setDefaultTimeout(30000); p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript('globalThis.__name = (f) => f');
  await p.addInitScript(() => { localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true })); localStorage.setItem('wc.story', JSON.stringify({ v: 3, last: 'ragnar', level: 'biasa', heroes: { ragnar: { stage: 0, begun: true, shards: 0 } } })); });
  await p.goto(process.env.URL ?? 'http://localhost:5180');
  await p.getByRole('button', { name: /^Petualangan/ }).tap(); await p.getByRole('button', { name: 'Lanjutkan' }).tap(); await p.getByRole('button', { name: 'Jelajahi' }).tap();
  await p.locator('.world').waitFor(); await p.waitForTimeout(600);
  type Pt = { x: number; y: number; id: number };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const mid = async (sel: string, id: number): Promise<Pt> => { const r = (await p.locator(sel).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; };
  /** Geser menurut arah game: kanan dan atas. Pada HP tegak, kanan game = bawah layar dan atas game = kanan layar. */
  const by = (a: Pt, right: number, upward: number): Pt => (up ? { ...a, x: a.x + upward, y: a.y + right } : { ...a, x: a.x + right, y: a.y - upward });
  const st = () => p.evaluate(() => { const r = (window as any).wc.stage.roam, h = r.session.world.hero; return { x: h.x as number, z: h.z as number, y: h.y as number, look: r.look as number, status: h.status as string }; });
  const push = async (r: number, f: number, ms: number) => { const a = await st(), c = await mid('.stick', 1); await touch('touchStart', [c]); await touch('touchMove', [by(c, r * 60, f * 60)]); await p.waitForTimeout(ms); const z = await st(); await touch('touchEnd', []); await p.waitForTimeout(250); const dx = z.x - a.x, dz = z.z - a.z; return { ahead: dx * Math.sin(a.look) + dz * Math.cos(a.look), side: -dx * Math.cos(a.look) + dz * Math.sin(a.look), status: z.status }; };
  const f = await push(0, 1, 700); ok(`${label}: stik ke atas berlari maju`, f.ahead > 1.2 && f.status === 'run' && Math.abs(f.side) < 0.6, `${f.ahead.toFixed(1)} m`);
  const k = await push(0, -1, 500); ok(`${label}: stik ke bawah berjalan ke arah kamera`, k.ahead < -0.6, `${k.ahead.toFixed(1)} m`);
  const r = await push(1, 0, 450); ok(`${label}: stik ke kanan berjalan ke kanan`, r.side > 0.5, `${r.side.toFixed(1)} m`);
  const half = await push(0, 0.5, 500); ok(`${label}: stik setengah berjalan pelan`, half.status === 'walkF' && half.ahead > 0.2 && half.ahead < f.ahead, `${half.ahead.toFixed(1)} m`);
  const a = await st(), from = { x: width / 2, y: height / 2, id: 3 }; await touch('touchStart', [from]); for (let i = 1; i <= 5; i++) await touch('touchMove', [by(from, i * 16, 0)]); await touch('touchEnd', []); const z = await st();
  ok(`${label}: geser layar memutar kamera`, Math.abs(z.look - a.look) > 0.3, `${(z.look - a.look).toFixed(2)} rad`);
  await p.waitForTimeout(700);
  // dua jari: berlari sambil melompat, lalu kombo empat pukulan ke bayangan terdekat
  const c = await mid('.stick', 1), fwd = by(c, 0, 60); await touch('touchStart', [c]); await touch('touchMove', [fwd]); await p.waitForTimeout(200); await touch('touchStart', [fwd, await mid('.pad.j', 2)]); await p.waitForTimeout(220); const j = await st(); await touch('touchEnd', []);
  ok(`${label}: berlari sambil menekan A melompat`, j.y > 0.2, `tinggi ${j.y.toFixed(2)}`); await p.waitForTimeout(900);
  await p.evaluate(() => { const w = window as any, x = w.wc.stage.roam.session.world, foe = x.foes[0]; x.foes = [foe]; foe.hp = foe.maxHp = 5000; Object.assign(x.hero, { x: foe.x + 1.1, z: foe.z, meter: 0 }); w.seen = []; const go = () => { const m = x.hero.move; if (m && w.seen.at(-1) !== m) w.seen.push(m); requestAnimationFrame(go); }; go(); });
  const x = await mid('.pad.l', 4); for (let i = 0; i < 14; i++) { await touch('touchStart', [x]); await p.waitForTimeout(50); await touch('touchEnd', []); await p.waitForTimeout(90); }
  const seen = await p.evaluate(() => (window as any).seen.join(' ') as string); ok(`${label}: X beruntun menjadi kombo empat pukulan`, /light light2 rise air/.test(seen), seen);
  await p.screenshot({ path: `${SHOTS}/jelajah-${label.replaceAll(' ', '-')}.png` });
  // berdiri di depan lawan setempat: tombol ajakan muncul dan tidak menutupi kontrol lain
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, s = x.region.rivals[0]; x.foes = []; x.heat = -999; Object.assign(x.hero, { x: s.x, z: s.z + 1.8, hp: 1000 }); }); await p.locator('.ask').waitFor(); await p.waitForTimeout(500);
  await p.screenshot({ path: `${SHOTS}/ajakan-${label.replaceAll(' ', '-')}.png` });
  const lay = await p.evaluate(() => {
    const el = [...document.querySelectorAll('.pad,.stick,.menuBtn,.ask,.me,.goal,.combo,.world canvas')].map((e) => [e.className || e.tagName, e.getBoundingClientRect()] as const);
    return { out: el.filter(([, r]) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map(([n]) => n), hit: el.flatMap(([n, a], i) => el.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(([m]) => `${n}/${m}`)) };
  });
  ok(`${label}: semua di dalam layar dan tidak bertumpuk`, !lay.out.length && !lay.hit.length, [...lay.out, ...lay.hit].join(', '));
  ok(`${label}: tulisan ajakan muat di tombolnya`, await p.locator('.ask').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await p.locator('.menuBtn').tap(); await p.getByRole('button', { name: 'Lanjut' }).waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/jeda-${label.replaceAll(' ', '-')}.png` });
  const fit = await p.locator('.modal > div').evaluate((e) => e.scrollHeight <= (e.parentElement as HTMLElement).clientHeight + 1 && [...e.querySelectorAll('button')].every((x) => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; }) && [...e.querySelectorAll('dt')].every((x) => x.scrollWidth <= x.clientWidth + 1));
  ok(`${label}: jeda muat di layar`, fit); await p.getByRole('button', { name: 'Lanjut' }).tap(); await p.waitForTimeout(300);
  await p.locator('.ask').tap(); await p.locator('.scene').waitFor(); ok(`${label}: tombol ajakan membuka dialog`, true);
  ok(`${label}: tidak ada error`, !errors.length, errors.join(' | '));
  await ctx.close();
}
await Promise.all([phone('HP mendatar', 844, 390), phone('HP tegak', 390, 844)]);
await phone('HP kecil', 667, 375);
await b.close();
process.exit(fail ? 1 : 0);
