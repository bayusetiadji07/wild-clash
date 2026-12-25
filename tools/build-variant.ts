/**
 * Build selain build utama. Ditulis ke .data, jadi build yang sedang dimainkan tidak tersentuh.
 *   e2e       membuka window.wc untuk tes browser. Jangan dipublikasikan.
 *   training  versi tanpa server game, untuk Vercel: lawan AI, Petualangan, dan HP vs HP. Isinya langsung dalam format
 *             Vercel Build Output, siap dikirim dengan `vercel deploy --prebuilt --prod`.
 *   phone     isi yang sama dengan training, ditambah window.wc untuk tools/phone.ts. Jangan dipublikasikan.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';

const kind = process.argv[2], OUT: Record<string, string> = { e2e: '.data/e2e-dist', phone: '.data/phone-dist/static', training: '.data/training/.vercel/output/static' };
if (!OUT[kind]) throw new Error('Pakai: build-variant.ts <e2e|training|phone>');
if (kind !== 'training') process.env.VITE_E2E = '1';
if (kind !== 'e2e') process.env.VITE_ONLINE = '0';
const outDir = resolve(OUT[kind]);
await build({ root: 'packages/client', logLevel: 'warn', build: { outDir, emptyOutDir: true } });
if (kind !== 'e2e') {
  // Titik temu HP lawan HP: satu berkas tanpa node_modules. Singapura paling dekat ke Indonesia.
  const func = resolve(outDir, '../functions/api/meet.func');
  rmSync(func, { recursive: true, force: true });
  await build({ configFile: false, logLevel: 'warn', ssr: { noExternal: true }, build: { ssr: resolve('packages/server/src/meet.vercel.ts'), outDir: func, copyPublicDir: false, minify: false, rollupOptions: { output: { entryFileNames: 'index.mjs' } } } });
  writeFileSync(`${func}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 10, regions: ['sin1'] }, null, 2));
}
if (kind === 'training') writeFileSync(resolve(outDir, '../config.json'), JSON.stringify({
  version: 3,
  routes: [
    // Nama berkas hasil Vite memuat hash, jadi aman disimpan selamanya. GLB tidak, sehingga selalu diperiksa ulang.
    { src: '/assets/.+-[\\w-]{8}\\.(js|css|woff2?)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/(.*)', headers: { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }, continue: true },
    { handle: 'filesystem' },
  ],
}, null, 2));
