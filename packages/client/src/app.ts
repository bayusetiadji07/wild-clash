/** State UI dan aksi aplikasi. Terpisah dari simulasi: hanya perubahan layar dan lobby yang lewat sini. */
import { ARENAS, ARENA_IDS, CHARACTERS, CHARACTER_IDS, checkName, guestName, type Difficulty, type LanInfo, type LobbyState, type MatchResult, type Profile, type SimEvent } from '@wild-clash/shared';
import { useSyncExternalStore } from 'react';
import { audio, type Sfx } from './game/audio.ts';
import { input } from './game/input.ts';
import { coarse } from './game/screen.ts';
import { LocalSession } from './game/session.ts';
import { Stage, type Quality } from './game/stage.ts';
import { CHAPTERS, LEVEL_IDS, STAGES, after, aiFor, before, epilogue, foeName, loadSave, prologue, stagesOf, storeSave, type Level, type Save } from './story/story.ts';
import type { Line } from './story/script.ts';
import { ALL_SHARDS, kindsOf, present, questOf, toughness } from './world/quest.ts';
import { WorldSession } from './world/session.ts';
import { createWorld, revive, takenMask, type World, type WorldEvent, type WorldInput } from './world/sim.ts';
import { invited } from './invite.ts';
import { Net, ONLINE, OnlineSession, fetchHistory, fetchLan, fetchProfile, guestSession, renameGuest, type Guest } from './net.ts';
import { hostRoom, joinRoom, lastSeat, type Me } from './peer.ts';

export type Screen = 'boot' | 'menu' | 'training' | 'private' | 'quick' | 'lan' | 'phone' | 'lobby' | 'battle' | 'fighters' | 'profile' | 'settings' | 'story' | 'scene' | 'world';
export interface Settings { sfx: number; music: number; mute: boolean; quality: Quality | 'auto' }
export interface ResultView { winner: number; mySlot: number; names: string[]; chars: string[]; stats: { dealt: number; bestCombo: number }[]; rounds: number[]; reason: MatchResult['reason']; online: boolean; story?: boolean }
/** `at` babak yang sedang dihadapi; `chapter` wilayah yang dilihat atau dijelajahi; `route` = peta wilayah terbuka, bukan pilihan petarung; `fighting` = pertandingan ini bagian cerita. */
export interface StoryState { save: Save; at: number; chapter: number; route: boolean; fighting: boolean; unsaved: boolean }
export interface AppState {
  screen: Screen; progress: number; bootError: string | null;
  guest: Guest | null; guestError: string | null;
  /** Identitas untuk HP lawan HP; dibuat di HP ini, tanpa server. */
  me: Me;
  /** Alamat dan room terbuka di jaringan ini; null bila servernya bukan tuan rumah lokal. */
  lan: LanInfo | null; lanError: string | null;
  settings: Settings; effectiveQuality: Quality;
  lobby: LobbyState | null; slot: number; link: 'ok' | 'reconnecting'; ping: number;
  busy: boolean; error: string | null;
  training: { me: string; ai: string; level: Difficulty; arena: string };
  story: StoryState; scene: { title: string; lines: Line[]; at: number; hero: string; foe: { name: string; char: string } | null } | null;
  result: ResultView | null; portraits: [string, string]; paused: boolean; battleId: number; loading: boolean;
  /** Pemain tumbang di dunia jelajah dan menunggu bangkit. */
  fallen: boolean;
}
const saved = (() => { try { return JSON.parse(localStorage.getItem('wc.settings') ?? '{}'); } catch { return {}; } })();
const ME_KEY = 'wc.me';
function loadMe(): Me {
  try { const m = JSON.parse(localStorage.getItem(ME_KEY) ?? ''); if (typeof m.id === 'string' && 'name' in checkName(m.name)) return { id: m.id, name: m.name }; } catch { /* baru pertama kali */ }
  const me = { id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''), name: guestName((n) => Math.floor(Math.random() * n)) };
  saveMe(me);
  return me;
}
function saveMe(me: Me) { try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch { /* berlaku sampai halaman ditutup */ } }
let S: AppState = {
  screen: 'boot', progress: 0, bootError: null, guest: null, guestError: null, me: loadMe(), lan: null, lanError: null,
  settings: { sfx: 0.8, music: 0.5, mute: false, quality: 'auto', ...saved }, effectiveQuality: 'high',
  lobby: null, slot: 0, link: 'ok', ping: 0, busy: false, error: null,
  training: { me: 'ragnar', ai: 'fenrir', level: 'normal', arena: ARENA_IDS[0] },
  story: { save: loadSave(), at: 0, chapter: 0, route: false, fighting: false, unsaved: false }, scene: null,
  result: null, portraits: ['', ''], paused: false, battleId: 0, loading: false, fallen: false,
};
const subs = new Set<() => void>();
const set = (p: Partial<AppState>) => { S = { ...S, ...p }; subs.forEach((f) => f()); };
export const useApp = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => S);

export let stage: Stage;
export const battleEvents = new Set<(e: SimEvent) => void>();
export const worldEvents = new Set<(e: WorldEvent) => void>();
const sfx = (id: Sfx) => audio.play(id);
let matchId = '';

const net = new Net({
  lobby(l, slot) {
    const was = S.lobby;
    set({ lobby: l, slot });
    if (stage.session instanceof OnlineSession) stage.session.paused = l.paused;
    if (l.phase === 'lobby') {
      if (S.screen !== 'lobby') shownArena = '';
      if (S.screen === 'battle' || S.result) { stage.endBattle('select'); input.enabled = false; }
      if (l.mode === 'quick' && l.players.length < 2) { if (S.screen !== 'quick') go('quick'); return; }
      if (l.mode === 'quick' && was && was.players.length < 2) sfx('round');
      if (S.screen !== 'lobby') { set({ screen: 'lobby', result: null }); stage.view = 'select'; }
      showLobbyFighter();
    }
  },
  async start(m) {
    if (m.matchId === matchId && stage.session instanceof OnlineSession) { net.send('loaded'); return; }
    matchId = m.matchId;
    set({ loading: true, result: null, slot: m.slot });
    try { await openBattle(m.chars, m.arena, () => new OnlineSession(net, m.slot, m.chars, m.names)); net.send('loaded'); }
    catch { set({ error: 'Gagal memuat model petarung.' }); void actions.leaveRoom(); }
  },
  result(r) {
    const view: ResultView = { winner: r.winner, mySlot: S.slot, names: r.stats.map((s) => s.name), chars: r.stats.map((s) => s.char), stats: r.stats, rounds: r.rounds, reason: r.reason, online: true };
    setTimeout(() => { if (S.lobby?.phase === 'result') showResult(view); }, r.reason === 'ko' ? 900 : 0);
  },
  status: (link) => set({ link }),
  ping: (ping) => set({ ping }),
  closed(reason) {
    matchId = '';
    stage.endBattle(); input.enabled = false;
    set({ lobby: null, screen: 'menu', result: null, link: 'ok', error: reason, loading: false });
  },
});

function showLobbyFighter() {
  const me = S.lobby?.players.find((p) => p.slot === S.slot);
  if (!me) return;
  stage.focus = 0;
  void stage.setFighter(0, me.char);
  showArena(S.lobby!.arena);
}
/** Pilihan arena langsung terlihat sebagai panggung 3D; kamera mundur sebentar saat arenanya berganti. */
let shownArena = '';
function showArena(id: string, peek = id !== shownArena) {
  shownArena = id;
  stage.setArena(id).then(() => { if (peek && shownArena === id) stage.peekArena(S.screen === 'story' ? 2.2 : 4); }, () => { shownArena = ''; set({ error: 'Gagal memuat arena.' }); });
}
function showResult(r: ResultView) { input.enabled = false; set({ result: r, paused: false }); }

async function openBattle(chars: [string, string], arena: string, make: () => LocalSession | OnlineSession, shadow = false) {
  await stage.setArena(arena);
  await stage.setFighter(0, chars[0]);
  await stage.setFighter(1, chars[1], chars[0] === chars[1] && !shadow, shadow);
  stage.view = 'battle';
  stage.scene.render();
  const portraits = [await stage.portrait(0), await stage.portrait(1)] as [string, string];
  input.clear();
  input.enabled = true;
  stage.startBattle(make());
  set({ screen: 'battle', portraits, paused: false, loading: false, result: null, battleId: S.battleId + 1 });
  sfx('round');
}

/* ---------- Petualangan ---------- */
const hero = () => S.story.save.last;
const progress = () => S.story.save.heroes[hero()];
const tell = (p: Partial<StoryState>) => set({ story: { ...S.story, ...p } });
function keep(p: Partial<Save>) { const save = { ...S.story.save, ...p }; tell({ save, unsaved: !storeSave(save) }); }
/** Pecahan lonceng milik satu wilayah: disimpan selama babaknya masih di wilayah yang sama, dan mulai kosong di wilayah berikutnya. */
const chapterOf = (stage: number) => stagesOf(hero())[Math.min(stage, STAGES - 1)].chapter;
const mark = (stage: number) => keep({ heroes: { ...S.story.save.heroes, [hero()]: { stage, begun: true, shards: stage < STAGES && chapterOf(stage) === chapterOf(progress().stage) ? progress().shards : 0 } } });

let onSceneEnd: (() => void) | null = null, spokeAt = 0, vanish = false;
/** Judul adegan, misalnya "Babak 3: Neon City". */
const chapterTitle = (at: number) => `Babak ${at + 1}: ${ARENAS[stagesOf(hero())[at].arena].name}`;
const speak = (l: Line) => { stage.setCast({ talk: l.who === null ? null : l.who === 'hero' ? 0 : 1, gone: vanish && l.who === null }); if (l.bell) sfx('bell'); };
async function playScene(o: { title: string; arena: string; stage?: number; clips?: [string, string]; lines: Line[]; vanish?: boolean }, then: () => void) {
  vanish = !!o.vanish;
  const st = o.stage === undefined ? null : stagesOf(hero())[o.stage];
  set({ loading: true, error: null });
  try {
    await stage.setArena(o.arena);
    await stage.setFighter(0, hero());
    if (st) await stage.setFighter(1, st.foe, false, st.kind !== 'foe');
  } catch (e) { console.error(e); set({ loading: false, error: 'Gagal memuat adegan.' }); showRoute(); return; }
  stage.view = 'scene';
  stage.setCast({ duo: !!st, clips: o.clips ?? ['idle', 'idle'] });
  await stage.settle();
  onSceneEnd = then;
  set({ screen: 'scene', loading: false, result: null, scene: { title: o.title, lines: o.lines, at: 0, hero: hero(), foe: st && { name: foeName(st), char: st.foe } } });
  spokeAt = performance.now();
  speak(o.lines[0]);
}
function endScene() { const f = onSceneEnd; onSceneEnd = null; set({ scene: null }); f?.(); }

/** Peta wilayah: lawan berikutnya di wilayah terpilih berdiri di arenanya. */
function showRoute(chapter = chapterOf(progress().stage)) {
  const q = questOf(hero(), chapter), at = Math.max(q.rivals[0].stage, Math.min(progress().stage, q.boss));
  const st = stagesOf(hero())[at], moved = S.story.at !== at || S.screen !== 'story';
  leaveWorld();
  tell({ route: true, at, chapter, fighting: false });
  set({ screen: 'story', result: null, paused: false });
  stage.view = 'select'; stage.spin = 0; stage.showcaseClip = 'idle'; stage.focus = 0;
  void stage.setFighter(0, st.foe, false, st.kind !== 'foe').catch(() => set({ error: 'Gagal memuat model petarung.' }));
  showArena(st.arena, moved);
}
/* ---------- dunia jelajah ---------- */
/** Dunia yang ditinggalkan untuk duel; dilanjutkan dari tempat yang sama sesudahnya. */
let held: { key: string; world: World } | null = null;
function leaveWorld() { if (stage.roam) stage.roam.session.paused = true; input.roaming = false; input.enabled = false; audio.ambience(null); if (S.fallen) set({ fallen: false }); }
/** Stik mengikuti arah kamera. */
function steer(): WorldInput {
  const [r, f] = input.walk(), c = stage.roam?.look ?? 0;
  if (stage.roam) stage.roam.walk = [r, f];
  return { x: f * Math.sin(c) - r * Math.cos(c), z: f * Math.cos(c) + r * Math.sin(c), bits: input.sample() };
}
function onWorld(e: WorldEvent) {
  if (e.type === 'shard' && S.story.chapter === chapterOf(progress().stage) && progress().stage < STAGES) keep({ heroes: { ...S.story.save.heroes, [hero()]: { ...progress(), shards: takenMask(held!.world) } } });
  if (e.type === 'fallen') { input.enabled = false; const w = held?.world; setTimeout(() => { if (S.screen === 'world' && held?.world === w) set({ fallen: true }); }, 1300); }
  worldEvents.forEach((f) => f(e));
}
/** @param again lanjutkan dunia yang tadi ditinggalkan, bukan mulai dari api unggun. */
async function enterWorld(chapter: number, again = false) {
  if (S.loading) return;
  const me = hero(), { level } = S.story.save, at = progress().stage, q = questOf(me, chapter), key = [me, chapter, level].join('/'), { arena } = CHAPTERS[chapter];
  if (again && held?.key === key) held.world.hero.hp = held.world.hero.maxHp;
  else held = { key, world: createWorld({ hero: me, chapter, taken: at > q.boss ? ALL_SHARDS : progress().shards, kinds: kindsOf(chapter), ...toughness(level, chapter) }) };
  const { world } = held;
  set({ loading: true, error: null });
  try {
    await stage.setFighter(0, me);
    const npcs = q.rivals.filter((r) => present(q, at, r)).map((r) => ({ char: r.char, shadow: r.shade, spot: r.spot }));
    world.still = npcs.map((n) => n.spot);
    await stage.openWorld({ chapter, arena, session: new WorldSession(world, steer), npcs, onEvent: onWorld });
    const portrait = await stage.portrait(0);
    input.roaming = true; input.enabled = true;
    audio.ambience(arena);
    tell({ chapter, route: true, fighting: false });
    set({ screen: 'world', loading: false, paused: false, result: null, fallen: false, portraits: [portrait, ''] });
  } catch (e) { console.error(e); set({ loading: false, error: 'Gagal memuat wilayah.' }); showRoute(chapter); }
}
async function storyBattle() {
  if (S.loading) return;
  const at = S.story.at, me = hero(), st = stagesOf(me)[at];
  set({ loading: true });
  try {
    await openBattle([me, st.foe], st.arena, () => new LocalSession(me, st.foe, [CHARACTERS[me].name, foeName(st)], aiFor(st, S.story.save.level), st.rules), st.kind !== 'foe');
    tell({ fighting: true });
  } catch (e) { console.error(e); set({ loading: false, error: 'Gagal memuat model petarung.' }); showRoute(st.chapter); }
}
function finale() { void playScene({ title: 'Penutup', arena: stagesOf(hero())[STAGES - 1].arena, clips: ['victory', 'idle'], lines: epilogue(hero()) }, () => showRoute()); }

export const story = {
  open() { tell({ route: false, fighting: false }); go('story'); },
  heroes() { tell({ route: false }); go('story'); },
  hero(id: string) { keep({ last: id }); stage.peekArena(0); stage.showcaseClip = 'idle'; void stage.setFighter(0, id); },
  level(l: Level) { if (LEVEL_IDS.includes(l)) keep({ level: l }); },
  begin() {
    if (S.loading) return;
    if (progress().begun) { showRoute(); return; }
    const home = stagesOf(hero()).find((s) => s.kind === 'shadow')!.arena;
    void playScene({ title: 'Pembuka', arena: home, lines: prologue(hero()) }, () => { mark(0); void enterWorld(0); });
  },
  select(chapter: number) { if (chapter <= chapterOf(progress().stage)) showRoute(chapter); },
  explore: () => void enterWorld(S.story.chapter),
  /** Tantang petarung di depanmu, atau masuki gerbang. Dialognya langsung disusul duel. */
  meet(at: number) {
    if (S.loading || at > progress().stage) return;
    leaveWorld(); tell({ at });
    void playScene({ title: chapterTitle(at), arena: stagesOf(hero())[at].arena, stage: at, lines: before(hero(), at) }, () => void storyBattle());
  },
  /** Bangkit di api unggun; pecahan yang sudah diambil tetap. */
  rise() { if (!held) return; revive(held.world); stage.roam?.begin(); input.clear(); input.enabled = true; set({ fallen: false }); },
  /** Tinggalkan duel dan kembali ke tempat tadi di dunia. */
  back() { stage.endBattle('scene'); input.enabled = false; set({ result: null, paused: false }); void enterWorld(S.story.chapter, true); },
  retry: () => void storyBattle(),
  /** Sesudah menang: dialog penutup babak, lalu babak berikutnya atau tamat. */
  proceed() {
    const at = S.story.at; stage.endBattle('scene');
    void playScene({ title: chapterTitle(at), arena: stagesOf(hero())[at].arena, stage: at, clips: ['idle', 'defeat'], lines: after(hero(), at), vanish: stagesOf(hero())[at].kind === 'shadow' }, () => (at === STAGES - 1 ? finale() : at === questOf(hero(), S.story.chapter).boss ? showRoute(S.story.chapter + 1) : void enterWorld(S.story.chapter, true)));
  },
  toRoute() { held = null; if (stage.session) stage.endBattle('select'); showRoute(S.story.chapter); },
  ending() { if (!S.loading) finale(); },
  reset() { keep({ heroes: { ...S.story.save.heroes, [hero()]: { stage: 0, begun: false, shards: 0 } } }); story.heroes(); },
  next() { // klik ganda tidak melompati satu kalimat
    const c = S.scene, now = performance.now(); if (!c || now - spokeAt < 180) return;
    spokeAt = now; if (c.at + 1 >= c.lines.length) { endScene(); return; } set({ scene: { ...c, at: c.at + 1 } }); speak(c.lines[c.at + 1]); },
  skip() { if (S.scene) endScene(); },
};

function go(screen: Screen) {
  set({ screen, error: null });
  const sel = ['training', 'fighters', 'lobby', 'story'].includes(screen);
  stage.view = sel ? 'select' : 'menu';
  stage.spin = 0; stage.showcaseClip = 'idle'; stage.focus = 0;
  if (!sel) { void stage.setFighter(0, 'ragnar'); void stage.setFighter(1, 'fenrir'); }
  else if (screen === 'training') { void stage.setFighter(0, S.training.me); showArena(S.training.arena, false); }
  else if (screen === 'story') void stage.setFighter(0, hero());
  if (screen !== 'training') stage.peekArena(0);
}

const guarded = async (f: () => Promise<unknown>) => {
  if (S.busy) return;
  set({ busy: true, error: null });
  try { if (!S.guest) await actions.connectGuest(); if (!S.guest) throw new Error(S.guestError ?? 'Sesi guest belum siap.'); await f(); }
  catch (e) { set({ error: (e as Error).message }); }
  finally { set({ busy: false }); }
};

const direct = async (open: Parameters<typeof net.enter>[0]) => {
  if (S.busy) return;
  set({ busy: true, error: null });
  try { await net.enter(open); } catch (e) { set({ error: (e as Error).message }); } finally { set({ busy: false }); }
};

export const actions = {
  go, sfx,
  clearError: () => set({ error: null }),
  async boot(canvas: HTMLCanvasElement) {
    try {
      stage = new Stage(canvas);
      const q = S.settings.quality;
      const start: Quality = q !== 'auto' ? q : coarse ? 'low' : 'high';
      stage.autoQuality = q === 'auto';
      stage.onAutoQuality = (e) => set({ effectiveQuality: e });
      stage.onEvent = (e) => {
        battleEvents.forEach((f) => f(e));
        if (e.type === 'matchEnd' && stage.session instanceof LocalSession) {
          const s = stage.session, st = s.state, tale = S.story.fighting;
          if (tale && st.winner === 0) mark(Math.max(progress().stage, S.story.at + 1));
          setTimeout(() => { if (stage.session === s) showResult({ winner: st.winner, mySlot: 0, names: s.names, chars: st.f.map((f) => f.char), stats: st.f.map((f) => ({ dealt: f.dealt, bestCombo: f.bestCombo })), rounds: st.history, reason: 'ko', online: false, story: tale }); }, 400);
        }
      };
      await stage.setQuality(start);
      set({ effectiveQuality: start });
      await stage.setArena(S.training.arena, (p) => set({ progress: p * 0.5 }));
      set({ progress: 0.5 });
      await stage.setFighter(0, 'ragnar');
      set({ progress: 0.75 });
      await stage.setFighter(1, 'fenrir');
      set({ progress: 0.95 });
      stage.run();
      audio.setVolumes(S.settings);
      await actions.connectGuest();
      // Shader dikompilasi di latar. Tunggu, supaya petarung tidak muncul sepotong-sepotong; menyerah setelah 8 detik.
      await Promise.race([stage.scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 8000))]);
      set({ progress: 1, screen: 'menu' });
      const link = invited(location.search);
      if (link) window.history.replaceState(null, '', location.pathname); // muat ulang tidak boleh bergabung dua kali
      const seat = lastSeat();
      if (seat) { set({ loading: true }); await direct((on) => joinRoom(S.me, seat.code, on, seat.n)); if (S.screen !== 'battle') set({ loading: !!S.lobby && S.lobby.phase === 'match' }); return; }
      if (link?.phone) { go('phone'); if (link.room) await actions.joinPhone(link.room); return; }
      if (!S.guest || await net.resume(S.guest) || !link) return;
      go(S.lan ? 'lan' : 'private');
      if (link.room) await actions.joinRoom(link.room);
    } catch (e) {
      console.error(e);
      set({ bootError: e instanceof Error ? e.message : String(e) });
    }
  },
  async connectGuest() {
    if (!ONLINE) { set({ guestError: 'Mode online belum tersedia di versi ini.' }); return; }
    try { set({ guest: await guestSession(), guestError: null }); } catch (e) { set({ guest: null, guestError: (e as Error).message }); return; }
    await actions.findLan();
  },
  async findLan() { try { set({ lan: await fetchLan(), lanError: null }); } catch (e) { set({ lanError: (e as Error).message }); } },
  async profile(): Promise<Profile> {
    if (!S.guest) await actions.connectGuest();
    if (!S.guest) throw new Error(S.guestError ?? 'Belum terhubung ke server.');
    return fetchProfile(S.guest.token);
  },
  history(before: number) { return S.guest ? fetchHistory(S.guest.token, before) : Promise.reject(new Error('Belum terhubung ke server.')); },
  async rename(name: string): Promise<string | null> {
    if (!S.guest) return 'Belum terhubung ke server.';
    try { set({ guest: await renameGuest(S.guest.token, name) }); return null; } catch (e) { return (e as Error).message; }
  },
  settings(p: Partial<Settings>) {
    const settings = { ...S.settings, ...p };
    set({ settings });
    localStorage.setItem('wc.settings', JSON.stringify(settings));
    audio.setVolumes(settings);
    if (p.quality) {
      stage.autoQuality = p.quality === 'auto';
      const q = p.quality === 'auto' ? 'high' : p.quality;
      set({ effectiveQuality: q });
      void stage.setQuality(q);
    }
  },
  training(p: Partial<AppState['training']>) { set({ training: { ...S.training, ...p } }); if (p.me) { stage.peekArena(0); stage.showcaseClip = 'idle'; void stage.setFighter(0, p.me); } if (p.arena) showArena(p.arena, true); },
  view(char: string) { stage.showcaseClip = 'idle'; void stage.setFighter(0, char); },
  spin(dx: number) { stage.spin += dx; },
  async demo(clip: string) {
    stage.showcaseClip = clip; stage.fighters[0]?.restartClock();
    const ms = (stage.fighters[0]?.anim.duration(clip) ?? 1) * 1000 + 250;
    setTimeout(() => { if (stage.showcaseClip === clip) stage.showcaseClip = 'idle'; }, ms);
  },
  async startTraining() {
    if (S.loading) return;
    const t = S.training;
    set({ loading: true }); tell({ fighting: false });
    try { await openBattle([t.me, t.ai], t.arena, () => new LocalSession(t.me, t.ai, [S.guest?.name ?? 'Kamu', `AI ${{ dummy: 'Diam', easy: 'Mudah', normal: 'Sedang', hard: 'Sulit' }[t.level]}`], t.level)); }
    catch (e) { console.error(e); set({ loading: false, error: 'Gagal memuat model petarung.' }); }
  },
  pause(v: boolean) { if (stage.session instanceof LocalSession) { stage.session.paused = v; input.clear(); set({ paused: v }); } else set({ paused: v }); },
  pauseWorld(v: boolean) { if (!stage.roam || S.fallen) return; stage.roam.session.paused = v; input.clear(); input.enabled = !v; set({ paused: v }); },
  exitBattle() {
    if (stage.session instanceof OnlineSession) return void actions.leaveRoom();
    if (S.story.fighting) return story.back();
    stage.endBattle(); input.enabled = false; set({ result: null, paused: false }); go('menu');
  },
  changeFighter() { stage.endBattle(); input.enabled = false; set({ result: null, paused: false }); go('training'); },

  createRoom: (room: 'private' | 'lan' = 'private') => guarded(() => net.create(S.guest!, room)),
  joinRoom: (code: string) => guarded(() => net.join(S.guest!, code)),
  hostPhone: () => direct((on) => hostRoom(S.me, on)),
  joinPhone: (code: string) => direct((on) => joinRoom(S.me, code, on)),
  /** Nama untuk HP lawan HP. Mengembalikan alasan bila ditolak. */
  nameMe(raw: string): string | null { const n = checkName(raw); if ('error' in n) return n.error; const me = { ...S.me, name: n.name }; saveMe(me); set({ me }); return null; },
  quickMatch: () => guarded(async () => { go('quick'); try { await net.quick(S.guest!); } catch (e) { go('menu'); throw e; } }),
  async leaveRoom(to: Screen = 'menu') {
    matchId = '';
    await net.leave();
    stage.endBattle(); input.enabled = false;
    set({ lobby: null, result: null, paused: false, link: 'ok', loading: false, ping: 0 });
    go(to);
  },
  select: (char: string) => { stage.peekArena(0); net.send('select', char); },
  peekArena() { if (S.lobby) showArena(S.lobby.arena, true); },
  /** Host mengusulkan; server yang menetapkan. Menekan arena yang sama memperlihatkannya lagi. */
  selectArena: (id: string) => { if (S.lobby?.arena === id) showArena(id, true); else net.send('arena', id); },
  ready: (v: boolean) => net.send('ready', v),
  startMatch: () => net.send('start'),
  rematch: () => net.send('rematch'),
  toLobby: () => net.send('toLobby'),
  surrender: () => { net.send('surrender'); set({ paused: false }); },
};
export const roster = CHARACTER_IDS;
if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { wc: { get stage() { return stage; }, get state() { return S; }, actions, story, input, net, audio } });
