import { ARENAS, CHARACTERS } from '@wild-clash/shared';
import { useEffect, useMemo, useState } from 'react';
import { actions, useApp } from '../app.ts';
import { bestFirst, copyText, hostUrl, inviteUrl, qr } from '../invite.ts';
import { ONLINE } from '../net.ts';
import { Btn, Head } from './App.tsx';

/** VS Lokal: satu komputer menjadi tuan rumah, semua perangkat di jaringan yang sama melihat room yang sama. */
export const LanScreen = () => (ONLINE ? <Rooms /> : <Door />);

function Rooms() {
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

const LAST = 'wc.host';
/** Versi tanpa server: match lokal berjalan di komputer tuan rumah, jadi layar ini mengantar pemain ke alamatnya. */
function Door() {
  const [at, setAt] = useState(() => { try { return localStorage.getItem(LAST) ?? ''; } catch { return ''; } }), [bad, setBad] = useState(false);
  const open = () => {
    const url = hostUrl(at);
    if (!url) { setBad(true); return; }
    try { localStorage.setItem(LAST, at.trim()); } catch { /* tidak tersimpan pun tetap bisa dibuka */ }
    location.assign(url);
  };
  return (
    <main className="panel lan">
      <Head title="VS Lokal" onBack={() => actions.go('menu')} />
      <section>
        <h2>Butuh satu komputer</h2>
        <p>Match lokal dijalankan oleh komputer. HP cukup membuka alamatnya, tanpa memasang apa pun.</p>
        <ol className="steps">
          <li>Di komputer, klik dua kali MAIN-LOKAL.cmd di folder game.</li>
          <li>Sambungkan semua HP ke Wi-Fi atau hotspot yang sama.</li>
          <li>Scan kode QR di layar komputer, atau ketik alamatnya di sini.</li>
        </ol>
      </section>
      <section>
        <h2>Alamat komputer</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); open(); }}>
          <input className="host" aria-label="Alamat komputer" inputMode="decimal" autoComplete="off" value={at} onChange={(e) => { setAt(e.target.value); setBad(false); }} />
          <Btn type="submit" kind="go">Buka</Btn>
        </form>
        <p className={bad ? 'bad' : ''} role={bad ? 'alert' : undefined}>{bad ? 'Alamat itu bukan alamat komputer di jaringan ini.' : 'Tertulis di layar VS Lokal di komputer.'} Bentuknya seperti 192.168.1.5.</p>
      </section>
    </main>
  );
}

/** Tanpa `room` tautannya membuka VS Lokal; dengan `room` langsung masuk ke room itu. */
export function Invite({ room }: { room?: string }) {
  const { lan } = useApp(), [copied, setCopied] = useState<boolean | null>(null);
  const urls = bestFirst(lan?.urls ?? [], location.hostname), link = urls.length ? inviteUrl(urls[0], room) : '';
  const code = useMemo(() => link && qr(link), [link]);
  if (!code) return <section className="invite"><p className="bad">Komputer tuan rumah belum tersambung ke Wi-Fi atau hotspot, jadi perangkat lain belum bisa bergabung.</p></section>;
  const copy = async () => { setCopied(await copyText(link)); setTimeout(() => setCopied(null), 1800); };
  return (
    <section className="invite">
      <h2>{room ? 'Ajak lawan ke room ini' : 'Ajak perangkat lain'}</h2>
      <svg viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label={`Kode QR untuk ${link}`} data-link={link} shapeRendering="crispEdges"><rect width={code.size} height={code.size} fill="#fff" /><path d={code.d} fill="#000" /></svg>
      <div>
        <p>{room ? 'Scan dengan kamera HP di Wi-Fi yang sama.' : 'Scan dengan kamera HP di Wi-Fi yang sama, atau buka alamat di bawah lewat browser.'}</p>
        <Btn onClick={copy}>{copied === null ? 'Salin tautan' : copied ? 'Tersalin' : 'Gagal menyalin'}</Btn>
      </div>
      <b className="addr">{urls[0]}</b>
      {!room && <p className="help">{urls.length > 1 && <>Alamat lain komputer ini: {urls.slice(1).join(', ')}. </>}Tidak mau terbuka? Beberapa Wi-Fi umum memblokir sambungan antarperangkat. Nyalakan hotspot di HP, lalu sambungkan semua perangkat ke sana.</p>}
    </section>
  );
}
