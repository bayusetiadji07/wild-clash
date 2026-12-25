/** Menampilkan dunia jelajah yang sedang berjalan: pemain, bayangan, petarung setempat, kamera, dan efeknya. */
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { moveOf, type Fighter, type MoveId } from '@wild-clash/shared';
import { audio, type Sfx } from '../game/audio.ts';
import { FighterView } from '../game/fighterView.ts';
import { coarse } from '../game/screen.ts';
import { LOOKS } from '../game/looks.ts';
import type { Vfx } from '../game/vfx.ts';
import { gapOf, heightAt, type Spot } from './maps.ts';
import type { Marks, RegionView } from './regionView.ts';
import type { WorldSession } from './session.ts';
import { HERO, fighting, type Body, type WorldEvent } from './sim.ts';

export interface Host {
  scene: Scene; camera: FreeCamera; engine: Engine; vfx: Vfx;
  shadows(): ShadowGenerator | null; hero(): FighterView | null; model(char: string, mini: boolean): Promise<AssetContainer>;
  flourish(f: Fighter, x: number, y: number, dt: number, foeX: number): void;
  shake(k: number): void; dim(k: number): void; light(x: number, y: number, z: number): void;
}
/** Petarung setempat yang berdiri menunggu di tempat duelnya. */
export interface Npc { char: string; shadow: boolean; spot: Spot }
const HIT_SOUND: Partial<Record<MoveId, Sfx>> = { rise: 'rise', sweep: 'sweep', airKick: 'heavy' };
const BIG: ReadonlySet<MoveId> = new Set<MoveId>(['heavy', 'sweep', 'airKick']);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Tinggi sasaran kamera. Di HP lebih rendah, supaya pemain berdiri di atas tombol. */
const LIFT = coarse ? -0.2 : 0.25;
/** Bidang efek: sumbu x setempat menjadi arah hadap. */
const turnOf = (yaw: number) => yaw - Math.PI / 2;

export class Roam {
  /** Arah pandang mendatar kamera, dan kemiringannya. */
  look: number;
  private tilt = 0.36;
  private handled = -9;
  private dist = 5.4;
  private aim = new Vector3();
  private views = new Map<number, FighterView>();
  private spare: FighterView[] = [];
  private stands: { npc: Npc; view: FighterView }[] = [];
  private models = new Map<string, AssetContainer>();
  private from: Spot & { yaw: number } = { x: 0, z: 0, yaw: 0 };
  private stride = 0;
  private now = 0;
  /** Arah stik terakhir: [kanan, maju]. */
  walk: [number, number] = [0, 0];
  marks: Marks = { shards: [], fruits: [], gate: false, beams: [] };
  /** Bayangan terdekat, untuk asap gelapnya. */
  dark: FighterView | null = null;

  constructor(private host: Host, readonly session: WorldSession, readonly region: RegionView, private npcs: Npc[], private onEvent: (e: WorldEvent) => void) {
    this.look = session.world.hero.yaw;
  }
  async load() {
    const kinds = [...new Set(this.session.world.foes.map((b) => b.char))];
    await Promise.all([...kinds.map(async (k) => this.models.set(k, await this.host.model(k, true))), ...this.npcs.map(async (n) => { const c = await this.host.model(n.char, false); this.stands.push({ npc: n, view: new FighterView(this.host.scene, c, n.char, n.shadow ? 'shadow' : false) }); })]);
    // Kelompok terbesar berisi empat; disiapkan sekarang supaya tidak tersendat saat bertemu.
    for (const k of kinds) for (let i = 0; i < 2; i++) this.spare.push(this.make(k));
    for (const s of this.stands) { const h = this.session.world.region.hub; s.view.outer.position.set(s.npc.spot.x, heightAt(this.region.region, s.npc.spot.x, s.npc.spot.z), s.npc.spot.z); s.view.outer.rotation.y = Math.atan2(h.x - s.npc.spot.x, h.z - s.npc.spot.z); s.view.inner.rotation.y = 0; s.view.outer.setEnabled(false); }
  }
  private make(char: string) { const v = new FighterView(this.host.scene, this.models.get(char)!, char, 'shadow'); v.inner.rotation.y = 0; v.outer.setEnabled(false); v.meshes.forEach((m) => this.host.shadows()?.addShadowCaster(m)); return v; }
  get casters(): AbstractMesh[] { return [...this.views.values(), ...this.spare, ...this.stands.map((s) => s.view)].flatMap((v) => v.meshes); }
  /** Letakkan kamera langsung di belakang pemain. */
  begin() { const h = this.session.world.hero; this.look = h.yaw; this.aim.set(h.x, this.ground(h) + 1.3, h.z); this.frame(0, 0); }
  dispose() {
    const g = this.host.shadows();
    for (const v of [...this.views.values(), ...this.spare, ...this.stands.map((s) => s.view)]) { v.meshes.forEach((m) => g?.removeShadowCaster(m)); v.dispose(); }
    this.views.clear(); this.spare = []; this.stands = [];
  }
  /** Putar kamera; dx ke kanan dan dy ke atas, dalam radian. */
  turn(dx: number, dy: number) { this.look -= dx; this.tilt = Math.max(0.02, Math.min(0.85, this.tilt - dy)); this.handled = this.now; }
  /** Tanah bergetar saat gerbang turun. */
  rumble() { this.host.shake(0.25); }
  /** Letak di layar (0..1) sedikit di atas kepala; `null` bila di belakang kamera. */
  onScreen(b: Body): [number, number] | null {
    const v = this.views.get(b.id); if (!v) return null;
    const p = Vector3.TransformCoordinates(new Vector3(b.x, this.ground(b) + b.y + (b.elite ? 2.25 : 2), b.z), this.host.scene.getTransformMatrix());
    return p.z < 0 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1 ? null : [p.x / 2 + 0.5, 0.5 - p.y / 2];
  }
  private ground(s: Spot) { return heightAt(this.region.region, s.x, s.z); }

  frame(dt: number, time: number) {
    this.now = time;
    const { world } = this.session, h = world.hero, fight = fighting(world);
    for (const e of this.session.update(dt)) { this.effect(e); this.onEvent(e); }
    const at = this.session.pose(h), gy = this.ground(at), me = this.host.hero();
    if (me) { me.outer.setEnabled(true); me.inner.rotation.y = 0; this.pose(me, h, at, gy, dt); }
    this.special(h, at, gy, dt);
    this.crowd(dt, at);
    // Racun terlihat pada dirimu dan pada bayangan terdekat yang terkena.
    const sick = world.foes.filter((b) => b.venom > 0 && b.hp > 0 && this.views.has(b.id)).sort((p, q) => gapOf(p, h) - gapOf(q, h))[0];
    this.host.vfx.venom(0, me && h.venom > 0 && h.hp > 0 ? me.anim.joint('chest')! : null); this.host.vfx.venom(1, sick ? this.views.get(sick.id)!.anim.joint('chest')! : null);
    for (const s of this.stands) {
      const d = gapOf(s.npc.spot, at); s.view.outer.setEnabled(d < 42);
      if (d >= 42) continue;
      if (d < 12) s.view.outer.rotation.y += wrap(Math.atan2(at.x - s.npc.spot.x, at.z - s.npc.spot.z) - s.view.outer.rotation.y) * Math.min(1, dt * 4);
      s.view.showcase(dt, 'idle');
    }
    this.view(dt, h, at, gy, fight);
    this.steps(h, dt);
    this.host.light(at.x, gy, at.z);
    this.region.update(time, dt, this.host.camera.position, this.look, at, this.marks);
    audio.setIntensity(fight ? 1 : 0);
  }
  /** Pasang pose satu petarung di dunia. Klipnya sama dengan di duel; arahnya saja yang bebas. */
  private pose(v: FighterView, b: Body, at: { x: number; y: number; z: number; yaw: number }, gy: number, dt: number) {
    const frozen = this.session.world.hitstop > 0, ahead = b.vx * Math.sin(b.yaw) + b.vz * Math.cos(b.yaw), all = Math.hypot(b.vx, b.vz);
    const f: Fighter = { ...b, facing: 1, vx: b.status === 'walkB' ? -Math.max(all, 0.4) : b.status === 'walkF' || b.status === 'run' ? all : ahead };
    const w = this.session.world, by = b.status === 'grabbed' ? [w.hero, ...w.foes].find((o) => o.grip === b.id && o.status === 'attack') : null, hold = by && moveOf(by)?.hold, late = frozen ? 0 : this.session.alpha - 1;
    v.update(f, b.t + late, 0, 0, dt, 0, hold ? { hold, t: by.t + late } : null);
    const hurt = frozen && ['hitstun', 'launched', 'blockstun', 'grabbed'].includes(b.status) ? Math.sin(this.session.world.hitstop * 2.4) * 0.035 : 0, s = b.elite ? 1.14 : 1, melt = b.gone > 26 ? Math.max(0.02, 1 - (b.gone - 26) / 34) : 1;
    v.outer.position.set(at.x + Math.cos(at.yaw) * hurt, gy + at.y, at.z - Math.sin(at.yaw) * hurt);
    v.outer.rotation.y = at.yaw; v.outer.scaling.set(s, s * melt, s);
  }
  private energy(slot: number, v: FighterView, b: Body) {
    const m = moveOf(b), nodes = b.move ? LOOKS[b.char].striker[b.move] : [], hot = b.move === 'special' || b.move === 'ultimate', on = m && b.t >= (hot ? 3 : m.startup - 2) && b.t <= m.hits.at(-1)!.to + 2;
    for (let k = 0; k < 2; k++) this.host.vfx.trail(slot, k, on && nodes[k] ? v.anim.joint(nodes[k])! : null, b.char, hot ? 420 : b.move && BIG.has(b.move) || b.move === 'air' || b.move === 'rise' ? 130 : slot ? 90 : 0);
  }
  /** Efek khas special dan ultimate memakai kode duel: jarak tempuh sejak jurus dimulai menjadi sumbu x. */
  private special(h: Body, at: { x: number; y: number; z: number }, gy: number, dt: number) {
    const v = this.host.hero(); if (!v) return;
    this.energy(0, v, h);
    if (h.status !== 'attack' || h.t <= 2) this.from = { x: h.x, z: h.z, yaw: h.yaw };
    const { x, z, yaw } = this.from, ahead = (at.x - x) * Math.sin(yaw) + (at.z - z) * Math.cos(yaw), foe = this.session.world.foes.filter((b) => b.hp > 0).sort((a, b) => gapOf(a, h) - gapOf(b, h))[0], reach = foe && gapOf(foe, h) < 4 ? gapOf(foe, h) : 1.3;
    this.host.vfx.plane(x, gy, z, turnOf(yaw));
    const shown = v.outer.isEnabled();
    this.host.flourish({ ...h, facing: 1, x: ahead }, ahead, at.y, dt, ahead + reach);
    if (shown && !v.outer.isEnabled() && h.status !== 'attack') v.outer.setEnabled(true);
    this.host.vfx.plane();
  }
  private crowd(dt: number, at: Spot) {
    const { world } = this.session; let best = 1e9; this.dark = null;
    for (const b of world.foes) {
      const d = gapOf(b, at), want = b.gone < 62 && d < (this.views.has(b.id) ? 36 : 32); let v = this.views.get(b.id);
      if (!want) { if (v) { v.outer.setEnabled(false); this.views.delete(b.id); this.spare.push(v); } continue; }
      if (!v) { const i = this.spare.findIndex((s) => s.char === b.char); v = i < 0 ? this.make(b.char) : this.spare.splice(i, 1)[0]; this.views.set(b.id, v); v.outer.setEnabled(true); }
      const p = this.session.pose(b); this.pose(v, b, p, this.ground(p), dt);
      if (d < best && b.hp > 0) { best = d; this.dark = v; }
      if (world.turn === b.id || (world.turn === null && b.status === 'attack')) this.energy(1, v, b);
    }
    if (world.turn === null && !world.foes.some((b) => b.status === 'attack')) for (let k = 0; k < 2; k++) this.host.vfx.trail(1, k, null, '', 0);
  }
  private view(dt: number, h: Body, at: { x: number; y: number; z: number }, gy: number, fight: boolean) {
    const [wx, wy] = this.walk, idle = this.now - this.handled, foe = fight ? this.session.world.foes.filter((b) => b.hp > 0 && b.mood !== 'tenang' && gapOf(b, h) < 7).sort((a, b) => gapOf(a, h) - gapOf(b, h))[0] : undefined;
    // Kamera ikut menoleh: ke arah berjalan, dan ke lawan yang hampir keluar dari layar.
    if (idle > 1.1) {
      if (foe) { const off = wrap(Math.atan2(foe.x - h.x, foe.z - h.z) - this.look); if (Math.abs(off) > 0.75) this.look += (off - Math.sign(off) * 0.75) * Math.min(1, dt * 1.7); }
      else if (wy > -0.6) this.look -= wx * dt * 1.25;
      this.tilt += (0.36 - this.tilt) * Math.min(1, dt * 0.8);
    }
    const u = 1 - Math.exp(-dt * 11), f = this.aim, cam = this.host.camera;
    f.x += (at.x - f.x) * u; f.z += (at.z - f.z) * u; f.y += (gy + 1.3 + at.y * 0.55 - f.y) * (1 - Math.exp(-dt * 7));
    const fx = Math.sin(this.look), fz = Math.cos(this.look), want = foe ? 6.1 : 5.3; let d = want;
    const put = (k: number) => [f.x - fx * Math.cos(this.tilt) * k, f.y + 0.35 + Math.sin(this.tilt) * k, f.z - fz * Math.cos(this.tilt) * k] as const;
    while (d > 1.9 && !this.region.clear(...put(d))) d -= 0.3;
    this.dist += (d - this.dist) * Math.min(1, dt * (d < this.dist ? 12 : 2.5));
    const [x, y, z] = put(this.dist); cam.position.set(x, Math.max(y, this.ground({ x, z }) + 0.35), z);
    cam.setTarget(new Vector3(f.x + fx * 1.2, f.y + LIFT, f.z + fz * 1.2));
  }
  /** Debu dan bunyi langkah mengikuti jarak yang ditempuh. */
  private steps(h: Body, dt: number) {
    if (h.y > 0 || (h.status !== 'run' && h.status !== 'walkF')) { this.stride = 0.6; return; }
    this.stride -= Math.hypot(h.vx, h.vz) * dt;
    if (this.stride > 0) return;
    this.stride = h.status === 'run' ? 1.15 : 0.8;
    const wade = this.region.region.pools.some((p) => p.kind === 'air' && gapOf(p, h) < p.r);
    audio.step(this.region.id, wade, h.status === 'run');
    if (h.status === 'run') { this.host.vfx.plane(h.x, this.ground(h), h.z); this.host.vfx.puff(0, 3); this.host.vfx.plane(); }
  }

  private effect(e: WorldEvent) {
    const { vfx } = this.host, w = this.session.world, body = (id: number) => (id === HERO ? w.hero : w.foes.find((b) => b.id === id)!);
    const near = (b: Spot) => Math.max(0, 1 - gapOf(b, w.hero) / 24);
    if (e.type === 'hit' || e.type === 'block' || e.type === 'armor' || e.type === 'parry') {
      const a = body(e.who), o = body(e.to); vfx.plane(e.x, this.ground(e), e.z, turnOf(e.yaw));
      if (e.type === 'block') { vfx.block(0, e.y); audio.play('block'); this.host.shake(0.03); }
      else if (e.type === 'armor') { vfx.armor(0, e.y, o.char); audio.play('armor'); this.host.shake(0.05); }
      else if (e.type === 'parry') { vfx.parry(0, e.y, o.char); audio.play('parry'); this.host.shake(0.07); }
      else {
        vfx.impact(0, e.y, 1, e.strong, a.char); if (e.strong) vfx.puff(0, 14);
        (e.to === HERO ? this.host.hero() : this.views.get(o.id))?.hit(e.strong);
        this.host.shake(e.strong ? 0.13 : 0.04); audio.play(HIT_SOUND[e.move] ?? (e.strong ? 'heavy' : 'light'));
      }
    } else if ('who' in e) {
      const b = body(e.who), k = near(b); vfx.plane(b.x, this.ground(b), b.z, turnOf(b.yaw));
      switch (e.type) {
        case 'swing':
          if (e.move === 'special' || e.move === 'ultimate') { audio.play(e.move, LOOKS[b.char].voice, b.char); vfx.charge(0, 1.2, b.char); if (e.move === 'ultimate') this.host.dim(0.8); }
          else if (k > 0.5) audio.play(BIG.has(e.move) ? 'swingBig' : 'swing');
          break;
        case 'answer': vfx.parry(0.3, 1.1, b.char); audio.play('parry'); break;
        case 'jump': vfx.puff(0, 8); break;
        case 'seize': audio.play('grab'); this.host.shake(0.04); break;
        case 'land': vfx.puff(0, 10); if (e.who === HERO) audio.play('land'); break;
        case 'down': vfx.puff(0, 26); audio.play('down'); this.host.shake(0.08); break;
        case 'alert': audio.play('alert'); vfx.warn(0, 1.5); break;
        case 'tell': vfx.warn(0, 1.1); audio.play('tell'); break;
        case 'gone': vfx.gain(0, 0.5, LOOKS[b.char].aura[1]); vfx.puff(0, 20); audio.play('vanish'); break;
        case 'burn': vfx.gain(0, 0.3, '#ff6a1a'); audio.play('burn'); break;
      }
    } else if (e.type !== 'fallen') {
      const s = e.type === 'fruit' ? w.fruits[e.at] : w.shards[e.at]; vfx.plane(s.x, this.ground(s), s.z);
      if (e.type === 'freed') { vfx.gain(0, 1.1, '#ffd060'); audio.play('freed'); }
      else if (e.type === 'shard') { vfx.gain(0, 1.2, '#ffe9a0'); audio.play('shard'); }
      else { vfx.gain(0, 0.7, '#9be05a'); audio.play('fruit'); }
    } else audio.play('ko');
    vfx.plane();
  }
}

