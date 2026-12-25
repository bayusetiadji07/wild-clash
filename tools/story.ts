/**
 * Memainkan Petualangan lewat layar, dengan server dimatikan dari sudut pandang browser: menjelajah tiap wilayah,
 * mengambil pecahan lonceng, menantang petarung setempat, masuk gerbang bos, sampai tamat.
 * Penjelajahan dan duelnya dijalankan robot dan dipercepat; menu, dialog, peta, dan hasil ditekan seperti pemain.
 * Pakai: npx tsx tools/story.ts [petarung] [lebar] [tinggi] [wilayah] [alamat]. Butuh server dev (5180).
 * [wilayah] = 0-3 (semua, dari awal), atau bagiannya, misalnya 2-3, supaya bisa dijalankan bersamaan.
 * Dengan SHOTS=1, tiap tahap difoto ke .data/story-shots; lebih lama.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { ARENAS, CHARACTERS } from '@wild-clash/shared';
import { CHAPTERS, STAGES, after, before, epilogue, foeName, prologue, stagesOf } from '../packages/client/src/story/story.ts';
import { questOf } from '../packages/client/src/world/quest.ts';

const hero = process.argv[2] ?? 'pandu', w = Number(process.argv[3] ?? 1280), h = Number(process.argv[4] ?? 730), [from, to] = (process.argv[5] ?? '0-3').split('-').map(Number), url = process.argv[6] ?? 'http://localhost:5180', SHOTS = process.env.SHOTS ? '.data/story-shots' : '', SPEED = 10;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let bad = 0;
const ok = (name: string, v: unknown, info: unknown = '') => { if (!v) { bad++; process.exitCode = 1; } console.log(`${v ? 'LULUS' : 'GAGAL'}  ${name}${info !== '' ? `  (${info})` : ''}`); };
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const touch = w < 1000, ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
await ctx.addInitScript('globalThis.__name = (f) => f');
const first = questOf(hero, from).rivals[0].stage;
await ctx.addInitScript(([hero, first, q]) => {
  localStorage.setItem('wc.settings', JSON.stringify({ quality: q, mute: true }));
  if (first && !localStorage.getItem('wc.story')) localStorage.setItem('wc.story', JSON.stringify({ v: 3, last: hero, level: 'biasa', heroes: { [hero as string]: { stage: first, begun: true, shards: 0 } } }));
}, [hero, first, touch ? 'low' : 'medium']);
await ctx.route('**/api/**', (r) => r.abort());
const p = await ctx.newPage(); p.setDefaultTimeout(45000);
const errors: string[] = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
const shot = async (n: string, wait = 0) => { if (!SHOTS) return; await p.waitForTimeout(wait); await p.screenshot({ path: `${SHOTS}/${hero}-${w}-${n}.png` }); };
const button = (n: RegExp | string) => p.getByRole('button', { name: n });
const name = CHARACTERS[hero].name, stages = stagesOf(hero), saved = () => p.evaluate((c) => JSON.parse(localStorage.getItem('wc.story')!).heroes[c] as { stage: number; shards: number }, hero);

/** Membaca satu adegan sampai habis dan membandingkannya dengan naskah. */
async function read(lines: { text: string }[], how: 'klik' | 'Space' | 'Enter', tag?: string) {
  let same = 0;
  for (const [i, l] of lines.entries()) {
    await p.locator('.talk p').filter({ hasText: l.text }).waitFor(); same++;
    await p.waitForTimeout(200);
    if (tag) await shot(`${tag}-${i}`, 550);
    if (how === 'klik') await button('Lanjut').click(); else await p.keyboard.press(how);
  }
  return same;
}
/** Autopilot duel. `skill` null = diam saja. */
const pilot = (skill: number | null) => p.evaluate(([skill]) => {
  const wc = (window as any).wc, ses = wc.stage.session, AI = ses.ai.constructor, ai = skill === null ? null : new AI(0, skill), u = ses.update.bind(ses);
  wc.input.sample = () => (ai ? ai.input(ses.state) : 0);
  ses.update = (dt: number) => { const ev = []; for (let i = 0; i < 16; i++) ev.push(...u(dt)); return ev; };
}, [skill]);
/** Robot penjelajah berjalan ke tujuan yang tertulis di layar. */
const roam = () => p.evaluate(async ([root, speed]) => {
  const wc = (window as any).wc, { Bot } = await import(/* @vite-ignore */ `/@fs/${root}/tools/worldBot.ts`), { goalOf, questOf } = await import(/* @vite-ignore */ '/src/world/quest.ts' as string);
  const ses = wc.stage.roam.session, bot = new Bot(0.75), u = ses.update.bind(ses), { save, chapter } = wc.state.story, q = questOf(save.last, chapter);
  ses.read = () => { const x = ses.world, mask = x.shards.reduce((m: number, s: any, i: number) => m | (s.state === 'diambil' ? 1 << i : 0), 0); return bot.input(x, goalOf(save.last, q, save.heroes[save.last].stage, mask, x.hero).spot); };
  ses.update = (dt: number) => { const ev = []; for (let i = 0; i < (speed as number); i++) { ev.push(...u(dt)); if (document.querySelector('.ask')) break; } return ev; };
}, [resolve('.').replaceAll('\\', '/'), SPEED] as const);
const world = p.locator('.world'), map = p.locator('.route'), lands = p.locator('.land');
const pos = () => p.evaluate(() => { const r = (window as any).wc.stage.roam, x = r.session.world; return { x: x.hero.x as number, z: x.hero.z as number, y: x.hero.y as number, hp: x.hero.hp as number, look: r.look as number, status: x.hero.status as string, tick: x.tick as number }; });

const t0 = Date.now(), menu = button(/^Petualangan/);
let falls = 0, retries = 0;
await p.goto(url);
await menu.waitFor();
await menu.click();
await p.getByRole('radio', { name: new RegExp(`^${name}`) }).click();
if (!first) {
  await shot('pilih', 900);
  await button(`Mulai sebagai ${name}`).click();
  ok('Pembuka terbaca sampai habis dengan Space', await read(prologue(hero), 'Space', 'pembuka') === prologue(hero).length);
  await world.waitFor();
  ok('Sesudah pembuka langsung menjelajah wilayah pertama', await p.locator('.goal').innerText().then((t) => t.length > 10));
  if (!touch) {
    // Waktu dihitung dalam tick permainan, supaya hasilnya sama di komputer yang sedang sibuk.
    const ticks = async (n: number) => { const t = (await pos()).tick + n; await p.waitForFunction((t) => (window as any).wc.stage.roam.session.world.tick >= t, t); };
    const a = await pos(); await p.keyboard.down('w'); await ticks(42); const run = await pos(); await p.keyboard.up('w');
    const ahead = (run.x - a.x) * Math.sin(a.look) + (run.z - a.z) * Math.cos(a.look);
    await p.keyboard.down('s'); await ticks(30); await p.keyboard.up('s'); const c = await pos();
    await p.keyboard.down('q'); await ticks(24); await p.keyboard.up('q'); const d = await pos();
    ok('Papan ketik: W maju, S mundur, Q memutar kamera', ahead > 1.5 && run.status === 'run' && c.z > run.z + 0.5 && Math.abs(d.look - c.look) > 0.3, `maju ${ahead.toFixed(1)} m`);
    await p.keyboard.press('Space'); await p.waitForFunction(() => (window as any).wc.stage.roam.session.world.hero.y > 0.3); await p.waitForFunction(() => (window as any).wc.stage.roam.session.world.hero.y === 0);
    await p.keyboard.press('j'); await p.waitForFunction(() => (window as any).wc.stage.roam.session.world.hero.status === 'attack');
    ok('Lompat dan pukul di dunia jelajah', true);
    await p.mouse.move(640, 300); await p.mouse.down(); await p.mouse.move(840, 300, { steps: 5 }); await p.mouse.up(); const e = await pos();
    ok('Geser mouse memutar kamera', Math.abs(e.look - d.look) > 0.4);
  }
  await p.keyboard.press('Escape'); const t = (await pos()).tick; await p.waitForTimeout(250); await shot('jeda');
  ok('Jeda menghentikan dunia', (await pos()).tick === t && await button('Ke peta').isVisible());
  await button('Lanjut').click();
  // sengaja tumbang
  await p.evaluate(() => { const x = (window as any).wc.stage.roam.session.world, f = x.foes[0]; Object.assign(x.hero, { x: f.x + 1, z: f.z + 1, hp: 1 }); });
  await p.getByRole('heading', { name: `${name} tumbang` }).waitFor(); await shot('tumbang');
  await button('Bangkit di api unggun').click(); const r = await pos();
  ok('Tumbang lalu bangkit di api unggun dengan HP penuh', r.hp === 1000 && r.z > 40);
} else { await button('Lanjutkan').click(); await map.waitFor(); }

/** Menjelajah sampai tombol yang ditunggu muncul. */
async function explore(label: string) {
  for (;;) {
    await roam();
    const which = await Promise.race([p.locator('.ask').waitFor({ timeout: 90000 }).then(() => 'use', () => 'macet'), p.getByRole('heading', { name: `${name} tumbang` }).waitFor({ timeout: 90000 }).then(() => 'jatuh', () => 'macet')]);
    if (which === 'jatuh') { if (++falls > 12) throw new Error('robot terus tumbang'); await button('Bangkit di api unggun').click(); continue; }
    if (which === 'macet') throw new Error(`robot tidak sampai ke "${label}": ${JSON.stringify(await pos())}, ${await p.locator('.goal').innerText()}`);
    const text = await p.locator('.ask').innerText().catch(() => '');
    if (text.startsWith(label)) return;
    await p.waitForTimeout(300);
  }
}

for (let chapter = from; chapter <= to; chapter++) {
  const q = questOf(hero, chapter), at = ARENAS[CHAPTERS[chapter].arena].name;
  if (chapter || first) {
    await map.waitFor();
    ok(`Peta: ${at} terbuka, wilayah sesudahnya terkunci`, await p.locator('.land[aria-checked=true]').innerText().then((t) => t.startsWith(at)) && await p.locator('.land:disabled').count() === 3 - chapter);
    await shot(`peta${chapter}`, 2500);
    await button('Jelajahi').click();
  }
  for (const i of [...q.rivals.map((r) => r.stage), q.boss]) {
    const st = stages[i], boss = i === q.boss;
    await world.waitFor(); if (i === q.rivals[0].stage) await shot(`wilayah${chapter}`, 2600);
    await explore(boss ? 'Masuk gerbang' : `Tantang ${foeName(st)}`);
    if (boss) ok(`${at}: gerbang baru terbuka setelah tiga pecahan dan lawan setempat kalah`, (await saved()).shards === 7 && (await saved()).stage === i);
    await shot(`jumpa${i + 1}`, 300);
    if (touch) await p.locator('.ask').tap(); else await p.keyboard.press('f');
    const a = await read(before(hero, i), i % 2 ? 'klik' : 'Enter', st.kind === 'foe' && i > 3 ? undefined : `babak${i + 1}`);
    await p.locator('.hud').waitFor();
    const hud = await p.locator('.p1 .line b').textContent(), rules = await p.locator('.rules li').count();
    if (i === 0) { // sengaja kalah dulu
      await pilot(null); await p.getByRole('heading', { name: 'Kalah' }).waitFor(); await shot('kalah');
      ok('Kalah: kemajuan tetap, petunjuk tampil, bisa coba lagi', (await saved()).stage === 0 && await p.getByText('Petunjuk:').isVisible());
      await button('Kembali menjelajah').click(); await world.waitFor(); await p.locator('.ask').waitFor();
      ok('Kembali menjelajah: berdiri di tempat tadi', true);
      if (touch) await p.locator('.ask').tap(); else await p.keyboard.press('f');
      await button('Lewati').click(); await p.locator('.hud').waitFor();
    }
    await p.getByText('Tarung!').waitFor(); await shot(`tarung${i + 1}`, st.rules.includes('wind') ? 4700 : 500);
    for (;;) {
      await pilot(2);
      await p.locator('.modal.result h1').waitFor();
      if (await p.locator('.modal.result h1').textContent() === 'Menang') break;
      if (++retries > 6) throw new Error(`duel ${i + 1} tidak kunjung dimenangkan autopilot`);
      await button('Coba lagi').click(); await p.locator('.modal.result').waitFor({ state: 'detached' });
    }
    await button('Lanjut cerita').click();
    const z = await read(after(hero, i), 'klik', st.kind !== 'foe' || i === 1 ? `sesudah${i + 1}` : undefined), s = await saved();
    ok(`Duel ${i + 1}, ${foeName(st)}`, hud === foeName(st) && rules === st.rules.length && s.stage === i + 1 && (boss ? s.shards === 0 : true), `${a + z} kalimat, aturan: ${st.rules.join(', ') || 'tidak ada'}`);
    if (chapter === from && i === q.rivals[0].stage) { // tutup dan buka lagi di tengah wilayah
      await world.waitFor(); await p.waitForTimeout(400); const mask = (await saved()).shards;
      await p.reload(); await menu.waitFor(); await menu.click(); await button('Lanjutkan').click(); await map.waitFor();
      const n = mask.toString(2).replaceAll('0', '').length;
      ok('Dimuat ulang: duel dan pecahan yang sudah didapat tersimpan', await p.getByText(`Pecahan lonceng: ${n} dari 3`).isVisible() && await p.locator('.tasks .ok').count() >= 1, `${n} pecahan`);
      await button('Jelajahi').click();
    }
  }
}
if (to === 3) {
  ok('Penutup terbaca sampai habis', await read(epilogue(hero), 'klik', 'penutup') === epilogue(hero).length);
  await map.waitFor(); await shot('tamat', 3000);
  ok('Tamat: semua wilayah terbuka dan bisa diulang', await p.locator('.land:disabled').count() === 0 && await button('Lihat penutup').isEnabled() && await button('Jelajahi lagi').isEnabled());
  await lands.nth(1).click(); await button('Jelajahi lagi').click(); await world.waitFor(); await p.waitForTimeout(300);
  await button('Menu penjelajahan').click(); await button('Ke peta').click(); await map.waitFor();
  ok('Keluar dari wilayah kembali ke peta, kemajuan utuh', (await saved()).stage === STAGES);
  await button('Ulang dari awal').click(); await button('Hapus').click(); await button(`Mulai sebagai ${name}`).waitFor();
  ok('Ulang dari awal menghapus kemajuan petarung ini', (await saved()).stage === 0);
  await button('Kembali').click(); await button(/^Training/).click(); await button('Mulai latihan').click(); await p.getByText('Tarung!').waitFor();
  ok('Training sesudahnya bersih dari cerita', await p.locator('.rules').count() === 0 && await p.evaluate(() => { const { stage, input } = (window as any).wc; return stage.session.rules.length === 0 && !stage.fighters[1].shade && !stage.roam && !input.roaming && stage.scene.activeCamera.fov === 0.62; }));
}
ok('Tidak ada error', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${bad ? 'ADA YANG GAGAL' : 'Semua lulus'}, ${Math.round((Date.now() - t0) / 1000)} dtk, robot tumbang ${falls} kali, duel diulang ${retries} kali`);
await b.close();
