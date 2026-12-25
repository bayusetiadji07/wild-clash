import { ARENAS, ARENA_IDS, CHARACTERS, NAME_MAX, NAME_MIN, type Difficulty, type MoveId } from '@wild-clash/shared';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { actions, roster, story, useApp } from '../app.ts';
import { along, coarse, span, turned } from '../game/screen.ts';
import { copyText } from '../invite.ts';
import { ONLINE } from '../net.ts';
import { Battle } from './Battle.tsx';
import { Invite, LanScreen, PhoneScreen } from './Lan.tsx';
import { ProfileScreen } from './Profile.tsx';
import { Scene, StoryScreen } from './Story.tsx';
import { World } from './World.tsx';

export function Btn({ kind = 'plain', back, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'plain' | 'go' | 'quiet'; back?: boolean }) {
  return <button type="button" {...p} className={`btn ${kind} ${p.className ?? ''}`} onClick={(e) => { actions.sfx(back ? 'back' : 'ui'); p.onClick?.(e); }} />;
}
export const Head = ({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) => (
  <header className="head"><Btn kind="quiet" back onClick={() => onBack()}>Kembali</Btn><h1>{title}</h1>{children}</header>
);

export function App() {
  const s = useApp();
  return (
    <>
      {s.screen === 'boot' && <Boot />}
      {s.screen === 'menu' && <Menu />}
      {s.screen === 'training' && <Training />}
      {s.screen === 'story' && <StoryScreen />}
      {s.screen === 'scene' && <Scene />}
      {s.screen === 'world' && <World />}
      {s.screen === 'fighters' && <Fighters />}
      {s.screen === 'profile' && <ProfileScreen />}
      {s.screen === 'settings' && <SettingsScreen />}
      {s.screen === 'private' && <PrivateRoom />}
      {s.screen === 'lan' && <LanScreen />}
      {s.screen === 'phone' && <PhoneScreen />}
      {s.screen === 'quick' && <Quick />}
      {s.screen === 'lobby' && s.lobby && <Lobby />}
      {s.screen === 'battle' && <Battle key={s.battleId} />}
      {s.loading && <div className="veil"><p>Menyiapkan dunia…</p></div>}
      {s.error && <div className="toast" role="alert"><span>{s.error}</span><Btn kind="quiet" back onClick={actions.clearError}>Tutup</Btn></div>}
    </>
  );
}

function Boot() {
  const s = useApp();
  return (
    <main className="boot">
      <Logo />
      {s.bootError
        ? <div role="alert"><p>Game gagal dimuat: {s.bootError}</p><p>Pastikan browser mendukung WebGL 2, lalu muat ulang halaman.</p><Btn kind="go" onClick={() => location.reload()}>Muat ulang</Btn></div>
        : <div className="bar" role="progressbar" aria-label="Memuat aset" aria-valuenow={Math.round(s.progress * 100)}><i style={{ transform: `scaleX(${s.progress})` }} /></div>}
    </main>
  );
}
const Logo = () => <div className="logo" role="img" aria-label="Wild Clash, Animal Fighting Arena"><b>WILD</b><b>CLASH</b><span>Animal Fighting Arena</span></div>;

function Menu() {
  const s = useApp();
  const off = !s.guest, why = ONLINE ? 'Butuh koneksi server' : 'Belum tersedia di versi ini';
  const items: [string, string, () => void, boolean?][] = [
    ['Petualangan', 'Jelajahi empat wilayah dan kalahkan bosnya', story.open],
    ONLINE ? ['VS Lokal', off ? why : s.lan ? 'Lawan teman di Wi-Fi yang sama' : 'Hanya di server komputer sendiri', () => actions.go('lan'), off || !s.lan]
      : ['HP vs HP', 'Lawan teman langsung, tanpa komputer', () => actions.go('phone')],
    ['Quick Match', off ? why : s.lan ? 'Lawan siapa saja di jaringan ini' : 'Cari lawan dari mana saja', actions.quickMatch, off],
    ['Private Room', off ? why : 'Undang teman dengan kode', () => actions.go('private'), off],
    ['Training', 'Latihan lokal melawan AI', () => actions.go('training')],
    ['Petarung', 'Lihat model, statistik, dan jurus', () => actions.go('fighters')],
    ['Profil', off ? why : 'Statistik dan riwayat match online', () => actions.go('profile'), off],
    ['Pengaturan', 'Suara, grafis, dan kontrol', () => actions.go('settings')],
  ];
  return (
    <main className="menu">
      <Logo />
      <nav>{items.map(([t, d, f, dis]) => <Btn key={t} className="item" disabled={dis || s.busy} onClick={f}><b>{t}</b><span>{d}</span></Btn>)}</nav>
      <footer>
        {ONLINE ? <GuestTag /> : <div className="guest"><span>Versi tanpa server. Lawan teman lewat HP vs HP.</span></div>}
        <p className="later">Belum tersedia: ranked.</p>
      </footer>
    </main>
  );
}

export function GuestTag() {
  const { guest, guestError } = useApp();
  const [edit, setEdit] = useState(false), [name, setName] = useState(''), [err, setErr] = useState<string | null>(null);
  if (!guest) return <div className="guest"><span>Offline. {guestError}</span><Btn kind="quiet" onClick={actions.connectGuest}>Coba lagi</Btn></div>;
  if (!edit) return <div className="guest"><span>Guest</span><b>{guest.name}</b><Btn kind="quiet" onClick={() => { setName(guest.name); setErr(null); setEdit(true); }}>Ganti nama</Btn></div>;
  return (
    <form className="guest" onSubmit={async (e) => { e.preventDefault(); const r = await actions.rename(name.trim()); setErr(r); if (!r) setEdit(false); }}>
      <input autoFocus aria-label="Nama tampilan" value={name} minLength={NAME_MIN} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} />
      <Btn type="submit" kind="go">Simpan</Btn><Btn kind="quiet" back onClick={() => setEdit(false)}>Batal</Btn>
      {err && <em role="alert">{err}</em>}
    </form>
  );
}

export function SpinPad() {
  const last = useRef<number | null>(null);
  const move = (e: PointerEvent) => { if (last.current !== null) { actions.spin((along(e) - last.current) * 0.011); last.current = along(e); } };
  return <div className="spin" onPointerDown={(e) => { last.current = along(e); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }}><span>Geser untuk memutar</span></div>;
}
export function Roster({ value, onPick, disabled, note }: { value: string; onPick: (c: string) => void; disabled?: boolean; note?: (c: string) => string }) {
  const about = (id: string) => (note ? note(id) : `${CHARACTERS[id].species}, ${CHARACTERS[id].style}`);
  return <><div className="roster" role="radiogroup" aria-label="Pilih petarung">{roster.map((id) => {
    const c = CHARACTERS[id];
    return <Btn key={id} role="radio" aria-checked={value === id} disabled={disabled} className={`pick ${id}`} onClick={() => onPick(id)}><b>{c.name}</b><span>{about(id)}</span></Btn>;
  })}</div><p className="who">{CHARACTERS[value].name}: {about(value)}</p></>;
}
const ArenaPick = ({ value, onPick, disabled }: { value: string; onPick: (id: string) => void; disabled?: boolean }) => (
  <div className="seg duo" role="radiogroup" aria-label="Pilih arena">{ARENA_IDS.map((id) => <Btn key={id} role="radio" aria-checked={value === id} disabled={disabled} title={ARENAS[id].blurb} onClick={() => onPick(id)}>{ARENAS[id].name}</Btn>)}</div>
);
const STAT = { power: 'Tenaga', speed: 'Kecepatan', reach: 'Jangkauan', technique: 'Teknik' } as const;
const Stats = ({ id }: { id: string }) => <dl className={`stats ${id}`}>{(Object.keys(STAT) as (keyof typeof STAT)[]).map((k) => <div key={k}><dt>{STAT[k]}</dt><dd aria-label={`${CHARACTERS[id].stats[k]} dari 10`}><i style={{ width: `${CHARACTERS[id].stats[k] * 10}%` }} /></dd></div>)}</dl>;

const LEVELS: [Difficulty, string][] = [['dummy', 'Diam'], ['easy', 'Mudah'], ['normal', 'Sedang'], ['hard', 'Sulit']];
function Training() {
  const { training: t, loading } = useApp();
  return (
    <main className="select">
      <Head title="Training" onBack={() => actions.go('menu')} />
      <SpinPad />
      <section className="side">
        <h2>Petarungmu</h2><Roster value={t.me} onPick={(me) => actions.training({ me })} />
        <p>{CHARACTERS[t.me].blurb}</p><Stats id={t.me} />
        <h2>Arena</h2><ArenaPick value={t.arena} onPick={(arena) => actions.training({ arena })} />
        <h2>Lawan AI</h2>
        <div className="seg quad" role="radiogroup" aria-label="Petarung AI">{roster.map((id) => <Btn key={id} role="radio" aria-checked={t.ai === id} onClick={() => actions.training({ ai: id })}>{CHARACTERS[id].name}</Btn>)}</div>
        <div className="seg" role="radiogroup" aria-label="Tingkat kesulitan">{LEVELS.map(([v, l]) => <Btn key={v} role="radio" aria-checked={t.level === v} onClick={() => actions.training({ level: v })}>{l}</Btn>)}</div>
        <Btn kind="go" disabled={loading} onClick={actions.startTraining}>Mulai latihan</Btn>
      </section>
    </main>
  );
}

function Fighters() {
  const [id, setId] = useState(roster[0]);
  useEffect(() => actions.view(id), [id]);
  const c = CHARACTERS[id];
  return (
    <main className="select">
      <Head title="Petarung" onBack={() => actions.go('menu')} />
      <SpinPad />
      <section className="side">
        <Roster value={id} onPick={setId} />
        <p>{c.blurb}</p><Stats id={id} />
        <h2>Jurus</h2>
        <ul className="moves">{Object.values(c.moves).filter((m) => m.id !== 'grab').map((m) => <li key={m.id}><Btn onClick={() => actions.demo(m.id)}><b>{m.label}<kbd>{HOW[m.id]}</kbd></b><span>{m.hits.reduce((a, h) => a + h.damage, 0)} damage, aktif di tick {(m.hold ? c.moves.grab : m).startup}{m.meterCost ? `, ${m.meterCost} meter` : ''}{m.note && <em>{m.note}</em>}</span></Btn></li>)}</ul>
      </section>
    </main>
  );
}

/** Tombol tiap jurus, untuk HP dan keyboard. */
export const HOW: Record<MoveId, string> = coarse
  ? { light: 'X', light2: 'X X', heavy: 'Y', low: '↓ X', sweep: '↓ Y', rise: '↑ X', air: 'A X', airKick: '↑ Y', special: 'B', ultimate: 'Z', grab: 'R', throw: 'R' }
  : { light: 'J', light2: 'J J', heavy: 'K', low: 'S J', sweep: 'S K', rise: 'W J', air: 'W lalu J', airKick: 'W K', special: 'L', ultimate: 'U', grab: 'I', throw: 'I' };
const CONTROLS: [string, string][] = [['A / D', 'Gerak (ketuk dua kali: lari / mundur cepat)'], ['W', 'Naik: lompat'], ['S', 'Turun: jongkok sambil bertahan'], ['H', 'Block berdiri']];
const PADS: [string, string][] = [['Stik', '← → gerak (dorong dua kali: lari), ↑ lompat, ↓ jongkok'], ['A', 'Lompat'], ['L', 'Block']];
const ATTACKS: [MoveId, string][] = [['light', 'Pukulan'], ['heavy', 'Tendangan'], ['low', 'Pukulan bawah'], ['sweep', 'Sapuan, menjatuhkan lawan'], ['rise', 'Serangan naik, melontarkan lawan'], ['airKick', 'Tendangan udara'], ['special', 'Special, 25 meter'], ['ultimate', 'Ultimate, 100 meter'], ['grab', 'Grab: menembus block lalu membanting']];
/** Rangkaian yang memang tersambung untuk semua petarung; lihat tes "serangan berarah". */
const COMBOS: MoveId[][] = [['light', 'light', 'heavy'], ['low', 'sweep'], ['light', 'light', 'rise', 'light', 'heavy']];
export const ControlList = () => <dl className="controls">
  {[...(coarse ? PADS : CONTROLS), ...ATTACKS.map(([id, v]): [string, string] => [HOW[id], v])].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
  <div className="chain"><dt>Kombo</dt><dd>{COMBOS.map((c) => <span key={c.join()}>{c.map((id, i) => <kbd key={i}>{HOW[id]}</kbd>)}</span>)}</dd></div>
</dl>;

/** Penggeser bawaan browser mengabaikan jari saat tampilan diputar, jadi di HP tegak nilainya dihitung sendiri. */
function Slider({ label, value, onSet, onDone }: { label: string; value: number; onSet: (v: number) => void; onDone?: () => void }) {
  const slide = (e: PointerEvent<HTMLInputElement>) => { if (!turned.matches || !e.buttons) return; const [from, size] = span(e.currentTarget); onSet(Math.round(Math.max(0, Math.min(1, (along(e) - from) / size)) * 20) / 20); };
  return <label className="range">{label}<input type="range" min="0" max="1" step="0.05" value={value} onChange={(e) => onSet(+e.target.value)} onPointerDown={slide} onPointerMove={slide} onPointerUp={onDone} /></label>;
}
export function AudioSettings() {
  const { settings: s } = useApp();
  return <>
    <Slider label="Efek suara" value={s.sfx} onSet={(sfx) => actions.settings({ sfx })} onDone={() => actions.sfx('light')} />
    <Slider label="Musik" value={s.music} onSet={(music) => actions.settings({ music })} />
    <label className="check"><input type="checkbox" checked={s.mute} onChange={(e) => actions.settings({ mute: e.target.checked })} />Bisukan semua</label>
  </>;
}
function SettingsScreen() {
  const { settings: s, effectiveQuality: q } = useApp();
  const Q = [['auto', 'Otomatis'], ['high', 'Tinggi'], ['medium', 'Sedang'], ['low', 'Rendah']] as const;
  return (
    <main className="panel">
      <Head title="Pengaturan" onBack={() => actions.go('menu')} />
      <section><h2>Suara</h2><AudioSettings /></section>
      <section><h2>Grafis</h2>
        <div className="seg" role="radiogroup" aria-label="Kualitas grafis">{Q.map(([v, l]) => <Btn key={v} role="radio" aria-checked={s.quality === v} onClick={() => actions.settings({ quality: v })}>{l}</Btn>)}</div>
        <p>Sekarang: {Q.find((x) => x[0] === q)![1].toLowerCase()}. Mode otomatis menurunkan kualitas bila frame rate turun di bawah 45 FPS.</p>
      </section>
      <section><h2>{coarse ? 'Tombol di layar' : 'Kontrol keyboard'}</h2><ControlList /></section>
      {ONLINE && <section><h2>Akun guest</h2><p>Identitasmu tersimpan di browser ini saja. Menghapus data browser akan menghilangkan akses ke akun guest.</p></section>}
    </main>
  );
}

function PrivateRoom() {
  const { busy } = useApp();
  const [code, setCode] = useState('');
  return (
    <main className="panel">
      <Head title="Private Room" onBack={() => actions.go('menu')} />
      <section><h2>Buat room</h2><p>Kamu jadi host dan mendapat kode untuk dibagikan.</p><Btn kind="go" disabled={busy} onClick={() => actions.createRoom()}>Buat room</Btn></section>
      <section><h2>Gabung dengan kode</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void actions.joinRoom(code); }}>
          <input className="code" aria-label="Kode room" placeholder="KODE" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <Btn type="submit" kind="go" disabled={busy || code.length !== 5}>Gabung</Btn>
        </form>
      </section>
    </main>
  );
}

function useSeconds() { const [n, set] = useState(0); useEffect(() => { const t = setInterval(() => set((v) => v + 1), 1000); return () => clearInterval(t); }, []); return n; }
function Quick() {
  const { lobby, ping } = useApp(), n = useSeconds();
  return (
    <main className="queue">
      <h1>{lobby ? 'Mencari lawan' : 'Menghubungkan'}</h1>
      <p className="clock">{Math.floor(n / 60)}:{String(n % 60).padStart(2, '0')}</p>
      <p>{n < 30 ? 'Kamu akan dipasangkan dengan pemain sungguhan pertama yang tersedia.' : 'Belum ada pemain lain di antrean. Tunggu terus, atau batalkan dan ajak teman lewat Private Room.'}</p>
      {ping > 0 && <p>Ping {ping} ms</p>}
      <Btn kind="go" back onClick={() => actions.leaveRoom()}>Batalkan</Btn>
    </main>
  );
}

function Lobby() {
  const { lobby, slot, link } = useApp();
  const l = lobby!, me = l.players.find((p) => p.slot === slot), foe = l.players.find((p) => p.slot !== slot);
  const [copied, setCopied] = useState(false);
  if (!me) return null;
  const both = !!foe?.connected && me.ready && foe.ready, host = l.host === slot;
  const copy = async () => { setCopied(await copyText(l.code)); setTimeout(() => setCopied(false), 1600); };
  const state = link === 'reconnecting' ? 'Koneksi terputus, menyambung ulang…' : !foe ? 'Menunggu pemain kedua.' : !foe.connected ? `${foe.name} terputus, menunggu kembali.`
    : both ? (l.mode === 'quick' ? 'Memulai…' : host ? 'Semua siap. Mulai kapan saja.' : 'Menunggu host memulai.') : me.ready ? `Menunggu ${foe.name} siap.` : 'Pilih petarung lalu tekan Siap.';
  return (
    <main className="select">
      <Head title={{ quick: 'Lawan ditemukan', private: 'Private Room', lan: 'VS Lokal', phone: 'HP vs HP' }[l.mode]} onBack={() => actions.leaveRoom(l.mode === 'lan' || l.mode === 'phone' ? l.mode : 'menu')}>
        {(l.mode === 'private' || l.mode === 'phone') && <button type="button" className="share" onClick={copy} aria-label={`Salin kode ${l.code}`}><b>{l.code}</b><span>{copied ? 'Tersalin' : 'Salin kode'}</span></button>}
        {l.deadline !== null && l.mode === 'quick' && <span className="deadline">{l.deadline} dtk</span>}
      </Head>
      <SpinPad />
      <section className="side">
        {(l.mode === 'lan' || l.mode === 'phone') && !foe && <Invite room={l.code} phone={l.mode === 'phone'} />}
        <Roster value={me.char} disabled={me.ready} onPick={actions.select} />
        <Stats id={me.char} />
        {l.mode !== 'quick' && host
          ? <><h2>Arena</h2><ArenaPick value={l.arena} disabled={me.ready} onPick={actions.selectArena} /></>
          : foe && <div className="where"><p>Arena: <b>{ARENAS[l.arena].name}</b>, {l.mode === 'quick' ? 'diundi server' : 'dipilih host'}</p><Btn onClick={actions.peekArena}>Lihat</Btn></div>}
        <ul className="players">{[0, 1].map((i) => {
          const p = l.players.find((x) => x.slot === i);
          return <li key={i} className={p ? `s${i} ${p.ready ? 'ready' : ''}` : 'empty'}>{p
            ? <><b>{p.name}{i === slot ? ' (kamu)' : ''}{l.mode !== 'quick' && l.host === i ? ', host' : ''}</b><span>{CHARACTERS[p.char].name}{p.ping ? `, ${p.ping} ms` : ''}</span><em>{!p.connected ? 'Terputus' : p.ready ? 'Siap' : 'Memilih'}</em></>
            : <><b>Kosong</b><span>{l.mode === 'lan' || l.mode === 'phone' ? 'Menunggu lawan bergabung' : `Bagikan kode ${l.code}`}</span></>}</li>;
        })}</ul>
        <p aria-live="polite">{l.notice ?? state}</p>
        <div className="row">
          <Btn kind={me.ready ? 'plain' : 'go'} onClick={() => actions.ready(!me.ready)}>{me.ready ? 'Batal siap' : 'Siap'}</Btn>
          {l.mode !== 'quick' && host && <Btn kind="go" disabled={!both} onClick={actions.startMatch}>Mulai match</Btn>}
        </div>
      </section>
    </main>
  );
}
