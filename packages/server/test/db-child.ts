/** Proses terpisah untuk uji mati paksa: simpan satu match, kabari induk, lalu diam sampai dibunuh. */
import { embedded } from '../src/db.ts';
import { Store } from '../src/store.ts';
const m = JSON.parse(process.argv[3]);
const s = await Store.open(await embedded(process.argv[2]));
await s.save({ ...m, startedAt: new Date(m.startedAt), endedAt: new Date(m.endedAt) });
process.send!('tersimpan');
setInterval(() => {}, 1000);
