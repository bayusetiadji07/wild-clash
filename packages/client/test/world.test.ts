/** Dunia jelajah: petanya bisa dilalui, aturannya adil, dan tiap wilayah bisa ditamatkan. */
import { describe, expect, it } from 'vitest';
import { CHARACTERS, CHARACTER_IDS, IN, MAX_HP } from '@wild-clash/shared';
import { explore } from '../../../tools/worldBalance.ts';
import { field, reach } from '../../../tools/worldBot.ts';
import { CHAPTERS, STAGES, parseSave, stagesOf } from '../src/story/story.ts';
import { EDGE, REGIONS, gapOf, heightAt, region, toPath } from '../src/world/maps.ts';
import { ALL_SHARDS, doorAt, gateOpen, goalOf, kindsOf, lockAt, present, questOf, toughness } from '../src/world/quest.ts';
import { HERO, createWorld, revive, step, takenMask, type World, type WorldEvent, type WorldInput } from '../src/world/sim.ts';

const each = Array.from({ length: REGIONS }, (_, c) => [CHAPTERS[c].arena, c] as const);
const still = { x: 0, z: 0, bits: 0 };
const make = (hero = 'ragnar', chapter = 0, taken = 0) => createWorld({ hero, chapter, taken, kinds: kindsOf(chapter), ...toughness('biasa', chapter) });
/** Dunia dengan satu bayangan diam tepat di depan pemain. */
function duel(hero: string, gap = 1.1): World {
  const w = make(hero); w.foes = [w.foes[0]];
  Object.assign(w.foes[0], { x: w.hero.x, z: w.hero.z - gap, hp: 5000, maxHp: 5000, mood: 'tenang', camp: 9 });
  w.foes[0].home = { x: w.foes[0].x, z: w.foes[0].z }; w.nerve = 0; w.force = 0.01;
  return w;
}
const run = (w: World, n: number, f: (i: number) => WorldInput) => { const ev: WorldEvent[] = []; for (let i = 0; i < n; i++) ev.push(...step(w, f(i))); return ev; };

describe.each(each)('peta %s', (arena, c) => {
  const r = region(c), spots = [r.start, r.hub, r.gate, ...r.shards, ...r.rivals, ...r.fruits];
  it('memakai arena babnya dan punya tempat untuk semua petarung bab itu', () => {
    expect(r.arena).toBe(arena);
    expect(r.shards).toHaveLength(3);
    for (const hero of CHARACTER_IDS) expect(questOf(hero, c).rivals.length).toBe(r.rivals.length);
  });
  it('semua tempat penting bisa dicapai dengan berjalan dari api unggun', () => {
    const f = field(c, r.start);
    for (const s of spots) { expect(Math.hypot(s.x, s.z)).toBeLessThan(EDGE); expect(reach(f, s), JSON.stringify(s)).toBeLessThan(1000); }
  });
  it('jalan setapak bebas rintangan dan tempat bertemu datar', () => {
    for (const l of r.paths) for (const p of l) for (const s of r.solids) expect(gapOf(s, p), `rintangan ${s.x.toFixed(1)},${s.z.toFixed(1)}`).toBeGreaterThan(s.r + 0.5);
    for (const s of [r.start, r.gate, ...r.shards, ...r.rivals]) for (const [a, b] of [[2, 0], [0, 2], [-2, -2]]) expect(Math.abs(heightAt(r, s.x + a, s.z + b) - heightAt(r, s.x, s.z))).toBeLessThan(0.15);
    for (let x = -65; x <= 65; x += 5) for (let z = -65; z <= 65; z += 5) expect(Number.isFinite(heightAt(r, x, z))).toBe(true);
  });
  it('kolam tidak memotong jalan', () => { for (const p of r.pools) expect(toPath(r, p), JSON.stringify(p)).toBeGreaterThan(p.kind === 'lava' ? p.r : 0); });
  it('robot biasa mengumpulkan ketiga pecahan', () => {
    for (const hero of ['ragnar', 'aeris', 'krok']) { const e = explore(hero, c, 'biasa', 0.5, 60 * 240); expect(e.done, hero).toBe(true); expect(e.falls, hero).toBeLessThan(3); }
  });
});

describe('bergerak', () => {
  it('berjalan ke segala arah, berlari bila stik didorong penuh, dan tidak bisa keluar wilayah', () => {
    for (const a of [0, 1, 2, 3, 4, 5, 6]) { const w = make(); w.foes = []; const x = Math.sin(a), z = Math.cos(a), was = { x: w.hero.x, z: w.hero.z }; run(w, 60, () => ({ x, z, bits: 0 })); expect((w.hero.x - was.x) * x + (w.hero.z - was.z) * z).toBeGreaterThan(1); expect(w.hero.status).toBe('run'); }
    const w = make(); w.foes = []; run(w, 900, () => ({ x: 0, z: 1, bits: 0 })); expect(Math.hypot(w.hero.x, w.hero.z)).toBeLessThanOrEqual(EDGE + 1e-6);
    const s = make(); s.foes = []; run(s, 30, () => ({ x: 0.4, z: 0, bits: 0 })); expect(s.hero.status).toBe('walkF');
  });
  it('melompat lalu mendarat', () => {
    const w = make(); w.foes = []; let top = 0;
    const ev = run(w, 80, (i) => { top = Math.max(top, w.hero.y); return { ...still, bits: i === 0 ? IN.JUMP : 0 }; });
    expect(top).toBeGreaterThan(1); expect(ev.map((e) => e.type).filter((t) => t !== 'freed')).toEqual(['jump', 'land']); expect(w.hero.status).toBe('idle');
  });
  it('hasilnya sama untuk masukan yang sama', () => {
    const go = () => { const w = make('nox', 2); run(w, 1500, (i) => ({ x: Math.sin(i / 90), z: -1, bits: i % 17 === 0 ? IN.LIGHT : 0 })); return JSON.stringify([w.hero, w.foes]); };
    expect(go()).toBe(go());
  });
});

describe('bertarung di dunia', () => {
  it.each(CHARACTER_IDS)('%s: semua jurusnya mengenai lawan di depannya', (id) => {
    for (const [name, bits, hold] of [['light', IN.LIGHT, 0], ['heavy', IN.HEAVY, 0], ['low', IN.LIGHT, IN.BLOCK], ['sweep', IN.HEAVY, IN.BLOCK], ['throw', IN.GRAB, 0], ['special', IN.SPECIAL, 0], ['ultimate', IN.ULT, 0]] as const) {
      const w = duel(id); w.hero.meter = 100;
      const ev = run(w, 130, (i) => ({ ...still, bits: (i < 14 ? hold : 0) | (i >= 8 && i < 12 ? bits : 0) }));
      expect(ev.some((e) => e.type === 'hit' && e.who === HERO && e.move === name), `${id} ${name}`).toBe(true);
    }
  });
  it.each(CHARACTER_IDS)('%s: Light tiga kali menjadi rangkaian yang melontarkan lawan, lalu bisa disambung di udara', (id) => {
    const w = duel(id, 1), moves = run(w, 150, (i) => ({ ...still, bits: i % 9 < 4 ? IN.LIGHT : 0 })).flatMap((e) => (e.type === 'hit' && e.who === HERO ? [e.move] : []));
    expect(moves.slice(0, 3)).toEqual(['light', 'light2', 'rise']);
  });
  it.each(CHARACTER_IDS)('%s: membanting bayangan sampai jatuh, tanpa bisa diganggu bayangan lain', (id) => {
    const w = duel(id), m = CHARACTERS[id].moves.throw, foe = w.foes[0], other = { ...foe, id: 77, struck: new Set<number>(), x: w.hero.x + 1.2, z: w.hero.z, home: { x: w.hero.x + 1.2, z: w.hero.z } };
    w.foes.push(other); w.force = 1; w.nerve = 1;
    let hurt = 0, far = 0, front = 0;
    for (let i = 0; i < 200 && !(i > 12 && w.hero.status === 'idle'); i++) {
      step(w, { ...still, bits: i === 0 ? IN.GRAB : 0 });
      if (w.hero.move !== 'throw' || w.hero.t > m.hold!.land) continue;
      hurt = Math.max(hurt, MAX_HP - w.hero.hp); far = Math.max(far, gapOf(w.hero, foe)); front = (foe.x - w.hero.x) * Math.sin(w.hero.yaw) + (foe.z - w.hero.z) * Math.cos(w.hero.yaw);
    }
    const drained = (m.hits.find((h) => h.venom)?.venom ?? 0) - foe.venom; // racun mulai bekerja sebelum bantingannya selesai
    expect(foe.hp).toBe(5000 - m.hits.reduce((a, h) => a + h.damage, 0) - drained);
    expect(['knockdown', 'getup']).toContain(foe.status); expect(foe.y).toBe(0); expect(w.hero.y).toBe(0); expect(w.hero.grip).toBe(-1);
    expect(hurt).toBe(0); expect(far).toBeLessThan(5); expect(Math.sign(front)).toBe(['kitsune', 'mao'].includes(id) ? -1 : 1);
  });
  it('Mao menepis bayangan yang memukul, lalu balasannya mengenai', () => {
    const w = duel('mao', 1), foe = w.foes[0], set = CHARACTERS.mao.moves.special; w.hero.meter = 100; w.force = 1;
    step(w, { ...still, bits: IN.SPECIAL }); for (let i = 0; i < 3; i++) step(w, still);
    Object.assign(foe, { status: 'attack', move: 'light', t: CHARACTERS[foe.char].moves.light.startup - 2, yaw: w.hero.yaw + Math.PI, contact: false }); foe.struck.clear();
    const ev = run(w, 40, () => still);
    expect(ev.filter((e) => e.type === 'parry')).toHaveLength(1); expect(w.hero.hp).toBe(MAX_HP); expect(foe.hp).toBe(5000 - set.hits[0].damage);
  });
  it('bayangan yang nyawanya habis saat dibanting jatuh lalu menghilang', () => {
    const w = duel('krok'); w.foes[0].hp = 60;
    const ev = run(w, 260, (i) => ({ ...still, bits: i === 0 ? IN.GRAB : 0 }));
    expect(ev.filter((e) => e.type === 'hit').map((e) => e.type === 'hit' && e.damage)).toEqual([34, 26]); expect(ev.some((e) => e.type === 'gone')).toBe(true);
  });
  it('serangan berbelok sendiri ke lawan di samping', () => {
    const w = duel('ragnar'); w.foes[0].x = w.hero.x + 1.2; w.foes[0].z = w.hero.z; w.hero.yaw = Math.PI;
    expect(run(w, 30, (i) => ({ ...still, bits: i === 0 ? IN.LIGHT : 0 })).some((e) => e.type === 'hit')).toBe(true);
  });
  it('menahan L menangkis serangan bayangan tanpa kehilangan nyawa', () => {
    const w = duel('ragnar', 1.4); w.force = 1; w.nerve = 1; w.foes[0].mood = 'kejar';
    const ev = run(w, 900, () => ({ ...still, bits: IN.BLOCK }));
    expect(ev.filter((e) => e.type === 'block').length).toBeGreaterThan(2); expect(w.hero.hp).toBe(MAX_HP);
  });
  it('tidak pernah ada dua bayangan yang menyerang bersamaan, dan selalu ada aba-aba', () => {
    const w = make('ragnar', 3); w.hero.x = w.region.shards[2].x; w.hero.z = w.region.shards[2].z + 3;
    let told = -999;
    for (let i = 0; i < 2400; i++) {
      w.hero.hp = MAX_HP;
      for (const e of step(w, still)) { if (e.type === 'tell') told = w.tick; if (e.type === 'swing' && e.who !== HERO && w.foes.find((b) => b.id === e.who)!.plan.length === 0 && w.tick - told > 90) throw new Error('menyerang tanpa aba-aba'); }
      expect(w.foes.filter((b) => b.status === 'attack' && b.t < 8).length).toBeLessThanOrEqual(1);
    }
    expect(told).toBeGreaterThan(0);
  });
  it('lava membakar, dan yang tumbang kembali ke api unggun tanpa kehilangan pecahan', () => {
    const w = make('ragnar', 3, 1), p = w.region.pools[0]; w.foes = []; w.hero.x = p.x; w.hero.z = p.z;
    const ev = run(w, 60 * 25, () => still);
    expect(ev.some((e) => e.type === 'burn')).toBe(true); expect(ev.some((e) => e.type === 'fallen')).toBe(true);
    revive(w); expect(w.hero.hp).toBe(MAX_HP); expect(gapOf(w.hero, w.region.start)).toBe(0); expect(takenMask(w)).toBe(1);
  });
  it('pecahan baru bisa diambil setelah semua penjaganya kalah; buah memulihkan nyawa', () => {
    const w = make(), s = w.shards[0]; w.hero.x = s.x; w.hero.z = s.z; for (const b of w.foes) { b.x = b.home.x + 40; b.z = 0; }
    step(w, still); expect(s.state).toBe('dijaga');
    for (const b of w.foes) if (b.camp === 0) b.hp = 0;
    const ev = run(w, 3, () => still); expect(ev.map((e) => e.type)).toEqual(expect.arrayContaining(['freed', 'shard'])); expect(takenMask(w)).toBe(1);
    w.hero.hp = 400; Object.assign(w.hero, w.region.fruits[0]); step(w, still); expect(w.hero.hp).toBe(700);
  });
  it('petarung yang menunggu duel padat: pemain tidak bisa berdiri di dalamnya, tapi tetap bisa mengajaknya bicara', () => {
    for (let c = 0; c < REGIONS; c++) {
      const w = make('ragnar', c), s = w.region.rivals[0], q = questOf('ragnar', c); w.foes = []; w.still = [s]; w.hero.x = s.x; w.hero.z = s.z + 3;
      run(w, 90, () => ({ x: 0, z: -1, bits: 0 }));
      let least = 9; run(w, 60, () => { const d = Math.hypot(s.x - w.hero.x, s.z - w.hero.z) || 1; least = Math.min(least, d); return { x: (s.x - w.hero.x) / d, z: (s.z - w.hero.z) / d, bits: 0 }; });
      expect(least).toBeGreaterThan(0.6); expect(doorAt(q, q.rivals[0].stage, 0, w.hero)).toBe(q.rivals[0].stage);
    }
  });
});

describe('tujuan', () => {
  it('bos hanya bisa ditemui setelah tiga pecahan dan semua petarung setempat', () => {
    for (const hero of CHARACTER_IDS) for (let c = 0; c < REGIONS; c++) {
      const q = questOf(hero, c), r = region(c);
      expect(gateOpen(q, q.boss, 5)).toBe(false); expect(gateOpen(q, q.rivals[0].stage, ALL_SHARDS)).toBe(false); expect(gateOpen(q, q.boss, ALL_SHARDS)).toBe(true);
      expect(doorAt(q, q.boss, 5, r.gate)).toBe(null); expect(doorAt(q, q.boss, ALL_SHARDS, r.gate)).toBe(q.boss);
      expect(doorAt(q, q.rivals[0].stage, 0, r.rivals[0])).toBe(q.rivals[0].stage);
      if (q.rivals[1]) expect(doorAt(q, q.rivals[0].stage, 0, r.rivals[1])).toBe(null);
      for (let stage = q.rivals[0].stage; stage <= q.boss + 1; stage++) for (const mask of [0, 3, ALL_SHARDS]) expect(goalOf(hero, q, stage, mask, r.start).spot).toBeDefined();
    }
  });
  it('babak terakhir tiap wilayah adalah bosnya; wilayah terakhir dijaga bayangan diri sendiri', () => {
    for (const hero of CHARACTER_IDS) { const all = stagesOf(hero); for (let c = 0; c < REGIONS; c++) expect(questOf(hero, c).boss).toBe(all.findLastIndex((s) => s.chapter === c)); expect(all[questOf(hero, 3).boss].kind).toBe('boss'); }
  });
  it('bayangan yang kalah lenyap sampai wilayahnya tamat; petarung lain tetap ada dan bisa ditantang lagi', () => {
    for (const hero of CHARACTER_IDS) for (let c = 0; c < REGIONS; c++) {
      const q = questOf(hero, c);
      for (const r of q.rivals) {
        expect(present(q, r.stage, r)).toBe(true); expect(present(q, r.stage + 1, r)).toBe(!r.shade || r.stage + 1 > q.boss); expect(present(q, q.boss + 1, r)).toBe(true);
        expect(doorAt(q, r.stage + 1, 0, r.spot)).toBe(present(q, r.stage + 1, r) ? r.stage : null); expect(doorAt(q, q.boss + 1, 0, r.spot)).toBe(r.stage);
      }
    }
  });
  it('yang belum bisa dibuka selalu dijelaskan, yang sudah bisa tidak', () => {
    for (const hero of CHARACTER_IDS) for (let c = 0; c < REGIONS; c++) {
      const q = questOf(hero, c), r = region(c), first = q.rivals[0].stage;
      expect(lockAt(hero, q, first, 0, r.gate)).toMatch(/3 pecahan lonceng lagi dan kemenangan atas/); expect(lockAt(hero, q, first, ALL_SHARDS, r.gate)).toMatch(/Butuh kemenangan atas/);
      expect(lockAt(hero, q, q.boss, 5, r.gate)).toMatch(/Butuh 1 pecahan lonceng lagi\.$/); expect(lockAt(hero, q, q.boss, ALL_SHARDS, r.gate)).toBe(null); expect(lockAt(hero, q, first, 0, r.start)).toBe(null);
      if (q.rivals[1]) expect(lockAt(hero, q, first, 0, q.rivals[1].spot)).toMatch(/^Kalahkan .+ dulu\.$/);
    }
  });
  it('simpanan lama tanpa pecahan tetap terbaca, isi yang rusak diabaikan', () => {
    expect(parseSave('{"v":3,"last":"nox","heroes":{"nox":{"stage":4,"begun":true}}}').heroes.nox).toEqual({ stage: 4, begun: true, shards: 0 });
    for (const [v, want] of [[5, 5], [8, 0], [-1, 0], ['x', 0], [1.5, 0]]) expect(parseSave(JSON.stringify({ heroes: { nox: { stage: 1, shards: v } } })).heroes.nox.shards).toBe(want);
    expect(parseSave(JSON.stringify({ heroes: { nox: { stage: 99 } } })).heroes.nox.stage).toBe(STAGES);
  });
});
