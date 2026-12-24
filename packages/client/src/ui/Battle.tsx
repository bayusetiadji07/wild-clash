import { CHARACTERS, IN, MAX_HP, MAX_METER, ROUNDS_TO_WIN, TICK_RATE, type SimEvent } from '@wild-clash/shared';
import { useEffect, useRef, useState } from 'react';
import { actions, battleEvents, stage, useApp } from '../app.ts';
import { input } from '../game/input.ts';
import { AudioSettings, Btn, ControlList } from './App.tsx';

/** HUD dibaca langsung dari simulasi tiap frame lewat ref, tanpa render ulang React. */
export function Battle() {
  const s = useApp();
  const root = useRef<HTMLDivElement>(null);
  const [call, setCall] = useState<{ text: string; sub?: string; k: number } | null>(null);
  const online = !!s.lobby;
  const names = stage.session?.names ?? ['', ''];
  const chars = stage.session?.state.f.map((f) => f.char) ?? ['ragnar', 'fenrir'];

  useEffect(() => {
    const el = root.current!;
    const $ = (q: string) => el.querySelector<HTMLElement>(q)!;
    const bars = [0, 1].map((i) => ({ hp: $(`.p${i} .hp i`), lag: $(`.p${i} .hp u`), meter: $(`.p${i} .meter i`), wrap: $(`.p${i} .meter`), wins: $(`.p${i} .wins`), combo: $(`.combo.c${i}`) }));
    const clock = $('.clock');
    const lag = [1, 1];
    const comboSeen = [0, 0], comboAt = [0, 0];
    let raf = 0, lastPhase = '', lastSec = -1;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const ses = stage.session;
      if (!ses) return;
      const st = ses.state;
      st.f.forEach((f, i) => {
        const hp = f.hp / MAX_HP, b = bars[i];
        if (st.f[i].combo === 0) lag[i] += (hp - lag[i]) * 0.09;
        lag[i] = Math.max(lag[i], hp);
        b.hp.style.transform = `scaleX(${hp})`;
        b.lag.style.transform = `scaleX(${lag[i]})`;
        b.hp.classList.toggle('low', hp < 0.25);
        b.meter.style.transform = `scaleX(${f.meter / MAX_METER})`;
        b.wrap.classList.toggle('full', f.meter >= MAX_METER);
        if (b.wins.dataset.n !== String(f.wins)) { b.wins.dataset.n = String(f.wins); [...b.wins.children].forEach((c, k) => c.classList.toggle('on', k < f.wins)); }
        // Combo ditampilkan di sisi penyerang.
        const c = bars[1 - i].combo;
        if (f.combo > 1 && f.combo !== comboSeen[i]) { comboSeen[i] = f.combo; comboAt[i] = performance.now(); c.innerHTML = `<b>${f.combo}</b> hit<span>${f.comboDmg} damage</span>`; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
        if (f.combo === 0) comboSeen[i] = 0;
        c.style.opacity = performance.now() - comboAt[i] < 1300 && comboAt[i] ? '1' : '0';
      });
      const sec = Math.max(0, Math.ceil(st.clock / TICK_RATE));
      if (sec !== lastSec) { lastSec = sec; clock.textContent = String(sec); clock.classList.toggle('hurry', sec <= 10 || st.sudden); if (sec <= 10 && st.phase === 'fight') actions.sfx('tick'); }
      const ph = `${st.phase}${st.round}`;
      if (ph !== lastPhase) { lastPhase = ph; if (st.phase === 'intro') { setCall({ text: `Ronde ${st.round}`, k: st.tick }); actions.sfx('round'); } }
    };
    raf = requestAnimationFrame(loop);
    let t = 0;
    const show = (text: string, ms: number, sub?: string) => { setCall({ text, sub, k: Math.random() }); clearTimeout(t); if (ms) t = window.setTimeout(() => setCall(null), ms); };
    const on = (e: SimEvent) => {
      if (e.type === 'fight') show('Tarung!', 800);
      else if (e.type === 'suddenDeath') show('Sudden death', 1600, 'Damage pertama menang');
      else if (e.type === 'ko') show(e.winner < 0 ? 'Double K.O.' : 'K.O.', 2600, e.winner < 0 ? 'Ronde diulang' : undefined);
      else if (e.type === 'timeUp') show('Waktu habis', 2600, e.winner < 0 ? 'Seri, ronde diulang' : `Ronde untuk ${names[e.winner]}`);
      else if (e.type === 'swing' && (e.move === 'ultimate' || e.move === 'special')) { const st = stage.session!.state; if (e.move === 'ultimate') show(CHARACTERS[st.f[e.by].char].moves.ultimate.label, 900); }
    };
    battleEvents.add(on);
    const esc = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.preventDefault(); actions.pause(!document.querySelector('.modal.pause')); } };
    addEventListener('keydown', esc);
    return () => { cancelAnimationFrame(raf); battleEvents.delete(on); removeEventListener('keydown', esc); clearTimeout(t); };
  }, []);

  const foe = s.lobby?.players.find((p) => p.slot !== s.slot);
  return (
    <div className="battle" ref={root}>
      <div className="hud">
        {[0, 1].map((i) => (
          <div key={i} className={`p p${i} ${chars[i]}`}>
            {s.portraits[i] && <img src={s.portraits[i]} alt="" />}
            <div className="col">
              <div className="hp"><u /><i /></div>
              <div className="line"><b>{names[i]}</b><span>{CHARACTERS[chars[i]].name}</span><div className="wins" aria-label="Ronde dimenangkan">{Array.from({ length: ROUNDS_TO_WIN }, (_, k) => <i key={k} />)}</div></div>
              <div className="meter"><i /></div>
            </div>
          </div>
        ))}
        <div className="clock" aria-label="Sisa waktu">99</div>
      </div>
      <div className="combo c0" /><div className="combo c1" />
      {call && !s.result && <div className="call" key={call.k}><b>{call.text}</b>{call.sub && <span>{call.sub}</span>}</div>}
      {online && <div className={`net ${s.ping > 150 ? 'bad' : s.ping > 80 ? 'mid' : ''}`}>{s.ping ? `${s.ping} ms` : 'Mengukur ping'}</div>}
      <Btn kind="quiet" className="menuBtn" aria-label="Menu pertandingan" onClick={() => actions.pause(true)}>Menu</Btn>
      <Touch />
      {s.link === 'reconnecting' && <div className="modal"><div><h2>Koneksi terputus</h2><p>Menyambung ulang. Match dijeda di server.</p></div></div>}
      {s.link === 'ok' && s.lobby?.paused && !s.result && <div className="modal"><div><h2>{foe?.name ?? 'Lawan'} terputus</h2><p>Match dijeda. Kamu menang otomatis dalam {s.lobby.deadline ?? 0} detik bila lawan tidak kembali.</p></div></div>}
      {s.paused && !s.result && (
        <div className="modal pause" role="dialog" aria-label="Menu pertandingan"><div>
          <h2>{online ? 'Match tetap berjalan' : 'Jeda'}</h2>
          <ControlList /><AudioSettings />
          <div className="row"><Btn kind="go" onClick={() => actions.pause(false)}>Lanjut</Btn>
            {online ? <Btn back onClick={actions.surrender}>Menyerah</Btn> : <Btn back onClick={actions.exitBattle}>Keluar</Btn>}</div>
        </div></div>
      )}
      {s.result && <Result />}
    </div>
  );
}

function Result() {
  const s = useApp(), r = s.result!;
  const won = r.winner === r.mySlot;
  const me = s.lobby?.players.find((p) => p.slot === s.slot), foe = s.lobby?.players.find((p) => p.slot !== s.slot);
  const why = r.reason === 'surrender' ? (won ? 'Lawan menyerah.' : 'Kamu menyerah.') : r.reason === 'disconnect' ? (won ? 'Lawan tidak kembali.' : 'Koneksimu terputus terlalu lama.') : null;
  return (
    <div className={`modal result ${r.winner < 0 ? '' : won ? 'won' : 'lost'}`} role="dialog" aria-label="Hasil pertandingan"><div>
      <h1>{r.winner < 0 ? 'Seri' : won ? 'Menang' : 'Kalah'}</h1>
      {why && <p>{why}</p>}
      <table><thead><tr><th scope="col">{r.names[0]}</th><td /><th scope="col">{r.names[1]}</th></tr></thead><tbody>
        <tr><td>{CHARACTERS[r.chars[0]].name}</td><th scope="row">Petarung</th><td>{CHARACTERS[r.chars[1]].name}</td></tr>
        <tr><td>{r.rounds.filter((w) => w === 0).length}</td><th scope="row">Ronde</th><td>{r.rounds.filter((w) => w === 1).length}</td></tr>
        <tr><td>{r.stats[0].dealt}</td><th scope="row">Damage</th><td>{r.stats[1].dealt}</td></tr>
        <tr><td>{r.stats[0].bestCombo}</td><th scope="row">Combo terbaik</th><td>{r.stats[1].bestCombo}</td></tr>
      </tbody></table>
      {r.online ? <>
        <p aria-live="polite">{!foe ? 'Lawan sudah keluar.' : me?.rematch ? `Menunggu ${foe.name} setuju.` : foe.rematch ? `${foe.name} mengajak rematch.` : ''}</p>
        <div className="row"><Btn kind="go" disabled={!foe || me?.rematch} onClick={actions.rematch}>Rematch</Btn>{s.lobby?.mode === 'private' && <Btn onClick={actions.toLobby}>Ke lobby</Btn>}<Btn back onClick={actions.leaveRoom}>Menu utama</Btn></div>
      </> : <div className="row"><Btn kind="go" onClick={actions.startTraining}>Ulangi</Btn><Btn onClick={actions.changeFighter}>Ganti petarung</Btn><Btn back onClick={actions.exitBattle}>Menu utama</Btn></div>}
    </div></div>
  );
}

const TOUCH: [number, string, string][] = [[IN.LIGHT, 'Light', 'l'], [IN.HEAVY, 'Heavy', 'h'], [IN.SPECIAL, 'Special', 's'], [IN.ULT, 'Ultimate', 'u'], [IN.GRAB, 'Grab', 'g'], [IN.JUMP, 'Jump', 'j'], [IN.BLOCK, 'Block', 'b']];
function Touch() {
  const knob = useRef<HTMLElement>(null);
  const drag = (x: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(), d = Math.max(-1, Math.min(1, (x - r.left - r.width / 2) / (r.width / 2)));
    knob.current!.style.transform = `translateX(${d * 34}px)`;
    const want = d > 0.3 ? IN.RIGHT : d < -0.3 ? IN.LEFT : 0;
    for (const b of [IN.LEFT, IN.RIGHT]) if (b === want) { if (!(input.touch & b)) input.press(b); } else input.release(b);
  };
  const end = () => { knob.current!.style.transform = ''; input.release(IN.LEFT | IN.RIGHT); };
  return (
    <div className="touch">
      <div className="stick" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e.clientX, e.currentTarget); }} onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e.clientX, e.currentTarget)} onPointerUp={end} onPointerCancel={end}><i ref={knob} /></div>
      <div className="pads">{TOUCH.map(([bit, label, k]) => <button key={k} type="button" className={`pad ${k}`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); input.press(bit); }} onPointerUp={() => input.release(bit)} onPointerCancel={() => input.release(bit)} onContextMenu={(e) => e.preventDefault()}>{label}</button>)}</div>
    </div>
  );
}
