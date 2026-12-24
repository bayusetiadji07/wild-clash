import { IN } from '@wild-clash/shared';

/** Arah maju di dunia jelajah; tidak pernah dikirim ke simulasi duel. */
const AHEAD = 1 << 20;
const BUTTONS = { KeyJ: IN.LIGHT, KeyK: IN.HEAVY, KeyL: IN.SPECIAL, KeyU: IN.ULT, KeyI: IN.GRAB, KeyH: IN.BLOCK, Space: IN.JUMP, KeyA: IN.LEFT, KeyD: IN.RIGHT, ArrowLeft: IN.LEFT, ArrowRight: IN.RIGHT };
/** Duel: naik = lompat, turun = jongkok sambil bertahan. */
const DUEL: Record<string, number> = { ...BUTTONS, KeyW: IN.JUMP, ArrowUp: IN.JUMP, KeyS: IN.DOWN | IN.BLOCK, ArrowDown: IN.DOWN | IN.BLOCK };
/** Dunia jelajah: keempat arah untuk berjalan, lompat lewat spasi. */
const ROAM: Record<string, number> = { ...BUTTONS, KeyW: AHEAD, ArrowUp: AHEAD, KeyS: IN.DOWN, ArrowDown: IN.DOWN };
const DIRS = IN.LEFT | IN.RIGHT | IN.JUMP | IN.DOWN;
/** Tombol yang tiap tekanannya berarti satu aksi. */
const ACTS = IN.LIGHT | IN.HEAVY | IN.SPECIAL | IN.ULT | IN.GRAB | IN.JUMP;
export class Input {
  private keymap = DUEL;
  private stickBits = 0;
  private axis: [number, number] = [0, 0];
  private keys = new Set<string>();
  /** Ketukan lebih pendek dari satu tick tetap terbaca. */
  private latched = 0;
  /** Hasil sampel terakhir, dan tombol yang ditekan ulang sebelum pelepasannya sempat terbaca. */
  private sent = 0;
  private again = 0;
  touch = 0;
  enabled = false;

  constructor() {
    addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in this.keymap) || (e.target as HTMLElement).tagName === 'INPUT') return;
      e.preventDefault();
      if (!e.repeat) this.tap(this.keymap[e.code]);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
  }
  /** Pada FPS rendah, lepas lalu tekan lagi bisa terjadi di antara dua sampel. Tanpa jeda satu tick, tekanan kedua tidak terlihat. */
  private tap(bits: number) { this.again |= bits & this.sent & ACTS; this.latched |= bits; }
  clear() { this.keys.clear(); this.touch = 0; this.latched = this.again = this.sent = 0; this.stickBits = 0; this.axis = [0, 0]; }
  /** Dunia jelajah memakai arah bebas; duel memakai delapan arah. */
  set roaming(on: boolean) { this.keymap = on ? ROAM : DUEL; this.clear(); }
  get roaming() { return this.keymap === ROAM; }
  press(bit: number) { this.touch |= bit; this.tap(bit); }
  release(bit: number) { this.touch &= ~bit; }
  /**
   * Stik di layar: x ke kanan, y ke atas, panjang 1 = tepi. Dibagi delapan arah; sektor naik dan turun
   * sedikit lebih sempit daripada kiri dan kanan supaya jari yang berlari tidak melompat sendiri.
   */
  stick(x: number, y: number) {
    const r = Math.hypot(x, y);
    this.axis = r > 1 ? [x / r, y / r] : [x, y];
    let bits = 0;
    if (r > 0.34 && !this.roaming) {
      if (Math.abs(x) > r * 0.4) bits |= x > 0 ? IN.RIGHT : IN.LEFT;
      if (Math.abs(y) > r * 0.5) bits |= y > 0 ? IN.JUMP : IN.DOWN;
    }
    this.latched |= bits & ~this.stickBits;
    this.stickBits = bits;
  }
  /** Arah berjalan di dunia jelajah: [kanan, maju], panjang paling besar 1. */
  walk(): [number, number] {
    if (!this.enabled) return [0, 0];
    if (Math.hypot(...this.axis) > 0.18) return this.axis;
    let bits = 0;
    for (const k of this.keys) bits |= this.keymap[k];
    const x = (bits & IN.RIGHT ? 1 : 0) - (bits & IN.LEFT ? 1 : 0), y = (bits & AHEAD ? 1 : 0) - (bits & IN.DOWN ? 1 : 0), r = Math.hypot(x, y) || 1;
    return [x / r, y / r];
  }
  /** Dipanggil tepat sekali per tick simulasi. */
  sample(): number {
    let bits = this.touch | this.stickBits | this.latched;
    for (const k of this.keys) bits |= this.keymap[k];
    bits &= ~this.again; this.latched = this.again; this.again = 0;
    if (this.roaming) bits &= ~(AHEAD | DIRS & ~IN.JUMP); else if ((bits & (IN.JUMP | IN.DOWN)) === (IN.JUMP | IN.DOWN)) bits &= ~IN.JUMP;
    if ((bits & (IN.LEFT | IN.RIGHT)) === (IN.LEFT | IN.RIGHT)) bits &= ~(IN.LEFT | IN.RIGHT);
    return (this.sent = this.enabled ? bits : 0);
  }
}
export const input = new Input();
