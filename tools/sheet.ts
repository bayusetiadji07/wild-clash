/**
 * Lembar gambar satu petarung: tiap klip pada beberapa waktu penanda, untuk memeriksa pose dan bentuk.
 * Kotak merah = kotak serang jurus; daftar di konsol = letak bagian tubuh pemukul terhadap kotak itu.
 * Pakai: npm run dev, lalu npx tsx tools/sheet.ts <petarung> [klip,klip,...] [yaw derajat]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { CHARACTERS, type Move } from '../packages/shared/src/index.ts';
import { LOOKS } from '../packages/client/src/game/looks.ts';

const [char, only, yaw = '0'] = process.argv.slice(2), size = only && !only.includes(',') ? 640 : 300; // satu klip = gambar besar
mkdirSync('.data/sheet', { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: size, height: size } });
await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'high', mute: true })));
await p.addInitScript('globalThis.__name = (f) => f'); // sisipan tsx pada fungsi bernama
await p.goto(process.env.URL ?? 'http://localhost:5180');
await p.waitForFunction(() => (window as any).wc?.state.screen === 'menu', null, { timeout: 40000 });
const moves = Object.fromEntries(Object.entries(CHARACTERS[char].moves).map(([id, m]: [string, Move]) => [id, { box: m.hits.map((h) => h.box), joints: LOOKS[char].striker[id as keyof typeof LOOKS.ragnar.striker] }]));
const { url, reach } = await p.evaluate(async ({ char, only, yaw, size, moves }) => {
  const reach: string[] = [];
  const { stage } = (window as any).wc, sc = stage.scene, f0 = () => stage.fighters[0];
  await stage.setFighter(1, null); await stage.setFighter(0, char);
  stage.engine.stopRenderLoop();
  sc.onBeforeRenderObservable.clear();
  f0().outer.position.set(0, 0, 0); f0().outer.scaling.x = 1; f0().inner.rotation.y = Math.PI / 2 + (yaw * Math.PI) / 180;
  await sc.whenReadyAsync();
  const cam = sc.activeCamera, S = size, dur = (c: string) => f0().anim.duration(c);
  const clips: string[] = only ? only.split(',') : ['idle', 'crouch', 'crouchBlock', 'light', 'light2', 'heavy', 'low', 'sweep', 'rise', 'air', 'airKick', 'special', 'ultimate', 'grab', 'throw', 'held', 'victory'];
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
    const m = moves[c], b = m?.box[Math.floor((t - 1) / 2)] as { x: number; y: number; hx: number; hy: number } | undefined, on = b && t >= 1 && (t - 1) % 2 <= 1;
    if (on) {
      const V = pos.constructor as any, at = (wx: number, wy: number) => { const q = V.Project(new V(wx, wy, 0), sc.getTransformMatrix().constructor.Identity(), sc.getTransformMatrix(), { x: 0, y: 0, width: S, height: S }); return [x + q.x, y + q.y]; };
      const [x0, y0] = at(b.x - b.hx, b.y + b.hy), [x1, y1] = at(b.x + b.hx, b.y - b.hy);
      g.strokeStyle = '#f33'; g.lineWidth = 2; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      reach.push(`${c} ${t}: ` + m.joints.map((j) => { const q = f0().anim.joint(j).getAbsolutePosition(), dx = Math.max(0, Math.abs(q.x - b.x) - b.hx), dy = Math.max(0, Math.abs(q.y - b.y) - b.hy); return `${j} (${q.x.toFixed(2)}, ${q.y.toFixed(2)}) ${dx + dy < 0.01 ? 'di dalam' : 'luar ' + dx.toFixed(2) + '/' + dy.toFixed(2)}`; }).join('; '));
    }
    g.fillStyle = '#fff'; g.fillText(`${c} ${t.toFixed(2)}`, x + 8, y + 24);
  }
  return { url: out.toDataURL('image/jpeg', 0.85), reach };
}, { char, only, yaw: Number(yaw), size, moves });
if (reach.length) console.log(reach.join('\n'));
const file = `.data/sheet/${char}${only ? '-' + only.split(',')[0] : ''}.jpg`;
writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
console.log(file);
await b.close();
