/** FPS tiap arena dan kualitas dengan petarung terberat. Pakai: npm run dev, lalu npx tsx tools/fps.ts. Tutup tab game lain dulu. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 730 } });
await p.addInitScript('globalThis.__name = (f) => f');
await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'high', mute: true })));
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.getByRole('button', { name: /Training/ }).click({ timeout: 40000 });
await p.getByRole('radio', { name: 'Diam' }).click(); await p.getByRole('button', { name: 'Mulai latihan' }).click();
await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight', null, { timeout: 25000 });
for (const arena of ['jungle-temple', 'lava-kingdom']) for (const q of ['high', 'medium', 'low']) {
  await p.evaluate(async ({ arena, q }) => { const s = (window as any).wc.stage, f = s.session.state.f; s.session.state.clock = 5900; await s.setArena(arena); await s.setQuality(q); f[0].char = 'ragnar'; f[1].char = 'kitsune'; await s.setFighter(0, 'ragnar'); await s.setFighter(1, 'kitsune'); }, { arena, q });
  await p.waitForTimeout(1500);
  const fps = await p.evaluate(() => new Promise<number>((r) => { let n = 0; const t = performance.now(); const f = () => { n++; const d = performance.now() - t; if (d > 4000) r(Math.round((n / d) * 1000)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(arena.padEnd(15), q.padEnd(7), fps, 'FPS');
}
await b.close();
