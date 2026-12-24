import { expect, it } from 'vitest';
import { PerfWatch } from '../src/game/perfWatch.ts';

/** Jalankan [detik, FPS] berurutan; hasilnya detik ke berapa saja kualitas diminta turun. Lama frame dibatasi 0,1 detik seperti di stage.ts. */
function run(w: PerfWatch, ...parts: [number, number][]) {
  const drops: number[] = []; let at = 0;
  for (const [sec, fps] of parts) for (const end = at + sec; at < end - 1e-6; ) { at += 1 / fps; if (w.frame(Math.min(0.1, 1 / fps))) { drops.push(at); w.reset(); } }
  return drops;
}

it('jeda 10 detik di laptop yang lancar tidak menurunkan kualitas, kapan pun mulainya', () => {
  for (const fps of [6, 10, 17]) for (let start = 5; start < 9; start += 0.25) expect(run(new PerfWatch(), [start, 60], [10, fps], [30, 60], [10, fps], [30, 60])).toEqual([]);
});
it('tanpa masa tunggu, jeda yang sama menurunkan kualitas', () => {
  expect(run(new PerfWatch(0), [5, 60], [10, 6], [30, 60]).length).toBeGreaterThan(0);
});
it('perangkat yang sejak awal lambat diturunkan dalam 10 detik', () => {
  for (const fps of [20, 30, 40]) expect(run(new PerfWatch(), [20, fps])[0]).toBeLessThan(10);
});
it('perangkat yang melambat terus tetap diturunkan', () => {
  const [first] = run(new PerfWatch(), [20, 60], [60, 30]);
  expect(first).toBeGreaterThan(30); expect(first).toBeLessThan(45);
});
