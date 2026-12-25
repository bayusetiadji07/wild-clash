import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DT, LIE, holdAt, moveOf, type Fighter, type Hold } from '@wild-clash/shared';
import { Animator } from './animator.ts';
import { LOOKS } from './looks.ts';

const RAD = Math.PI / 180;
/** Bantingan yang sedang dialami petarung ini, dan tick pelemparnya. */
export interface Grip { hold: Hold; t: number }

export class FighterView {
  readonly outer: TransformNode;
  readonly inner: TransformNode;
  /** Rebah dan putaran tubuh saat dibanting, di dalam arah hadap. */
  private lean: TransformNode;
  private leaning = { tilt: 0, turn: 0, drop: 0, far: 0 };
  /** Waktu sejak lepas dari bantingan; selama itu sikapnya kembali tegak bersamaan dengan pergantian klip. */
  private freed = 1;
  private hipsUp: number;
  /** Sendi dari akar sampai kepala, dan pusat tengkoraknya. */
  private spine: TransformNode[] = [];
  private skull = new Vector3();
  private crown = 0.12;
  readonly meshes: AbstractMesh[];
  readonly anim: Animator;
  readonly char: string;
  private entries;
  private phase = 0;
  private lastT = 0;
  private lastMove: string | null = null;
  private lastStatus = '';
  private slammed = false;
  private airborne = 0;
  private clock = Math.random();
  private flash = 0;
  private mats: PBRMaterial[] = [];
  /** Bayangan di Petualangan: hampir hitam, bertepi cahaya aura. */
  readonly shade: boolean;

  constructor(scene: Scene, container: AssetContainer, char: string, skin: boolean | 'shadow', ghost = false) {
    const alt = skin === true;
    this.char = char;
    this.shade = skin === 'shadow';
    this.outer = new TransformNode(`fighter_${char}`, scene);
    this.inner = new TransformNode('yaw', scene);
    this.inner.parent = this.outer;
    this.inner.rotation.y = Math.PI / 2;
    this.lean = new TransformNode('lean', scene);
    this.lean.parent = this.inner;
    this.entries = container.instantiateModelsToScene((n) => n, true, { doNotInstantiate: true });
    for (const r of this.entries.rootNodes) r.parent = this.lean;
    this.meshes = this.entries.rootNodes.flatMap((r) => r.getChildMeshes());
    for (const m of this.meshes) {
      m.alwaysSelectAsActiveMesh = true; // batas mesh skinned tidak mengikuti pose
      m.receiveShadows = true;
      const mat = m.material as PBRMaterial;
      if (!mat || this.mats.includes(mat)) continue;
      this.mats.push(mat);
      mat.environmentIntensity = 0.8;
      if (ghost) { // bayangan ilusi: siluet energi tembus pandang
        if (LOOKS[char].illusion === 'shade') for (const k of this.meshes) k.useVertexColors = false; // bulunya hampir hitam, jadi siluetnya memakai warna aura penuh
        mat.unlit = true; mat.albedoColor = Color3.FromHexString(LOOKS[char].aura[LOOKS[char].illusion === 'shade' ? 0 : 1]).toLinearSpace(); mat.alpha = 0; mat.transparencyMode = 2; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = true;
        continue;
      }
      if (this.shade) {
        // Hanya mengubah angka, bukan jenis bahan, supaya memakai shader petarung aslinya yang sudah siap.
        const aura = Color3.FromHexString(LOOKS[char].aura[0]).toLinearSpace();
        if (mat.name.includes('eye')) { mat.emissiveColor = aura.scale(2.2); continue; }
        mat.albedoColor = new Color3(0.02, 0.018, 0.045); mat.environmentIntensity = 0.5;
        if (mat.name.includes('fur')) { mat.sheen.isEnabled = true; mat.sheen.color = Color3.Lerp(new Color3(0.13, 0.1, 0.62), aura, 0.18); mat.sheen.intensity = 0.75; mat.sheen.roughness = 0.4; }
      } else if (mat.name.includes('fur')) {
        mat.sheen.isEnabled = true;
        mat.sheen.color = Color3.FromHexString(LOOKS[char].sheen).toLinearSpace();
        mat.sheen.intensity = 0.42;
        mat.sheen.roughness = 0.55;
        if (alt) mat.albedoColor = new Color3(0.62, 0.68, 0.86);
      } else if (mat.name.includes('eye')) mat.emissiveColor = Color3.FromHexString(LOOKS[char].eye).toLinearSpace();
      else if (alt && /cloth|leather/.test(mat.name)) mat.albedoColor = new Color3(0.5, 0.75, 0.95);
    }
    this.anim = new Animator(this.entries.animationGroups);
    this.hipsUp = this.anim.joint('hips')!.position.y;
    for (let n: TransformNode | null = this.anim.joint('head')!; n; n = n.parent as TransformNode | null) this.spine.unshift(n);
    const [up, r] = LOOKS[char].skull ?? [0.12, 0.12]; this.skull.y = up; this.crown = r;
    this.anim.play('idle', 0, 1);
  }

  /** Untuk bayangan: 0 = tidak terlihat. */
  fade(alpha: number) { this.outer.setEnabled(alpha > 0.01); for (const m of this.mats) m.alpha = alpha; }
  hit(strong: boolean) { this.flash = strong ? 1 : 0.65; }

  /** Mode pajangan: menu, pilih karakter. */
  showcase(dt: number, clip = 'idle') {
    this.bend(null, dt);
    this.clock += dt;
    if (clip === 'idle') this.anim.play('idle', ((this.clock * 0.55) % 1) * this.anim.duration('idle'), dt, 0.3);
    else this.anim.play(clip, Math.min(this.clock, this.anim.duration(clip)), dt, 0.2);
    this.decay(dt);
  }
  restartClock() { this.clock = 0; }

  /** Sekejap saat terbanting, sisa putaran bantingan dan klip rebah bertumpuk; badan diangkat secukupnya agar kepala tidak masuk lantai. */
  private clearFloor() {
    for (const n of this.spine) n.computeWorldMatrix(true);
    const floor = this.outer.getAbsolutePosition().y - this.outer.position.y;
    this.inner.position.y = Math.max(0, floor + this.crown - Vector3.TransformCoordinates(this.skull, this.spine.at(-1)!.getWorldMatrix()).y);
  }

  private decay(dt: number) {
    this.flash = Math.max(0, this.flash - dt * 6);
    for (const m of this.mats) if (!m.name.includes('eye')) m.emissiveColor.set(this.flash * 0.26, this.flash * 0.2, this.flash * 0.13);
  }

  /**
   * Memutar seluruh tubuh pada poros pinggul (rebah) dan mengelilingi pelempar (putar). Klipnya sendiri tetap tegak.
   * @param far jarak ke poros putaran; 0 = berputar di tempat.
   */
  private bend(p: { tilt: number; turn: number; y: number; far: number } | null, dt: number) {
    const L = this.leaning;
    let k = 1;
    if (p) { L.tilt = p.tilt; L.turn = p.turn; L.drop = Math.min(0, p.y) * this.hipsUp; L.far = p.far; this.freed = 0; }
    else {
      if (this.freed >= 1) return;
      if (!this.freed) { L.tilt -= Math.round(L.tilt / 360) * 360; L.turn -= Math.round(L.turn / 360) * 360; }
      this.freed = Math.min(1, this.freed + dt / 0.05);
      k = 1 - this.freed * this.freed * (3 - 2 * this.freed);
    }
    const a = -L.tilt * k * RAD, b = L.turn * k * RAD * Math.sign(this.outer.scaling.x), hip = this.anim.joint('hips')!.position;
    const dy = hip.y - (hip.y * Math.cos(a) - hip.z * Math.sin(a)) + L.drop * k, dz = hip.z - (hip.y * Math.sin(a) + hip.z * Math.cos(a)) - L.far;
    this.lean.rotation.set(a, b, 0);
    this.lean.position.set(dz * Math.sin(b), dy, dz * Math.cos(b) + L.far);
  }

  /** @param t tick status termasuk pecahan render. @param grip bantingan lawan, bila sedang dicengkeram. */
  update(f: Fighter, t: number, x: number, y: number, dt: number, shake: number, grip: Grip | null = null) {
    this.outer.position.set(x + shake, y, 0);
    this.inner.position.y = 0;
    this.outer.scaling.x = f.facing; // cermin: dada selalu menghadap kamera
    this.clock += dt;
    const a = this.anim;
    const D = (n: string) => a.duration(n);
    const again = f.t < this.lastT && f.status !== 'idle'; // status yang sama dimulai ulang
    switch (f.status) {
      case 'idle': a.play('idle', ((this.clock * 0.85) % 1) * D('idle'), dt, 0.12); break;
      case 'walkF': case 'walkB': case 'run': {
        const run = f.status === 'run';
        this.phase = (this.phase + (f.vx * f.facing * dt) / (run ? 2.3 : 0.95) + 1) % 1;
        a.play(run ? 'run' : 'walk', this.phase * D('walk'), dt, 0.12);
        break;
      }
      case 'backdash': a.play('backdash', (t / 18) * D('backdash'), dt, 0.05); break;
      case 'jump': a.play('jump', Math.min(1, Math.max(0, 0.5 - f.vy / 19)) * D('jump'), dt, 0.08); break;
      case 'crouch': a.play('crouch', Math.min(1, t / 20) * D('crouch'), dt, 0.06); break;
      case 'block': { const c = f.low ? 'crouchBlock' : 'block'; a.play(c, Math.min(f.low ? 0.7 : 1, t / 22) * D(c), dt, 0.05); break; }
      case 'blockstun': a.play(f.low ? 'crouchBlock' : 'blockhit', (f.low ? 0.72 + 0.28 * Math.min(1, t / f.stun) : Math.min(1, t / f.stun)) * D(f.low ? 'crouchBlock' : 'blockhit'), dt, 0.03, again); break;
      case 'attack': {
        const m = moveOf(f)!;
        // Tick → penanda klip (0, awal1, akhir1, awal2, akhir2, …, selesai).
        const marks = m.hold ? [0, ...m.hold.marks, m.total] : [0, ...m.hits.flatMap((h) => [h.from, h.to]), m.total];
        let k = marks.findIndex((v) => v > t) - 1;
        if (k < 0) k = marks.length - 2;
        const u = Math.min(1, Math.max(0, (t - marks[k]) / (marks[k + 1] - marks[k])));
        a.play(f.move!, k + u, dt, 0.045, again || (this.lastMove !== f.move));
        break;
      }
      case 'hitstun': { const c = f.stun >= 23 ? 'hitHeavy' : 'hit'; a.play(c, Math.min(1, t / f.stun) * D(c), dt, 0.03, again); break; }
      case 'launched':
        if (this.lastStatus !== 'launched') this.airborne = 0; else if (again) this.airborne = 0.24; // dipukul lagi selagi melayang: tetap terbaring, bukan berdiri dulu
        a.play('launched', (t < 9 ? Math.max(this.airborne, (t / 9) * 0.3) : 0.3 + 0.7 * Math.min(1, Math.max(0, -f.vy / 6))) * D('launched'), dt, 0.05); break;
      case 'grabbed': {
        const p = grip && holdAt(grip.hold, grip.t);
        if (p && (Math.abs(p.tilt) > 44 || p.y > 0.4)) a.play('held', Math.min(1, Math.max(0, grip.hold.tuck + Math.sin(t * 0.5) * 0.08)) * Math.min(1, Math.max(0, (p.y - LIE) / 0.45)) * D('held'), dt, 0.12); // meluruskan badan saat menyentuh tanah
        else a.play('grabbed', Math.min(1, t / 16) * D('grabbed'), dt, 0.08);
        break;
      }
      case 'knockdown':
        if (this.lastStatus !== 'knockdown') this.slammed = this.lastStatus === 'grabbed';
        a.play('knockdown', (this.slammed ? 0.13 + 0.87 * Math.min(1, t / 30) : Math.min(1, t / 30)) * D('knockdown'), dt, 0.04); break; // yang dibanting sudah terbaring rata
      case 'getup': a.play('getup', Math.min(1, t / 24) * D('getup'), dt, 0.05); break;
      case 'victory': case 'defeat': a.play(f.status, Math.min(D(f.status), t * DT), dt, 0.25); break;
    }
    const m = f.status === 'attack' ? moveOf(f) : null, spun = m?.hold && holdAt(m.hold, t).turn;
    this.bend(f.status === 'grabbed' && grip ? (({ x: far, ...p }) => ({ ...p, far }))(holdAt(grip.hold, grip.t)) : spun ? { tilt: 0, turn: spun, y: 0, far: 0 } : null, dt);
    if (f.status === 'grabbed' || f.status === 'knockdown') this.clearFloor();
    this.lastT = f.t;
    this.lastMove = f.move;
    this.lastStatus = f.status;
    this.decay(dt);
  }

  dispose() { this.entries.dispose(); this.mats.forEach((m) => m.dispose()); this.lean.dispose(); this.inner.dispose(); this.outer.dispose(); }
}
