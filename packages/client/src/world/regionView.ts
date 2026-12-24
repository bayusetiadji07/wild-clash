/** Tampilan satu wilayah jelajah: tanah, benda yang digandakan, langit, cahaya, dan penanda tujuan. */
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { lavaTexture } from '../game/arena.ts';
import { arenaMood } from '../game/arenaMoods.ts';
import type { Quality } from '../game/stage.ts';
import type { Air, Vfx } from '../game/vfx.ts';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { RADIUS, gapOf, heightAt, region, type Region, type Spot } from './maps.ts';

/** Warna langit di cakrawala; sama dengan `sky[0]` di tools/world.ts supaya tanah yang jauh larut ke langit. */
const HORIZON: Record<string, string> = { 'jungle-temple': '#c9d69b', 'neon-city': '#7a4a9c', 'frozen-mountain': '#c0d2e8', 'lava-kingdom': '#a8492c' };
/** Jarak pandang benda besar dan benda kecil, dalam meter. */
const SIGHT: Record<Quality, [number, number]> = { high: [66, 30], medium: [54, 23], low: [40, 15] };
const TINY = new Set(['fern', 'grass', 'tuft', 'shardling']);
const CASTS = /^prop_(tree|palm|pine|rock|pillar|basalt|spike|monolith|wall|stall|lantern|dead|tent|banner|face)$/;

/** Butiran tanah yang bisa diulang; warnanya sendiri datang dari warna titik di model. */
function groundTexture(scene: Scene, id: string) {
  const S = 512, t = new DynamicTexture(`ground-${id}`, S, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D;
  const wrap = (x: number, y: number, r: number, f: (x: number, y: number) => void) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) f(x + dx, y + dy); };
  const g = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`, r = Math.random;
  c.fillStyle = g(id === 'frozen-mountain' ? 240 : 214); c.fillRect(0, 0, S, S);
  if (id === 'jungle-temple') for (let i = 0; i < 5200; i++) { const v = 150 + r() * 105, a = -1.57 + (r() - 0.5) * 1.5, l = 6 + r() * 13; c.strokeStyle = g(v, 0.55); c.lineWidth = 1 + r() * 1.6; wrap(r() * S, r() * S, 20, (x, y) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }); }
  else if (id === 'neon-city') {
    const n = 4, w = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { c.fillStyle = g(196 + r() * 52); c.fillRect(i * w + 2, j * w + 2, w - 4, w - 4); c.strokeStyle = g(120); c.lineWidth = 3; c.strokeRect(i * w, j * w, w, w); }
    for (let i = 0; i < 900; i++) { c.fillStyle = g(r() < 0.5 ? 120 : 255, 0.12); const q = 1 + r() * 9; wrap(r() * S, r() * S, 12, (x, y) => { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }); }
  } else for (let i = 0; i < 1500; i++) { const q = 4 + r() * 30, v = id === 'frozen-mountain' ? 205 + r() * 50 : 110 + r() * 145; c.fillStyle = g(v, 0.09); wrap(r() * S, r() * S, 36, (x, y) => { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }); }
  if (id === 'lava-kingdom') for (let i = 0; i < 70; i++) { let x = r() * S, y = r() * S, a = r() * 7; c.strokeStyle = g(60, 0.6); c.lineWidth = 1 + r() * 2.4; for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.5; const nx = x + Math.cos(a) * 16, ny = y + Math.sin(a) * 16; wrap(x, y, 30, (u, v) => { c.beginPath(); c.moveTo(u, v); c.lineTo(u + nx - x, v + ny - y); c.stroke(); }); x = nx; y = ny; } }
  if (id === 'frozen-mountain' || id === 'lava-kingdom') for (let i = 0; i < 1400; i++) { c.fillStyle = g(id === 'lava-kingdom' ? 70 + r() * 185 : 255, 0.5); c.fillRect(r() * S, r() * S, 1.5, 1.5); }
  t.update(); t.wrapU = t.wrapV = 1; t.anisotropicFilteringLevel = 4;
  return t;
}
/** Riak air. */
function rippleTexture(scene: Scene) {
  const S = 256, t = new DynamicTexture('ripple', S, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D, img = c.createImageData(S, S), W = (Math.PI * 2) / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = Math.abs(Math.sin(x * W * 2 + Math.sin(y * W * 3) * 1.4) + Math.sin(y * W * 2 + Math.sin(x * W * 2 + 1) * 1.7)), k = 150 + 105 * Math.max(0, 1 - v * 2.6);
    img.data.set([k, k, k, 255], (y * S + x) * 4);
  }
  c.putImageData(img, 0, 0); t.update(); t.wrapU = t.wrapV = 1;
  return t;
}

interface Kind { meshes: Mesh[]; x: Float32Array; z: Float32Array; m: Float32Array; tiny: boolean; bufs: Float32Array[] }
export interface Marks { shards: ('dijaga' | 'bebas' | 'diambil')[]; fruits: boolean[]; gate: boolean; /** Berkas cahaya: pecahan, lawan duel, gerbang. */ beams: { spot: Spot; color: string; on: boolean }[] }

export class RegionView {
  readonly region: Region;
  private kinds: Kind[] = [];
  private grounds: { mesh: Mesh; x: number; z: number }[] = [];
  private flows: { tex: DynamicTexture; u: number; v: number }[] = [];
  private shards: InstancedMesh[] = [];
  private fruits: InstancedMesh[] = [];
  private seal: Mesh; private marks: Mesh; private light: Mesh; private dome: Mesh;
  private open = 0;
  private air: Air[] = [];
  private beams: ReturnType<Vfx['beam']>[] = [];
  private beamColors: string[] = [];
  private vfx: Vfx | null = null;
  private quality: Quality = 'high';
  private due = 0;
  /** Banyaknya benda yang sedang digambar; dibaca alat pengukur. */
  drawn = 0;

  static async load(id: string, chapter: number, scene: Scene, onProgress?: (p: number) => void) {
    return new RegionView(id, chapter, scene, await LoadAssetContainerAsync(`/assets/world-${id}.glb`, scene, { onProgress: (e) => e.lengthComputable && onProgress?.(e.loaded / e.total) }));
  }
  private constructor(readonly id: string, chapter: number, private scene: Scene, private c: AssetContainer) {
    const r = (this.region = region(chapter)), mesh = (n: string) => c.meshes.find((m) => m.name === n) as Mesh;
    for (const m of c.materials as PBRMaterial[]) {
      if (m.name === 'sky') { m.unlit = true; m.fogEnabled = false; m.backFaceCulling = false; }
      if (m.name === 'glow') m.unlit = true;
      if (m.name === 'foliage' || m.name === 'leaf') { m.backFaceCulling = false; m.specularIntensity = 0.15; }
      if (m.name === 'terrain') { m.albedoTexture = groundTexture(scene, id); m.specularIntensity = id === 'neon-city' ? 0.22 : 0.1; if (id === 'neon-city') m.roughness = 0.5; }
      if (m.name === 'stone' || m.name === 'bark' || m.name === 'snow') m.specularIntensity = 0.25;
      if (m.name === 'wet') { m.specularIntensity = 0.25; m.roughness = 0.45; }
      if (m.name === 'ice') { m.specularIntensity = 0.6; m.roughness = 0.22; }
      if (m.name === 'water') { const t = rippleTexture(scene); m.albedoTexture = t; m.alpha = 0.82; m.specularIntensity = 0.7; m.roughness = 0.14; this.flows.push({ tex: t, u: 0.022, v: 0.015 }); }
      if (m.name === 'lava') { const t = lavaTexture(scene); m.unlit = true; m.albedoTexture = t; m.albedoColor = new Color3(0.78, 0.72, 0.7); this.flows.push({ tex: t, u: 0.012, v: 0.018 }); }
    }
    const by = new Map<string, Mesh[]>();
    for (const m of c.meshes as Mesh[]) {
      if (!m.getTotalVertices()) continue;
      m.isPickable = false;
      const kind = /^prop_(\w+)$/.exec(m.name)?.[1];
      if (kind) by.set(kind, [...(by.get(kind) ?? []), m]);
      if (/^ground_/.test(m.name)) { const b = m.getBoundingInfo().boundingSphere.centerWorld; this.grounds.push({ mesh: m, x: b.x, z: b.z }); }
      if (/^(ground|paving|pools)/.test(m.name)) { m.receiveShadows = true; m.freezeWorldMatrix(); }
    }
    for (const [kind, meshes] of by) {
      const list = r.props.filter((p) => p.kind === kind), m = new Float32Array(list.length * 16);
      list.forEach((p, i) => Matrix.Compose(new Vector3(p.s, p.s, p.s), Quaternion.RotationAxis(Vector3.Up(), p.yaw), new Vector3(p.x, heightAt(r, p.x, p.z) - (TINY.has(kind) ? 0.02 : 0.08), p.z)).copyToArray(m, i * 16));
      const bufs = meshes.map((k) => { const b = new Float32Array(list.length * 16); k.thinInstanceSetBuffer('matrix', b, 16, false); k.thinInstanceCount = 0; k.alwaysSelectAsActiveMesh = true; k.receiveShadows = kind === 'gate' || kind === 'wall'; return b; });
      this.kinds.push({ meshes, x: Float32Array.from(list, (p) => p.x), z: Float32Array.from(list, (p) => p.z), m, tiny: TINY.has(kind), bufs });
    }
    const clones = (src: Mesh, at: Spot[]) => { src.isVisible = false; return at.map((s, i) => { const k = src.createInstance(`${src.name}${i}`); k.position.set(s.x, heightAt(r, s.x, s.z) + 1, s.z); k.isPickable = false; c.meshes.push(k); return k; }); };
    this.shards = clones(mesh('item_shard'), r.shards); this.fruits = clones(mesh('item_fruit'), r.fruits);
    [this.seal, this.marks, this.light] = ['gate_seal', 'gate_marks', 'gate_light'].map((n) => { const m = mesh(n); m.position.set(r.gate.x, 0, r.gate.z - 3.4); return m; }) as [Mesh, Mesh, Mesh];
    this.dome = mesh('dome'); this.dome.alwaysSelectAsActiveMesh = true;
  }
  get casters() { return this.kinds.flatMap((k) => k.meshes.filter((m) => CASTS.test(m.name))); }

  show(l: { hemi: HemisphericLight; key: DirectionalLight; rim: DirectionalLight }, vfx: Vfx, q: Quality) {
    const m = arenaMood(this.id), s = this.scene, C = (h: string) => Color3.FromHexString(h), sky = C(HORIZON[this.id]);
    this.c.addAllToScene(); this.vfx = vfx;
    s.clearColor = Color4.FromColor3(sky, 1); s.fogColor = sky;
    s.imageProcessingConfiguration.vignetteColor = new Color4(...m.vignette, 0);
    l.hemi.intensity = m.hemi[0]; l.hemi.diffuse = C(m.hemi[1]); l.hemi.groundColor = C(m.hemi[2]);
    l.key.intensity = m.key[0]; l.key.diffuse = C(m.key[1]); l.rim.intensity = m.rim[0] * 0.7; l.rim.diffuse = C(m.rim[1]);
    vfx.dustColor(...m.dust);
    this.air = [vfx.motes(m.air)]; if (m.rain) this.air.push(vfx.rain()); if (m.snow) this.air.push(vfx.snow());
    this.setQuality(q);
    for (const k of this.region.props) if (k.kind === 'fire' || (k.kind === 'brazier' && q !== 'low' && gapOf(k, this.region.hub) < 9)) this.air.push({ ...vfx.flame(new Vector3(k.x, heightAt(this.region, k.x, k.z) + (k.kind === 'fire' ? 0.2 : 1.1), k.z)), follow: () => {} });
  }
  hide() { this.air.forEach((a) => a.dispose()); this.air = []; this.beams.forEach((b) => b.dispose()); this.beams = []; this.beamColors = []; this.c.removeAllFromScene(); }
  setQuality(q: Quality) { this.quality = q; this.due = 0; const far = SIGHT[q][0]; this.scene.fogStart = far * 0.24; this.scene.fogEnd = far * 1.06; }

  /** @param eye letak kamera. @param look arah pandang mendatar kamera. */
  update(time: number, dt: number, eye: Vector3, look: number, hero: Spot, marks: Marks) {
    const [far, near] = SIGHT[this.quality];
    this.dome.position.set(eye.x, 0, eye.z);
    for (const a of this.air) a.follow(hero.x, heightAt(this.region, hero.x, hero.z), hero.z);
    for (const f of this.flows) { f.tex.uOffset = (f.tex.uOffset + f.u * dt) % 1; f.tex.vOffset = (f.tex.vOffset + f.v * dt) % 1; }
    // Pilih benda yang dekat dan di depan kamera, beberapa kali per detik saja.
    if ((this.due -= dt) <= 0) {
      this.due = 0.09; this.drawn = 0;
      const fx = Math.sin(look), fz = Math.cos(look);
      for (const k of this.kinds) {
        const lim = (k.tiny ? near : far) ** 2; let n = 0;
        for (let i = 0; i < k.x.length; i++) {
          const dx = k.x[i] - eye.x, dz = k.z[i] - eye.z, d2 = dx * dx + dz * dz;
          if (d2 > lim || (d2 > 110 && (dx * fx + dz * fz) / Math.sqrt(d2) < 0.52)) continue;
          for (const b of k.bufs) b.set(k.m.subarray(i * 16, i * 16 + 16), n * 16);
          n++;
        }
        for (const m of k.meshes) { m.isVisible = n > 0; m.thinInstanceCount = n; if (n) m.thinInstanceBufferUpdated('matrix'); }
        this.drawn += n;
      }
      for (const g of this.grounds) g.mesh.isVisible = Math.hypot(g.x - eye.x, g.z - eye.z) < far + 20;
    }
    this.shards.forEach((m, i) => { const s = marks.shards[i]; m.isVisible = s !== 'diambil'; m.scaling.setAll(s === 'bebas' ? 1.15 : 0.8); m.position.y = heightAt(this.region, m.position.x, m.position.z) + 1.15 + Math.sin(time * 1.8 + i) * 0.12; m.rotation.y = time * (s === 'bebas' ? 2.2 : 0.7); });
    this.fruits.forEach((m, i) => { m.isVisible = !marks.fruits[i]; m.rotation.y = time + i; m.position.y = heightAt(this.region, m.position.x, m.position.z) + 0.55 + Math.sin(time * 2 + i) * 0.08; });
    // Gerbang: segelnya turun ke tanah saat terbuka.
    this.open += ((marks.gate ? 1 : 0) - this.open) * Math.min(1, dt * (marks.gate ? 1.1 : 9));
    this.seal.position.y = this.marks.position.y = -5.9 * this.open; this.seal.isVisible = this.marks.isVisible = this.open < 0.97; this.light.isVisible = this.open > 0.03;
    marks.beams.forEach((b, i) => {
      if (this.beamColors[i] !== b.color) { this.beams[i]?.dispose(); this.beams[i] = this.vfx!.beam(b.color); this.beamColors[i] = b.color; }
      const { mesh, mat } = this.beams[i], d = gapOf(b.spot, hero);
      mesh.setEnabled(b.on && d > 3.2); mesh.position.set(b.spot.x, heightAt(this.region, b.spot.x, b.spot.z) + 8.2, b.spot.z);
      mat.alpha = Math.min(1, (d - 3.2) / 6) * (0.5 + 0.12 * Math.sin(time * 2 + i));
    });
  }
  /** Tidak ada benda besar atau bukit di antara kamera dan pemain. */
  clear(x: number, y: number, z: number) {
    if (heightAt(this.region, x, z) > y - 0.3 || Math.hypot(x, z) > RADIUS + 1) return false;
    for (const s of this.region.solids) if (s.r > 0.55 && Math.abs(s.x - x) < s.r + 0.35 && Math.hypot(s.x - x, s.z - z) < s.r + 0.35) return false;
    return true;
  }
}
