/** State UI dan aksi aplikasi. Terpisah dari simulasi: hanya perubahan layar dan lobby yang lewat sini. */
import { ARENA_IDS, CHARACTER_IDS, type Difficulty, type LobbyState, type MatchResult, type Profile, type SimEvent } from '@wild-clash/shared';
import { useSyncExternalStore } from 'react';
import { audio, type Sfx } from './game/audio.ts';
import { input } from './game/input.ts';
import { LocalSession } from './game/session.ts';
import { Stage, type Quality } from './game/stage.ts';
import { Net, OnlineSession, fetchHistory, fetchProfile, guestSession, renameGuest, type Guest } from './net.ts';

export type Screen = 'boot' | 'menu' | 'training' | 'private' | 'quick' | 'lobby' | 'battle' | 'fighters' | 'profile' | 'settings';
export interface Settings { sfx: number; music: number; mute: boolean; quality: Quality | 'auto' }
export interface ResultView { winner: number; mySlot: number; names: string[]; chars: string[]; stats: { dealt: number; bestCombo: number }[]; rounds: number[]; reason: MatchResult['reason']; online: boolean }
export interface AppState {
  screen: Screen; progress: number; bootError: string | null;
  guest: Guest | null; guestError: string | null;
  settings: Settings; effectiveQuality: Quality;
  lobby: LobbyState | null; slot: number; link: 'ok' | 'reconnecting'; ping: number;
  busy: boolean; error: string | null;
  training: { me: string; ai: string; level: Difficulty; arena: string };
  result: ResultView | null; portraits: [string, string]; paused: boolean; battleId: number; loading: boolean;
}
const saved = (() => { try { return JSON.parse(localStorage.getItem('wc.settings') ?? '{}'); } catch { return {}; } })();
let S: AppState = {
  screen: 'boot', progress: 0, bootError: null, guest: null, guestError: null,
  settings: { sfx: 0.8, music: 0.5, mute: false, quality: 'auto', ...saved }, effectiveQuality: 'high',
  lobby: null, slot: 0, link: 'ok', ping: 0, busy: false, error: null,
  training: { me: 'ragnar', ai: 'fenrir', level: 'normal', arena: ARENA_IDS[0] },
  result: null, portraits: ['', ''], paused: false, battleId: 0, loading: false,
};
const subs = new Set<() => void>();
const set = (p: Partial<AppState>) => { S = { ...S, ...p }; subs.forEach((f) => f()); };
export const useApp = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => S);

export let stage: Stage;
export const battleEvents = new Set<(e: SimEvent) => void>();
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
  stage.setArena(id).then(() => { if (peek && shownArena === id) stage.peekArena(); }, () => { shownArena = ''; set({ error: 'Gagal memuat arena.' }); });
}
function showResult(r: ResultView) { input.enabled = false; set({ result: r, paused: false }); }

async function openBattle(chars: [string, string], arena: string, make: () => LocalSession | OnlineSession) {
  await stage.setArena(arena);
  await stage.setFighter(0, chars[0]);
  await stage.setFighter(1, chars[1], chars[0] === chars[1]);
  stage.view = 'battle';
  stage.scene.render();
  const portraits = [await stage.portrait(0), await stage.portrait(1)] as [string, string];
  input.clear();
  input.enabled = true;
  stage.startBattle(make());
  set({ screen: 'battle', portraits, paused: false, loading: false, result: null, battleId: S.battleId + 1 });
  sfx('round');
}

function go(screen: Screen) {
  set({ screen, error: null });
  const sel = ['training', 'fighters', 'lobby'].includes(screen);
  stage.view = sel ? 'select' : 'menu';
  stage.spin = 0; stage.showcaseClip = 'idle'; stage.focus = 0;
  if (!sel) { void stage.setFighter(0, 'ragnar'); void stage.setFighter(1, 'fenrir'); }
  else if (screen === 'training') { void stage.setFighter(0, S.training.me); showArena(S.training.arena, false); }
  if (screen !== 'training') stage.peekArena(0);
}

const guarded = async (f: () => Promise<unknown>) => {
  if (S.busy) return;
  set({ busy: true, error: null });
  try { if (!S.guest) await actions.connectGuest(); if (!S.guest) throw new Error(S.guestError ?? 'Sesi guest belum siap.'); await f(); }
  catch (e) { set({ error: (e as Error).message }); }
  finally { set({ busy: false }); }
};

export const actions = {
  go, sfx,
  clearError: () => set({ error: null }),
  async boot(canvas: HTMLCanvasElement) {
    try {
      stage = new Stage(canvas);
      const q = S.settings.quality;
      const start: Quality = q !== 'auto' ? q : matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
      stage.autoQuality = q === 'auto';
      stage.onAutoQuality = (e) => set({ effectiveQuality: e });
      stage.onEvent = (e) => {
        battleEvents.forEach((f) => f(e));
        if (e.type === 'matchEnd' && stage.session instanceof LocalSession) {
          const s = stage.session, st = s.state;
          setTimeout(() => { if (stage.session === s) showResult({ winner: st.winner, mySlot: 0, names: s.names, chars: st.f.map((f) => f.char), stats: st.f.map((f) => ({ dealt: f.dealt, bestCombo: f.bestCombo })), rounds: st.history, reason: 'ko', online: false }); }, 400);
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
      if (S.guest) await net.resume(S.guest);
    } catch (e) {
      console.error(e);
      set({ bootError: e instanceof Error ? e.message : String(e) });
    }
  },
  async connectGuest() {
    try { set({ guest: await guestSession(), guestError: null }); } catch (e) { set({ guest: null, guestError: (e as Error).message }); }
  },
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
    set({ loading: true });
    try { await openBattle([t.me, t.ai], t.arena, () => new LocalSession(t.me, t.ai, S.guest?.name ?? 'Kamu', t.level)); }
    catch (e) { console.error(e); set({ loading: false, error: 'Gagal memuat model petarung.' }); }
  },
  pause(v: boolean) { if (stage.session instanceof LocalSession) { stage.session.paused = v; input.clear(); set({ paused: v }); } else set({ paused: v }); },
  exitBattle() {
    if (stage.session instanceof OnlineSession) return void actions.leaveRoom();
    stage.endBattle(); input.enabled = false; set({ result: null, paused: false }); go('menu');
  },
  changeFighter() { stage.endBattle(); input.enabled = false; set({ result: null, paused: false }); go('training'); },

  createRoom: () => guarded(() => net.create(S.guest!)),
  joinRoom: (code: string) => guarded(() => net.join(S.guest!, code)),
  quickMatch: () => guarded(async () => { go('quick'); try { await net.quick(S.guest!); } catch (e) { go('menu'); throw e; } }),
  async leaveRoom() {
    matchId = '';
    await net.leave();
    stage.endBattle(); input.enabled = false;
    set({ lobby: null, result: null, paused: false, link: 'ok', loading: false, ping: 0 });
    go('menu');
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
if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { wc: { get stage() { return stage; }, get state() { return S; }, actions, net, audio } });
