import { IN } from '@wild-clash/shared';

export const KEYS: Record<string, number> = {
  KeyA: IN.LEFT, KeyD: IN.RIGHT, KeyW: IN.JUMP, KeyS: IN.BLOCK, ArrowLeft: IN.LEFT, ArrowRight: IN.RIGHT, ArrowUp: IN.JUMP, ArrowDown: IN.BLOCK,
  KeyJ: IN.LIGHT, KeyK: IN.HEAVY, KeyL: IN.SPECIAL, KeyU: IN.ULT, KeyI: IN.GRAB,
};
class Input {
  private keys = new Set<string>();
  /** Ketukan lebih pendek dari satu tick tetap terbaca. */
  private latched = 0;
  touch = 0;
  enabled = false;

  constructor() {
    addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in KEYS) || (e.target as HTMLElement).tagName === 'INPUT') return;
      e.preventDefault();
      if (!e.repeat) this.latched |= KEYS[e.code];
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
  }
  clear() { this.keys.clear(); this.touch = 0; this.latched = 0; }
  press(bit: number) { this.touch |= bit; this.latched |= bit; }
  release(bit: number) { this.touch &= ~bit; }
  /** Dipanggil tepat sekali per tick simulasi. */
  sample(): number {
    let bits = this.touch | this.latched;
    this.latched = 0;
    for (const k of this.keys) bits |= KEYS[k];
    if ((bits & (IN.LEFT | IN.RIGHT)) === (IN.LEFT | IN.RIGHT)) bits &= ~(IN.LEFT | IN.RIGHT);
    return this.enabled ? bits : 0;
  }
}
export const input = new Input();
