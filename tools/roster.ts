/**
 * Uji penerimaan M6: tiap petarung dan arena dipilih lewat menu Training, lalu semua jurusnya dikeluarkan dengan keyboard.
 * Pakai: npx tsx tools/roster.ts [jumlah halaman serentak] [petarung,petarung]. Butuh server dev (5180).
 */
import { chromium } from 'playwright-core';
import { ARENAS, ARENA_IDS, CHARACTERS, CHARACTER_IDS, MOVE_IDS } from '@wild-clash/shared';

/** Arah yang ditahan, lalu tombol; sama dengan daftar di layar Petarung. */
const KEY: Record<string, [string, string]> = { light: ['', 'j'], light2: ['', 'j'], heavy: ['', 'k'], low: ['s', 'j'], sweep: ['s', 'k'], rise: ['w', 'j'], air: ['', 'j'], airKick: ['w', 'k'], special: ['', 'l'], ultimate: ['', 'u'], grab: ['', 'i'], throw: ['', 'i'] };
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const jobs = CHARACTER_IDS.map((me, i) => ({ me, foe: CHARACTER_IDS[(i + 3) % CHARACTER_IDS.length], arena: ARENA_IDS[i % ARENA_IDS.length], quality: i % 2 ? 'low' : 'medium' })).filter((j) => !process.argv[3] || process.argv[3].split(',').includes(j.me));
let bad = 0;
async function play({ me, foe, arena, quality }: (typeof jobs)[number]) {
  const c = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await c.newPage(), errors: string[] = [];
  p.setDefaultTimeout(45000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.addInitScript((q) => localStorage.setItem('wc.settings', JSON.stringify({ quality: q })), quality);
  await p.goto(process.env.URL ?? 'http://localhost:5180');
  await p.getByRole('button', { name: /^Training/ }).click();
  await p.getByRole('radiogroup', { name: 'Pilih petarung' }).getByRole('radio', { name: new RegExp(`^${CHARACTERS[me].name}`) }).click();
  await p.getByRole('radio', { name: ARENAS[arena].name }).click();
  await p.getByRole('radiogroup', { name: 'Petarung AI' }).getByRole('radio', { name: CHARACTERS[foe].name }).click();
  await p.getByRole('radio', { name: 'Diam' }).click();
  await p.getByRole('button', { name: 'Mulai latihan' }).click();
  await p.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight');
  const seen = await p.evaluate(() => { const s = (window as any).wc.stage; return { me: s.fighters[0].char, foe: s.fighters[1].char, arena: s.arena.id }; });
  // Jurus dicatat dari tiap pembaruan simulasi, supaya tidak terlewat saat gambar tersendat.
  await p.evaluate(() => { const w = window as any, s = w.wc.stage.session, u = s.update.bind(s); w.out = new Set(); s.update = (dt: number) => { const e = u(dt), m = s.state.f[0].move; if (m) w.out.add(m); if (w.again && m === 'light' && s.state.f[0].contact) { w.again = false; for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code: 'KeyJ', bubbles: true, cancelable: true })); } return e; }; });
  const done: string[] = [];
  for (const m of MOVE_IDS) {
    // Meter diisi langsung; yang diuji adalah jurusnya keluar, bukan cara mengumpulkan meter.
    await p.evaluate((near) => { const f = (window as any).wc.stage.session.state.f; f[0].meter = 100; f[0].hp = f[1].hp = 1000; f[0].x = -near; f[1].x = near; (window as any).out.clear(); }, m === 'throw' ? 0.45 : 0.6); // cengkeraman terpendek menjangkau 1,06 m
    if (m === 'air') { await p.keyboard.press('w', { delay: 60 }); await p.waitForFunction(() => (window as any).wc.stage.session.state.f[0].y > 0.3, null, { polling: 'raf', timeout: 4000 }).catch(() => {}); }
    if (m === 'light2') await p.evaluate(() => { (window as any).again = true; }); // tekanan kedua dikirim tepat saat pukulan pertama mengenai
    const out = p.waitForFunction((id) => (window as any).out.has(id), m, { timeout: 4000 }).then(() => true, () => false);
    const [dir, key] = KEY[m];
    if (dir) await p.keyboard.down(dir);
    await p.keyboard.press(key, { delay: 50 });
    if (dir) await p.keyboard.up(dir);
    if (await out) done.push(m);
    await p.waitForFunction(() => { const f = (window as any).wc.stage.session.state.f; return f[0].status === 'idle' && f[0].y <= 0 && ['idle', 'block'].includes(f[1].status); }, null, { timeout: 12000 }).catch(() => {});
  }
  const pass = seen.me === me && seen.foe === foe && seen.arena === arena && done.length === MOVE_IDS.length && !errors.length;
  if (!pass) bad++;
  console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${CHARACTERS[me].name} melawan ${CHARACTERS[foe].name} di ${ARENAS[arena].name}, kualitas ${quality}: ${done.length}/${MOVE_IDS.length} jurus keluar${errors.length ? `, galat: ${errors.slice(0, 2).join(' | ')}` : ''}${done.length < MOVE_IDS.length ? `, tidak keluar: ${MOVE_IDS.filter((m) => !done.includes(m)).join(', ')}` : ''}`);
  await c.close();
}
await Promise.all(Array.from({ length: Number(process.argv[2] ?? 3) }, async () => { for (let j; (j = jobs.shift());) await play(j).catch((e) => { bad++; console.log('GAGAL', e.message.split('\n')[0]); }); }));
await b.close();
process.exit(bad ? 1 : 0);
