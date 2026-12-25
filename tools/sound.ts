/**
 * Uji suara di browser: semua berkas termuat, dan tiap serangan serta kejadian di dunia jelajah memanggil suaranya.
 * Yang diperiksa adalah panggilannya, bukan enak tidaknya didengar. Pakai: npm run dev, lalu npx tsx tools/sound.ts
 */
import { readdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { CHARACTERS } from '@wild-clash/shared';
import { questOf } from '../packages/client/src/world/quest.ts';

const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let fail = 0;
const ok = (name: string, pass: unknown, note = '') => { if (!pass) fail++; console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}${note ? `  (${note})` : ''}`); };
const files = readdirSync('packages/client/public/assets/sfx'), got = new Set<string>(), bad: string[] = [];
async function open(at = 0): Promise<Page> {
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  p.on('response', (r) => { if (r.url().includes('/sfx/')) { got.add(r.url().split('/').pop()!.split('?')[0]); if (!r.ok()) bad.push(r.url()); } });
  await p.addInitScript('globalThis.__name = (f) => f');
  await p.addInitScript((at) => { localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low' })); if (!localStorage.getItem('wc.story')) localStorage.setItem('wc.story', JSON.stringify({ v: 3, last: 'ragnar', level: 'biasa', heroes: { ragnar: { stage: at, begun: true, shards: 0 } } })); }, at);
  await p.goto(process.env.URL ?? 'http://localhost:5180'); await p.getByRole('button', { name: /^Training/ }).waitFor();
  await p.evaluate(() => { const a = (window as any).wc.audio, w = window as any; w.log = []; const o = a.play.bind(a), s = a.step.bind(a); a.play = (id: string, v: number, c: string) => { w.log.push(id); return o(id, v, c); }; a.step = (id: string, wade: boolean, run: boolean) => { w.log.push('langkah'); return s(id, wade, run); }; });
  return p;
}
async function duel() {
  const p = await open(); await p.getByRole('button', { name: /^Training/ }).click(); await p.getByRole('radio', { name: 'Diam' }).click(); await p.getByRole('button', { name: 'Mulai latihan' }).click();
  await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight');
  for (const [d, k, want] of [['', 'j', 'light'], ['', 'k', 'heavy'], ['s', 'j', 'light'], ['s', 'k', 'sweep'], ['w', 'j', 'rise'], ['w', 'k', 'heavy'], ['', 'i', 'grab'], ['', 'l', 'special'], ['', 'u', 'ultimate']]) {
    await p.evaluate(() => { const f = (window as any).wc.stage.session.state.f; f[0].meter = 100; f[0].hp = f[1].hp = 1000; f[0].x = -0.55; f[1].x = 0.55; (window as any).log.length = 0; });
    if (d) await p.keyboard.down(d); await p.keyboard.press(k, { delay: 50 }); if (d) await p.keyboard.up(d);
    await p.waitForTimeout(400); await p.waitForFunction(() => { const f = (window as any).wc.stage.session.state.f; return f[0].status === 'idle' && f[1].status === 'idle'; }, null, { timeout: 9000 });
    const log = await p.evaluate(() => (window as any).log as string[]); ok(`Duel, ${d ? d.toUpperCase() + ' + ' : ''}${k.toUpperCase()}`, log.includes(want) && log.length >= 2, log.join(' '));
  }
  await p.context().close();
}
/** Suara yang hanya milik satu petarung: semburan, tahan pukulan, tangkisan, dan gada. */
async function own(me: string, want: string) {
  const p = await open(); await p.getByRole('button', { name: /^Training/ }).click(); await p.getByRole('radiogroup', { name: 'Pilih petarung' }).getByRole('radio', { name: new RegExp(`^${CHARACTERS[me].name}`) }).click();
  await p.getByRole('radio', { name: 'Diam' }).click(); await p.getByRole('button', { name: 'Mulai latihan' }).click(); await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight');
  await p.evaluate(() => { const f = (window as any).wc.stage.session.state.f; f[0].meter = 100; f[0].x = -0.6; f[1].x = 0.6; (window as any).log.length = 0; });
  await p.keyboard.down('l'); await p.waitForFunction(() => (window as any).wc.stage.session.state.f[0].move === 'special'); await p.keyboard.up('l');
  if (want === 'parry' || want === 'armor') await p.evaluate(() => Object.assign((window as any).wc.stage.session.state.f[1], { status: 'attack', move: 'light', t: 0, hitMask: 0 }));
  await p.waitForFunction(() => (window as any).wc.stage.session.state.f[0].status === 'idle', null, { timeout: 9000 });
  const log = await p.evaluate(() => (window as any).log as string[]); ok(`Ciri khas ${CHARACTERS[me].name}`, log.includes(want), log.join(' '));
  await p.context().close();
}
async function world(c: number) {
  const p = await open(questOf('ragnar', c).rivals[0].stage);
  await p.evaluate((c) => { const { story } = (window as any).wc; story.open(); story.begin(); story.select(c); story.explore(); }, c); await p.waitForFunction(() => (window as any).wc.state.screen === 'world');
  await p.waitForTimeout(700); await p.keyboard.down('w'); await p.waitForTimeout(1200); await p.keyboard.up('w');
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, f = x.foes.filter((b: any) => b.camp === 0); x.foes = f; f.forEach((b: any, i: number) => { if (i) b.hp = 0; else b.hp = b.maxHp = 260; }); Object.assign(x.hero, { x: f[0].x + 4, z: f[0].z, hp: 700 }); });
  await p.waitForFunction(() => (window as any).log.includes('tell'), null, { timeout: 15000 });
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, f = x.foes[0]; Object.assign(x.hero, { x: f.x + 1, z: f.z, hp: 1000 }); }); for (let i = 0; i < 12; i++) { await p.keyboard.press('j', { delay: 40 }); await p.waitForTimeout(110); }
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world; x.foes[0].hp = Math.min(x.foes[0].hp, 1); }); for (let i = 0; i < 60 && (await p.evaluate(() => (window as any).wc.stage.roam.session.world.shards[0].state === 'dijaga')); i++) { await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, f = x.foes[0]; if (f.hp > 0) Object.assign(x.hero, { x: f.x + 1, z: f.z, hp: 900 }); }); await p.keyboard.press('j', { delay: 40 }); await p.waitForTimeout(200); }
  await p.waitForFunction(() => (window as any).log.includes('vanish'));
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world; Object.assign(x.hero, { x: x.shards[0].x, z: x.shards[0].z }); }); await p.waitForFunction(() => (window as any).log.includes('shard'));
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world; Object.assign(x.hero, { ...x.region.fruits[0], hp: 300 }); }); await p.waitForFunction(() => (window as any).log.includes('fruit'));
  const want = ['langkah', 'alert', 'tell', 'light', 'freed', 'vanish', 'shard', 'fruit'];
  if (c === 3) { want.push('burn'); await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, q = x.region.pools[0]; Object.assign(x.hero, { x: q.x, z: q.z, hp: 1000 }); }); await p.waitForFunction(() => (window as any).log.includes('burn')); }
  const log = await p.evaluate(() => [...new Set((window as any).log as string[])]); ok(`Wilayah ${c + 1}: semua kejadian bersuara`, want.every((w) => log.includes(w)), log.join(' '));
  await p.evaluate(() => (window as any).wc.actions.pauseWorld(true)); await p.getByRole('button', { name: 'Ke peta' }).click(); await p.locator('.route').waitFor();
  await p.context().close();
}
await Promise.all([(async () => { await duel(); for (const [me, want] of [['komo', 'spit'], ['badra', 'armor'], ['mao', 'parry'], ['king', 'mace'], ['sisik', 'roll']]) await own(me, want); await world(0); })(), (async () => { for (const c of [3, 2, 1]) await world(c); })()]);
const miss = files.filter((f) => !got.has(f));
ok('Semua berkas suara termuat', !miss.length, `${files.length - miss.length} dari ${files.length}${miss.length ? ': ' + miss.join(' ') : ''}`);
ok('Tidak ada error', !bad.length, [...new Set(bad)].slice(0, 3).join(' | '));
await b.close();
process.exit(fail ? 1 : 0);
