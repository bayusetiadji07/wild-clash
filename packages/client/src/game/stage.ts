/** Panggung 3D tunggal: arena, kamera, cahaya, petarung. Dipakai menu, pemilihan karakter, dan pertandingan. */
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateScreenshotUsingRenderTargetAsync } from '@babylonjs/core/Misc/screenshotTools';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { Scene } from '@babylonjs/core/scene';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TICK_RATE, liftAt, moveOf, type Fighter, type MoveId, type SimEvent } from '@wild-clash/shared';
import { ArenaView, HeatHaze } from './arena.ts';
import { arenaMood } from './arenaMoods.ts';
import { audio, type Sfx } from './audio.ts';
import { FighterView } from './fighterView.ts';
import { LOOKS } from './looks.ts';
import { PerfWatch } from './perfWatch.ts';
import { HEAT_X, inHeat } from '../story/story.ts';
import { Roam, type Host, type Npc } from '../world/roam.ts';
import { RegionView } from '../world/regionView.ts';
import type { WorldSession } from '../world/session.ts';
import type { WorldEvent } from '../world/sim.ts';
import type { Session } from './session.ts';
import { Vfx } from './vfx.ts';

registerBuiltInLoaders();
/** Bunyi kena per jurus; selain ini memakai light atau heavy menurut kerasnya. */
const HIT_SOUND: Partial<Record<MoveId, Sfx>> = { rise: 'rise', sweep: 'sweep', airKick: 'heavy' };
const BIG_SWING: ReadonlySet<MoveId> = new Set<MoveId>(['heavy', 'sweep', 'airKick']);
export type Quality = 'high' | 'medium' | 'low';
export type View = 'menu' | 'select' | 'battle' | 'scene' | 'world';
/** Adegan dialog: siapa yang sedang bicara (null = narator) dan sikap tiap pemeran. */
export interface Cast { talk: 0 | 1 | null; duo: boolean; /** Lawan sudah menghilang dari adegan. */ gone: boolean; clips: [string, string] }

export class Stage {
  readonly engine: Engine;
  readonly scene: Scene;
  private camera: FreeCamera;
  private shadows: ShadowGenerator | null = null;
  private pipeline: DefaultRenderingPipeline | null = null;
  private key: DirectionalLight;
  private vfx: Vfx;
  private containers = new Map<string, Promise<AssetContainer>>();
  private hemi: HemisphericLight;
  private rim: DirectionalLight;
  private arenas = new Map<string, Promise<ArenaView>>();
  private arena: ArenaView | null = null;
  private regions = new Map<string, Promise<RegionView>>();
  private region: RegionView | null = null;
  /** Dunia jelajah yang sedang ditampilkan. */
  roam: Roam | null = null;
  private wantedArena = '';
  private haze: HeatHaze | null = null;
  private baseExposure = 1.05;
  private peek = 0;
  private ghosts: (FighterView | null)[] = [null, null];
  private castAt = [0, 0];
  private quaked = [-1, -1];
  private gusted = [-1, -1];
  private cued = [-1, -1];
  fighters: (FighterView | null)[] = [null, null];
  private wanted: (string | null)[] = [null, null];
  private camPos = new Vector3(0, 1.7, 7);
  private camAim = new Vector3(0, 1.2, 0);
  private shake = 0;
  private dim = 0;
  private time = 0;
  private perf = new PerfWatch();
  view: View = 'menu';
  focus = 0;
  spin = 0;
  showcaseClip = 'idle';
  private cast: Cast = { talk: null, duo: false, gone: false, clips: ['idle', 'idle'] };
  session: Session | null = null;
  quality: Quality = 'high';
  onEvent: (e: SimEvent) => void = () => {};
  onAutoQuality: (q: Quality) => void = () => {};
  autoQuality = true;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance' });
    const s = (this.scene = new Scene(this.engine));
    s.useRightHandedSystem = true;
    s.skipPointerMovePicking = true;
    s.fogMode = Scene.FOGMODE_LINEAR;
    this.camera = new FreeCamera('cam', this.camPos.clone(), s);
    this.camera.fov = 0.62;
    this.camera.minZ = 0.1; this.camera.maxZ = 90;

    // Warna dan kekuatan cahaya diatur tiap arena (arena.ts).
    this.hemi = new HemisphericLight('sky', new Vector3(0, 1, 0.25), s);
    this.hemi.specular = Color3.Black();
    this.key = new DirectionalLight('sun', new Vector3(0.55, -1, -0.62).normalize(), s);
    this.key.position = new Vector3(-5, 10, 7);
    this.key.autoUpdateExtends = false;
    this.key.orthoLeft = -8.5; this.key.orthoRight = 8.5; this.key.orthoTop = 6; this.key.orthoBottom = -6;
    this.key.shadowMinZ = 2; this.key.shadowMaxZ = 26;
    // Cahaya tepi dari matahari rendah di belakang: memisahkan siluet dari latar.
    this.rim = new DirectionalLight('rim', new Vector3(0.45, -0.35, 1).normalize(), s);
    this.vfx = new Vfx(s);
    s.onBeforeRenderObservable.add(() => this.frame(Math.min(0.1, this.engine.getDeltaTime() / 1000)));
    new ResizeObserver(() => this.engine.resize()).observe(canvas); // juga saat HP diputar
  }

  /** Memuat bila perlu, lalu menukar arena. Panggilan terakhir yang menang. */
  async setArena(id: string, onProgress?: (p: number) => void) {
    this.wantedArena = id;
    let v = this.arenas.get(id);
    if (!v) { v = ArenaView.load(id, this.scene, onProgress); this.arenas.set(id, v); v.catch(() => this.arenas.delete(id)); }
    const next = await v;
    if (this.wantedArena !== id || this.arena === next) return;
    this.closeWorld();
    this.arena?.hide();
    this.arena = next;
    next.show({ hemi: this.hemi, key: this.key, rim: this.rim }, this.vfx);
    this.baseExposure = arenaMood(id).exposure;
    audio.setTheme(id);
    if (this.shadows) for (const m of next.casters) this.shadows.addShadowCaster(m);
    this.refreshHaze();
  }
  /** Getaran panas butuh satu lintasan layar penuh, jadi hanya di kualitas tinggi. */
  private refreshHaze() {
    this.haze?.dispose(); this.haze = null;
    if (this.quality !== 'high' || !this.arena || !arenaMood(this.arena.id).haze || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.haze = new HeatHaze(this.scene, this.camera, () => this.fighters.flatMap((f) => (f?.outer.isEnabled() ? [f.outer.position] : [])));
  }
  /** Kamera mundur sebentar memperlihatkan seluruh arena di layar pemilihan. */
  peekArena(seconds = 4) { this.peek = this.time + seconds; }

  /** Buka wilayah jelajah. Pertarungan, dialog, dan menu menutupnya lagi lewat setArena. */
  async openWorld(o: { chapter: number; arena: string; session: WorldSession; npcs: Npc[]; onEvent: (e: WorldEvent) => void }, onProgress?: (p: number) => void) {
    this.wantedArena = '';
    let v = this.regions.get(o.arena);
    if (!v) { v = RegionView.load(o.arena, o.chapter, this.scene, onProgress); this.regions.set(o.arena, v); v.catch(() => this.regions.delete(o.arena)); }
    const region = await v;
    await this.setFighter(0, o.session.world.hero.char);
    const host: Host = {
      scene: this.scene, camera: this.camera, engine: this.engine, vfx: this.vfx, shadows: () => this.shadows, hero: () => this.fighters[0],
      model: (char, mini) => (mini ? this.load(`${char}.mini`) : this.container(char)),
      flourish: (f, x, y, dt, foe) => this.flourish(0, f, x, y, dt, foe), shake: (k) => { this.shake = Math.max(this.shake, k); }, dim: (k) => { this.dim = k; },
      light: (x, y, z) => this.key.position.set(x - 5, y + 10, z + 7),
    };
    const roam = new Roam(host, o.session, region, o.npcs, o.onEvent);
    await roam.load();
    if (this.wantedArena) { roam.dispose(); return; } // sudah berpindah selagi memuat
    this.closeWorld();
    this.arena?.hide(); this.arena = null; this.haze?.dispose(); this.haze = null;
    this.region = region; this.roam = roam; this.view = 'world';
    this.fighters[1]?.outer.setEnabled(false);
    region.show({ hemi: this.hemi, key: this.key, rim: this.rim }, this.vfx, this.quality);
    this.baseExposure = arenaMood(o.arena).exposure;
    this.camera.fov = 0.85; this.camera.maxZ = 130;
    this.key.orthoLeft = -13; this.key.orthoRight = 13; this.key.orthoTop = 10; this.key.orthoBottom = -10;
    audio.setTheme(o.arena);
    this.castAll(); this.perf.pause();
    this.vfx.prepare(0, o.session.world.hero.char);
    roam.begin();
    await this.settle();
  }
  private closeWorld() {
    if (!this.roam) return;
    this.roam.dispose(); this.roam = null;
    this.region?.hide(); this.region = null;
    this.camera.fov = 0.62; this.camera.maxZ = 90;
    this.key.position.set(-5, 10, 7); this.key.orthoLeft = -8.5; this.key.orthoRight = 8.5; this.key.orthoTop = 6; this.key.orthoBottom = -6;
    this.vfx.cure(); for (let k = 0; k < 4; k++) this.vfx.trail(k >> 1, k & 1, null, '', 0);
    this.vfx.plane(); this.ghosts[0]?.fade(0); this.vfx.vortex(0, 0, 0, 0, 1, 0, false, ''); this.vfx.dragon(0, 0, 0, 1, -1, '');
    this.fighters.forEach((f, i) => { if (f) { f.outer.position.set(i ? 1.1 : -1.1, 0, 0); f.outer.rotation.y = 0; f.outer.scaling.set(i ? -1 : 1, 1, 1); } });
    audio.setIntensity(0);
  }
  /** Daftarkan semua yang membuat bayangan ke pembuat bayangan yang baru. */
  private castAll() {
    const g = this.shadows; if (!g) return;
    for (const f of this.fighters) f?.meshes.forEach((m) => g.addShadowCaster(m));
    for (const m of this.arena?.casters ?? []) g.addShadowCaster(m);
    for (const m of this.roam?.casters ?? []) g.addShadowCaster(m);
    if (this.quality === 'high') for (const m of this.region?.casters ?? []) g.addShadowCaster(m);
  }

  private container(char: string) { return this.load(this.quality === 'high' ? char : `${char}.low`); }
  private load(file: string) {
    let c = this.containers.get(file);
    if (!c) { c = LoadAssetContainerAsync(`/assets/${file}.glb`, this.scene); this.containers.set(file, c); c.catch(() => this.containers.delete(file)); }
    return c;
  }
  preload(chars: string[]) { return Promise.all(chars.map((c) => this.container(c))); }

  /** @param shadow wujud bayangan dari Petualangan; ditandai `*` di `wanted`. */
  async setFighter(slot: 0 | 1, char: string | null, force = false, shadow = false) {
    const key = char && shadow ? `${char}*` : char;
    if (this.wanted[slot] === key && !force) return;
    this.wanted[slot] = key;
    const c = char ? await this.container(char) : null;
    if (this.wanted[slot] !== key) return; // sudah diganti selagi memuat
    const old = this.fighters[slot];
    if (old) { old.meshes.forEach((m) => this.shadows?.removeShadowCaster(m)); old.dispose(); }
    const v = (this.fighters[slot] = c ? new FighterView(this.scene, c, char!, shadow ? 'shadow' : slot === 1 && this.wanted[0] === char) : null);
    v?.meshes.forEach((m) => this.shadows?.addShadowCaster(m));
    this.ghosts[slot]?.dispose();
    this.ghosts[slot] = c && LOOKS[char!].illusion ? new FighterView(this.scene, c, char!, false, true) : null;
    this.ghosts[slot]?.fade(0);
    if (v) { v.outer.position.x = slot ? 1.1 : -1.1; v.outer.scaling.x = slot ? -1 : 1; }
  }

  async setQuality(q: Quality) {
    const changed = (q === 'high') !== (this.quality === 'high');
    this.quality = q;
    this.perf.reset();
    const dpr = Math.min(devicePixelRatio || 1, q === 'high' ? 1.5 : q === 'medium' ? 1 : 0.75);
    this.engine.setHardwareScalingLevel(1 / dpr);
    this.shadows?.dispose(); this.shadows = null;
    this.pipeline?.dispose(); this.pipeline = null;
    if (q !== 'low') {
      const g = (this.shadows = new ShadowGenerator(q === 'high' ? 2048 : 1024, this.key));
      g.usePercentageCloserFiltering = true;
      g.filteringQuality = q === 'high' ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_LOW;
      g.bias = 0.0022; g.normalBias = 0.018; g.darkness = 0;
      g.frustumEdgeFalloff = 0.25;
      this.castAll();
      const p = (this.pipeline = new DefaultRenderingPipeline('post', true, this.scene, [this.camera]));
      p.samples = q === 'high' ? 4 : 1;
      p.fxaaEnabled = q !== 'high';
      p.bloomEnabled = true; p.bloomThreshold = 0.82; p.bloomWeight = 0.32; p.bloomKernel = 48; p.bloomScale = 0.5;
    }
    const ip = this.scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.contrast = 1.18;
    ip.vignetteEnabled = q !== 'low'; ip.vignetteWeight = 2.2;
    this.refreshHaze(); this.region?.setQuality(q);
    if (changed) await Promise.all(this.wanted.map((c, i) => c && this.setFighter(i as 0 | 1, c.replace('*', ''), true, c.endsWith('*'))));
  }

  run() { this.engine.runRenderLoop(() => this.scene.render()); }
  get fps() { return this.engine.getFps(); }

  setCast(c: Partial<Cast>) {
    c.clips?.forEach((k, i) => { if (k !== this.cast.clips[i]) this.fighters[i]?.restartClock(); });
    this.cast = { ...this.cast, ...c };
  }

  /** Menunggu shader siap, paling lama beberapa detik, supaya pemeran tidak muncul sepotong-sepotong. */
  async settle() { this.scene.render(); await Promise.race([this.scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 6000))]); }

  startBattle(s: Session) {
    this.session?.dispose();
    this.session = s;
    this.view = 'battle';
    this.shake = 0;
    this.perf.pause();
    this.camPos.set(0, 1.5, 9.5);
    s.state.f.forEach((f, i) => this.vfx.prepare(i, f.char));
    audio.setIntensity(1);
  }
  endBattle(view: View = 'menu') {
    this.session?.dispose();
    this.session = null;
    this.view = view;
    for (let i = 0; i < 4; i++) this.vfx.trail(i >> 1, i & 1, null, '', 0);
    this.vfx.heat(HEAT_X, null); this.vfx.cure();
    if (this.arena) this.arena.gale = 0;
    this.ghosts.forEach((g, i) => { g?.fade(0); this.vfx.vortex(i, 0, 0, 0, 1, 0, false, ''); this.vfx.dragon(i, 0, 0, 1, -1, ''); });
    this.fighters.forEach((f, i) => { if (f) { f.outer.position.set(i ? 1.1 : -1.1, 0, 0); f.outer.scaling.x = i ? -1 : 1; } });
    audio.setIntensity(0);
  }

  /** Potret HUD dirender dari model 3D yang sedang dipakai. */
  async portrait(slot: 0 | 1): Promise<string> {
    const f = this.fighters[slot]!;
    const cam = new FreeCamera('portrait', Vector3.Zero(), this.scene);
    const h = f.anim.joint('head')!.getAbsolutePosition(), yaw = this.roam ? f.outer.rotation.y : (f.outer.scaling.x * Math.PI) / 2, fx = Math.sin(yaw), fz = Math.cos(yaw);
    // Serong dari depan. Di duel kamera selalu di sisi penonton, ke mana pun petarung menghadap.
    const sx = this.roam ? -fz : 0, sz = this.roam ? fx : 1, z = this.roam ? h.z : 0;
    cam.position.set(h.x + fx * 0.62 + sx * 0.98, h.y + 0.12, z + fz * 0.62 + sz * 0.98);
    cam.setTarget(new Vector3(h.x + fx * 0.03, h.y + 0.1, h.z + (this.roam ? fz * 0.03 : 0)));
    cam.fov = 0.5; cam.minZ = 0.05;
    try { return await CreateScreenshotUsingRenderTargetAsync(this.engine, cam, { width: 160, height: 160 }, 'image/png', 4, true); }
    finally { cam.dispose(); }
  }

  private frame(dt: number) {
    this.time += dt;
    this.arena?.update(this.time, dt);
    if (this.roam) this.roam.frame(dt, this.time); else if (this.session) this.battle(this.session, dt); else if (this.view === 'scene') this.tableau(dt); else this.display(dt);
    const dark = this.roam ? this.roam.dark : this.fighters.find((f) => f?.shade && f.outer.isEnabled());
    this.vfx.shroud(dark ? dark.outer.position : null, dark?.char);
    if (this.roam) this.jolt();
    this.vfx.update(dt);
    this.dim = Math.max(0, this.dim - dt * 1.6);
    this.scene.imageProcessingConfiguration.exposure = this.baseExposure - Math.min(0.5, this.dim);
    this.watchPerformance(dt);
  }

  private display(dt: number) {
    const sel = this.view === 'select', wideShot = sel && this.time < this.peek;
    this.fighters.forEach((f, i) => {
      if (!f) return;
      if (this.view === 'battle') { // berhadapan sebelum ronde dimulai; juga dipakai untuk potret
        f.outer.setEnabled(true);
        f.outer.position.set(i ? 1.7 : -1.7, 0, 0); f.outer.scaling.x = i ? -1 : 1; f.inner.rotation.y = Math.PI / 2;
        f.showcase(dt);
        return;
      }
      f.outer.setEnabled(!sel || (i === this.focus && !wideShot));
      f.inner.rotation.y = Math.PI / 2 + (sel ? this.spin - 0.75 : -0.35);
      if (sel) f.outer.position.x = 0;
      else f.outer.position.x = i ? 1.15 : -0.35;
      f.showcase(dt, sel ? this.showcaseClip : 'idle');
    });
    const wide = this.engine.getAspectRatio(this.camera) > 1.2;
    const t = this.time * 0.16;
    if (wideShot) { const u = (this.peek - this.time) * 0.55; this.aim((wide ? 1.6 : 0) + Math.sin(u) * 2.2, 2.3, wide ? 10 : 13, (wide ? 1.6 : 0) + Math.sin(u) * 0.8, wide ? 1.9 : 1, dt, 3); }
    else if (sel) this.aim(wide ? 0.8 : 0, 1.25, wide ? 4.5 : 6.4, wide ? 0.8 : 0, wide ? 1.0 : 0.62, dt, 5);
    else this.aim((wide ? -1.1 : 0.4) + Math.sin(t) * 0.35, 1.15 + Math.cos(t) * 0.08, wide ? 5.4 : 8.4, wide ? -0.75 : 0.4, wide ? 1.2 : 0.7, dt, 2.4);
  }

  /** Dua petarung berhadapan, sedikit menoleh ke kamera; kamera mendekat ke yang bicara. */
  private tableau(dt: number) {
    const { talk, duo, gone, clips } = this.cast, wide = this.engine.getAspectRatio(this.camera) > 1.2, drift = Math.sin(this.time * 0.35) * 0.07;
    this.fighters.forEach((f, i) => {
      if (!f) return;
      f.outer.setEnabled(i === 0 || (duo && !gone));
      f.outer.position.set(duo ? (i ? 0.85 : -0.85) : 0, 0, 0); f.outer.scaling.x = i ? -1 : 1;
      f.inner.rotation.y = Math.PI / 2 - 0.55;
      f.showcase(dt, clips[i]);
    });
    if (talk === null) { this.aim(drift * 6, 1.75, wide ? 6.6 : 9.5, drift * 2, wide ? 0.95 : 0.4, dt, 1.8); return; }
    const s = talk ? 1 : -1, x = duo ? s * 0.85 : 0;
    this.aim(x - s * 0.5 + drift, 1.4, wide ? 3.6 : 4.8, x - s * 0.24, wide ? 0.95 : 0.66, dt, 3.2);
  }

  private aim(x: number, y: number, z: number, tx: number, ty: number, dt: number, k: number) {
    const u = 1 - Math.exp(-dt * k);
    this.camPos.x += (x - this.camPos.x) * u; this.camPos.y += (y - this.camPos.y) * u; this.camPos.z += (z - this.camPos.z) * u;
    this.camAim.x += (tx - this.camAim.x) * u; this.camAim.y += (ty - this.camAim.y) * u;
    this.camera.position.copyFrom(this.camPos);
    this.jolt(dt);
    this.camera.setTarget(this.camAim);
  }
  private jolt(dt = Math.min(0.1, this.engine.getDeltaTime() / 1000)) {
    if (this.shake <= 0.001) return;
    this.camera.position.x += (Math.random() - 0.5) * this.shake;
    this.camera.position.y += (Math.random() - 0.5) * this.shake;
    this.shake *= Math.exp(-dt * 11);
  }

  private battle(s: Session, dt: number) {
    for (const e of s.update(dt)) { this.effects(e, s); this.onEvent(e); }
    const { state, prev } = s, frozen = state.hitstop > 0;
    if (this.arena) this.arena.gale = s.gale ?? 0;
    if (s.rules?.includes('heat')) this.vfx.heat(HEAT_X, [-1, 1].map((d) => state.f.some((f, i) => f.x * d > 0 && inHeat(state, i))) as [boolean, boolean], this.time, dt);
    const a = frozen || state.tick - prev.tick !== 1 ? 1 : s.alpha;
    const xs = [0, 0];
    let top = 0;
    state.f.forEach((f, i) => {
      const v = this.fighters[i], p = prev.f[i];
      const jump = Math.abs(f.x - p.x) > 1.2;
      const x = (jump ? f.x : p.x + (f.x - p.x) * a) + s.offset[i][0], y = Math.max(0, (jump ? f.y : p.y + (f.y - p.y) * a) + s.offset[i][1]);
      const rise = f.status === 'attack' ? moveOf(f)?.hold : null;
      xs[i] = x; top = Math.max(top, y, rise ? Math.max(liftAt(rise, f.t + 9), liftAt(rise, f.t + 18)) : 0); // kamera mendahului petarung yang terbang membawa lawannya
      if (!v) return;
      v.outer.setEnabled(true);
      v.inner.rotation.y = Math.PI / 2;
      const hurt = frozen && (f.status === 'hitstun' || f.status === 'launched' || f.status === 'blockstun' || f.status === 'grabbed');
      const by = state.f[1 - i], hold = f.status === 'grabbed' ? moveOf(by)?.hold : null;
      v.update(f, f.t + (frozen ? 0 : a - 1), x, y, dt, hurt ? Math.sin(state.hitstop * 2.4) * 0.035 : 0, hold ? { hold, t: by.t + (frozen ? 0 : a - 1) } : null);
      this.flourish(i, f, x, y, dt);
      this.vfx.venom(i, f.venom > 0 && f.hp > 0 ? v.anim.joint('chest')! : null);
      const m = moveOf(f), nodes = f.move ? LOOKS[f.char].striker[f.move] : [];
      const energy = f.move === 'special' || f.move === 'ultimate';
      const on = m && f.t >= (energy ? 3 : m.startup - 2) && f.t <= m.hits.at(-1)!.to + 2;
      for (let k = 0; k < 2; k++) this.vfx.trail(i, k, on && nodes[k] ? v.anim.joint(nodes[k])! : null, f.char, energy ? 420 : f.move && BIG_SWING.has(f.move) || f.move === 'air' || f.move === 'rise' ? 130 : 0);
    });
    const mid = (xs[0] + xs[1]) / 2, sep = Math.abs(xs[0] - xs[1]);
    const asp = this.engine.getAspectRatio(this.camera);
    let z = Math.max(4.7, 3.0 + (sep + 1.6) * (1.62 / Math.max(0.6, asp)) * 0.98), y = 1.45 + top * 0.45;
    z += Math.max(0, top - 0.9) * 1.8; // lompatan tinggi: mundur supaya kepala dan lawan di bawah sama-sama terlihat
    if (asp < 1) z = Math.min(z, 13);
    if (state.phase === 'intro') { const u = Math.min(1, state.phaseT / 90); z += (1 - u) * 2.2; y += (1 - u) * 0.8; }
    if (asp > 1 && ((state.phase === 'roundEnd' && state.phaseT > 60) || state.phase === 'matchEnd') && state.roundWinner >= 0) {
      const wx = xs[state.roundWinner] + (state.phase === 'matchEnd' ? 0.85 : 0); // sisakan ruang untuk panel hasil
      this.aim(wx, 1.35, 3.9, wx, 1.15, dt, 3);
      return;
    }
    const lim = Math.max(0, 7.4 - z * 0.36 * asp);
    const cx = Math.max(-lim, Math.min(lim, mid));
    this.aim(cx, y, z, cx, 1.02 + top * 0.55, dt, 9);
  }

  /** Efek khas petarung yang mengikuti tick jurus, bukan pukulan yang mengenai. */
  private flourish(i: number, f: Fighter, x: number, y: number, dt: number, foeX = this.session?.state.f[1 - i].x ?? x + f.facing * 1.4) {
    const look = LOOKS[f.char], one = f.move && look.quake?.[f.move], slams = one ? [one] : (f.move && look.quakes?.[f.move]) || [], g = this.ghosts[i];
    if (!slams.length || f.t < this.quaked[i] - 10) this.quaked[i] = -1; // jeda: koreksi jaringan beberapa tick tidak memicu ulang
    for (const at of slams) if (f.t >= at && this.quaked[i] < at) {
      this.quaked[i] = at;
      const big = f.move === 'ultimate' && at === slams.at(-1);
      this.vfx.quake(f.x + f.facing * (one ? 0.85 : 0.3), f.char, big); audio.play(look.slam?.includes(f.move!) ? 'mace' : 'quake'); this.shake = Math.max(this.shake, big ? 0.34 : 0.2);
    }
    const jet = f.move && look.spit?.[f.move], mouth = jet && f.t >= jet[0] && f.t <= jet[1] ? this.fighters[i]?.anim.joint('jaw') : null;
    this.vfx.spit(i, mouth ?? null, f.facing, f.char);
    const gusts = f.move && look.gust?.[f.move];
    if (!gusts || f.t < this.gusted[i] - 10) this.gusted[i] = -1;
    if (gusts) for (const [t, way] of gusts) if (f.t >= t && this.gusted[i] < t) {
      this.gusted[i] = t; this.vfx.gust(x + f.facing * 0.75, y + (way === 'maju' ? 0.95 : 0.35), f.facing, way === 'bawah', f.char); audio.play('gust');
    }
    const cues = f.move && look.cue?.[f.move];
    if (!cues || f.t < this.cued[i] - 10) this.cued[i] = -1;
    if (cues) for (const [t, id] of cues) if (f.t >= t && this.cued[i] < t) { this.cued[i] = t; audio.play(id); }
    const w = f.move && look.vortex?.[f.move];
    this.vfx.vortex(i, w ? Math.max(0, Math.min(1, (f.t - w[0]) / 4, (w[1] - f.t) / 4)) : 0, x, y, f.facing, f.t * 0.5, w?.[2] === 'rebah', f.char);
    this.vfx.dragon(i, x, y, f.facing, look.dragon && f.move === look.dragon ? f.t : -1, f.char);
    if (!g) return;
    if (!f.move || (f.move !== 'special' && f.move !== 'ultimate' && !look.vanish?.[f.move])) { g.fade(0); return; }
    if (f.t <= 2) this.castAt[i] = f.x;
    if (look.illusion === 'shade') {
      const gone = look.vanish?.[f.move]?.some(([a, b]) => f.t >= a && f.t <= b) ?? false;
      this.fighters[i]!.outer.setEnabled(!gone); // hanya siluet energi yang tersisa, jadi lawan tetap bisa membaca arahnya
      const from = look.vanish![f.move]![0][0];
      if (gone) g.update(f, f.t, x, y, dt, 0); else g.update({ ...f, status: 'block', move: null }, f.t, this.castAt[i], 0, dt, 0);
      this.vfx.place(g.outer);
      g.fade(gone ? 0.5 : f.t > from ? Math.max(0, 0.3 - (f.t - from) / 60) : 0);
      return;
    }
    const ult = f.move === 'ultimate', end = moveOf(f)!.total;
    // Special: bayangan tertinggal di tempat awal. Ultimate: bayangan menyerang dari sisi seberang lawan.
    const alpha = ult ? Math.min(1, Math.max(0, (f.t - 14) / 8), Math.max(0, (end - f.t) / 20)) * 0.5 : Math.max(0, 1 - f.t / 26) * 0.6;
    g.update(ult ? { ...f, facing: -f.facing as 1 | -1 } : { ...f, status: 'block', move: null }, f.t, ult ? foeX + f.facing * Math.max(0.7, Math.abs(foeX - f.x)) : this.castAt[i], 0, dt, 0);
    this.vfx.place(g.outer);
    g.fade(alpha);
  }

  private effects(e: SimEvent, s: Session) {
    const S = s.state;
    switch (e.type) {
      case 'hit': {
        const char = S.f[e.by].char;
        this.vfx.impact(e.x, e.y, S.f[e.by].facing, e.strong, char);
        this.fighters[1 - e.by]?.hit(e.strong);
        this.shake = Math.max(this.shake, e.strong ? 0.17 : 0.05);
        audio.play(HIT_SOUND[e.move] ?? (e.strong ? 'heavy' : 'light'));
        if (e.strong) this.vfx.puff(S.f[1 - e.by].x, 14);
        break;
      }
      case 'block': this.vfx.block(e.x, e.y); audio.play('block'); this.shake = Math.max(this.shake, 0.03); break;
      case 'armor': this.vfx.armor(e.x, e.y, S.f[1 - e.by].char); audio.play('armor'); this.shake = Math.max(this.shake, 0.06); break;
      case 'parry': this.vfx.parry(e.x, e.y, S.f[1 - e.by].char); audio.play('parry'); this.shake = Math.max(this.shake, 0.09); break;
      case 'answer': { const f = S.f[e.by]; this.vfx.parry(f.x + f.facing * 0.3, 1.1, f.char); audio.play('parry'); this.shake = Math.max(this.shake, 0.06); break; }
      case 'swing': {
        const f = S.f[e.by];
        if (e.move === 'special') { audio.play('special', LOOKS[f.char].voice, f.char); this.vfx.charge(f.x, 1.2, f.char); }
        else if (e.move === 'ultimate') { audio.play('ultimate', LOOKS[f.char].voice, f.char); this.vfx.charge(f.x, 1.3, f.char); this.dim = 1.0; }
        else audio.play(BIG_SWING.has(e.move) ? 'swingBig' : 'swing');
        break;
      }
      case 'jump': this.vfx.puff(S.f[e.by].x, 8); break;
      case 'seize': audio.play('grab'); this.fighters[1 - e.by]?.hit(false); this.shake = Math.max(this.shake, 0.04); break;
      case 'land': this.vfx.puff(S.f[e.by].x, 10); audio.play('land'); break;
      case 'down': this.vfx.puff(S.f[e.by].x, 26); audio.play('down'); this.shake = Math.max(this.shake, 0.1); break;
      case 'clash': this.vfx.block(e.x, 1.4); audio.play('block'); break;
      case 'ko': audio.play('ko'); this.shake = 0.3; break;
      case 'fight': audio.play('fight'); break;
      case 'suddenDeath': case 'timeUp': audio.play('round'); break;
      case 'matchEnd': audio.play('victory'); break;
    }
  }

  private watchPerformance(dt: number) {
    if (!this.autoQuality || !(this.session || this.roam) || document.hidden || !this.perf.frame(dt) || this.quality === 'low') return;
    const q = this.quality === 'high' ? 'medium' : 'low'; void this.setQuality(q); this.onAutoQuality(q);
  }
  get tickRate() { return TICK_RATE; }
}
