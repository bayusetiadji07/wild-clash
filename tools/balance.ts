/** Turnamen AI lawan AI untuk memeriksa keseimbangan. Pakai: npx tsx tools/balance.ts [match per pasangan] [easy|normal|hard] */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { AiController, CHARACTERS, CHARACTER_IDS, createMatch, step, type Difficulty } from '@wild-clash/shared';

export const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Peluang menang a atas b dalam n match; sisi kiri/kanan bergantian. */
export function odds(a: string, b: string, n: number, level: Difficulty, seed: number) {
  let win = 0;
  for (let k = 0; k < n; k++) {
    const flip = k % 2, s = flip ? createMatch(b, a) : createMatch(a, b);
    const ai = [new AiController(0, level, rng(++seed)), new AiController(1, level, rng(++seed))];
    for (let t = 0; s.phase !== 'matchEnd' && t < 36000; t++) step(s, [ai[0].input(s), ai[1].input(s)]);
    win += s.winner < 0 ? 0.5 : s.winner === flip ? 1 : 0;
  }
  return win / n;
}
const pairs = CHARACTER_IDS.flatMap((a, i) => CHARACTER_IDS.slice(i + 1).map((b): [string, string] => [a, b]));
/** Peluang menang tiap petarung lawan yang lain. Dibagi ke beberapa utas; hasilnya sama berapa pun utasnya, karena tiap pasangan punya deret acak sendiri. */
export async function tournament(n: number, level: Difficulty, threads = 3) {
  const rate: Record<string, Record<string, number>> = Object.fromEntries(CHARACTER_IDS.map((c) => [c, {}]));
  let next = 0;
  await Promise.all(Array.from({ length: threads }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { n, level } });
    const give = () => (next < pairs.length ? w.postMessage(next++) : (w.terminate(), done()));
    w.on('message', ([k, v]: [number, number]) => { const [a, b] = pairs[k]; rate[a][b] = v; rate[b][a] = 1 - v; give(); }).on('error', fail); give();
  })));
  return rate;
}
if (!isMainThread && workerData?.level) parentPort!.on('message', (k: number) => parentPort!.postMessage([k, odds(...pairs[k], workerData.n, workerData.level, 2 * workerData.n * k)]));
else if (process.argv[1]?.endsWith('balance.ts')) {
  const n = Number(process.argv[2] ?? 100);
  for (const level of (process.argv[3] ? [process.argv[3]] : ['normal', 'hard']) as Difficulty[]) {
    const r = await tournament(n, level, 6), pct = (v: number) => `${Math.round(v * 100)}%`.padStart(5);
    console.log(`\n${level}, ${n} match per pasangan\n${''.padEnd(10)}${CHARACTER_IDS.map((c) => c.slice(0, 8).padStart(9)).join('')}    rata-rata`);
    for (const a of CHARACTER_IDS) { const v = Object.values(r[a]); console.log(CHARACTERS[a].name.padEnd(10) + CHARACTER_IDS.map((b) => (a === b ? '-' : pct(r[a][b])).padStart(9)).join('') + `    ${pct(v.reduce((x, y) => x + y, 0) / v.length)}`); }
  }
}
