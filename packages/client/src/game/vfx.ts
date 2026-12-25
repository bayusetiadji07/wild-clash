import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import type { Atmosphere } from './arenaMoods.ts';
import { SpiritDragon } from './dragon.ts';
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

/** Buang partikelnya, tetapi bukan teksturnya: tekstur dipakai bersama. `follow` menggeser sumbernya, untuk suasana di dunia jelajah. */
export interface Air { dispose(): void; follow(x: number, y: number, z: number): void; blow?(k: number): void }
const keep = (...list: ParticleSystem[]): Air => {
  const home = list.map((p) => (p.emitter as Vector3).clone());
  return { dispose: () => list.forEach((p) => p.dispose(false)), follow: (x, y, z) => list.forEach((p, i) => (p.emitter as Vector3).set(home[i].x + x, home[i].y + y, home[i].z + z)) };
};

interface Quad { mesh: Mesh; mat: StandardMaterial; life: number; dur: number; from: number; to: number; spin: number }

export class Vfx {
  private scene: Scene;
  private shaft: DynamicTexture | null = null;
  private wave: Mesh; private waveMat: StandardMaterial; private waveLife = 0;
  private soft; private star; private ring; private smoke; private arc;
  private gusts: { mesh: Mesh; mat: StandardMaterial; life: number; v: Vector3 }[] = [];
  private vortices: { node: TransformNode; spin: TransformNode; mat: StandardMaterial }[] = [];
  private dragons: (SpiritDragon | null)[] = [null, null];
  private brims: { mesh: Mesh; mat: StandardMaterial; ember: ParticleSystem; hot: number }[] = [];
  private wisp: ParticleSystem | null = null;
  private sparks: ParticleSystem[] = [];
  private dust: ParticleSystem;
  private quads: Quad[] = [];
  private next = 0;
  private jets: ParticleSystem[] = [];
  private drips: ParticleSystem[] = [];
  private trails: { ps: ParticleSystem; node: TransformNode | null }[] = [];

  /**
   * Bidang kerja efek. Duel berjalan di bidang z = 0. Dunia jelajah memindahkannya ke tempat kejadian dan memutarnya
   * ke arah hadap petarung, lalu memanggil efek yang sama dengan koordinat setempat.
   */
  private origin = new Vector3();
  private turn = 0;
  plane(x = 0, y = 0, z = 0, turn = 0) { this.origin.set(x, y, z); this.turn = turn; }
  private dir(x: number, y: number, z: number) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return new Vector3(x * c + z * s, y, z * c - x * s); }
  private at(x: number, y: number, z: number) { return this.dir(x, y, z).addInPlace(this.origin); }
  /** Pindahkan benda yang diletakkan pada koordinat setempat ke bidang kerja. */
  place(n: TransformNode) { n.position.copyFrom(this.at(n.position.x, n.position.y, n.position.z)); n.rotation.y = this.turn; }

  constructor(scene: Scene) {
    this.scene = scene;
    this.soft = tex(scene, 'soft', radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]));
    this.smoke = tex(scene, 'smoke', radial([[0, 'rgba(255,255,255,.55)'], [0.6, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]));
    this.ring = tex(scene, 'ring', radial([[0, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,0)'], [0.92, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]));
    // Sabit angin: melengkung ke +x, ujungnya menipis, dengan beberapa garis hembusan di belakangnya.
    this.arc = tex(scene, 'arc', (c, s) => {
      c.translate(s * 0.1, s / 2); c.lineCap = 'round';
      for (const [r, w, a] of [[0.78, 0.05, 1], [0.7, 0.085, 0.5], [0.56, 0.02, 0.45], [0.42, 0.014, 0.3]]) for (let i = 0; i < 40; i++) {
        const u = (i / 40) * 2 - 1, t = u * 0.62; c.strokeStyle = `rgba(255,255,255,${a * (1 - u * u)})`; c.lineWidth = s * w * (1 - u * u * 0.8);
        c.beginPath(); c.arc(0, 0, s * r, t, t + 0.05); c.stroke();
      }
    }, 256);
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
    for (let i = 0; i < 4; i++) {
      const mesh = CreatePlane('gust', { size: 1 }, scene), mat = new StandardMaterial('gust', scene);
      mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.opacityTexture = this.arc; mat.diffuseColor = Color3.Black();
      mesh.material = mat; mesh.isPickable = false; mesh.setEnabled(false);
      this.gusts.push({ mesh, mat, life: 0, v: new Vector3() });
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
    // Dibuat di awal, bukan saat pertama dipakai: shader yang baru dirakit akan melewatkan semburan yang hanya beberapa tick.
    for (let i = 0; i < 2; i++) {
      const p = new ParticleSystem(`spit${i}`, 160, scene), d = new ParticleSystem(`venom${i}`, 40, scene);
      for (const s of [p, d]) { s.particleTexture = this.soft; s.blendMode = ParticleSystem.BLENDMODE_STANDARD; s.emitter = new Vector3(); s.updateSpeed = 1 / 60; s.emitRate = 0; }
      p.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED; p.minSize = 0.09; p.maxSize = 0.24; p.minScaleY = 1; p.maxScaleY = 2.6; p.minLifeTime = 0.16; p.maxLifeTime = 0.36; p.minEmitPower = 4; p.maxEmitPower = 7.5; p.gravity = new Vector3(0, -6, 0);
      p.minEmitBox = new Vector3(-0.03, -0.03, -0.03); p.maxEmitBox = new Vector3(0.03, 0.03, 0.03);
      d.color1 = c4('#d8ff4a', 0.9); d.color2 = c4('#7ccf1e', 0.85); d.colorDead = c4('#3f9a1e', 0);
      d.minSize = 0.1; d.maxSize = 0.24; d.minLifeTime = 0.5; d.maxLifeTime = 1; d.minEmitPower = 0.2; d.maxEmitPower = 0.7; d.gravity = new Vector3(0, 0.8, 0);
      d.minEmitBox = new Vector3(-0.3, -0.6, 0.1); d.maxEmitBox = new Vector3(0.3, 0.4, 0.5); d.direction1 = new Vector3(-0.3, 0.2, 0); d.direction2 = new Vector3(0.3, 1, 0.2);
      p.start(); d.start(); this.jets.push(p); this.drips.push(d);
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
    q.mesh.position.copyFrom(this.at(x, y, z)); q.mesh.rotation.z = Math.random() * 6.28;
    Object.assign(q, { life: dur, dur, from, to, spin: Math.random() - 0.5 });
    q.mesh.setEnabled(true);
  }

  impact(x: number, y: number, dir: number, strong: boolean, char: string) {
    const [hot, deep] = LOOKS[char].aura;
    this.quad(this.star, x, y, '#fff2cf', strong ? 0.7 : 0.4, strong ? 1.8 : 0.95, strong ? 0.17 : 0.11);
    this.quad(this.soft, x, y, hot, strong ? 1.1 : 0.6, strong ? 2.1 : 1.1, 0.16);
    if (strong) this.quad(this.ring, x, y, deep, 0.4, 2.6, 0.26);
    const p = this.sparks[this.next % this.sparks.length];
    p.emitter = this.at(x, y, 0.35);
    p.color1 = c4('#fff3c9'); p.color2 = c4(hot); p.colorDead = c4(deep, 0);
    p.direction1 = this.dir(dir * 0.4, -0.5, -0.4); p.direction2 = this.dir(dir * 2.2, 1.6, 0.9);
    p.minEmitPower = strong ? 3 : 2; p.maxEmitPower = strong ? 9 : 5;
    p.manualEmitCount = strong ? 46 : 18;
  }
  block(x: number, y: number) {
    this.quad(this.ring, x, y, '#bfe6ff', 0.25, 1.25, 0.2);
    this.quad(this.soft, x, y, '#6fb7ff', 0.5, 0.8, 0.12);
  }
  /** Pukulan yang ditahan badan: cincin padat dan serpih kulit, tanpa bintang pukulan supaya tidak tertukar dengan kena. */
  armor(x: number, y: number, char: string) {
    const [hot, deep] = LOOKS[char].aura;
    this.quad(this.ring, x, y, hot, 0.9, 1.7, 0.24); this.quad(this.ring, x, y, deep, 0.5, 1.3, 0.3); this.quad(this.soft, x, y, deep, 0.9, 0.5, 0.2);
    const p = this.sparks[this.next % this.sparks.length]; p.emitter = this.at(x, y, 0.35);
    p.color1 = c4('#fff3e0'); p.color2 = c4(hot); p.colorDead = c4(deep, 0); p.direction1 = this.dir(-1.4, -0.6, -0.3); p.direction2 = this.dir(1.4, 1.2, 0.8); p.minEmitPower = 2; p.maxEmitPower = 5; p.manualEmitCount = 22;
  }
  /** Tangkisan: dua sabit terang berputar menepis pukulan ke samping, lalu kilat tipis di telapaknya. */
  parry(x: number, y: number, char: string) {
    const [hot, deep] = LOOKS[char].aura;
    this.quad(this.star, x, y, '#ffffff', 0.35, 1.5, 0.16); this.quad(this.ring, x, y, '#fffbe0', 0.3, 1.9, 0.26); this.quad(this.ring, x, y, hot, 1.5, 0.6, 0.3); this.quad(this.soft, x, y, deep, 1.3, 0.4, 0.24);
    const p = this.sparks[this.next % this.sparks.length]; p.emitter = this.at(x, y, 0.35);
    p.color1 = c4('#ffffff'); p.color2 = c4(hot); p.colorDead = c4(deep, 0); p.direction1 = this.dir(-0.5, 0.4, -0.5); p.direction2 = this.dir(0.5, 1.8, 0.9); p.minEmitPower = 3; p.maxEmitPower = 7; p.manualEmitCount = 34;
  }
  /** Semburan cairan dari mulut ke depan; `mouth` null menghentikannya. */
  spit(slot: number, mouth: TransformNode | null, facing: number, char: string) {
    const p = this.jets[slot];
    if (!mouth) { p.emitRate = 0; return; }
    const [hot, deep] = LOOKS[char].aura;
    p.color1 = c4(hot, 0.95); p.color2 = c4('#a8e02a', 0.9); p.colorDead = c4(deep, 0);
    p.direction1 = this.dir(facing, -0.12, -0.16); p.direction2 = this.dir(facing, 0.3, 0.16);
    (p.emitter as Vector3).copyFrom(mouth.getAbsolutePosition()); p.emitRate = 1100;
  }
  /** Hentikan semburan dan racun kedua petarung. */
  cure() { for (let i = 0; i < 2; i++) { this.spit(i, null, 1, ''); this.venom(i, null); } }
  /** Racun yang masih bekerja: tetes dan uap hijau dari badan korban. `body` null menghentikannya. */
  venom(slot: number, body: TransformNode | null) {
    const p = this.drips[slot];
    if (!body) { p.emitRate = 0; return; }
    (p.emitter as Vector3).copyFrom(body.getAbsolutePosition()); p.emitRate = 40;
  }
  /** Aba-aba serangan bayangan: lingkaran merah yang menyempit ke badannya. */
  warn(x: number, y: number) { this.quad(this.ring, x, y, '#ff4a30', 2.1, 0.5, 0.36); this.quad(this.star, x, y + 0.75, '#ff7a50', 0.1, 0.7, 0.3); }
  /** Pecahan atau buah diambil. */
  gain(x: number, y: number, color: string) {
    this.quad(this.ring, x, y, color, 0.3, 3, 0.5); this.quad(this.soft, x, y, color, 1.6, 0.4, 0.45);
    const p = this.sparks[this.next % this.sparks.length]; p.emitter = this.at(x, y, 0);
    p.color1 = c4('#ffffff'); p.color2 = c4(color); p.colorDead = c4(color, 0); p.direction1 = new Vector3(-1, 0.4, -1); p.direction2 = new Vector3(1, 2, 1); p.minEmitPower = 2; p.maxEmitPower = 5; p.manualEmitCount = 50;
  }
  puff(x: number, n: number) { this.dust.emitter = this.at(x, 0.06, 0.1); this.dust.manualEmitCount = n; }
  dustColor(a: string, b: string) { this.dust.color1 = c4(a, 0.4); this.dust.color2 = c4(b, 0.28); this.dust.colorDead = c4(b, 0); }
  /** Hantaman ke tanah: gelombang melebar di lantai, debu, dan pecahan. */
  quake(x: number, char: string, big: boolean) {
    this.waveMat.emissiveColor = Color3.FromHexString(LOOKS[char].aura[0]);
    this.wave.position.copyFrom(this.at(x, 0.05, 0.1)); this.wave.setEnabled(true); this.waveLife = 1;
    this.quad(this.soft, x, 0.25, LOOKS[char].aura[1], 0.8, big ? 4.2 : 2.6, 0.28);
    this.puff(x, big ? 70 : 40);
    const p = this.sparks[this.next % this.sparks.length];
    p.emitter = this.at(x, 0.1, 0.2);
    p.color1 = c4(LOOKS[char].aura[0]); p.color2 = c4('#c9a070'); p.colorDead = c4('#5a4030', 0);
    p.direction1 = new Vector3(-1.4, 0.8, -0.5); p.direction2 = new Vector3(1.4, 2, 0.8);
    p.minEmitPower = 2; p.maxEmitPower = big ? 7 : 5; p.manualEmitCount = big ? 70 : 40;
  }
  /** Gelombang angin yang melaju ke depan atau menghempas ke bawah, sejauh jangkauan jurusnya. */
  gust(x: number, y: number, dir: number, down: boolean, char: string) {
    const g = this.gusts.reduce((a, b) => (b.life < a.life ? b : a));
    g.life = 1; g.v = this.dir(down ? dir * 0.5 : dir * 7.5, down ? -4 : -0.3, 0);
    g.mat.emissiveColor = Color3.FromHexString(LOOKS[char].aura[0]);
    g.mesh.position.copyFrom(this.at(x, y, 0.45)); g.mesh.rotation.y = this.turn; g.mesh.rotation.z = down ? -Math.PI / 2 : 0; g.mesh.scaling.set(down ? 1.5 : 1.5 * dir, down ? 2.4 : 2, 1);
    g.mesh.setEnabled(true);
    this.puff(x, down ? 26 : 12);
  }
  /** Pusaran di sekeliling badan. k = kekuatan 0..1; 0 menyembunyikannya. */
  vortex(slot: number, k: number, x: number, y: number, facing: number, turn: number, lying: boolean, char: string) {
    let v = this.vortices[slot];
    if (!v) {
      if (!k) return;
      const node = new TransformNode('vortex', this.scene), spin = new TransformNode('vortex-spin', this.scene), mat = new StandardMaterial('vortex', this.scene);
      mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.opacityTexture = this.arc; mat.diffuseColor = Color3.Black();
      spin.parent = node;
      for (let i = 0; i < 5; i++) { // sabit-sabit rebah pada ketinggian berbeda; porosnya di pusat lengkung
        const a = new TransformNode('vortex-arm', this.scene), m = CreatePlane('vortex', { size: 1 }, this.scene), D = 1.5 - Math.abs(i - 2) * 0.16;
        a.parent = spin; a.position.y = (i - 2) * 0.34; a.rotation.y = i * 2.4; m.parent = a; m.rotation.x = Math.PI / 2; m.scaling.set(D, D * 1.15, 1); m.position.x = D * 0.4; m.material = mat; m.isPickable = false;
      }
      v = this.vortices[slot] = { node, spin, mat };
    }
    v.node.setEnabled(k > 0);
    if (!k) return;
    v.mat.emissiveColor = Color3.FromHexString(LOOKS[char].aura[0]); v.mat.alpha = k * 0.85;
    v.node.position.copyFrom(this.at(x + (lying ? facing * 0.2 : 0), y + (lying ? 0.78 : 0.95), 0));
    v.node.rotation.set(lying ? 0.25 : 0.16, this.turn + (lying ? facing * 0.75 : 0), lying ? Math.PI / 2 : 0);
    v.spin.rotation.y = -turn;
  }
  /** Roh naga; t = tick jurus, atau -1 untuk menyembunyikannya. */
  dragon(slot: number, x: number, y: number, facing: number, t: number, char: string) {
    if (t < 0) { this.dragons[slot]?.hide(); return; }
    (this.dragons[slot] ??= new SpiritDragon(this.scene, ...LOOKS[char].aura)).pose(x, y, facing, t, this.origin, this.turn);
  }
  /** Siapkan efek berat sebelum ronde dimulai. */
  prepare(slot: number, char: string) { if (LOOKS[char].dragon) (this.dragons[slot] ??= new SpiritDragon(this.scene, ...LOOKS[char].aura)).warm(); }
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
    for (const g of this.gusts) {
      if (g.life <= 0) continue;
      g.life -= dt * 3.6;
      if (g.life <= 0) { g.mesh.setEnabled(false); continue; }
      g.mesh.position.addInPlace(g.v.scale(dt)); g.mat.alpha = Math.min(1, g.life * 1.6);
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
  /** Gerimis tipis di belakang petarung, supaya tidak menutupi serangan. */
  rain() {
    const p = new ParticleSystem('rain', 160, this.scene);
    p.particleTexture = this.soft; p.blendMode = ParticleSystem.BLENDMODE_ADD; p.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
    p.emitter = new Vector3(0, 7, -3.5); p.minEmitBox = new Vector3(-11, 0, -3.5); p.maxEmitBox = new Vector3(11, 1, 2.4);
    p.color1 = c4('#a9c8ff', 0.26); p.color2 = c4('#d7b0ff', 0.2); p.colorDead = c4('#a9c8ff', 0.1);
    p.minSize = p.maxSize = 0.016; p.minScaleY = 16; p.maxScaleY = 26; p.minLifeTime = p.maxLifeTime = 0.62;
    p.direction1 = new Vector3(-0.09, -1, 0); p.direction2 = new Vector3(-0.05, -1, 0); p.minEmitPower = 11; p.maxEmitPower = 13; p.emitRate = 240;
    p.start();
    return keep(p);
  }
  /** Salju miring tertiup angin. Serpihannya di belakang petarung, supaya tidak menutupi serangan. */
  snow() {
    const flakes = new ParticleSystem('snow', 620, this.scene), drift = new ParticleSystem('drift', 46, this.scene);
    flakes.particleTexture = this.soft; flakes.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    flakes.emitter = new Vector3(2.5, 4.6, -3.2); flakes.minEmitBox = new Vector3(-12, -3.5, -5); flakes.maxEmitBox = new Vector3(12, 1.8, 2.3);
    flakes.addColorGradient(0, c4('#ffffff', 0)); flakes.addColorGradient(0.15, c4('#ffffff', 0.9), c4('#d5e6ff', 0.7)); flakes.addColorGradient(0.85, c4('#ffffff', 0.8)); flakes.addColorGradient(1, c4('#ffffff', 0));
    flakes.minSize = 0.03; flakes.maxSize = 0.085; flakes.minLifeTime = 2.6; flakes.maxLifeTime = 4.4; flakes.emitRate = 180;
    flakes.direction1 = new Vector3(-1.5, -0.9, -0.15); flakes.direction2 = new Vector3(-0.7, -0.6, 0.15); flakes.minEmitPower = 0.8; flakes.maxEmitPower = 1.5;
    // Salju halus yang terseret angin di atas pelataran.
    drift.particleTexture = this.smoke; drift.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    drift.emitter = new Vector3(3, 0.12, -2.1); drift.minEmitBox = new Vector3(-9, -0.05, -1); drift.maxEmitBox = new Vector3(9, 0.12, 0.5);
    drift.addColorGradient(0, c4('#ffffff', 0)); drift.addColorGradient(0.4, c4('#f2f8ff', 0.2)); drift.addColorGradient(1, c4('#ffffff', 0));
    drift.minSize = 0.5; drift.maxSize = 1.3; drift.minScaleY = 0.22; drift.maxScaleY = 0.4; drift.minLifeTime = 1.2; drift.maxLifeTime = 2.4; drift.emitRate = 22;
    drift.direction1 = new Vector3(-1, 0.02, 0); drift.direction2 = new Vector3(-1, 0.08, 0.05); drift.minEmitPower = 1.2; drift.maxEmitPower = 2.4;
    for (const p of [flakes, drift]) { p.preWarmCycles = 160; p.preWarmStepOffset = 2; p.start(); }
    return { ...keep(flakes, drift), blow: (k: number) => { flakes.gravity.set(-k * 1.5, -0.12, 0); drift.gravity.set(-k * 1.6, 0, 0); } };
  }
  /** Tepi arena yang membara, dari `from` sampai ujung. `hot` memuat sisi yang sedang melukai; null mematikannya. */
  heat(from: number, hot: [boolean, boolean] | null, time = 0, dt = 0) {
    if (!hot) { for (const b of this.brims) { b.mesh.setEnabled(false); b.ember.stop(); } return; }
    if (!this.brims.length) {
      const t = tex(this.scene, 'brim', (c, s) => {
        const g = c.createLinearGradient(0, 0, s, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.025, 'rgba(255,255,255,1)'); g.addColorStop(0.09, 'rgba(255,255,255,.42)'); g.addColorStop(0.55, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, s, s);
        c.globalCompositeOperation = 'destination-in'; const h = c.createLinearGradient(0, 0, 0, s); for (const [k, a] of [[0, 0], [0.16, 1], [0.84, 1], [1, 0]]) h.addColorStop(k, `rgba(0,0,0,${a})`); c.fillStyle = h; c.fillRect(0, 0, s, s);
      }, 256);
      for (const side of [-1, 1]) {
        const mesh = CreatePlane('brim', { width: 2.9, height: 3.4 }, this.scene), mat = new StandardMaterial('brim', this.scene);
        mat.emissiveColor = Color3.FromHexString('#ff5a14'); mat.opacityTexture = t; mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.fogEnabled = false; mat.zOffset = -2;
        mesh.material = mat; mesh.isPickable = false; mesh.rotation.x = Math.PI / 2; mesh.scaling.x = side; mesh.position.set(side * (from + 1.45), 0.015, 0);
        const p = new ParticleSystem('ember', 70, this.scene); p.particleTexture = this.soft; p.blendMode = ParticleSystem.BLENDMODE_ADD; p.emitter = new Vector3(side * (from + 0.9), 0.05, 0);
        p.minEmitBox = new Vector3(-0.8, 0, -1.3); p.maxEmitBox = new Vector3(0.8, 0.05, 1.1); p.color1 = c4('#ffb547', 0.9); p.color2 = c4('#ff5a12', 0.8); p.colorDead = c4('#8a1500', 0);
        p.minSize = 0.03; p.maxSize = 0.08; p.minLifeTime = 0.6; p.maxLifeTime = 1.5; p.emitRate = 20; p.direction1 = new Vector3(-0.2, 1, -0.1); p.direction2 = new Vector3(0.2, 1.6, 0.1); p.minEmitPower = 0.4; p.maxEmitPower = 1;
        this.brims.push({ mesh, mat, ember: p, hot: 0 });
      }
    }
    this.brims.forEach((b, i) => {
      b.hot += ((hot[i] ? 1 : 0) - b.hot) * Math.min(1, dt * 9);
      b.mesh.setEnabled(true); if (!b.ember.isStarted()) b.ember.start();
      b.mat.alpha = 0.66 + Math.sin(time * 2.3 + i) * 0.08 + b.hot * 0.26; b.ember.emitRate = 20 + b.hot * 50;
    });
  }
  /** Asap tipis yang keluar dari bayangan, supaya ia tidak tertukar dengan pemain. */
  shroud(at: Vector3 | null, char = '') {
    if (!at) { this.wisp?.stop(); return; }
    if (!this.wisp) {
      const p = (this.wisp = new ParticleSystem('wisp', 60, this.scene)); p.particleTexture = this.smoke; p.blendMode = ParticleSystem.BLENDMODE_STANDARD; p.emitter = new Vector3();
      p.minEmitBox = new Vector3(-0.28, 0.1, -0.25); p.maxEmitBox = new Vector3(0.28, 1.5, 0.05); p.minSize = 0.3; p.maxSize = 0.75; p.minLifeTime = 0.6; p.maxLifeTime = 1.4; p.emitRate = 40;
      p.direction1 = new Vector3(-0.25, 0.6, -0.1); p.direction2 = new Vector3(0.25, 1.1, 0.1); p.minEmitPower = 0.3; p.maxEmitPower = 0.8;
    }
    const p = this.wisp, a = LOOKS[char].aura; (p.emitter as Vector3).copyFrom(at);
    p.color1 = c4('#0d0920', 0.7); p.color2 = c4(a[1], 0.28); p.colorDead = c4('#0a0812', 0);
    if (!p.isStarted() || p.isStopping()) p.start();
  }
  /** Berkas cahaya tegak yang terlihat dari jauh: penunjuk tujuan di dunia jelajah. */
  beam(color: string) {
    const t = this.shaft ??= this.shaftTexture(), mesh = CreatePlane('beam', { width: 1.5, height: 18 }, this.scene), mat = new StandardMaterial('beam', this.scene);
    mat.emissiveColor = Color3.FromHexString(color); mat.opacityTexture = t; mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.fogEnabled = false; mat.diffuseColor = Color3.Black();
    mesh.material = mat; mesh.billboardMode = 2; mesh.isPickable = false; mesh.applyFog = false;
    return { mesh, mat, dispose: () => { mesh.dispose(false, false); mat.dispose(); } };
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
  private shaftTexture() {
    return tex(this.scene, 'shaft', (c, s) => {
      const g = c.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, 'rgba(255,240,190,0)'); g.addColorStop(0.2, 'rgba(255,240,190,.5)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g; c.fillRect(0, 0, s, s);
      c.globalCompositeOperation = 'destination-in';
      const h = c.createLinearGradient(0, 0, s, 0);
      h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = h; c.fillRect(0, 0, s, s);
    });
  }
  shafts() {
    const t = this.shaft ??= this.shaftTexture();
    return [[-6.2, -4.4, 1.5, 0.2], [-3.4, -7.4, 1.1, 0.14], [0.6, -6.4, 1.7, 0.11], [4.6, -7, 1.2, 0.13], [7.4, -4.9, 1.5, 0.15]].map(([x, z, w, a]) => {
      const m = CreatePlane('shaft', { width: w, height: 11 }, this.scene);
      const mat = new StandardMaterial('shaft', this.scene);
      mat.emissiveColor = Color3.FromHexString('#fff0be'); mat.opacityTexture = t; mat.disableLighting = true; mat.alphaMode = Constants.ALPHA_ADD; mat.alpha = a; mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.fogEnabled = false;
      m.material = mat; m.position.set(x, 3.8, z); m.rotation.z = -0.42; m.isPickable = false;
      return { dispose: () => m.dispose(false, false) }; // tekstur dipakai bersama
    });
  }
}
