import type { Scene } from '@babylonjs/core/scene';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DT, moveOf, type Fighter } from '@wild-clash/shared';
import { Animator } from './animator.ts';
import { LOOKS } from './looks.ts';

export class FighterView {
  readonly outer: TransformNode;
  readonly inner: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly anim: Animator;
  readonly char: string;
  private entries;
  private phase = 0;
  private lastT = 0;
  private lastMove: string | null = null;
  private clock = Math.random();
  private flash = 0;
  private mats: PBRMaterial[] = [];

  constructor(scene: Scene, container: AssetContainer, char: string, alt: boolean, ghost = false) {
    this.char = char;
    this.outer = new TransformNode(`fighter_${char}`, scene);
    this.inner = new TransformNode('yaw', scene);
    this.inner.parent = this.outer;
    this.inner.rotation.y = Math.PI / 2;
    this.entries = container.instantiateModelsToScene((n) => n, true, { doNotInstantiate: true });
    for (const r of this.entries.rootNodes) r.parent = this.inner;
    this.meshes = this.entries.rootNodes.flatMap((r) => r.getChildMeshes());
    for (const m of this.meshes) {
      m.alwaysSelectAsActiveMesh = true; // batas mesh skinned tidak mengikuti pose
      m.receiveShadows = true;
      const mat = m.material as PBRMaterial;
      if (!mat || this.mats.includes(mat)) continue;
      this.mats.push(mat);
      mat.environmentIntensity = 0.8;
      if (ghost) { // bayangan ilusi: siluet energi tembus pandang
        mat.unlit = true; mat.albedoColor = Color3.FromHexString(LOOKS[char].aura[1]).toLinearSpace(); mat.alpha = 0; mat.transparencyMode = 2; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = true;
        continue;
      }
      if (mat.name.includes('fur')) {
        mat.sheen.isEnabled = true;
        mat.sheen.color = Color3.FromHexString(LOOKS[char].sheen).toLinearSpace();
        mat.sheen.intensity = 0.42;
        mat.sheen.roughness = 0.55;
        if (alt) mat.albedoColor = new Color3(0.62, 0.68, 0.86);
      } else if (mat.name.includes('eye')) mat.emissiveColor = Color3.FromHexString(LOOKS[char].eye).toLinearSpace();
      else if (alt && /cloth|leather/.test(mat.name)) mat.albedoColor = new Color3(0.5, 0.75, 0.95);
    }
    this.anim = new Animator(this.entries.animationGroups);
    this.anim.play('idle', 0, 1);
  }

  /** Untuk bayangan: 0 = tidak terlihat. */
  fade(alpha: number) { this.outer.setEnabled(alpha > 0.01); for (const m of this.mats) m.alpha = alpha; }
  hit(strong: boolean) { this.flash = strong ? 1 : 0.65; }

  /** Mode pajangan: menu, pilih karakter. */
  showcase(dt: number, clip = 'idle') {
    this.clock += dt;
    if (clip === 'idle') this.anim.play('idle', ((this.clock * 0.55) % 1) * this.anim.duration('idle'), dt, 0.3);
    else this.anim.play(clip, Math.min(this.clock, this.anim.duration(clip)), dt, 0.2);
    this.decay(dt);
  }
  restartClock() { this.clock = 0; }

  private decay(dt: number) {
    this.flash = Math.max(0, this.flash - dt * 6);
    for (const m of this.mats) if (!m.name.includes('eye')) m.emissiveColor.set(this.flash * 0.26, this.flash * 0.2, this.flash * 0.13);
  }

  /** @param t tick status termasuk pecahan render */
  update(f: Fighter, t: number, x: number, y: number, dt: number, shake: number) {
    this.outer.position.set(x + shake, y, 0);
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
      case 'block': a.play('block', Math.min(1, t / 22) * D('block'), dt, 0.05); break;
      case 'blockstun': a.play('blockhit', Math.min(1, t / f.stun) * D('blockhit'), dt, 0.03, again); break;
      case 'attack': {
        const m = moveOf(f)!;
        // Tick → penanda klip (0, awal1, akhir1, awal2, akhir2, …, selesai).
        const marks = [0, ...m.hits.flatMap((h) => [h.from, h.to]), m.total];
        let k = marks.findIndex((v) => v > t) - 1;
        if (k < 0) k = marks.length - 2;
        const u = Math.min(1, Math.max(0, (t - marks[k]) / (marks[k + 1] - marks[k])));
        a.play(f.move!, k + u, dt, 0.045, again || (this.lastMove !== f.move));
        break;
      }
      case 'hitstun': { const c = f.stun >= 23 ? 'hitHeavy' : 'hit'; a.play(c, Math.min(1, t / f.stun) * D(c), dt, 0.03, again); break; }
      case 'launched': a.play('launched', (t < 9 ? (t / 9) * 0.3 : 0.3 + 0.7 * Math.min(1, Math.max(0, -f.vy / 6))) * D('launched'), dt, 0.05); break;
      case 'grabbed': a.play('grabbed', Math.min(1, t / f.stun) * D('grabbed'), dt, 0.06); break;
      case 'knockdown': a.play('knockdown', Math.min(1, t / 30) * D('knockdown'), dt, 0.04); break;
      case 'getup': a.play('getup', Math.min(1, t / 24) * D('getup'), dt, 0.05); break;
      case 'victory': case 'defeat': a.play(f.status, Math.min(D(f.status), t * DT), dt, 0.25); break;
    }
    this.lastT = f.t;
    this.lastMove = f.move;
    this.decay(dt);
  }

  dispose() { this.entries.dispose(); this.mats.forEach((m) => m.dispose()); this.inner.dispose(); this.outer.dispose(); }
}
