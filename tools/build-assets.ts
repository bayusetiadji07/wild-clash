/** Membangun GLB asli (mesh + skin + klip) ke packages/client/public/assets. Tiap target berjalan di proses sendiri. */
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO, type Material, type Node } from '@gltf-transform/core';
import { ARENA_IDS, CHARACTER_IDS } from '@wild-clash/shared';
import type { ArenaNode } from './arena-kit.ts';
import type { MeshData } from './sculpt.ts';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '../packages/client/public/assets');
const SOURCE = 'WILD CLASH original asset, dibuat oleh tools/build-assets.ts';

function primitive(doc: Document, m: MeshData, mat: Material) {
  const buf = doc.getRoot().listBuffers()[0], n = m.pos.length / 3;
  const acc = (type: 'VEC3' | 'VEC4' | 'SCALAR', a: Float32Array | Uint8Array | Uint16Array | Uint32Array, nm = false) => doc.createAccessor().setType(type).setArray(a as never).setNormalized(nm).setBuffer(buf);
  const col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(Math.min(1, Math.max(0, m.col[i * 3 + k])) * 255); col[i * 4 + 3] = 255; }
  const p = doc.createPrimitive().setMaterial(mat)
    .setAttribute('POSITION', acc('VEC3', new Float32Array(m.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.nor)))
    .setAttribute('COLOR_0', acc('VEC4', col, true)).setIndices(acc('SCALAR', n > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx)));
  if (m.joints) p.setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(m.joints))).setAttribute('WEIGHTS_0', acc('VEC4', new Uint8Array(m.weights!), true));
  if (m.uv) p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(m.uv)).setBuffer(buf));
  return p;
}
function material(doc: Document, name: string, rough: number, metal = 0, emissive?: [number, number, number]) {
  const m = doc.createMaterial(name).setRoughnessFactor(rough).setMetallicFactor(metal);
  if (emissive) m.setEmissiveFactor(emissive);
  return m;
}

async function fighter(id: string, size: number) {
  const F = await import('./fighters.ts');
  const { CLIPS, bake } = await import('./poses.ts');
  const parts = F.FIGHTERS[id](size), REST = F.restOf(id), bones = Object.keys(REST);
  const doc = new Document();
  const buf = doc.createBuffer();
  doc.getRoot().getAsset().copyright = SOURCE;
  const scene = doc.createScene(id);
  const nodes: Record<string, Node> = {};
  for (const b of bones) {
    const p = F.PARENT[b], r = REST[b], q = p ? REST[p] : [0, 0, 0];
    nodes[b] = doc.createNode(b).setTranslation([r[0] - q[0], r[1] - q[1], r[2] - q[2]]);
    if (p) nodes[p].addChild(nodes[b]); else scene.addChild(nodes[b]);
  }
  const ibm = new Float32Array(bones.length * 16);
  bones.forEach((b, i) => { const r = REST[b]; ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -r[0], -r[1], -r[2], 1], i * 16); });
  const skin = doc.createSkin('rig').setSkeleton(nodes.hips).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
  for (const b of bones) skin.addJoint(nodes[b]);
  const rough = { fur: 0.82, cloth: 0.7, leather: 0.45, claw: 0.3, eye: 0.12, metal: 0.35 };
  for (const part of parts) {
    const mesh = doc.createMesh(part.material).addPrimitive(primitive(doc, part.mesh, material(doc, part.material, rough[part.material])));
    scene.addChild(doc.createNode(`${id}_${part.material}`).setMesh(mesh).setSkin(skin));
  }
  for (const clip of CLIPS[id]()) {
    const b = bake(clip, REST), an = doc.createAnimation(clip.name);
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(b.times)).setBuffer(buf);
    const track = (node: Node, path: 'rotation' | 'translation', v: number[]) => {
      const s = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(new Float32Array(v)).setBuffer(buf)).setInterpolation('LINEAR');
      an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
    };
    for (const bn of bones) track(nodes[bn], 'rotation', b.rot[bn]);
    track(nodes.hips, 'translation', b.hips);
    for (const [bn, v] of Object.entries(b.pos)) track(nodes[bn], 'translation', v);
  }
  return doc;
}

const ARENA_BUILDERS: Record<string, () => Promise<ArenaNode[]>> = {
  'jungle-temple': async () => (await import('./arena.ts')).jungleTemple(),
  'lava-kingdom': async () => (await import('./lava.ts')).lavaKingdom(),
  'neon-city': async () => (await import('./neon.ts')).neonCity(),
  'frozen-mountain': async () => (await import('./frost.ts')).frozenMountain(),
  ...Object.fromEntries(ARENA_IDS.map((id) => [`world-${id}`, async () => (await import('./world.ts')).worldRegion(id)])),
};
async function arena(id: string) {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().getAsset().copyright = SOURCE;
  const scene = doc.createScene(id);
  const rough = { stone: 0.92, wet: 0.38, leaf: 0.7, bark: 0.95, sky: 1, glow: 1, lava: 1, lavafall: 1, snow: 0.88, ice: 0.3, collider: 1, terrain: 0.95, foliage: 0.8, water: 0.12 };
  const mats = new Map<string, Material>();
  for (const n of await ARENA_BUILDERS[id]()) {
    if (!mats.has(n.material)) mats.set(n.material, material(doc, n.material, rough[n.material]));
    scene.addChild(doc.createNode(n.name).setMesh(doc.createMesh(n.name).addPrimitive(primitive(doc, n.mesh, mats.get(n.material)!))).setTranslation(n.at ?? [0, 0, 0]));
  }
  return doc;
}

const TARGETS: Record<string, () => Promise<Document>> = {
  ...Object.fromEntries(CHARACTER_IDS.flatMap((id) => [[id, () => fighter(id, 1)], [`${id}.low`, () => fighter(id, 0.6)], [`${id}.mini`, () => fighter(id, 0.4)]])),
  ...Object.fromEntries(Object.keys(ARENA_BUILDERS).map((id) => [id, () => arena(id)])),
};
const only = process.argv[2];
mkdirSync(OUT, { recursive: true });
if (only) {
  const t = Date.now(), file = join(OUT, `${only}.glb`);
  await new NodeIO().write(file, await TARGETS[only]());
  console.log(`${only}.glb  ${(statSync(file).size / 1e6).toFixed(2)} MB  ${((Date.now() - t) / 1000).toFixed(1)} dtk`);
} else {
  const codes = await Promise.all(Object.keys(TARGETS).map((k) => new Promise<number>((res) =>
    spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), k], { stdio: 'inherit' }).on('exit', (c) => res(c ?? 1)))));
  if (codes.some(Boolean)) process.exit(1);
}
