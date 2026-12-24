/**
 * Build selain build utama. Ditulis ke .data, jadi build yang sedang dimainkan tidak tersentuh.
 *   e2e       membuka window.wc untuk tes browser. Jangan dipublikasikan.
 *   training  hanya mode lawan AI, untuk hosting statis seperti Vercel. Isinya langsung dalam format
 *             Vercel Build Output, siap dikirim dengan `vercel deploy --prebuilt --prod`.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';

const kind = process.argv[2];
if (kind !== 'e2e' && kind !== 'training') throw new Error('Pakai: build-variant.ts <e2e|training>');
process.env[kind === 'e2e' ? 'VITE_E2E' : 'VITE_ONLINE'] = kind === 'e2e' ? '1' : '0';
const out = resolve('.data/training/.vercel/output');
await build({ root: 'packages/client', logLevel: 'warn', build: { outDir: kind === 'e2e' ? resolve('.data/e2e-dist') : `${out}/static`, emptyOutDir: true } });
if (kind === 'training') writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    // Nama berkas hasil Vite memuat hash, jadi aman disimpan selamanya. GLB tidak, sehingga selalu diperiksa ulang.
    { src: '/assets/.+-[\\w-]{8}\\.(js|css|woff2?)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/(.*)', headers: { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }, continue: true },
    { handle: 'filesystem' },
  ],
}, null, 2));
