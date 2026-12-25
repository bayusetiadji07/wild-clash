import { ARENAS, CHARACTERS, type HistoryItem, type HistoryPage, type Profile } from '@wild-clash/shared';
import { useEffect, useState } from 'react';
import { actions, useApp } from '../app.ts';
import { Btn, GuestTag, Head } from './App.tsx';

const WORD = { win: 'Menang', loss: 'Kalah', draw: 'Seri' } as const;
const MODE = { quick: 'Quick Match', private: 'Private Room', lan: 'VS Lokal', phone: 'HP vs HP' } as const;
const when = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const num = new Intl.NumberFormat('id-ID');
const charName = (id: string) => CHARACTERS[id]?.name ?? id;
const lasted = (s: number) => (s < 60 ? `${s} dtk` : `${Math.floor(s / 60)} mnt ${s % 60} dtk`);
const why = (h: HistoryItem) => (h.reason === 'surrender' ? (h.outcome === 'win' ? 'lawan menyerah' : 'kamu menyerah') : h.reason === 'disconnect' ? (h.outcome === 'win' ? 'lawan terputus' : 'kamu terputus') : null);

export function ProfileScreen() {
  const { guest } = useApp();
  const [p, setP] = useState<Profile | null>(null), [log, setLog] = useState<HistoryPage | null>(null);
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [tick, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setErr(null);
    actions.profile().then((r) => { if (live) { setP(r); setLog(r.history); } }, (e: Error) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [tick]);
  const more = async () => {
    if (!log?.items.length) return;
    setBusy(true); setErr(null);
    try { const n = await actions.history(log.items.at(-1)!.seq); setLog({ items: [...log.items, ...n.items], more: n.more }); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <main className="panel profile">
      <Head title="Profil" onBack={() => actions.go('menu')} />
      <section><GuestTag />{p && <p>Bermain sejak {day.format(new Date(p.since))}.</p>}</section>
      {!p && !err && <p role="status">Memuat statistik…</p>}
      {p && <>
        <section><h2>Match online</h2>
          <dl className="tally">
            <div><dt>Main</dt><dd>{num.format(p.total)}</dd></div><div className="w"><dt>Menang</dt><dd>{num.format(p.wins)}</dd></div>
            <div className="l"><dt>Kalah</dt><dd>{num.format(p.losses)}</dd></div><div><dt>Seri</dt><dd>{num.format(p.draws)}</dd></div>
          </dl>
          {p.total > 0 && <p>Menang {Math.round((p.wins / p.total) * 100)}% dari semua match. Combo terbaik {p.bestCombo} hit. Total damage {num.format(p.dealt)}.</p>}
        </section>
        {p.chars.length > 0 && <section><h2>Petarung favorit: {charName(p.chars[0].char)}</h2>
          {p.chars.map((c) => <div key={c.char} className={`use ${c.char}`}><span>{charName(c.char)}</span><div><i style={{ width: `${(c.total / p.chars[0].total) * 100}%` }} /></div><span>{c.total} main, {c.wins} menang</span></div>)}
        </section>}
        <section><h2>Riwayat</h2>
          {!log?.items.length ? <p>Belum ada match online. Mainkan VS Lokal, Quick Match, atau Private Room, lalu hasilnya muncul di sini. Training tidak dihitung.</p>
            : <ol className="log">{log.items.map((h) => (
              <li key={h.matchId} className={h.outcome}>
                <b>{WORD[h.outcome]}</b><span>{charName(h.me.char)} lawan {h.foe.name} ({charName(h.foe.char)})</span>
                <span className="score" aria-label={`Ronde ${h.me.rounds} lawan ${h.foe.rounds}`}>{h.me.rounds}–{h.foe.rounds}</span>
                <small>{[when.format(new Date(h.endedAt)), MODE[h.mode], ARENAS[h.arena]?.name ?? h.arena, lasted(h.seconds), `${num.format(h.me.dealt)} damage`, why(h)].filter(Boolean).join(' · ')}</small>
              </li>))}</ol>}
          {log?.more && <Btn disabled={busy} onClick={more}>{busy ? 'Memuat…' : 'Muat lebih banyak'}</Btn>}
        </section>
      </>}
      {err && <section><p className="bad" role="alert">{err}</p>{!p && <Btn onClick={() => retry(tick + 1)}>Coba lagi</Btn>}</section>}
      {guest && <p>Statistik tersimpan di server dan terikat ke browser ini. Menghapus data browser berarti kehilangan akses ke profil ini.</p>}
    </main>
  );
}
