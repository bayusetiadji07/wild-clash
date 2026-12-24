/** Penyimpanan guest dan hasil match. Statistik selalu dihitung dari match yang tercatat, jadi tidak bisa menyimpang. */
import type { EndReason, HistoryItem, HistoryPage, Profile } from '@wild-clash/shared';
import type { Db } from './db.ts';
import { log } from './log.ts';

export interface MatchRecord {
  id: string; mode: 'private' | 'quick'; arena: string; reason: EndReason; winner: number; rounds: number[]; startedAt: Date; endedAt: Date;
  players: { guestId: string; name: string; char: string; dealt: number; bestCombo: number }[];
}

/** Hanya boleh ditambah di akhir. Versi yang sudah pernah dirilis tidak diubah. */
const MIGRATIONS = [
  `create table guests (
     id uuid primary key, name text not null, created_at timestamptz not null default now(), last_seen_at timestamptz not null default now())`,
  `create table matches (
     id uuid primary key, seq integer generated always as identity unique, mode text not null, arena text not null, reason text not null,
     winner_slot smallint check (winner_slot in (0, 1)), rounds smallint[] not null, started_at timestamptz not null, ended_at timestamptz not null)`,
  `create table match_players (
     match_id uuid not null references matches (id) on delete cascade, slot smallint not null check (slot in (0, 1)),
     guest_id uuid not null references guests (id), name text not null, character text not null,
     damage integer not null, best_combo integer not null, primary key (match_id, slot))`,
  `create index match_players_guest on match_players (guest_id, match_id)`,
];
const PAGE = 10;

export class Store {
  private pending = new Set<Promise<unknown>>();
  private db: Db;
  private sweep: NodeJS.Timeout;
  /** Jeda sebelum mencoba lagi bila database sedang bermasalah. */
  retryMs = [500, 2000, 8000];

  private constructor(db: Db) {
    this.db = db;
    this.sweep = setInterval(() => void this.forgetIdle().catch((e) => log('db_sweep_failed', { error: String(e) })), 86_400_000).unref();
  }
  static async open(db: Db) {
    await db.tx(async (q) => {
      await q('select pg_advisory_xact_lock(74201)');
      await q('create table if not exists schema_migrations (version integer primary key)');
      const [{ v }] = await q<{ v: number }>('select coalesce(max(version), 0)::int as v from schema_migrations');
      for (let i = v; i < MIGRATIONS.length; i++) { await q(MIGRATIONS[i]); await q('insert into schema_migrations values ($1)', [i + 1]); }
    });
    const s = new Store(db);
    await s.forgetIdle();
    return s;
  }
  async close() { clearInterval(this.sweep); await Promise.allSettled(this.pending); await this.db.close(); }

  /** Mencatat kunjungan dan mengembalikan nama yang tersimpan: database menang atas nama di token lama. */
  async visit(g: { id: string; name: string }): Promise<string> {
    const [r] = await this.db.q<{ name: string }>('insert into guests (id, name) values ($1, $2) on conflict (id) do update set last_seen_at = now() returning name', [g.id, g.name]);
    return r.name;
  }
  async rename(id: string, name: string) {
    await this.db.q('insert into guests (id, name) values ($1, $2) on conflict (id) do update set name = excluded.name, last_seen_at = now()', [id, name]);
  }
  /** Guest yang tidak pernah bertanding dan tokennya sudah lama kedaluwarsa tidak bisa kembali lagi. */
  async forgetIdle() {
    await this.db.q(`delete from guests g where last_seen_at < now() - interval '40 days' and not exists (select 1 from match_players p where p.guest_id = g.id)`);
  }

  /** false = match ini sudah pernah tercatat; tidak ada yang berubah. */
  save(m: MatchRecord): Promise<boolean> {
    return this.db.tx(async (q) => {
      const isNew = (await q(
        'insert into matches (id, mode, arena, reason, winner_slot, rounds, started_at, ended_at) values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (id) do nothing returning id',
        [m.id, m.mode, m.arena, m.reason, m.winner < 0 ? null : m.winner, m.rounds, m.startedAt, m.endedAt])).length === 1;
      if (!isNew) return false;
      // Urutan tetap supaya dua match dengan pemain yang sama tidak saling mengunci.
      for (const p of [...m.players].sort((a, b) => (a.guestId < b.guestId ? -1 : 1))) await q('insert into guests (id, name) values ($1, $2) on conflict (id) do nothing', [p.guestId, p.name]);
      for (const [slot, p] of m.players.entries()) await q('insert into match_players values ($1, $2, $3, $4, $5, $6, $7)', [m.id, slot, p.guestId, p.name, p.char, p.dealt, p.bestCombo]);
      return true;
    });
  }
  /** Dipakai room: tidak menahan permainan, dan mencoba lagi bila gagal. Aman diulang karena ID match unik. */
  record(m: MatchRecord): Promise<void> {
    const run = async () => {
      for (let i = 0; ; i++) {
        try { log('match_saved', { match: m.id, isNew: await this.save(m) }); return; } catch (e) {
          log('match_save_failed', { match: m.id, attempt: i + 1, error: String(e) });
          if (i >= this.retryMs.length) return;
          await new Promise((r) => setTimeout(r, this.retryMs[i]));
        }
      }
    };
    const p = run().finally(() => this.pending.delete(p));
    this.pending.add(p);
    return p;
  }

  async profile(id: string): Promise<Profile | null> {
    const [g] = await this.db.q<{ name: string; created_at: Date }>('select name, created_at from guests where id = $1', [id]);
    if (!g) return null;
    const chars = await this.db.q<{ char: string; total: number; wins: number; draws: number; combo: number; dealt: number }>(
      `select p.character as char, count(*)::int as total, (count(*) filter (where m.winner_slot = p.slot))::int as wins,
              (count(*) filter (where m.winner_slot is null))::int as draws, max(p.best_combo)::int as combo, sum(p.damage)::float8 as dealt
         from match_players p join matches m on m.id = p.match_id
        where p.guest_id = $1 group by p.character order by count(*) desc, max(m.seq) desc`, [id]);
    const sum = (k: 'total' | 'wins' | 'draws' | 'dealt') => chars.reduce((a, c) => a + c[k], 0);
    const total = sum('total'), wins = sum('wins'), draws = sum('draws');
    return {
      name: g.name, since: g.created_at.toISOString(), total, wins, draws, losses: total - wins - draws,
      bestCombo: Math.max(0, ...chars.map((c) => c.combo)), dealt: sum('dealt'),
      chars: chars.map((c) => ({ char: c.char, total: c.total, wins: c.wins })), history: await this.history(id),
    };
  }
  async history(id: string, before?: number): Promise<HistoryPage> {
    type Row = { seq: number; id: string; arena: string; mode: HistoryItem['mode']; reason: EndReason; winner_slot: number | null; rounds: number[]; started_at: Date; ended_at: Date; slot: number;
      my_name: string; my_char: string; my_damage: number; my_combo: number; name: string; char: string; damage: number; combo: number };
    const rows = await this.db.q<Row>(
      `select m.seq, m.id, m.arena, m.mode, m.reason, m.winner_slot, m.rounds, m.started_at, m.ended_at, p.slot,
              p.name as my_name, p.character as my_char, p.damage as my_damage, p.best_combo as my_combo, o.name, o.character as char, o.damage, o.best_combo as combo
         from match_players p join matches m on m.id = p.match_id join match_players o on o.match_id = p.match_id and o.slot <> p.slot
        where p.guest_id = $1 and m.seq < $2 order by m.seq desc limit ${PAGE + 1}`, [id, before ?? 2147483647]);
    const won = (r: Row, slot: number) => r.rounds.filter((w) => w === slot).length;
    return {
      more: rows.length > PAGE,
      items: rows.slice(0, PAGE).map((r) => ({
        seq: r.seq, matchId: r.id, mode: r.mode, arena: r.arena, reason: r.reason, outcome: r.winner_slot === null ? 'draw' : r.winner_slot === r.slot ? 'win' : 'loss',
        endedAt: r.ended_at.toISOString(), seconds: Math.max(0, Math.round((r.ended_at.getTime() - r.started_at.getTime()) / 1000)),
        me: { name: r.my_name, char: r.my_char, dealt: r.my_damage, bestCombo: r.my_combo, rounds: won(r, r.slot) },
        foe: { name: r.name, char: r.char, dealt: r.damage, bestCombo: r.combo, rounds: won(r, 1 - r.slot) },
      })),
    };
  }
}
