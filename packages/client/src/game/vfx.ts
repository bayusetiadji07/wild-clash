import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import type { Atmosphere } from './arenaMoods.ts';
import { LOOKS } from './looks.ts';

type Draw = (c: CanvasRenderingContext2D, s: number) => void;
function tex(scene: Scene, name: string, draw: Draw, s = 128) {
  const t = new DynamicTexture(name, s, scene, true);
  draw(t.getContext() as unknown as CanvasRenderingContext2D, s);
  t.update();
  t.hasAlpha = true;
  return t;
}
const radial = (stops: [number, string][]): Draw => (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([p, k]) => g.addColorStop(p, k));
  c.fillStyle = g;
  c.fillRect(0, 0, s, s);
};
const c4 = (h: string, a = 1) => { const c = Color3.FromHexString(h); return new Color4(c.r, c.g, c.b, a); };

/** Buang partikelnya, tetapi bukan teksturnya: tekstur dipakai bersama. */
const keep = (p: ParticleSystem) => ({ dispose: () => p.dispose(false) });

interface Quad { mesh: Mesh; mat: StandardMaterial; life: number; dur: number; from: number; to: number; spin: number }

export class Vfx {
  private scene: Scene;
  private shaft: DynamicTexture | null = null;
  private wave: Mesh; private waveMat: StandardMaterial; private waveLife = 0;
  private soft; private star; private ring; private smoke;
  private sparks: ParticleSystem[] = [];
  private dust: ParticleSystem;
  private quads: Quad[] = [];
  private next = 0;
  private trails: { ps: ParticleSystem; node: TransformNode | null }[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
    this.soft = tex(scene, 'soft', radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]));
    this.smoke = tex(scene, 'smoke', radial([[0, 'rgba(255,255,255,.55)'], [0.6, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]));
    this.ring = tex(scene, 'ring', radial([[0, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,0)'], [0.92, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]));
    this.star = tex(scene, 'star', (c, s) => {
      c.translate(s / 2, s / 2);
      c.fillStyle = '#fff';
      for (let i = 0; i < 9; i++) {
        c.rotate((Math.PI * 2) / 9);
        c.beginPath(); c.moveTo(-s * 0.035, 0); c.lineTo(0, -s * (i % 2 ? 0.48 : 0.3)); c.lineTo(s * 0.035, 0); c.fill();
      }
      c.beginPath(); c.arc(0, 0, s * 0.13, 0, 7); c.fill();
    });
    for (let i = 0; i < 4; i++) {
      const p = new ParticleSystem(`spark${i}`, 80, scene);
      p.particleTexture = this.soft;
      p.blendMode = ParticleSystem.BLENDMODE_ADD;
      p.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
      p.minScaleY = 2; p.maxScaleY = 5;
      p.minLifeTime = 0.12; p.maxLifeTime = 0.34;
      p.minSize = 0.03; p.maxSize = 0.075;
      p.gravity = new Vector3(0, -9, 0);
      p.manualEmitCount = 0;
      p.start();
      this.sparks.push(p);
    }
    this.dust = this.makeDust();
    for (let i = 0; i < 10; i++) {
      const mesh = CreatePlane('fx', { size: 1 }, scene);
      const mat = new StandardMaterial('fx', scene);
      mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = false; mat.disableDepthWrite = true;
      mesh.material = mat; mesh.billboardMode = 7; mesh.isPickable = false; mesh.setEnabled(false); mesh.renderingGroupId = 1;
      this.quads.push({ mesh, mat, life: 0, dur: 1, from: 0, to: 1, spin: 0 });
    }
    this.wave = CreatePlane('wave', { size: 1 }, scene);
    this.waveMat = new StandardMaterial('wave', scene);
    this.waveMat.disableLighting = true; this.waveMat.alphaMode = Constants.ALPHA_ADD; this.waveMat.backFaceCulling = false; this.waveMat.disableDepthWrite = true; this.waveMat.opacityTexture = this.ring; this.waveMat.diffuseColor = Color3.Black();
    this.wave.material = this.waveMat; this.wave.rotation.x = Math.PI / 2; this.wave.isPickable = false; this.wave.setEnabled(false);
    for (let i = 0; i < 4; i++) {
      const ps = new ParticleSystem(`trail${i}`, 260, scene);
      ps.particleTexture = this.soft;
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.minLifeTime = 0.1; ps.maxLifeTime = 0.3; ps.minSize = 0.12; ps.maxSize = 0.34;
      ps.addSizeGradient(0, 0.3); ps.addSizeGradient(1, 0.02);
      ps.minEmitPower = 0.1; ps.maxEmitPower = 0.7;
      ps.direction1 = new Vector3(-0.5, 0.2, -0.5); ps.direction2 = new Vector3(0.5, 1.2, 0.5);
      ps.minEmitBox = new Vector3(-0.05, -0.05, -0.05); ps.maxEmitBox = new Vector3(0.05, 0.05, 0.05);
      ps.emitRate = 0; ps.emitter = new Vector3();
      ps.start();
      this.trails.push({ ps, node: null });
    }
  }

  private makeDust() {
    const p = new ParticleSystem('dust', 120, this.scene);
    p.particleTexture = this.smoke;
    p.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    p.color1 = c4('#cbb994', 0.4); p.color2 = c4('#a89a78', 0.28); p.colorDead = c4('#a89a78', 0);
    p.minLifeTime = 0.35; p.maxLifeTime = 0.9; p.minSize = 0.18; p.maxSize = 0.55;
    p.addSizeGradient(0, 0.18, 0.3); p.addSizeGradient(1, 0.6, 1);
    p.direction1 = new Vector3(-1.6, 0.25, -0.3); p.direction2 = new Vector3(1.6, 0.8, 0.5);
    p.minEmitPower = 0.5; p.maxEmitPower = 1.6; p.gravity = new Vector3(0, 0.2, 0);
    p.manualEmitCount = 0;
    p.start();
    return p;
  }

  private quad(t: DynamicTexture, x: number, y: number, color: string, from: number, to: number, dur: number, z = 0.55) {
    const q = this.quads[this.next++ % this.quads.length];
    q.mat.opacityTexture = t; // warna dari emissiveColor, bentuk dari alpha
    q.mat.emissiveColor = Color3.FromHexString(color); q.mat.diffuseColor = Color3.Black();
    q.mesh.position.set(x, y, z); q.mesh.rotation.z = Math.random() * 6.28;
    Object.assign(q, { life: dur, dur, from, to, spin: Math.random() - 0.5 });
    q.mesh.setEnabled(true);
  }

  impact(x: number, y: number, dir: number, strong: boolean, char: string) {
    const [hot, deep] = LOOKS[char].aura;
    this.quad(this.star, x, y, '#fff2cf', strong ? 0.7 : 0.4, strong ? 1.8 : 0.95, strong ? 0.17 : 0.11);
    this.quad(this.soft, x, y, hot, strong ? 1.1 : 0.6, strong ? 2.1 : 1.1, 0.16);
    if (strong) this.quad(this.ring, x, y, deep, 0.4, 2.6, 0.26);
    const p = this.sparks[this.next % this.sparks.length];
    p.emitter = new Vector3(x, y, 0.35);
    p.color1 = c4('#fff3c9'); p.color2 = c4(hot); p.colorDead = c4(deep, 0);
    p.direction1 = new Vector3(dir * 0.4, -0.5, -0.4); p.direction2 = new Vector3(dir * 2.2, 1.6, 0.9);
    p.minEmitPower = strong ? 3 : 2; p.maxEmitPower = strong ? 9 : 5;
    p.manualEmitCount = strong ? 46 : 18;
  }
  block(x: number, y: number) {
    this.quad(this.ring, x, y, '#bfe6ff', 0.25, 1.25, 0.2);
    this.quad(this.soft, x, y, '#6fb7ff', 0.5, 0.8, 0.12);
  }
  puff(x: number, n: number) { this.dust.emitter = new Vector3(x, 0.06, 0.1); this.dust.manualEmitCount = n; }
  dustColor(a: string, b: string) { this.dust.color1 = c4(a, 0.4); this.dust.color2 = c4(b, 0.28); this.dust.colorDead = c4(b, 0); }
  /** Hantaman ke tanah: gelombang melebar di lantai, debu, dan pecahan. */
  quake(x: number, char: string, big: boolean) {
    this.waveMat.emissiveColor = Color3.FromHexString(LOOKS[char].aura[0]);
    this.wave.position.set(x, 0.05, 0.1); this.wave.setEnabled(true); this.waveLife = 1;
    this.quad(this.soft, x, 0.25, LOOKS[char].aura[1], 0.8, big ? 4.2 : 2.6, 0.28);
    this.puff(x, big ? 70 : 40);
    const p = this.sparks[this.next % this.sparks.length];
    p.emitter = new Vector3(x, 0.1, 0.2);
    p.color1 = c4(LOOKS[char].aura[0]); p.color2 = c4('#c9a070'); p.colorDead = c4('#5a4030', 0);
    p.direction1 = new Vector3(-1.4, 0.8, -0.5); p.direction2 = new Vector3(1.4, 2, 0.8);
    p.minEmitPower = 2; p.maxEmitPower = big ? 7 : 5; p.manualEmitCount = big ? 70 : 40;
  }
  charge(x: number, y: number, char: string) {
    this.quad(this.ring, x, y, LOOKS[char].aura[0], 4.2, 0.2, 0.32, 0.2);
    this.quad(this.soft, x, y, LOOKS[char].aura[1], 3.2, 1.0, 0.45, -0.5);
  }

  /** Jejak energi mengikuti tangan/kaki yang sedang menyerang. */
  trail(slot: number, k: number, node: TransformNode | null, char: string, rate: number) {
    const t = this.trails[slot * 2 + k];
    if (node && rate) {
      t.ps.color1 = c4(LOOKS[char].aura[0], 0.85); t.ps.color2 = c4(LOOKS[char].aura[1], 0.7); t.ps.colorDead = c4(LOOKS[char].aura[1], 0);
      (t.ps.emitter as Vector3).copyFrom(node.getAbsolutePosition());
    }
    t.ps.emitRate = node ? rate : 0;
  }

  update(dt: number) {
    if (this.waveLife > 0) {
      this.waveLife -= dt * 2.2;
      if (this.waveLife <= 0) this.wave.setEnabled(false);
      else { const e = 1 - this.waveLife ** 2; this.wave.scaling.setAll(0.6 + e * 4.6); this.waveMat.alpha = this.waveLife; }
    }
    for (const q of this.quads) {
      if (q.life <= 0) continue;
      q.life -= dt;
      if (q.life <= 0) { q.mesh.setEnabled(false); continue; }
      const u = 1 - q.life / q.dur, e = 1 - (1 - u) ** 2;
      q.mesh.scaling.setAll(q.from + (q.to - q.from) * e);
      q.mat.alpha = 1 - u * u;
      q.mesh.rotation.z += q.spin * dt;
    }
  }

  /** Serbuk cahaya atau bara di udara; bagian dari suasana arena. */
  motes(a: Atmosphere) {
    const p = new ParticleSystem('motes', a.count, this.scene), [hot, cool] = a.colors;
    p.particleTexture = this.soft;
    p.blendMode = ParticleSystem.BLENDMODE_ADD;
    p.emitter = new Vector3(0, 1.8, -2.5);
    p.minEmitBox = new Vector3(-9, -1.6, -3); p.maxEmitBox = new Vector3(9, 3, 3.5);
    p.addColorGradient(0, c4(hot, 0)); p.addColorGradient(0.3, c4(hot, 0.55), c4(cool, 0.45)); p.addColorGradient(1, c4(cool, 0));
    [p.minSize, p.maxSize] = a.size; [p.minLifeTime, p.maxLifeTime] = a.life;
    p.emitRate = a.count / 6; p.direction1 = new Vector3(-a.drift, a.rise[0], -0.1); p.direction2 = new Vector3(a.drift, a.rise[1], 0.1);
    [p.minEmitPower, p.maxEmitPower] = a.power;
    p.preWarmCycles = 200; p.preWarmStepOffset = 2;
    p.start();
    return keep(p);
  }
  flame(at: Vector3) {
    const p = new ParticleSystem('flame', 60, this.scene);
    p.particleTexture = this.soft; p.blendMode = ParticleSystem.BLENDMODE_ADD; p.emitter = at.add(new Vector3(0, 0.1, 0));
    p.minEmitBox = new Vector3(-0.08, 0, -0.08); p.maxEmitBox = new Vector3(0.08, 0.05, 0.08);
    p.color1 = c4('#ffb547', 0.8); p.color2 = c4('#ff5a12', 0.7); p.colorDead = c4('#8a1500', 0);
    p.minSize = 0.12; p.maxSize = 0.34; p.minLifeTime = 0.25; p.maxLifeTime = 0.6; p.emitRate = 60;
    p.direction1 = new Vector3(-0.15, 1, -0.1); p.direction2 = new Vector3(0.15, 1.8, 0.1); p.minEmitPower = 0.5; p.maxEmitPower = 1;
    p.start();
    return keep(p);
  }
  shafts() {
    const t = this.shaft ??= tex(this.scene, 'shaft', (c, s) => {
      const g = c.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, 'rgba(255,240,190,0)'); g.addColorStop(0.2, 'rgba(255,240,190,.5)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g; c.fillRect(0, 0, s, s);
      c.globalCompositeOperation = 'destination-in';
      const h = c.createLinearGradient(0, 0, s, 0);
      h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = h; c.fillRect(0, 0, s, s);
    });
    return [[-6.2, -4.4, 1.5, 0.2], [-3.4, -7.4, 1.1, 0.14], [0.6, -6.4, 1.7, 0.11], [4.6, -7, 1.2, 0.13], [7.4, -4.9, 1.5, 0.15]].map(([x, z, w, a]) => {
      const m = CreatePlane('shaft', { width: w, height: 11 }, this.scene);
      const mat = new StandardMaterial('shaft', this.scene);
      mat.emissiveColor = Color3.FromHexString('#fff0be'); mat.opacityTexture = t; mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.alpha = a; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.fogEnabled = false;
      m.material = mat; m.position.set(x, 3.8, z); m.rotation.z = -0.42; m.isPickable = false;
      return { dispose: () => m.dispose(false, false) }; // tekstur dipakai bersama
    });
  }
}
