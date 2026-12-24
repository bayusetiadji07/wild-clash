/**
 * Lembar gambar bantingan: tiap petarung membanting lawannya lewat simulasi dan mesin gambar yang dipakai game.
 * Pakai: npm run dev, lalu npx tsx tools/throws.ts [petarung,petarung,...] [lawan] [jumlah gambar]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { CHARACTER_IDS, IN, INTRO_TICKS, cloneMatch, createMatch, step, type MatchState, type SimEvent } from '@wild-clash/shared';

const who = process.argv[2]?.split(',') ?? CHARACTER_IDS, versus = process.argv[3], shots = Number(process.argv[4] ?? 12);
/** Satu bantingan penuh, dari menekan Grab sampai pelemparnya bebas lagi. */
function record(a: string, b: string) {
  const s = createMatch(a, b), film: { s: MatchState; ev: SimEvent[] }[] = [];
  for (let i = 0; i < INTRO_TICKS; i++) step(s, [0, 0]);
  s.f[0].x = -0.6; s.f[1].x = 0.35;
  for (let i = 0; i < 150; i++) { const ev = step(s, [i ? 0 : IN.GRAB, 0]); film.push({ s: cloneMatch(s), ev }); if (i > 20 && s.f[0].status === 'idle') break; }
  return film;
}
mkdirSync('.data/throws', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const W = 420, H = 300, p = await b.newPage({ viewport: { width: W, height: H } }), errors: string[] = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'medium', mute: true })));
await p.addInitScript('globalThis.__name = (f) => f');
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.waitForFunction(() => (window as any).wc?.state.screen === 'menu', null, { timeout: 40000 });
await p.evaluate(() => { const { stage } = (window as any).wc; stage.engine.stopRenderLoop(); stage.scene.onBeforeRenderObservable.clear(); });
for (const id of who) {
  const foe = versus ?? CHARACTER_IDS[(CHARACTER_IDS.indexOf(id) + 3) % CHARACTER_IDS.length], film = record(id, foe);
  const first = film.findIndex((x) => x.s.f[0].move === 'throw'), land = film.findIndex((x) => x.ev.some((e) => e.type === 'down'));
  const pick = Array.from({ length: shots }, (_, i) => Math.round(first - 1 + ((Math.min(film.length - 1, land + 8) - first + 1) * i) / (shots - 1)));
  const url = await p.evaluate(async ({ id, foe, film, pick, W, H }) => {
    const { stage } = (window as any).wc, sc = stage.scene;
    await Promise.all([stage.setFighter(0, id), stage.setFighter(1, foe)]);
    stage.view = 'battle';
    let at = 0; // satu gambar per tick
    const session: any = { state: film[0].s, prev: film[0].s, alpha: 1, offset: [[0, 0], [0, 0]], update: () => film[at].ev, dispose() {} };
    stage.session = session;
    const out = document.createElement('canvas'), cols = 4; out.width = cols * W; out.height = Math.ceil(pick.length / cols) * H;
    const g = out.getContext('2d')!; g.font = '20px sans-serif'; g.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) { stage.battle({ ...session, update: () => [] }, 1 / 60); }
    await sc.whenReadyAsync();
    for (; at < film.length; at++) {
      session.prev = session.state; session.state = film[at].s;
      stage.battle(session, 1 / 60); stage.vfx.update(1 / 60);
      pick.forEach((t, k) => { if (t !== at) return; sc.render(); const x = (k % cols) * W, y = Math.floor(k / cols) * H; g.drawImage(stage.engine.getRenderingCanvas(), x, y, W, H); g.fillText(`${id} ${film[at].s.f[0].move ?? '-'} ${film[at].s.f[0].t}`, x + 8, y + 24); });
    }
    stage.session = null;
    return out.toDataURL('image/jpeg', 0.86);
  }, { id, foe, film, pick, W, H });
  writeFileSync(`.data/throws/${id}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  const end = film.at(-1)!.s.f;
  console.log(`${id} → ${foe}: ${film.length} tick, jatuh di tick ${land}, damage ${1000 - end[1].hp}, jarak akhir ${(end[1].x - end[0].x).toFixed(2)} m`);
}
if (errors.length) console.log('GALAT', errors.slice(0, 3).join(' | '));
await b.close();
process.exit(errors.length ? 1 : 0);
