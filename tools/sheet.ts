/**
 * Lembar gambar satu petarung: tiap klip pada beberapa waktu penanda, untuk memeriksa pose dan bentuk.
 * Pakai: npm run dev, lalu npx tsx tools/sheet.ts <petarung> [klip,klip,...] [yaw derajat]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [char, only, yaw = '0'] = process.argv.slice(2), size = only && !only.includes(',') ? 640 : 300; // satu klip = gambar besar
mkdirSync('.data/sheet', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: size, height: size } });
await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'high', mute: true })));
await p.addInitScript('globalThis.__name = (f) => f'); // sisipan tsx pada fungsi bernama
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.waitForFunction(() => (window as any).wc?.state.screen === 'menu', null, { timeout: 40000 });
const url = await p.evaluate(async ({ char, only, yaw, size }) => {
  const { stage } = (window as any).wc, sc = stage.scene, f0 = () => stage.fighters[0];
  await stage.setFighter(1, null); await stage.setFighter(0, char);
  stage.engine.stopRenderLoop();
  sc.onBeforeRenderObservable.clear();
  f0().outer.position.set(0, 0, 0); f0().outer.scaling.x = 1; f0().inner.rotation.y = Math.PI / 2 + (yaw * Math.PI) / 180;
  await sc.whenReadyAsync();
  const cam = sc.activeCamera, S = size, dur = (c: string) => f0().anim.duration(c);
  const clips: string[] = only ? only.split(',') : ['idle', 'light', 'light2', 'heavy', 'air', 'special', 'ultimate', 'grab', 'victory'];
  const shots = clips.flatMap((c) => { const d = dur(c), n = d >= 4 ? Array.from({ length: Math.ceil(d) * 2 - 1 }, (_, i) => (i + 1) / 2) : d >= 2.9 ? [0.5, 0.8, 1, 1.5, 2, 2.5] : [0.15, 0.35, 0.55, 0.8].map((k) => k * d); return n.map((t) => [c, t] as const); });
  const cols = S > 300 ? 3 : 8, out = document.createElement('canvas'); out.width = cols * S; out.height = Math.ceil(shots.length / cols) * S;
  const g = out.getContext('2d')!; g.font = '20px sans-serif';
  const pos = cam.position.clone().set(0, 1.25, S > 300 ? 4.4 : 5.2), aim = pos.clone().set(0.1, 1.05, 0);
  for (const [i, [c, t]] of shots.entries()) {
    f0().anim.play(c, t, 1, 0.0001, true); f0().anim.play(c, t, 1, 0.0001);
    cam.position.copyFrom(pos); cam.setTarget(aim);
    sc.render(); sc.render();
    const x = (i % cols) * S, y = Math.floor(i / cols) * S;
    g.drawImage(stage.engine.getRenderingCanvas(), x, y, S, S);
    g.fillStyle = '#fff'; g.fillText(`${c} ${t.toFixed(2)}`, x + 8, y + 24);
  }
  return out.toDataURL('image/jpeg', 0.85);
}, { char, only, yaw: Number(yaw), size });
const file = `.data/sheet/${char}${only ? '-' + only.split(',')[0] : ''}.jpg`;
writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
console.log(file);
await b.close();
