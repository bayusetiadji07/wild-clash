/** Berkas GLB yang dikirim ke pemain: lengkap, ringan, dan cocok dengan daftar konten. */
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ARENA_IDS, CHARACTER_IDS, MOVE_IDS } from '@wild-clash/shared';
import { describe, expect, it } from 'vitest';
import { arenaMood } from '../src/game/arenaMoods.ts';
import { LOOKS } from '../src/game/looks.ts';
import { REGIONS, region } from '../src/world/maps.ts';
import { CHAPTERS } from '../src/story/story.ts';

const file = (n: string) => fileURLToPath(new URL(`../public/assets/${n}.glb`, import.meta.url));
const read = (n: string) => new NodeIO().read(file(n));
const tris = (d: Document) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices()!.getCount() / 3, 0);
const clips = (d: Document) => d.getRoot().listAnimations().map((a) => a.getName()).sort();
const joints = (d: Document) => d.getRoot().listSkins()[0].listJoints().map((j) => j.getName());

describe.each(CHARACTER_IDS.flatMap((c) => [[c, 'penuh', 150_000], [c, 'low', 55_000], [c, 'mini', 30_000]] as const))('%s %s', (id, kind, max) => {
  it('rangka, klip, material, dan jumlah segitiga', async () => {
    const d = await read(kind === 'penuh' ? id : `${id}.${kind}`), ref = await read('ragnar');
    // Tulang dasar sama supaya klip bersama berlaku; tulang tambahan (sayap) hanya boleh di belakang.
    expect(joints(d).slice(0, joints(ref).length)).toEqual(joints(ref));
    expect(joints(d).slice(joints(ref).length).every((j) => /^(wing|hammer)/.test(j))).toBe(true);
    expect(clips(d)).toEqual(clips(ref));
    expect(clips(d)).toEqual(expect.arrayContaining([...MOVE_IDS]));
    expect(d.getRoot().listMaterials().map((m) => m.getName())).toEqual(expect.arrayContaining(['fur', 'cloth', 'claw', 'eye']));
    expect(tris(d)).toBeLessThanOrEqual(max);
    for (const p of d.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) for (const s of p.listSemantics()) expect(p.getAttribute(s)!.getArray()!.every(Number.isFinite), s).toBe(true);
  });
});
it('sendi pemukul tiap petarung ada di rangka, paling banyak dua', async () => {
  expect(Object.keys(LOOKS)).toEqual(CHARACTER_IDS);
  for (const [id, l] of Object.entries(LOOKS)) { const names = joints(await read(id)); for (const m of MOVE_IDS) { expect(l.striker[m].length).toBeLessThanOrEqual(2); for (const j of l.striker[m]) expect(names, id).toContain(j); } }
});
it.each(ARENA_IDS)('arena %s: batas gameplay terpisah dari dekorasi, suasana tersedia', async (id) => {
  expect(existsSync(file(id)) && !!arenaMood(id)).toBe(true);
  const d = await read(id), names = d.getRoot().listNodes().map((n) => n.getName());
  expect(names).toEqual(expect.arrayContaining(['collider_floor', 'boundary_L', 'boundary_R', 'torch_L', 'torch_R', 'backdrop']));
  expect(tris(d)).toBeLessThanOrEqual(170_000);
  for (const m of d.getRoot().listMeshes().flatMap((x) => x.listPrimitives()).filter((p) => p.getMaterial()!.getName().startsWith('lava'))) expect(m.getAttribute('TEXCOORD_0')).toBeTruthy();
});
it.each(Array.from({ length: REGIONS }, (_, c) => [CHAPTERS[c].arena, c] as const))('wilayah %s: semua benda di petanya ada di berkas, ukurannya wajar', async (id, c) => {
  const d = await read(`world-${id}`), names = d.getRoot().listNodes().map((n) => n.getName()), r = region(c);
  expect(names).toEqual(expect.arrayContaining([...new Set(r.props.map((p) => `prop_${p.kind}`)), 'paving', 'dome', 'gate_seal', 'gate_light', 'item_shard', 'item_fruit', ...(r.pools.length ? ['pools'] : [])]));
  expect(tris(d)).toBeLessThanOrEqual(70_000); expect(statSync(file(`world-${id}`)).size).toBeLessThan(2.3e6);
});
