/** Satu arena: GLB, cahaya, kabut, partikel, dan dekorasi bergerak. Bisa dilepas dan dipasang lagi tanpa memuat ulang. */
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Effect } from '@babylonjs/core/Materials/effect';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import type { Scene } from '@babylonjs/core/scene';
import { arenaMood } from './arenaMoods.ts';
import type { Vfx } from './vfx.ts';

/** Kerak lava yang bisa diulang ke segala arah: retakan terang di antara lempeng gelap. */
export function lavaTexture(scene: Scene) {
  const S = 256, t = new DynamicTexture('lava', S, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D, img = c.createImageData(S, S);
  const seed = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const cells = 6;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * cells + 0.18 * Math.sin((y / S) * 6.2832 * 3), v = (y / S) * cells + 0.18 * Math.sin((x / S) * 6.2832 * 2);
    let a = 9, b = 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(u) + i, cy = Math.floor(v) + j, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
      const d = Math.hypot(cx + 0.15 + 0.7 * seed(wx, wy, 1) - u, cy + 0.15 + 0.7 * seed(wx, wy, 2) - v);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const heat = Math.max(0, 1 - (b - a) * 2.1) ** 1.6, glow = 0.16 + 0.1 * Math.sin(u * 2.1) * Math.sin(v * 1.7), h = Math.min(1, heat + glow);
    img.data.set([255 * Math.min(1, 0.22 + h * 1.35), 255 * Math.min(1, h * h * 0.95), 255 * h ** 5 * 0.55, 255], (y * S + x) * 4);
  }
  c.putImageData(img, 0, 0);
  t.update();
  t.wrapU = t.wrapV = 1;
  return t;
}

Effect.ShadersStore.heatHazeFragmentShader = `precision highp float;
varying vec2 vUV; uniform sampler2D textureSampler; uniform float time; uniform float horizon; uniform vec4 a; uniform vec4 b;
float clearOf(vec4 r) { vec2 d = (vUV - r.xy) / r.zw; return smoothstep(1.0, 1.7, dot(d, d)); }
void main(void) {
  float k = smoothstep(horizon, horizon + 0.12, vUV.y) * smoothstep(1.0, 0.55, vUV.y) * clearOf(a) * clearOf(b);
  vec2 o = vec2(sin(vUV.y * 95.0 - time * 5.0) + sin(vUV.y * 47.0 - time * 3.1 + vUV.x * 21.0), sin(vUV.x * 60.0 + time * 2.3)) * vec2(0.0006, 0.00035);
  gl_FragColor = texture2D(textureSampler, vUV + o * k);
}`;
/** Getaran panas hanya di latar: daerah kedua petarung dan lantai dikecualikan supaya serangan tetap terbaca. */
export class HeatHaze {
  private pp: PostProcess;
  constructor(scene: Scene, camera: FreeCamera, spots: () => Vector3[]) {
    const e = scene.getEngine();
    this.pp = new PostProcess('heatHaze', 'heatHaze', ['time', 'horizon', 'a', 'b'], null, 1, camera, 2, e);
    this.pp.onApply = (fx) => {
      const vp = camera.viewport.toGlobal(1, 1), M = scene.getTransformMatrix();
      const at = (v: Vector3) => Vector3.Project(v, Matrix.IdentityReadOnly, M, vp);
      fx.setFloat('time', (performance.now() / 1000) % 1000);
      fx.setFloat('horizon', 1 - at(new Vector3(camera.position.x, 0, -3.4)).y);
      const s = spots();
      for (const [i, name] of ['a', 'b'].entries()) {
        const p = s[i];
        if (!p) { fx.setFloat4(name, -9, -9, 0.1, 0.1); continue; }
        const m = at(p.add(new Vector3(0, 1.05, 0))), side = at(p.add(new Vector3(1.15, 1.05, 0))), top = at(p.add(new Vector3(0, 2.5, 0)));
        fx.setFloat4(name, m.x, 1 - m.y, Math.abs(side.x - m.x), Math.abs(top.y - m.y));
      }
    };
  }
  dispose() { this.pp.dispose(); }
}

export class ArenaView {
  readonly id: string;
  private sway: { node: TransformNode; k: number; amp: number }[] = [];
  private torches: PointLight[] = [];
  private air: { dispose(): void }[] = [];
  private wind: ((x: number) => void) | null = null;
  /** Hembusan dari aturan babak, -1 sampai 1. Mengalahkan angin suasana supaya arahnya terbaca. */
  gale = 0;
  private cars: { node: TransformNode; v: number }[] = [];
  private flows: { tex: DynamicTexture; u: number; v: number }[] = [];
  private c: AssetContainer;
  private scene: Scene;

  static async load(id: string, scene: Scene, onProgress?: (p: number) => void) {
    return new ArenaView(id, scene, await LoadAssetContainerAsync(`/assets/${id}.glb`, scene, { onProgress: (e) => e.lengthComputable && onProgress?.(e.loaded / e.total) }));
  }
  private constructor(id: string, scene: Scene, c: AssetContainer) {
    this.id = id; this.scene = scene; this.c = c;
    for (const m of c.meshes) {
      if (/^(collider|boundary)_/.test(m.name)) { m.setEnabled(false); continue; }
      const mat = m.material as PBRMaterial | null;
      if (mat?.name === 'sky') { mat.unlit = true; mat.fogEnabled = false; mat.backFaceCulling = false; m.applyFog = false; }
      if (mat?.name === 'glow') { mat.unlit = true; m.applyFog = false; }
      if (mat?.name === 'wet') { mat.specularIntensity = 0.12; mat.roughness = 0.46; } // basah, tetapi pantulannya tidak menyilaukan
      if (mat?.name === 'ice') { mat.specularIntensity = 0.35; mat.roughness = 0.3; }
      if (mat?.name.startsWith('lava')) {
        const fall = mat.name === 'lavafall', tex = lavaTexture(scene);
        mat.unlit = true; mat.backFaceCulling = false; mat.albedoTexture = tex;
        mat.albedoColor = fall ? new Color3(0.42, 0.36, 0.34) : new Color3(0.6, 0.56, 0.55);
        this.flows.push({ tex, u: fall ? 0 : 0.008, v: fall ? -0.42 : 0.014 });
      }
      m.receiveShadows = m.name === 'temple' || m.name === 'floor';
      if (m.name.startsWith('sway_')) this.sway.push({ node: m, k: Math.random() * 6, amp: m.name.includes('canopy') ? 0.012 : m.name.includes('vine') ? 0.06 : /flags|bell/.test(m.name) ? 0.012 : 0.035 });
      if (m.name.startsWith('torch_')) {
        const l = new PointLight(m.name, m.position.add(new Vector3(0, 0.5, 0.5)), scene);
        l.diffuse = Color3.FromHexString(arenaMood(id).torch[m.name === 'torch_L' ? 0 : 1]); l.intensity = 14; l.range = 6; l.setEnabled(false);
        this.torches.push(l);
      }
      const fly = /^fly_(\d)/.exec(m.name); // lalu lintas jauh di latar; arah bergantian
      if (fly) { const dir = Number(fly[1]) % 2 ? -1 : 1; m.scaling.x = dir; if (dir < 0) mat!.backFaceCulling = false; this.cars.push({ node: m, v: dir * (2.2 + Number(fly[1]) * 0.7) }); }
      if (!fly && !m.name.startsWith('sway_')) m.freezeWorldMatrix();
    }
  }
  get casters() { return this.c.meshes.filter((m) => /palm|fern/.test(m.name)); }

  show(l: { hemi: HemisphericLight; key: DirectionalLight; rim: DirectionalLight }, vfx: Vfx) {
    const m = arenaMood(this.id), s = this.scene, C = (h: string) => Color3.FromHexString(h);
    this.c.addAllToScene();
    s.clearColor = Color4.FromColor3(C(m.clear), 1);
    s.fogColor = C(m.fog[0]); s.fogStart = m.fog[1]; s.fogEnd = m.fog[2];
    s.imageProcessingConfiguration.vignetteColor = new Color4(...m.vignette, 0);
    l.hemi.intensity = m.hemi[0]; l.hemi.diffuse = C(m.hemi[1]); l.hemi.groundColor = C(m.hemi[2]);
    l.key.intensity = m.key[0]; l.key.diffuse = C(m.key[1]);
    l.rim.intensity = m.rim[0]; l.rim.diffuse = C(m.rim[1]);
    vfx.dustColor(...m.dust);
    this.air = [vfx.motes(m.air), ...(m.shafts ? vfx.shafts() : [])];
    if (m.rain) this.air.push(vfx.rain());
    if (m.snow) { const w = vfx.snow(); this.air.push(w); this.wind = w.blow; }
    for (const t of this.torches) { t.setEnabled(true); if (!m.lamp) this.air.push(vfx.flame(t.position.subtract(new Vector3(0, 0.5, 0.5)))); }
  }
  hide() {
    this.air.forEach((a) => a.dispose()); this.air = []; this.wind = null;
    this.torches.forEach((t) => t.setEnabled(false));
    this.c.removeAllFromScene();
  }
  update(time: number, dt: number) {
    // Angin bertiup berhembus-hembus ke kiri; tanpa angin, kain hanya mengayun pelan.
    const calm = this.wind ? 0.55 + 0.3 * Math.sin(time * 0.43) + 0.15 * Math.sin(time * 1.13) : 0;
    const gust = this.wind ? calm * (1 - Math.abs(this.gale)) - this.gale * 3.2 : 0;
    this.wind?.(gust);
    for (const s of this.sway) {
      const k = 1 + calm * 1.6, w = 1 + calm * 0.9;
      s.node.rotation.z = Math.sin(time * 1.1 * w + s.k) * s.amp * k - gust * s.amp * 2.2; s.node.rotation.x = Math.sin(time * 0.8 * w + s.k * 1.7) * s.amp * k;
    }
    const lamp = arenaMood(this.id).lamp;
    for (const c of this.cars) { c.node.position.x += c.v * dt; if (Math.abs(c.node.position.x) > 26) c.node.position.x = -Math.sign(c.v) * 26; }
    for (const [i, l] of this.torches.entries()) l.intensity = lamp ? 15 + Math.sin(time * 1.7 + i * 2) * 1.5 : 13 + Math.sin(time * 11 + i * 2) * 2 + Math.sin(time * 23) * 1.2;
    for (const f of this.flows) { f.tex.uOffset = (f.tex.uOffset + f.u * dt) % 1; f.tex.vOffset = (f.tex.vOffset + f.v * dt) % 1; }
  }
}
