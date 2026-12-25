/** Layar dunia jelajah: HP, tujuan, peta kecil, ajakan duel, dan kamera. Angkanya dibaca langsung dari simulasi tiap frame. */
import { ARENAS, CHARACTERS, MAX_METER } from '@wild-clash/shared';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { actions, stage, story, useApp, worldEvents } from '../app.ts';
import { coarse, glide } from '../game/screen.ts';
import { CHAPTERS, foeName, stagesOf } from '../story/story.ts';
import { RADIUS, gapOf, type Spot } from '../world/maps.ts';
import { SHARDS, doorAt, gateOpen, goalOf, lockAt, popcount, present, questOf } from '../world/quest.ts';
import { fighting, takenMask, type WorldEvent } from '../world/sim.ts';
import { AudioSettings, Btn } from './App.tsx';
import { Touch, drainMark } from './Battle.tsx';

const KEYS: [string, string][] = coarse
  ? [['Stik', 'Jalan; dorong penuh untuk lari'], ['Geser layar', 'Putar kamera'], ['X', 'Pukulan; tekan terus untuk kombo empat pukulan'], ['Y', 'Tendangan'], ['A X, A Y', 'Pukulan dan tendangan udara'], ['L + X', 'Pukulan bawah'], ['L + Y', 'Sapuan'], ['L', 'Block'], ['B', 'Special, 25 meter'], ['Z', 'Ultimate, 100 meter'], ['R', 'Grab'], ['A', 'Lompat']]
  : [['W A S D', 'Jalan dan lari'], ['Q / E', 'Putar kamera, atau geser dengan mouse'], ['J', 'Pukulan; tekan terus untuk kombo empat pukulan'], ['K', 'Tendangan'], ['Spasi, J / K', 'Pukulan dan tendangan udara'], ['H + J', 'Pukulan bawah'], ['H + K', 'Sapuan'], ['H', 'Block'], ['L', 'Special, 25 meter'], ['U', 'Ultimate, 100 meter'], ['I', 'Grab'], ['F', 'Bicara, masuk gerbang']];

/** Warna penanda di peta kecil. */
const DOT = { shard: '#ffc23d', shut: '#c9762b', rival: '#ff6a1a', gate: '#8fd14a', closed: '#9a937f', foe: '#e0483a', fruit: '#a5e887' };

export function World() {
  const s = useApp(), root = useRef<HTMLDivElement>(null);
  const hero = s.story.save.last, chapter = s.story.chapter, done = s.story.save.heroes[hero].stage;
  const [call, setCall] = useState<{ text: string; sub?: string; k: number } | null>(null);
  const [door, setDoor] = useState<number | null>(null), [note, setNote] = useState<string | null>(null), [goal, setGoal] = useState('');
  const [shards, setShards] = useState(0);
  const at = useRef<number | null>(null); at.current = door;

  useEffect(() => {
    const el = root.current!, $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q)!;
    const hp = $('.hp i'), lag = $('.hp u'), toxin = $('.hp s'), meter = $('.meter i'), wrap = $('.meter'), far = $('.far'), needle = $('.needle'), combo = $('.combo'), bars = [...el.querySelectorAll<HTMLElement>('.tag')], canvas = $<HTMLCanvasElement>('canvas'), cx = canvas.getContext('2d')!;
    const q = questOf(hero, chapter), held = new Set<string>();
    let raf = 0, slow = 1, hits = 0, hitAt = 0, last = performance.now(), due = 0, open: boolean | null = null, noteAt = 0, timer = 0;
    const show = (text: string, ms: number, sub?: string) => { setCall({ text, sub, k: Math.random() }); clearTimeout(timer); timer = window.setTimeout(() => setCall(null), ms); };
    show(ARENAS[CHAPTERS[chapter].arena].name, 2400, CHAPTERS[chapter].bell);

    /** Peta kecil: pemain di tengah, atas = arah pandang kamera. */
    const draw = (me: Spot, look: number, mask: number, target: Spot, isOpen: boolean) => {
      const w = stage.roam!.session.world, r = w.region, S = canvas.width, c = S / 2, k = c / 30, fx = Math.sin(look), fz = Math.cos(look);
      const put = (p: Spot, clamp = false): [number, number, boolean] => {
        const dx = p.x - me.x, dz = p.z - me.z; let x = (-dx * fz + dz * fx) * k, y = -(dx * fx + dz * fz) * k; const d = Math.hypot(x, y), lim = c - 11 * (S / 180), out = d > lim;
        if (clamp && out) { x *= lim / d; y *= lim / d; }
        return [c + x, c + y, out];
      };
      cx.clearRect(0, 0, S, S); cx.save(); cx.beginPath(); cx.arc(c, c, c - 2, 0, 7); cx.clip();
      cx.fillStyle = 'rgba(12,26,19,.82)'; cx.fillRect(0, 0, S, S);
      const [ox, oy] = put({ x: 0, z: 0 }); cx.fillStyle = 'rgba(29,58,39,.95)'; cx.beginPath(); cx.arc(ox, oy, RADIUS * k, 0, 7); cx.fill();
      for (const p of r.pools) { const [x, y] = put(p); cx.fillStyle = p.kind === 'lava' ? '#d9501c' : p.kind === 'es' ? '#9fd4ea' : '#3b87a8'; cx.beginPath(); cx.arc(x, y, p.r * k, 0, 7); cx.fill(); }
      cx.strokeStyle = 'rgba(246,234,208,.34)'; cx.lineWidth = 3.1 * k; cx.lineJoin = cx.lineCap = 'round';
      for (const l of r.paths) { cx.beginPath(); l.forEach((p, i) => { const [x, y] = put(p); if (i) cx.lineTo(x, y); else cx.moveTo(x, y); }); cx.stroke(); }
      const dot = (p: Spot, color: string, size: number, edge = false) => { const [x, y, out] = put(p, edge); if (out && !edge) return; cx.fillStyle = color; cx.strokeStyle = '#0c1a13'; cx.lineWidth = S / 90; cx.beginPath(); cx.arc(x, y, size * (S / 180), 0, 7); cx.fill(); cx.stroke(); };
      w.fruits.forEach((f) => !f.taken && dot(f, DOT.fruit, 3.5));
      w.foes.forEach((b) => b.hp > 0 && b.mood !== 'tenang' && dot(b, DOT.foe, 4.5));
      r.shards.forEach((p, i) => !(mask & (1 << i)) && dot(p, w.shards[i].state === 'bebas' ? DOT.shard : DOT.shut, 6));
      q.rivals.forEach((x) => present(q, done, x) && dot(x.spot, x.stage < done ? DOT.closed : DOT.rival, 6));
      dot(r.gate, isOpen ? DOT.gate : DOT.closed, 7); dot(target, isOpen ? DOT.gate : gapOf(target, r.gate) < 1 ? DOT.closed : q.rivals.some((x) => x.spot === target) ? DOT.rival : DOT.shard, 7.5, true);
      cx.restore();
      cx.fillStyle = '#f6ead0'; cx.strokeStyle = '#0c1a13'; cx.lineWidth = S / 80; const u = S / 180, a = look - w.hero.yaw;
      cx.save(); cx.translate(c, c); cx.rotate(a); cx.beginPath(); cx.moveTo(0, -11 * u); cx.lineTo(8 * u, 8 * u); cx.lineTo(0, 4 * u); cx.lineTo(-8 * u, 8 * u); cx.closePath(); cx.stroke(); cx.fill(); cx.restore();
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const roam = stage.roam, now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!roam) return;
      const w = roam.session.world, h = w.hero, v = h.hp / h.maxHp, mask = takenMask(w);
      if (held.size && !roam.session.paused) roam.turn(((held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0)) * dt * 2.4, 0);
      slow = Math.max(v, slow + (v - slow) * 0.06);
      hp.style.transform = `scaleX(${v})`; lag.style.transform = `scaleX(${slow})`; hp.classList.toggle('low', v < 0.25); drainMark(toxin, v, Math.min(h.venom, h.hp - 1) / h.maxHp);
      meter.style.transform = `scaleX(${h.meter / MAX_METER})`; wrap.classList.toggle('full', h.meter >= MAX_METER);
      combo.style.opacity = hits > 1 && now - hitAt < 1200 ? '1' : '0'; if (now - hitAt > 1200) hits = 0;
      const near = w.foes.filter((b) => b.gone < 40 && b.mood !== 'tenang' && gapOf(b, h) < 13).slice(0, bars.length);
      bars.forEach((t, i) => {
        const b = near[i], p = b && roam.onScreen(b); t.style.opacity = p ? '1' : '0'; if (!p) return;
        t.style.left = `${p[0] * 100}%`; t.style.top = `${p[1] * 100}%`; (t.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, b.hp / b.maxHp)})`; t.classList.toggle('elite', b.elite); t.classList.toggle('now', w.turn === b.id);
      });
      const g = goalOf(hero, q, done, mask, h), dx = g.spot.x - h.x, dz = g.spot.z - h.z, look = roam.look;
      needle.style.transform = `rotate(${Math.atan2(-dx * Math.cos(look) + dz * Math.sin(look), dx * Math.sin(look) + dz * Math.cos(look))}rad)`;
      if ((due -= dt) > 0) return;
      due = 0.07;
      const isOpen = gateOpen(q, done, mask); draw(h, look, mask, g.spot, isOpen);
      far.textContent = `${Math.round(Math.hypot(dx, dz))} m`; setGoal(g.text); setShards(mask);
      if (open === false && isOpen) { actions.sfx('gate'); stage.roam?.rumble(); show('Gerbang terbuka', 2600, `${CHAPTERS[chapter].bell} menunggu`); }
      open = isOpen;
      const calm = !fighting(w) && h.hp > 0, d = calm ? doorAt(q, done, mask, h) : null; setDoor(d);
      const lock = calm && d === null ? lockAt(hero, q, done, mask, h) : null;
      if (lock) { noteAt = now; setNote(lock); } else if (now - noteAt > 1800) setNote(null);
      roam.marks = {
        shards: w.shards.map((x) => x.state), fruits: w.fruits.map((x) => x.taken), gate: isOpen,
        beams: [...w.shards.map((x) => ({ spot: x, color: x.state === 'bebas' ? '#ffd060' : '#ff9a3d', on: x.state !== 'diambil' })), ...q.rivals.map((x) => ({ spot: x.spot, color: '#ff5a20', on: x.stage === done })), { spot: w.region.gate, color: '#9fe86a', on: isOpen }],
      };
    };
    raf = requestAnimationFrame(loop);
    const say = (t: string) => { noteAt = performance.now(); setNote(t); };
    const on = (e: WorldEvent) => {
      if (e.type === 'hit' && e.who === 0) { hits++; hitAt = performance.now(); combo.innerHTML = `<b>${hits}</b> hit`; combo.classList.remove('pop'); void combo.offsetWidth; combo.classList.add('pop'); }
      else if (e.type === 'freed') say('Segelnya pecah. Ambil pecahan loncengnya.');
      else if (e.type === 'shard') { const n = popcount(takenMask(stage.roam!.session.world)); show(`Pecahan ${n} dari ${SHARDS}`, 1700, 'HP bertambah 200'); }
      else if (e.type === 'fruit') say('Buah segar: HP bertambah 300.');
    };
    worldEvents.add(on);
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); actions.pauseWorld(!document.querySelector('.modal.pause')); return; }
      if (e.code === 'KeyQ' || e.code === 'KeyE') held.add(e.code);
      if ((e.code === 'KeyF' || e.code === 'Enter') && !e.repeat && at.current !== null && !document.querySelector('.modal')) { e.preventDefault(); actions.sfx('ui'); story.meet(at.current); }
    }, up = (e: KeyboardEvent) => held.delete(e.code), blur = () => held.clear();
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); worldEvents.delete(on); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }, [hero, chapter, done]);

  const drag = useRef<[number, number] | null>(null);
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const [x, y] = glide(e.clientX - drag.current[0], e.clientY - drag.current[1]), k = coarse ? 0.0062 : 0.0045;
    drag.current = [e.clientX, e.clientY]; stage.roam?.turn(x * k, y * k * 0.7);
  };
  const st = door === null ? null : stagesOf(hero)[door], label = st && (st.kind === 'boss' || door === questOf(hero, chapter).boss ? 'Masuk gerbang' : `Tantang ${foeName(st)}`);
  return (
    <div className="battle world" ref={root}>
      <div className="look" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX, e.clientY]; }} onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} />
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="tag"><i /></div>)}
      <div className={`p p0 me ${hero}`}>
        {s.portraits[0] && <img src={s.portraits[0]} alt="" />}
        <div className="col">
          <div className="hp"><u /><i /><s title="Racun" /></div>
          <div className="line"><b>{CHARACTERS[hero].name}</b><ul className="shards" aria-label={`Pecahan lonceng ${popcount(shards)} dari ${SHARDS}`}>{Array.from({ length: SHARDS }, (_, i) => <li key={i} className={i < popcount(shards) ? 'on' : ''} />)}</ul></div>
          <div className="meter"><i /></div>
        </div>
      </div>
      <div className="goal" aria-live="polite"><i className="needle" aria-hidden="true" /><p>{goal}</p><b className="far" /></div>
      <canvas width={180} height={180} role="img" aria-label="Peta sekitar" />
      <div className="combo c0" />
      {call && !s.fallen && <div className="call" key={call.k}><b>{call.text}</b>{call.sub && <span>{call.sub}</span>}</div>}
      {note && door === null && <p className="note" role="status">{note}</p>}
      {label && !s.fallen && <Btn kind="go" className="ask" onClick={() => story.meet(door!)}>{label}{!coarse && <kbd>F</kbd>}</Btn>}
      <Btn kind="quiet" className="menuBtn" aria-label="Menu penjelajahan" onClick={() => actions.pauseWorld(true)}>Menu</Btn>
      <Touch />
      {s.paused && !s.fallen && (
        <div className="modal pause" role="dialog" aria-label="Menu penjelajahan"><div>
          <h2>Jeda</h2>
          <dl className="controls">{KEYS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="sound"><AudioSettings /></div>
          <div className="row"><Btn kind="go" onClick={() => actions.pauseWorld(false)}>Lanjut</Btn><Btn back onClick={story.toRoute}>Ke peta</Btn></div>
        </div></div>
      )}
      {s.fallen && (
        <div className="modal" role="dialog" aria-label="Tumbang"><div>
          <h2>{CHARACTERS[hero].name} tumbang</h2><p>Pecahan yang sudah diambil tetap jadi milikmu.</p>
          <div className="row"><Btn kind="go" onClick={story.rise}>Bangkit di api unggun</Btn><Btn back onClick={story.toRoute}>Ke peta</Btn></div>
        </div></div>
      )}
    </div>
  );
}
