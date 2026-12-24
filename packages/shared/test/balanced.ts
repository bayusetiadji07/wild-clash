import { expect, it } from 'vitest';
import { tournament } from '../../../tools/balance.ts';
import { CHARACTER_IDS } from '../src/index.ts';

/** Pemain sungguhan bisa memberi hasil lain; ini hanya menjaga agar tidak ada pasangan yang timpang. */
export const balanced = (level: 'normal' | 'hard') => it(`keseimbangan AI ${level}: tiap pasangan 30–70 persen, rata-rata tiap petarung 40–60 persen`, () => {
  const r = tournament(60, level);
  for (const a of CHARACTER_IDS) {
    const v = Object.entries(r[a]);
    for (const [b, w] of v) expect(w, `${a} lawan ${b}`).toBeGreaterThanOrEqual(0.3);
    expect(v.reduce((x, y) => x + y[1], 0) / v.length, a).toBeGreaterThan(0.4);
  }
}, 240000);
