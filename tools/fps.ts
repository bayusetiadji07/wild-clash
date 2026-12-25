/**
 * FPS tiap arena pada satu kualitas, dengan pasangan petarung terberat. Satu halaman per kualitas, seperti pemain sungguhan:
 * berganti kualitas di tengah jalan memicu kompilasi shader yang mengacaukan angka.
 * Pakai: npm run dev, lalu npx tsx tools/fps.ts <high|medium|low> [arena|dunia]. `dunia` mengukur keempat wilayah jelajah
 * selagi robot bertarung melawan bayangan. Tutup tab game lain dulu dan jalankan satu per satu.
 */
import { ARENA_IDS } from '@wild-clash/shared';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { questOf } from '../packages/client/src/world/quest.ts';

const q = process.argv[2] ?? 'high', PAIR = (process.env.PAIR ?? 'nox,kitsune').split(',');
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 730 } });
await p.addInitScript('globalThis.__name = (f) => f');
await p.addInitScript((q) => localStorage.setItem('wc.settings', JSON.stringify({ quality: q, mute: true })), q);
/** FPS tiap detik selama 8 detik, terurut dari yang terburuk. */
const measure = () => p.evaluate(async () => { const sec: number[] = []; for (let k = 0; k < 8; k++) sec.push(await new Promise<number>((res) => { let n = 0; const t = performance.now(); const go = () => { n++; const d = performance.now() - t; if (d > 1000) res(Math.round((n / d) * 1000)); else requestAnimationFrame(go); }; requestAnimationFrame(go); })); return sec.sort((a, b) => a - b); });
if (process.argv[3] === 'dunia') {
  for (const c of [0, 1, 2, 3]) {
    await p.addInitScript((stage) => localStorage.setItem('wc.story', JSON.stringify({ v: 3, last: 'kitsune', level: 'biasa', heroes: { kitsune: { stage, begun: true, shards: 0 } } })), questOf('kitsune', c).rivals[0].stage);
    await p.goto(process.env.URL ?? 'http://localhost:5180'); await p.waitForFunction(() => (window as any).wc?.state.screen === 'menu', null, { timeout: 40000 });
    await p.evaluate(() => { const { story } = (window as any).wc; story.open(); story.begin(); story.explore(); }); await p.waitForFunction(() => (window as any).wc.state.screen === 'world', null, { timeout: 40000 });
    await p.evaluate(async (root) => {
      const wc = (window as any).wc, { Bot } = await import(/* @vite-ignore */ `/@fs/${root}/tools/worldBot.ts`), r = wc.stage.roam, w = r.session.world, s = w.region.shards[1], bot = new Bot(0.4);
      wc.stage.autoQuality = false; for (const f of w.foes) f.hp = f.maxHp = 4000; Object.assign(w.hero, { x: s.x * 0.8, z: s.z * 0.8 }); r.begin(); r.look = Math.atan2(s.x, s.z);
      r.session.read = () => { w.hero.hp = 1000; return bot.input(w, s); };
    }, resolve('.').replaceAll('\\', '/'));
    await p.waitForTimeout(2500); const r = await measure(); console.log(`wilayah ${c + 1}`.padEnd(15), q.padEnd(7), `median ${r[4]} FPS, detik terburuk ${r[0]}`);
  }
  await b.close(); process.exit(0);
}
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.getByRole('button', { name: /Training/ }).click({ timeout: 40000 });
await p.getByRole('radio', { name: 'Diam' }).click(); await p.getByRole('button', { name: 'Mulai latihan' }).click();
await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight', null, { timeout: 25000 });
for (const arena of process.argv[3] ? [process.argv[3]] : ARENA_IDS) {
  const r = await p.evaluate(async ({ arena, PAIR }) => {
    const s = (window as any).wc.stage, f = s.session.state.f; s.autoQuality = false; s.session.state.clock = 5900;
    await s.setArena(arena); f[0].char = PAIR[0]; f[1].char = PAIR[1]; await s.setFighter(0, PAIR[0]); await s.setFighter(1, PAIR[1]);
    await new Promise((r) => setTimeout(r, 2500));
    const sec: number[] = [];
    for (let k = 0; k < 8; k++) sec.push(await new Promise<number>((res) => { let n = 0; const t = performance.now(); const go = () => { n++; const d = performance.now() - t; if (d > 1000) res(Math.round((n / d) * 1000)); else requestAnimationFrame(go); }; requestAnimationFrame(go); }));
    return sec.sort((a, b) => a - b);
  }, { arena, PAIR });
  console.log(arena.padEnd(15), q.padEnd(7), `median ${r[4]} FPS, detik terburuk ${r[0]}`);
}
await b.close();
