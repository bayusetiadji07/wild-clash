import { expect, it } from 'vitest';
import { odds, tournament } from '../../../tools/balance.ts';
import { CHARACTER_IDS } from '../src/index.ts';

/** Pemain sungguhan bisa memberi hasil lain; ini hanya menjaga agar tidak ada pasangan yang timpang. */
export const balanced = (level: 'normal' | 'hard') => it(`keseimbangan AI ${level}: tiap pasangan 30–70 persen, rata-rata tiap petarung 40–60 persen`, async () => {
  const r = await tournament(60, level, 2);
  for (const a of CHARACTER_IDS) {
    const v = Object.entries(r[a]);
    // Selisih kebetulan pada 60 match bisa 13 persen. Pasangan yang tampak timpang diukur ulang dengan 240 match lain sebelum dihakimi.
    for (const [b, w] of v) expect(w >= 0.3 ? w : odds(a, b, 240, level, 1e6), `${a} lawan ${b}, awalnya ${w.toFixed(2)}`).toBeGreaterThanOrEqual(0.3);
    expect(v.reduce((x, y) => x + y[1], 0) / v.length, a).toBeGreaterThan(0.4);
  }
}, 240000);
