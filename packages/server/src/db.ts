/**
 * Satu dialek SQL, dua cara menjalankan: server PostgreSQL lewat DATABASE_URL, atau PGlite
 * (PostgreSQL yang tertanam di proses ini) dengan data di folder lokal.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { log } from './log.ts';

export type Query = <T>(sql: string, params?: unknown[]) => Promise<T[]>;
export interface Db { q: Query; tx<T>(f: (q: Query) => Promise<T>): Promise<T>; close(): Promise<void> }

export function postgres(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 10_000 });
  pool.on('error', (e) => log('db_idle_error', { error: e.message })); // tanpa ini, database yang restart ikut menjatuhkan server
  return {
    q: async (sql, params) => (await pool.query(sql, params)).rows,
    async tx(f) {
      const c = await pool.connect();
      let broken: Error | undefined;
      try {
        await c.query('begin');
        const r = await f(async (sql, params) => (await c.query(sql, params)).rows);
        await c.query('commit');
        return r;
      } catch (e) { await c.query('rollback').catch((x: Error) => { broken = x; }); throw e; }
      finally { c.release(broken); }
    },
    close: () => pool.end(),
  };
}

/** dir kosong = hanya di memori (tes). */
export async function embedded(dir?: string): Promise<Db> {
  const unlock = dir ? await lock(dir) : () => {};
  if (dir) mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(dir);
  return {
    q: async (sql, params) => (await db.query(sql, params)).rows as never,
    tx: (f) => db.transaction((t) => f(async (sql, params) => (await t.query(sql, params)).rows as never)),
    async close() { await db.close(); unlock(); },
  };
}

/** PGlite tidak mengunci foldernya; dua proses di folder yang sama merusak data. Pipa ini lepas sendiri bila proses mati. */
function lock(dir: string): Promise<() => void> {
  const id = `wild-clash-${createHash('sha256').update(resolve(dir).toLowerCase()).digest('hex').slice(0, 24)}`;
  const path = process.platform === 'win32' ? `\\\\.\\pipe\\${id}` : process.platform === 'linux' ? `\0${id}` : null;
  if (!path) return Promise.resolve(() => {});
  return new Promise((ok, fail) => {
    const s = createServer((c) => c.destroy());
    s.once('error', () => fail(new Error(`Folder data ${dir} sedang dipakai server lain. Matikan server itu dulu.`)));
    s.listen(path, () => { s.unref(); ok(() => s.close()); });
  });
}

export function openDb(): Promise<Db> | Db {
  if (process.env.DATABASE_URL) return postgres(process.env.DATABASE_URL);
  if (process.env.DATA_DIR) return embedded(join(process.env.DATA_DIR, 'db'));
  if (process.env.NODE_ENV === 'production') throw new Error('Isi DATABASE_URL, atau DATA_DIR ke folder yang tidak terhapus saat deploy');
  return embedded(join(dirname(fileURLToPath(import.meta.url)), '../../../.data/db'));
}
