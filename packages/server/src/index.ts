import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { sign } from './guest.ts';
import { log } from './log.ts';
import { Store } from './store.ts';

sign({ id: '', name: '' }); // konfigurasi rahasia yang salah harus gagal saat start, bukan saat pemain pertama datang
const port = Number(process.env.PORT ?? 2567);
const store = await Store.open(await openDb());
await createApp(store).listen(port);
log('server_listening', { port, db: process.env.DATABASE_URL ? 'postgres' : 'pglite' });
