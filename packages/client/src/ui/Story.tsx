/** Layar Petualangan: pilih petarung, peta wilayah, dan adegan dialog. */
import { ARENAS, CHARACTERS } from '@wild-clash/shared';
import { useEffect, useRef, useState } from 'react';
import { actions, story, useApp } from '../app.ts';
import { TALES } from '../story/script.ts';
import { CHAPTERS, LEVELS, LEVEL_IDS, RULES, STAGES, foeName, stagesOf } from '../story/story.ts';
import { SHARDS, popcount, questOf } from '../world/quest.ts';
import { Btn, Head, Roster, SpinPad } from './App.tsx';

export function StoryScreen() { return useApp().story.route ? <Route /> : <Heroes />; }

const Unsaved = () => (useApp().story.unsaved ? <p className="warn" role="status">Browser ini menolak menyimpan data. Kemajuanmu hilang saat halaman ditutup.</p> : null);

function Heroes() {
  const { story: { save }, loading } = useApp();
  const id = save.last, p = save.heroes[id];
  const state = (c: string) => { const h = save.heroes[c]; return h.stage === STAGES ? 'Tamat' : h.begun ? `${h.stage} dari ${STAGES} duel` : 'Belum dimulai'; };
  return (
    <main className="select">
      <Head title="Petualangan" onBack={() => actions.go('menu')} />
      <SpinPad />
      <section className="side">
        <p className="lead">Empat lonceng purba bungkam, dan bayangan lepas dari pemiliknya. Pilih siapa yang mengejarnya. Tiap petarung punya ceritanya sendiri.</p>
        <Roster value={id} onPick={story.hero} note={state} />
        <p className="pitch">{TALES[id].pitch}</p>
        <p>Kemajuan tersimpan di browser ini.</p>
        <Unsaved />
        <Btn kind="go" disabled={loading} onClick={story.begin}>{!p.begun ? `Mulai sebagai ${CHARACTERS[id].name}` : p.stage === STAGES ? 'Buka peta' : 'Lanjutkan'}</Btn>
      </section>
    </main>
  );
}

function Route() {
  const { story: { save, at, chapter }, loading } = useApp();
  const [sure, setSure] = useState(false), list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'center' }); }, []); // di layar pendek
  const hero = save.last, { stage: done, shards } = save.heroes[hero], all = stagesOf(hero), open = all[Math.min(done, STAGES - 1)].chapter, q = questOf(hero, chapter), over = done > q.boss, st = all[at], n = over ? SHARDS : popcount(shards);
  const tasks: [string, boolean][] = [[`Pecahan lonceng: ${n} dari ${SHARDS}`, n === SHARDS], ...q.rivals.map((r): [string, boolean] => [`Duel melawan ${foeName(all[r.stage])}`, done > r.stage]), [`Bos: ${foeName(all[q.boss])}`, over]];
  return (
    <main className="select">
      <Head title={`Petualangan ${CHARACTERS[hero].name}`} onBack={story.heroes} />
      <SpinPad />
      <section className="side">
        <div ref={list} className="route" role="radiogroup" aria-label="Pilih wilayah">{CHAPTERS.map((c, k) => (
          <Btn key={c.arena} role="radio" aria-checked={k === chapter} disabled={k > open} className={`land ${c.arena}`} onClick={() => story.select(k)}>
            <b>{ARENAS[c.arena].name}</b><span>{k > open ? 'Terkunci' : done > questOf(hero, k).boss ? `${c.bell} berbunyi` : `${c.bell} masih bungkam`}</span>
          </Btn>
        ))}</div>
        <div className="brief">
          <h2>{ARENAS[CHAPTERS[chapter].arena].name}</h2>
          <p>Jelajahi wilayahnya, kalahkan bayangan penjaga, dan tantang petarung setempat. Gerbang bos baru terbuka setelah semuanya selesai.</p>
          <ul className="tasks">{tasks.map(([t, ok]) => <li key={t} className={ok ? 'ok' : ''}>{t}{ok && <span>, selesai</span>}</li>)}</ul>
          {!over && <><p><b>Berikutnya, {foeName(st)}.</b> {st.hint}</p>{st.rules.map((r) => <p key={r}><b>{RULES[r].name}.</b> {RULES[r].text}</p>)}</>}
        </div>
        <div className="seg" role="radiogroup" aria-label="Tingkat kesulitan">{LEVEL_IDS.map((l) => <Btn key={l} role="radio" aria-checked={save.level === l} onClick={() => story.level(l)}>{LEVELS[l].name}</Btn>)}</div>
        <Unsaved />
        {done > 0 && (sure
          ? <div className="where"><p>Hapus kemajuan {CHARACTERS[hero].name}?</p><div className="row"><Btn onClick={story.reset}>Hapus</Btn><Btn kind="quiet" back onClick={() => setSure(false)}>Batal</Btn></div></div>
          : <div className="row">{done === STAGES && <Btn disabled={loading} onClick={story.ending}>Lihat penutup</Btn>}<Btn kind="quiet" onClick={() => setSure(true)}>Ulang dari awal</Btn></div>)}
        <Btn kind="go" disabled={loading} onClick={story.explore}>{over ? 'Jelajahi lagi' : 'Jelajahi'}</Btn>
      </section>
    </main>
  );
}

export function Scene() {
  const { scene } = useApp();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); story.skip(); return; }
      if (!['Space', 'Enter', 'ArrowRight', 'KeyJ'].includes(e.code) || (e.target as HTMLElement).closest?.('.skip')) return;
      e.preventDefault();
      if (!e.repeat) story.next();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  if (!scene) return null;
  const l = scene.lines[scene.at], who = l.who === 'hero' ? { name: CHARACTERS[scene.hero].name, char: scene.hero } : l.who === 'foe' ? scene.foe : null;
  return (
    <main className="scene" onClick={story.next}>
      <div className="top"><p>{scene.title}</p><Btn kind="quiet" className="skip" onClick={(e) => { e.stopPropagation(); story.skip(); }}>Lewati</Btn></div>
      <div className={`talk ${who ? `${who.char} ${l.who}` : 'tell'}`} aria-live="polite">
        <div key={scene.at}>{who && <b>{who.name}</b>}<p>{l.text}</p></div>
        <Btn kind="go" onClick={(e) => { e.stopPropagation(); story.next(); }}>Lanjut</Btn>
      </div>
    </main>
  );
}
