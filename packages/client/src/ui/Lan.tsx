import { ARENAS, CHARACTERS, NAME_MAX, NAME_MIN } from '@wild-clash/shared';
import { useEffect, useMemo, useState } from 'react';
import { actions, useApp } from '../app.ts';
import { bestFirst, copyText, inviteUrl, phoneUrl, qr } from '../invite.ts';
import { Btn, Head } from './App.tsx';

/** VS Lokal: satu komputer menjadi tuan rumah, semua perangkat di jaringan yang sama melihat room yang sama. */
export function LanScreen() {
  const { lan, lanError, busy } = useApp();
  useEffect(() => { void actions.findLan(); const t = setInterval(actions.findLan, 2000); return () => clearInterval(t); }, []);
  return (
    <main className="panel lan">
      <Head title="VS Lokal" onBack={() => actions.go('menu')} />
      <section>
        <h2>Room di jaringan ini</h2>
        {lanError ? <p className="bad" role="alert">{lanError}</p>
          : !lan?.rooms.length ? <p role="status">Belum ada yang menunggu. Buat room, lalu lawanmu memilihnya di layar ini.</p>
          : <ul className="open">{lan.rooms.map((r) => <li key={r.code}><Btn className={`pick ${r.char}`} disabled={busy} onClick={() => actions.joinRoom(r.code)}><b>Lawan {r.host}</b><span>{CHARACTERS[r.char]?.name}, {ARENAS[r.arena]?.name}</span></Btn></li>)}</ul>}
        <Btn kind="go" disabled={busy || !lan} onClick={() => actions.createRoom('lan')}>Buat room</Btn>
      </section>
      <Invite />
    </main>
  );
}

/** HP lawan HP: salah satu HP menjadi tempat bertanding. Tidak ada komputer maupun server game. */
export function PhoneScreen() {
  const { busy } = useApp(), [code, setCode] = useState('');
  return (
    <main className="panel lan">
      <Head title="HP vs HP" onBack={() => actions.go('menu')} />
      <section>
        <h2>Buat room</h2>
        <p>Lawanmu scan QR di layarmu, atau mengetik kodenya di HP-nya.</p>
        <Btn kind="go" disabled={busy} onClick={actions.hostPhone}>Buat room</Btn>
        <h2>Gabung</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void actions.joinPhone(code); }}>
          <input className="code" aria-label="Kode room" placeholder="KODE" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <Btn type="submit" kind="go" disabled={busy || code.length !== 5}>Gabung</Btn>
        </form>
        {busy && <p role="status">Menyambungkan…</p>}
      </section>
      <section>
        <h2>Namamu</h2>
        <MyName />
        <h2>Supaya tersambung</h2>
        <p>Pakai Wi-Fi yang sama, atau nyalakan hotspot di satu HP lalu sambungkan HP lainnya. Internet hanya dipakai untuk mencocokkan kode.</p>
      </section>
    </main>
  );
}
function MyName() {
  const { me } = useApp(), [name, setName] = useState(me.name), [err, setErr] = useState<string | null>(null);
  return <>
    <form className="row" onSubmit={(e) => { e.preventDefault(); setErr(actions.nameMe(name)); }}>
      <input aria-label="Nama tampilan" value={name} minLength={NAME_MIN} maxLength={NAME_MAX} onChange={(e) => { setName(e.target.value); setErr(null); }} />
      <Btn type="submit" disabled={name.trim() === me.name}>Simpan</Btn>
    </form>
    {err && <p className="bad" role="alert">{err}</p>}
  </>;
}

/** Tanpa `room` tautannya membuka VS Lokal; dengan `room` langsung masuk ke room itu. `phone`: room di HP ini, bukan di komputer. */
export function Invite({ room, phone }: { room?: string; phone?: boolean }) {
  const { lan } = useApp(), [copied, setCopied] = useState<boolean | null>(null);
  const urls = bestFirst(lan?.urls ?? [], location.hostname), link = phone ? phoneUrl(location.origin, room!) : urls.length ? inviteUrl(urls[0], room) : '';
  const code = useMemo(() => link && qr(link), [link]);
  if (!code) return <section className="invite"><p className="bad">Komputer tuan rumah belum tersambung ke Wi-Fi atau hotspot, jadi perangkat lain belum bisa bergabung.</p></section>;
  const copy = async () => { setCopied(await copyText(link)); setTimeout(() => setCopied(null), 1800); };
  // Lembar berbagi milik HP langsung menawarkan aplikasi pesan; dibatalkan pemain bukan kesalahan.
  const send = () => { navigator.share({ title: 'WILD CLASH', text: `Lawan aku di WILD CLASH. Kode room: ${room}`, url: link }).catch(() => {}); };
  return (
    <section className="invite">
      <h2>{room ? 'Ajak lawan ke room ini' : 'Ajak perangkat lain'}</h2>
      <svg viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label={`Kode QR untuk ${link}`} data-link={link} shapeRendering="crispEdges"><rect width={code.size} height={code.size} fill="#fff" /><path d={code.d} fill="#000" /></svg>
      <div>
        <p>{phone ? 'Scan dengan kamera HP lawan, atau ketik kode di menu HP vs HP.' : room ? 'Scan dengan kamera HP di Wi-Fi yang sama.' : 'Scan dengan kamera HP di Wi-Fi yang sama, atau buka alamat di bawah lewat browser.'}</p>
        {phone && 'share' in navigator ? <Btn onClick={send}>Bagikan</Btn> : <Btn onClick={copy}>{copied === null ? 'Salin tautan' : copied ? 'Tersalin' : 'Gagal menyalin'}</Btn>}
      </div>
      {!phone && <b className="addr">{urls[0]}</b>}
      {!room && <p className="help">{urls.length > 1 && <>Alamat lain komputer ini: {urls.slice(1).join(', ')}. </>}Tidak mau terbuka? Beberapa Wi-Fi umum memblokir sambungan antarperangkat. Nyalakan hotspot di HP, lalu sambungkan semua perangkat ke sana.</p>}
    </section>
  );
}
