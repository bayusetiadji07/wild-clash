/** Build khusus tes browser: membuka window.wc dan ditulis ke .data, terpisah dari build yang dimainkan. */
import { resolve } from 'node:path';
import { build } from 'vite';
process.env.VITE_E2E = '1';
await build({ root: 'packages/client', logLevel: 'warn', build: { outDir: resolve('.data/e2e-dist'), emptyOutDir: true } });
