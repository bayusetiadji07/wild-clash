/**
 * Uji dua browser sungguhan (proses terpisah) lewat UI. Browser B melewati proxy yang menunda tiap arah.
 * Pakai: npm run build:e2e, lalu npx tsx tools/e2e.ts <match|flow> [delay ms]
 */
import { mkdirSync } from 'node:fs';
import net from 'node:net';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { unpackMatch } from '@wild-clash/shared';

const PART = process.argv[2] === 'flow' ? 'flow' : 'match', DELAY = Number(process.argv[3] ?? 80), PORT = PART === 'flow' ? 2794 : 2790, SHOTS = process.env.SHOTS ?? '.data/e2e';
mkdirSync(SHOTS, { recursive: true });
process.env.LOG = 'off';
process.env.WC_DIST ??= resolve('.data/e2e-dist');
const { createApp } = await import('../packages/server/src/app.ts');
const { embedded } = await import('../packages/server/src/db.ts');
const { Store } = await import('../packages/server/src/store.ts');
const store = await Store.open(await embedded());
await createApp(store).listen(PORT);
net.createServer({ allowHalfOpen: true }, (c) => {
  const s = net.connect({ port: PORT, host: '127.0.0.1', allowHalfOpen: true });
  const lag = (from: net.Socket, to: net.Socket) => {
    const q: { at: number; d: Buffer | null }[] = []; // satu antrean: urutan byte pasti terjaga
    let busy = false;
    const pump = () => {
      while (q.length && q[0].at <= Date.now()) { const { d } = q.shift()!; if (d) to.write(d); else to.end(); }
      busy = q.length > 0;
      if (busy) setTimeout(pump, Math.max(1, q[0].at - Date.now()));
    };
    const put = (d: Buffer | null) => { q.push({ at: Date.now() + DELAY + Math.random() * DELAY * 0.25, d }); if (!busy) { busy = true; setTimeout(pump, DELAY); } };
    from.on('data', put); from.on('end', () => put(null));
    from.on('error', () => to.destroy());
  };
  c.setNoDelay(); s.setNoDelay(); lag(c, s); lag(s, c);
}).listen(PORT + 1);

/** Tiap bagian memakai konten yang berbeda: match = isi terbaru, flow = isi sebelumnya. */
const [ME, FOE, ARENA] = PART === 'match' ? ['Krok', 'Pandu', 'Frozen Mountain'] : ['Brutus', 'Kitsune', 'Lava Kingdom'];
const errors: string[] = [];
const open = async (who: string, port: number) => {
  const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  await p.addInitScript(() => localStorage.setItem('wc.settings', JSON.stringify({ quality: 'low', mute: true })));
  await p.goto(`http://localhost:${port}`);
  try { await p.getByRole('button', { name: /Quick Match/ }).waitFor({ timeout: 30000 }); } catch {
    console.log(`GAGAL  ${who} tidak sampai ke menu`, await p.evaluate(() => { const s = (window as any).wc?.state; return s && { screen: s.screen, progress: s.progress, bootError: s.bootError, guestError: s.guestError, hidden: document.hidden }; }), errors);
    process.exit(1);
  }
  return { p, b };
};
const ok = (name: string, v: unknown, info = '') => { console.log(`${v ? 'LULUS' : 'GAGAL'}  ${name}${info ? `  (${info})` : ''}`); if (!v) process.exitCode = 1; };
const dbg = (p: Page) => p.evaluate(() => { const w = (window as any).wc, s = w.stage.session; return s ? { ...s.debug(), fps: w.stage.fps, ping: w.state.ping } : null; });
const btn = (p: Page, n: string | RegExp) => p.getByRole('button', { name: n });
const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(0)} dtk`;

const [A, B] = await Promise.all([open('A', PORT), open('B', PORT + 1)]);
const a = A.p, b = B.p;
await btn(a, /Private Room/).click(); await btn(a, 'Buat room').click();
const code = (await a.locator('.share b').textContent())!;
await btn(b, /Private Room/).click(); await b.getByLabel('Kode room').fill(code.toLowerCase()); await btn(b, 'Gabung').click();
await a.getByText('Pilih petarung lalu tekan Siap').waitFor();
await b.locator('.players li').nth(1).waitFor({ timeout: 8000 });
const seats = async (p: Page) => (await p.locator('.players li').allInnerTexts()).join(' / ').replace(/\s+/g, ' ');
const names = await Promise.all([a, b].map((p) => p.evaluate(() => (window as any).wc.state.lobby?.players?.map((x: any) => x?.name))));
ok('Private Room: B masuk dengan kode dari A', !/Kosong/.test(await seats(a) + await seats(b)) && names[0]?.filter(Boolean).length === 2 && JSON.stringify(names[0]) === JSON.stringify(names[1]), `${code}: ${JSON.stringify(names)}`);
const radio = (p: Page, n: string | RegExp) => p.getByRole('radio', { name: n });
await radio(a, new RegExp(`^${ME}`)).click(); await radio(b, new RegExp(`^${FOE}`)).click(); await radio(a, ARENA).click();
await b.getByText(`Arena: ${ARENA}, dipilih host`).waitFor({ timeout: 8000 });
ok('Host memilih arena; pemain lain melihatnya dan tidak bisa mengubahnya', await radio(b, ARENA).count() === 0);
if (PART === 'match') { await b.waitForTimeout(2500); await b.screenshot({ path: `${SHOTS}/lobi-b.png` }); }
await btn(a, 'Siap').click(); await btn(b, 'Siap').click();
await btn(a, 'Mulai match').click();
await Promise.all([a.locator('.battle').waitFor({ timeout: 20000 }), b.locator('.battle').waitFor({ timeout: 20000 })]);
await a.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight', null, { timeout: 15000 });
const stageOf = (p: Page) => p.evaluate(() => { const s = (window as any).wc.stage; return `${s.arena.id}: ${s.session.state.f.map((f: any) => f.char).join(' vs ')}`; });
const [sa, sb] = await Promise.all([stageOf(a), stageOf(b)]);
ok('Kedua browser masuk match yang sama', sa === sb && sa.startsWith(ARENA.toLowerCase().replace(' ', '-')) && [ME, FOE].every((n) => sa.includes(n.toLowerCase())), `${sa}, ${at()}`);

if (PART === 'match') {
// Rekam state per tick di kedua sisi: HP terkonfirmasi harus cocok.
const record = () => { const w = window as any, n = w.wc.net, prev = n.onSnap; w.log = {}; n.onSnap = (s: any) => { w.log[s.s[0]] = s.s; prev(s); }; };
await a.evaluate(record); await b.evaluate(record);
const fightAt = Date.now();
let shot = false;
const held = new Set<string>();
const hold = async (p: Page, k: string, on: boolean) => { if (on !== held.has(k)) { on ? held.add(k) : held.delete(k); await (on ? p.keyboard.down(k) : p.keyboard.up(k)); } };
const ping: number[] = [], fps: number[] = [], pend: number[] = [];
for (let i = 0; Date.now() - fightAt < 100000; i++) {
  const d = await dbg(a);
  if (!d || await a.locator('.result').count()) break;
  const s = unpackMatch(d.packed), near = Math.abs(s.f[1].x - s.f[0].x) < 1.05;
  await hold(a, s.f[1].x > s.f[0].x ? 'd' : 'a', !near && s.phase === 'fight');
  if (near) { await hold(a, 'd', false); await hold(a, 'a', false); await a.keyboard.press(['j', 'j', 'k', 'l', 'j', 'k', 'u'][i % 7], { delay: 25 }); }
  if (i % 9 === 0) await b.keyboard.press(['j', 'l', 'w'][(i / 9) % 3], { delay: 25 });
  if (i % 5 === 0) { const e = await dbg(b); if (e) { ping.push(e.ping); fps.push(e.fps); pend.push(e.pending); } }
  if (!shot && s.f[1].hp < 700) { shot = true; await Promise.all([a.screenshot({ path: `${SHOTS}/match-a.png` }), b.screenshot({ path: `${SHOTS}/match-b.png` })]); }
}
await Promise.all([a.locator('.result').waitFor({ timeout: 20000 }), b.locator('.result').waitFor({ timeout: 20000 })]);
const [ra, rb] = [await a.locator('.result h1').textContent(), await b.locator('.result h1').textContent()];
const table = async (p: Page) => (await p.locator('.result table').innerText()).replace(/\s+/g, ' ');
const [ta, tb] = [await table(a), await table(b)];
ok('Match sampai KO, hasil saling melengkapi', (ra === 'Menang' && rb === 'Kalah') || (ra === 'Kalah' && rb === 'Menang'), `A ${ra}, B ${rb}, ${at()}`);
ok('Tabel hasil identik di kedua browser', ta === tb, ta);
const [la, lb] = await Promise.all([a, b].map((p) => p.evaluate(() => (window as any).log as Record<string, number[]>)));
const common = Object.keys(la).filter((k) => lb[k]);
ok('State server per tick identik di kedua browser', common.length > 300 && common.every((k) => JSON.stringify(la[k]) === JSON.stringify(lb[k])), `${common.length} snapshot dibandingkan`);
const med = (v: number[]) => v.sort((x, y) => x - y)[v.length >> 1];
console.log(`       B: ping median ${med(ping)} ms, input belum diakui ${med(pend)} tick, FPS median ${Math.round(med(fps))}`);
await a.screenshot({ path: `${SHOTS}/result-a.png` });
const [r1, d1] = [ta.match(/(\d+) Ronde (\d+)/)!, ta.match(/(\d+) Damage (\d+)/)!];
await btn(a, 'Menu utama').click(); await btn(a, /Profil/).click(); await a.locator('.log li').waitFor();
const line = (await a.locator('.log li').innerText()).replace(/\s+/g, ' ');
ok('Riwayat sama dengan tabel hasil', line.startsWith(ra!) && line.includes(`${r1[1]}–${r1[2]}`) && line.replaceAll('.', '').includes(`${d1[1]} damage`) && line.includes(ARENA) && line.includes(ME), line);
} else {
await a.keyboard.press('Escape'); await btn(a, 'Menyerah').click();
await Promise.all([a, b].map((p) => p.locator('.result').waitFor()));
await btn(a, 'Rematch').click(); await b.getByText(/mengajak rematch/).waitFor(); await btn(b, 'Rematch').click();
await a.waitForFunction(() => (window as any).wc.stage.session?.state.phase === 'fight' && !(window as any).wc.state.result, null, { timeout: 20000 });
ok('Rematch dengan persetujuan keduanya', true, at());
await b.reload();
await a.getByText(/terputus/).waitFor({ timeout: 8000 });
ok('Refresh B: A melihat match dijeda', true);
await b.locator('.battle').waitFor({ timeout: 30000 });
await a.getByText(/terputus/).waitFor({ state: 'detached', timeout: 8000 });
const x = (await dbg(b))!.tick; await b.waitForTimeout(700);
ok('B kembali ke match yang sama dan berjalan', (await dbg(b))!.tick > x + 20, at());
await b.keyboard.press('Escape'); await btn(b, 'Menyerah').click();
await a.locator('.result').waitFor();
ok('Menyerah mengakhiri match', (await a.locator('.result h1').textContent()) === 'Menang');
await btn(a, 'Menu utama').click(); await btn(b, 'Menu utama').click();

const tally = async (p: Page) => { await p.locator('.tally').waitFor(); return (await p.locator('.tally dd').allInnerTexts()).join('/'); };
const rows = async (p: Page) => (await p.locator('.log li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
await Promise.all([a, b].map((p) => btn(p, /Profil/).click()));
const [pa, pb, ha, hb] = [await tally(a), await tally(b), await rows(a), await rows(b)];
ok('Profil: dua match tadi tercatat di kedua pemain', pa === '2/1/1/0' && pb === '2/1/1/0' && /^Menang .*lawan menyerah/.test(ha[0]) && /^Kalah .*kamu menyerah/.test(ha[1]) && /^Kalah/.test(hb[0]) && /^Menang/.test(hb[1]), `${pa}; ${ha.join(' | ')}`);
const again = await (await A.b.newContext({ viewport: { width: 960, height: 540 }, storageState: await a.context().storageState() })).newPage();
await again.goto(`http://localhost:${PORT}`); await btn(again, /Profil/).click();
ok('Sesi browser baru membuka profil yang sama', await tally(again) === pa && JSON.stringify(await rows(again)) === JSON.stringify(ha));
await again.context().close();
const ids = await Promise.all([a, b].map((p) => p.evaluate(() => { const g = (window as any).wc.state.guest; return { guestId: g.id, name: g.name }; })));
for (let i = 0; i < 12; i++) await store.save({ id: crypto.randomUUID(), mode: 'quick', arena: 'jungle-temple', reason: 'ko', winner: i % 3 ? 0 : -1, rounds: i % 3 ? [0, 1, 0] : [-1, -1, -1, -1, -1], startedAt: new Date(Date.now() - 95_000), endedAt: new Date(), players: ids.map((g, k) => ({ ...g, char: k || i > 8 ? 'fenrir' : 'ragnar', dealt: 2345, bestCombo: 5 })) });
await btn(a, 'Kembali').click(); await btn(a, /Profil/).click(); await a.locator('.log li').nth(9).waitFor();
await a.screenshot({ path: `${SHOTS}/profil.png` });
for (const [n, width, height] of [['mendatar', 844, 390], ['tegak', 390, 844]] as const) { await a.setViewportSize({ width, height }); await a.screenshot({ path: `${SHOTS}/profil-${n}.png` }); }
await a.setViewportSize({ width: 960, height: 540 });
await btn(a, 'Muat lebih banyak').click(); await a.locator('.log li').nth(13).waitFor();
ok('Riwayat panjang dimuat bertahap', await a.locator('.log li').count() === 14 && await btn(a, 'Muat lebih banyak').count() === 0, await tally(a));
await btn(a, 'Kembali').click(); await btn(b, 'Kembali').click();
await a.setViewportSize({ width: 844, height: 390 }); await a.screenshot({ path: `${SHOTS}/menu-mendatar.png` }); await a.setViewportSize({ width: 960, height: 540 });

await btn(a, /Quick Match/).click(); await a.getByText('Mencari lawan').waitFor();
await btn(a, 'Batalkan').click(); await btn(a, /Quick Match/).waitFor();
ok('Quick Match bisa dibatalkan', true);
await btn(a, /Quick Match/).click(); await a.getByText('Mencari lawan').waitFor(); await btn(b, /Quick Match/).click();
await Promise.all([a, b].map((p) => p.getByText('Lawan ditemukan').waitFor({ timeout: 10000 })));
await a.screenshot({ path: `${SHOTS}/quick-lobby.png` });
await btn(a, 'Siap').click(); await btn(b, 'Siap').click();
await Promise.all([a, b].map((p) => p.locator('.battle').waitFor({ timeout: 20000 })));
ok('Quick Match memasangkan dua pemain dan mulai otomatis', true, at());
}
ok('Tidak ada error console', errors.length === 0, errors.slice(0, 4).join(' | '));
await Promise.all([A.b.close(), B.b.close()]);
process.exit();
