/** Masukan keyboard dan sentuh: tidak ada tekanan yang hilang, seberapa pun lambat gambarnya. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IN, createMatch, step } from '@wild-clash/shared';

const on: Record<string, ((e: unknown) => void)[]> = {};
let input: import('../src/game/input.ts').Input;
beforeAll(async () => {
  (globalThis as Record<string, unknown>).addEventListener = (t: string, f: (e: unknown) => void) => { (on[t] ??= []).push(f); };
  input = (await import('../src/game/input.ts')).input;
});
beforeEach(() => { input.roaming = false; input.enabled = true; });
const send = (type: string, code: string, repeat = false) => on[type].forEach((f) => f({ code, repeat, target: { tagName: 'BODY' }, preventDefault() {} }));
const down = (c: string) => send('keydown', c), up = (c: string) => send('keyup', c), many = (n: number) => Array.from({ length: n }, () => input.sample());

describe('tekanan tombol', () => {
  it('ketukan yang lebih pendek dari satu sampel tetap terbaca tepat sekali', () => { down('KeyJ'); up('KeyJ'); expect(many(3)).toEqual([IN.LIGHT, 0, 0]); });
  it('dilepas lalu ditekan lagi di antara dua sampel terbaca sebagai dua tekanan', () => {
    down('KeyJ'); expect(many(1)).toEqual([IN.LIGHT]); up('KeyJ'); down('KeyJ'); expect(many(3)).toEqual([0, IN.LIGHT, IN.LIGHT]); up('KeyJ'); expect(many(1)).toEqual([0]);
    input.press(IN.HEAVY); expect(many(1)).toEqual([IN.HEAVY]); input.release(IN.HEAVY); input.press(IN.HEAVY); input.release(IN.HEAVY); expect(many(3)).toEqual([0, IN.HEAVY, 0]);
  });
  it('menahan tombol dan pengulangan otomatis keyboard bukan tekanan baru', () => { down('KeyJ'); many(1); send('keydown', 'KeyJ', true); expect(many(2)).toEqual([IN.LIGHT, IN.LIGHT]); });
  it('jongkok sambil menahan blok tidak melepas bloknya', () => { down('KeyH'); many(1); down('KeyS'); expect(many(1)[0] & IN.BLOCK).toBe(IN.BLOCK); });
  it('stik serong memberi dua arah; naik dan turun bersamaan menjadi turun', () => {
    input.stick(0.7, 0.7); expect(many(1)).toEqual([IN.RIGHT | IN.JUMP]); input.stick(0, 0); many(1);
    down('KeyW'); down('KeyS'); expect(many(1)[0] & (IN.JUMP | IN.DOWN)).toBe(IN.DOWN);
  });
  it('mengetuk Light cepat pada 15 FPS tetap merangkai pukulan', () => {
    const s = createMatch('kitsune', 'brutus'), seen = new Set<string>(); while (s.phase !== 'fight') step(s, [0, 0]); s.f[0].x = -0.6; s.f[1].x = 0.6;
    for (let frame = 0; frame < 12; frame++) { up('KeyJ'); down('KeyJ'); for (let i = 0; i < 4; i++) { step(s, [input.sample(), 0]); if (s.f[0].move) seen.add(s.f[0].move); } }
    expect([...seen]).toEqual(expect.arrayContaining(['light', 'light2']));
  });
});
