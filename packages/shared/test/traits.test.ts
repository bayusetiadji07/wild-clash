/** Ciri khas yang mengubah aturan pertarungan: racun Komo, tahan pukulan Badra, tangkisan Mao, gada King, balasan Sisik, hindaran Cili, dan kaki Kasu. */
import { describe, expect, it } from 'vitest';
import { AiController, ARMOR_KEEP, CHARACTERS, CHARACTER_IDS, CROUCH_TOP, IN, INTRO_TICKS, MAX_HP, MOVE_IDS, PARRY_LEAD, PARRY_STUN, VENOM_EVERY, createMatch, packMatch, step, unpackMatch, type MatchState, type SimEvent } from '../src/index.ts';

function at(a: string, b: string, gap: number, meter = 100): MatchState {
  const s = createMatch(a, b);
  for (let i = 0; i < INTRO_TICKS; i++) step(s, [0, 0]);
  s.f[0].x = -gap / 2; s.f[1].x = gap / 2; s.f[0].meter = s.f[1].meter = meter;
  return s;
}
/** Menekan tombol `keys` pemain 0 dan 1 menurut tick, lalu mengumpulkan kejadiannya. */
const run = (s: MatchState, ticks: number, keys: (i: number) => [number, number] = () => [0, 0]) => { const ev: SimEvent[] = []; for (let i = 0; i < ticks; i++) ev.push(...step(s, keys(i))); return ev; };
const once = (bit: number, foe = 0) => (i: number): [number, number] => [i ? 0 : bit, foe];

describe('racun', () => {
  const spit = CHARACTERS.komo.moves.special.hits[0], dose = spit.venom!;
  it('hanya Komo yang beracun, dan jurus yang beracun memang pukulan yang masuk', () => {
    for (const c of CHARACTER_IDS) expect(MOVE_IDS.filter((m) => CHARACTERS[c].moves[m].hits.some((h) => h.venom)), c).toEqual(c === 'komo' ? ['special', 'ultimate', 'throw'] : []);
  });
  it('menguras HP perlahan sampai habis, tanpa mengganggu gerak lawan', () => {
    const s = at('komo', 'ragnar', 2);
    run(s, 30, once(IN.SPECIAL));
    expect(s.f[1].hp).toBeLessThanOrEqual(MAX_HP - spit.damage); expect(s.f[1].venom).toBeGreaterThan(dose - 5);
    run(s, 60); expect(s.f[1].status).toBe('idle'); expect(s.f[1].combo).toBe(0);
    const hp = s.f[1].hp, v = s.f[1].venom; run(s, VENOM_EVERY * 10); expect(hp - s.f[1].hp).toBe(10); expect(v - s.f[1].venom).toBe(10); expect(s.f[1].status).toBe('idle');
    run(s, VENOM_EVERY * dose); expect(s.f[1].venom).toBe(0); expect(s.f[1].hp).toBe(MAX_HP - spit.damage - dose); expect(s.f[0].dealt).toBe(spit.damage + dose);
  });
  it('tidak masuk kalau semburannya diblok', () => {
    const s = at('komo', 'ragnar', 2); run(s, 120, once(IN.SPECIAL, IN.BLOCK));
    expect(s.f[1].venom).toBe(0); expect(s.f[1].hp).toBeGreaterThan(MAX_HP - spit.damage / 4);
  });
  it('semburan kedua mengisi ulang, tidak menumpuk', () => {
    const s = at('komo', 'ragnar', 2); run(s, 90, once(IN.SPECIAL)); s.f[1].x = s.f[0].x + 1.8; s.f[0].meter = 100;
    run(s, 26, once(IN.SPECIAL)); expect(s.f[1].hp).toBeLessThan(MAX_HP - spit.damage * 1.5); expect(s.f[1].venom).toBeLessThanOrEqual(dose); expect(s.f[1].venom).toBeGreaterThan(dose - 5);
  });
  it('tidak pernah meng-KO, dan ronde baru mulai bersih', () => {
    const s = at('komo', 'ragnar', 4); s.f[1].hp = 12; s.f[1].venom = dose; run(s, VENOM_EVERY * dose + 10);
    expect(s.f[1].hp).toBe(1); expect(s.phase).toBe('fight');
    s.f[1].venom = 50; s.f[0].venom = 50; s.f[1].hp = 0; run(s, 1); while (s.phase !== 'fight') run(s, 1);
    expect(s.round).toBe(2); expect(s.f.map((f) => [f.venom, f.hp])).toEqual([[0, MAX_HP], [0, MAX_HP]]);
  });
  it('sisa racun tidak menentukan sudden death', () => {
    const s = at('komo', 'ragnar', 4); s.f[1].venom = 80; s.clock = 1; s.f[1].hp = s.f[0].hp = 500; s.phaseT = 1;
    const ev = run(s, 1); expect(ev.some((e) => e.type === 'suddenDeath')).toBe(true); expect(s.f[1].venom).toBe(0);
    run(s, 60); expect(s.phase).toBe('fight'); expect(s.f.map((f) => f.hp)).toEqual([500, 500]);
  });
});

describe('tahan pukulan', () => {
  const charge = CHARACTERS.badra.moves.special;
  it('hanya Seruduk Cula Badra yang menahan pukulan', () => {
    for (const c of CHARACTER_IDS) expect(MOVE_IDS.filter((m) => CHARACTERS[c].moves[m].armor), c).toEqual(c === 'badra' ? ['special'] : []);
    expect(charge.armor![1]).toBeLessThanOrEqual(charge.hits.at(-1)!.to); // sesudah serudukannya lewat, ia bisa dihukum
  });
  it('satu pukulan ditahan dengan damage berkurang, lalu serudukannya tetap mengenai', () => {
    const s = at('badra', 'ragnar', 1.5), jab = CHARACTERS.ragnar.moves.light.hits[0].damage, ev = run(s, 60, (i) => [i ? 0 : IN.SPECIAL, i === 10 ? IN.LIGHT : 0]);
    expect(ev.filter((e) => e.type === 'armor')).toHaveLength(1); expect(ev.some((e) => e.type === 'hit' && e.by === 1)).toBe(false);
    expect(MAX_HP - s.f[0].hp).toBe(Math.round(jab * ARMOR_KEEP)); expect(MAX_HP - s.f[1].hp).toBe(charge.hits[0].damage);
  });
  it('pukulan kedua menghentikannya', () => {
    const s = at('badra', 'kitsune', 1.3), ev = run(s, 60, (i) => [i ? 0 : IN.SPECIAL, i === 6 || i === 13 ? IN.LIGHT : 0]).filter((e) => 'by' in e && e.by === 1 && (e.type === 'armor' || e.type === 'hit'));
    expect(ev.map((e) => e.type)).toEqual(['armor', 'hit']); expect(s.f[1].hp).toBe(MAX_HP);
  });
  it('cengkeraman dan gigitan Krok tetap mempan, begitu juga pukulan yang mematikan', () => {
    const g = at('badra', 'ragnar', 1); expect(run(g, 20, (i) => [i ? 0 : IN.SPECIAL, i === 1 ? IN.GRAB : 0]).some((e) => e.type === 'seize')).toBe(true);
    const k = at('badra', 'krok', 1.4), bite = run(k, 40, (i) => [i === 13 ? IN.SPECIAL : 0, i ? 0 : IN.SPECIAL]); expect(bite.some((e) => e.type === 'hit' && e.by === 1)).toBe(true); expect(bite.some((e) => e.type === 'armor')).toBe(false);
    const d = at('badra', 'ragnar', 1.5); d.f[0].hp = 20; run(d, 40, (i) => [i ? 0 : IN.SPECIAL, i === 10 ? IN.LIGHT : 0]); expect(d.f[0].hp).toBe(0); expect(d.phase).toBe('roundEnd');
  });
  it('tiap serudukan mendapat satu tahanan baru', () => {
    const s = at('badra', 'ragnar', 1.5); s.f[0].armor = 1; run(s, 2, once(IN.SPECIAL)); expect(s.f[0].armor).toBe(0);
  });
});

describe('tangkisan', () => {
  const guard = CHARACTERS.mao.moves.special, [from, to] = guard.parry!;
  it('hanya Tangkis Rimba Mao yang menepis, dan jendelanya tertutup sebelum balasannya keluar', () => {
    for (const c of CHARACTER_IDS) expect(MOVE_IDS.filter((m) => CHARACTERS[c].moves[m].parry), c).toEqual(c === 'mao' ? ['special'] : []);
    expect(from).toBeGreaterThan(0); expect(to).toBeLessThan(guard.startup);
  });
  it('pukulan yang ditepis tidak melukai, dan balasannya langsung mengenai penyerang', () => {
    for (const c of CHARACTER_IDS) {
      const s = at('mao', c, 1.2), ev = run(s, 60, (i) => [i ? 0 : IN.SPECIAL, i === 3 ? IN.LIGHT : 0]);
      expect(ev.filter((e) => e.type === 'parry').map((e) => 'by' in e && e.by), c).toEqual([1]); expect(ev.some((e) => e.type === 'hit' && e.by === 1), c).toBe(false);
      expect(s.f[0].hp, c).toBe(MAX_HP); expect(MAX_HP - s.f[1].hp, c).toBe(guard.hits[0].damage);
    }
  });
  it('penyerang yang ditepis oleng cukup lama untuk terkena, dan yang melompat jatuh', () => {
    expect(PARRY_STUN).toBeGreaterThan(PARRY_LEAD + guard.hits[0].to - guard.hits[0].from);
    const s = at('mao', 'ragnar', 1); s.f[1].y = 0.5; s.f[1].status = 'jump'; s.f[1].vy = 0; const ev = run(s, 30, (i) => [i ? 0 : IN.SPECIAL, i ? 0 : IN.HEAVY]);
    expect(ev.some((e) => e.type === 'parry')).toBe(true); expect(s.f[0].hp).toBe(MAX_HP); expect(s.f[1].hp).toBeLessThan(MAX_HP);
  });
  it('cengkeraman, gigitan Krok, dan pukulan yang datang terlambat tetap masuk', () => {
    const g = at('mao', 'ragnar', 1); expect(run(g, 20, (i) => [i ? 0 : IN.SPECIAL, i === 1 ? IN.GRAB : 0]).some((e) => e.type === 'seize')).toBe(true);
    const k = at('mao', 'krok', 1.4), bite = CHARACTERS.krok.moves.special.hits[0].from, ev = run(k, 60, (i) => [i === bite - 4 ? IN.SPECIAL : 0, i ? 0 : IN.SPECIAL]); expect(ev.some((e) => e.type === 'hit' && e.by === 1)).toBe(true); expect(ev.some((e) => e.type === 'parry')).toBe(false);
    const l = at('mao', 'ragnar', 1); l.f[1].x = l.f[0].x + 1; const jab = CHARACTERS.ragnar.moves.light.startup, late = run(l, 24, (i) => [i ? 0 : IN.SPECIAL, i === to + 1 - jab + 2 ? IN.LIGHT : 0]); expect(late.some((e) => e.type === 'parry')).toBe(false);
  });
});

describe('gada', () => {
  it('Hantam Gada King menggerus blok paling banyak, tetapi tidak bisa meng-KO lawan yang menahan', () => {
    const chip = (c: string) => Math.max(...['special', 'ultimate'].map((m) => { const x = CHARACTERS[c].moves[m as 'special']; return x.meterCost && m === 'ultimate' ? 0 : x.unblockable ? 0 : x.chip * Math.max(...x.hits.map((h) => h.damage)); }));
    expect(CHARACTER_IDS.reduce((a, b) => (chip(a) > chip(b) ? a : b))).toBe('king');
    const smash = CHARACTERS.king.moves.special, s = at('king', 'ragnar', 1.6); run(s, 60, once(IN.SPECIAL, IN.BLOCK)); expect(MAX_HP - s.f[1].hp).toBe(Math.round(smash.hits[0].damage * smash.chip));
    const d = at('king', 'ragnar', 1.6); d.f[1].hp = 5; run(d, 60, once(IN.SPECIAL, IN.BLOCK)); expect(d.f[1].hp).toBe(1); expect(d.phase).toBe('fight');
  });
});

describe('balasan dari blok', () => {
  const ball = CHARACTERS.sisik.moves.special;
  /** Pemain 1 memukul, Sisik menahan lalu menekan Special pada tick ke-`late` sesudah bloknya dipukul. */
  const answer = (foe: string, hit: number, late = 1, meter = 100, block = true) => {
    const s = at('sisik', foe, 1.1, meter), ev: SimEvent[] = []; let since = -1;
    for (let i = 0; i < 90; i++) { const press = since >= late && since < late + 3; if (since >= 0) since++; const e = step(s, [press ? IN.SPECIAL : block && since < late ? IN.BLOCK : 0, i ? 0 : hit]); ev.push(...e); if (since < 0 && e.some((x) => x.type === 'block')) since = 0; }
    return { s, ev };
  };
  it('hanya Bola Sisik yang boleh keluar dari blok, dan kebalnya menutup sampai bolanya mengenai', () => {
    for (const c of CHARACTER_IDS) expect(MOVE_IDS.filter((m) => CHARACTERS[c].moves[m].riposte), c).toEqual(c === 'sisik' ? ['special'] : []);
    expect(ball.invuln![0]).toBe(0); expect(ball.invuln![1]).toBeGreaterThanOrEqual(ball.startup - 1); expect(ball.invuln![1]).toBeLessThan(ball.hits[0].to);
  });
  it('pukulan kuat setiap lawan yang ditahan dibalas sebelum ia sempat memblok', () => {
    for (const c of CHARACTER_IDS) {
      const { s, ev } = answer(c, IN.HEAVY); expect(ev.some((e) => e.type === 'block'), c).toBe(true);
      expect(ev.some((e) => e.type === 'hit' && e.by === 0 && e.move === 'special'), c).toBe(true); expect(s.f[0].hp, c).toBe(MAX_HP);
      expect(ev.filter((e) => e.type === 'answer'), c).toEqual([{ type: 'answer', by: 0 }]);
    }
    const s = at('sisik', 'ragnar', 1.4); expect(step(s, [IN.SPECIAL, 0]).some((e) => e.type === 'answer')).toBe(false);
  });
  it('petarung lain harus menunggu lepas dari tahanan', () => {
    for (const c of CHARACTER_IDS) {
      const s = at(c, 'fenrir', 1.1); let early = false, stuck = 0;
      for (let i = 0; i < 60; i++) { const was = { ...s.f[0] }; if (was.status === 'blockstun') { stuck++; s.f[0].buf = 'special'; s.f[0].bufT = 5; } step(s, [stuck ? 0 : IN.BLOCK, i ? 0 : IN.HEAVY]); early ||= was.status === 'blockstun' && was.t < was.stun - 1 && s.f[0].status === 'attack'; }
      expect(stuck, c).toBeGreaterThan(5); expect(early, c).toBe(c === 'sisik');
    }
  });
  it('butuh meter, dan tidak berlaku kalau pukulannya tidak ditahan', () => {
    const poor = answer('ragnar', IN.HEAVY, 1, 0); expect(poor.ev.some((e) => e.type === 'swing' && e.by === 0)).toBe(false);
    const s = at('sisik', 'ragnar', 1.1), ev: SimEvent[] = []; for (let i = 0; i < 40; i++) ev.push(...step(s, [s.f[0].status === 'hitstun' && s.f[0].t < 6 ? (i % 2 ? IN.SPECIAL : 0) : 0, i ? 0 : IN.LIGHT]));
    expect(ev.some((e) => e.type === 'hit' && e.by === 1)).toBe(true); expect(s.f[0].status === 'attack' && s.f[0].t > 25).toBe(false);
  });
  it('bola yang ditahan bisa dihukum', () => {
    const s = at('sisik', 'ragnar', 1.4); let ok = false;
    for (let i = 0; i < 120; i++) { const f = s.f[1], free = i > 30 && ['idle', 'block', 'walkF', 'run'].includes(f.status); const e = step(s, [i ? 0 : IN.SPECIAL, free ? (Math.abs(s.f[0].x - f.x) > 1 ? (i % 2 ? IN.LEFT : 0) | IN.LEFT : i % 3 ? 0 : IN.LIGHT) : i < 30 ? IN.BLOCK : 0]); ok ||= e.some((x) => x.type === 'hit' && x.by === 1); if (s.f[0].status !== 'attack' && i) break; }
    expect(ok).toBe(true);
  });
  it('AI tingkat sulit memakainya, AI tingkat mudah jarang', () => {
    const count = (level: 'easy' | 'hard') => { let n = 0, seed = 5; const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647; for (let k = 0; k < 250; k++) { const s = at('sisik', 'ragnar', 1, 50), ai = new AiController(0, level, rng); let was = ''; for (let i = 0; i < 40; i++) { step(s, [ai.input(s), i ? 0 : IN.HEAVY]); if (was === 'blockstun' && s.f[0].move === 'special') n++; was = s.f[0].status; } } return n; };
    expect(count('hard')).toBeGreaterThan(count('easy') * 3); expect(count('hard')).toBeGreaterThan(10);
  });
});

describe('merunduk dan menghindar', () => {
  const kick = CHARACTERS.cili.moves.heavy, dodge = CHARACTERS.cili.moves.special;
  it('hanya Kaki kompas Cili yang merunduk, dan jendelanya selesai saat tendangannya keluar', () => {
    for (const c of CHARACTER_IDS) expect(MOVE_IDS.filter((m) => CHARACTERS[c].moves[m].duck), c).toEqual(c === 'cili' ? ['heavy'] : []);
    expect(kick.duck![1]).toBeLessThanOrEqual(kick.startup);
  });
  it('pukulan setinggi kepala lewat di atasnya, lalu tendangannya mengenai', () => {
    let n = 0;
    for (const c of CHARACTER_IDS) {
      const h = CHARACTERS[c].moves.light.hits[0]; if (h.box.y - h.box.hy < CROUCH_TOP) continue; // yang mengarah ke perut tetap kena
      const s = at('cili', c, 1), ev = run(s, 40, (i) => [i ? 0 : IN.HEAVY, i === 3 ? IN.LIGHT : 0]); n++;
      expect(ev.some((e) => e.type === 'hit' && e.by === 1), c).toBe(false); expect(MAX_HP - s.f[1].hp, c).toBe(kick.hits[0].damage);
    }
    expect(n).toBeGreaterThan(5);
  });
  it('serangan rendah tetap mengenainya saat merunduk', () => {
    const s = at('cili', 'ragnar', 1), ev = run(s, 40, (i) => [i ? 0 : IN.HEAVY, i === 1 ? IN.DOWN | IN.LIGHT : 0]); expect(ev.some((e) => e.type === 'hit' && e.by === 1)).toBe(true);
  });
  it('Putaran Akal mundur dulu, melewatkan pukulan, lalu membalasnya', () => {
    for (const c of CHARACTER_IDS) {
      const s = at('cili', c, 1.1), x = s.f[0].x; let back = 0; const ev: SimEvent[] = []; for (let i = 0; i < 50; i++) { ev.push(...step(s, [i ? 0 : IN.SPECIAL, i ? 0 : IN.LIGHT])); back = Math.min(back, s.f[0].x - x); }
      expect(back, c).toBeLessThan(-0.35); expect(ev.some((e) => e.type === 'hit' && e.by === 1), c).toBe(false); expect(MAX_HP - s.f[1].hp, c).toBe(dodge.hits[0].damage);
    }
  });
});

describe('kaki panjang', () => {
  const far = (c: string, m: 'light' | 'light2' | 'heavy' | 'low' | 'sweep' | 'airKick') => { const b = CHARACTERS[c].moves[m].hits[0].box; return b.x + b.hx; };
  it('setiap serangan dasar Kasu menjangkau paling jauh di antara semua petarung', () => {
    for (const m of ['light', 'light2', 'heavy', 'low', 'sweep', 'airKick'] as const) for (const c of CHARACTER_IDS) if (c !== 'kasu') expect(far('kasu', m), `${m} ${c}`).toBeGreaterThan(far(c, m));
  });
  it('bayarannya: tidak ada pukulan cepat atau cengkeraman yang lebih lambat daripada miliknya', () => {
    for (const c of CHARACTER_IDS) { expect(CHARACTERS.kasu.moves.light.startup, c).toBeGreaterThanOrEqual(CHARACTERS[c].moves.light.startup); if (c !== 'kasu') expect(CHARACTERS.kasu.moves.grab.startup, c).toBeGreaterThanOrEqual(CHARACTERS[c].moves.grab.startup); }
  });
});

it.each([['komo', 'badra'], ['mao', 'king'], ['sisik', 'cili'], ['kasu', 'sisik']])('ciri khas %s dan %s ikut dikirim lewat jaringan, dan hasilnya sama di semua mesin', (one, two) => {
  const a = at(one, two, 1.4), keys = [IN.LIGHT, IN.HEAVY, IN.SPECIAL, IN.GRAB, IN.RIGHT, IN.LEFT, IN.ULT, 0]; let b = unpackMatch(packMatch(a)), seen = [0, 0], seed = 7;
  const r = () => (seed = (seed * 1103515 + 12345) % 2147483647) % keys.length;
  for (let i = 0; i < 4000 && a.phase !== 'matchEnd'; i++) {
    for (const f of a.f) f.meter = b.f[a.f.indexOf(f)].meter = 100;
    const k: [number, number] = [keys[r()], keys[r()]]; step(a, k); step(b, k); b = unpackMatch(packMatch(b));
    expect(b).toEqual(a); seen = [Math.max(seen[0], a.f[1].venom), Math.max(seen[1], a.f[1].armor)];
  }
  if (one === 'komo') { expect(seen[0]).toBeGreaterThan(0); expect(seen[1]).toBe(1); }
});
