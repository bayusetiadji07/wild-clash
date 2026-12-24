/** Konstanta simulasi. Satuan: meter, detik untuk kecepatan, tick untuk durasi. */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 2; // server mengirim state tiap 2 tick (30 Hz)

export const MAX_HP = 1000;
export const MAX_METER = 100;
export const ROUND_SECONDS = 99;
export const ROUNDS_TO_WIN = 2;
/** Ronde seri diulang; setelah batas ini match dinyatakan seri. */
export const MAX_ROUNDS = 5;
export const SUDDEN_DEATH_SECONDS = 15;

export const INTRO_TICKS = 130;
export const ROUND_END_TICKS = 190;

export const ARENA_HALF = 6.2; // batas gerak kiri/kanan
export const MAX_SEPARATION = 7; // supaya kedua petarung selalu masuk kamera
export const START_X = 1.7;
export const GRAVITY = 26;
export const PUSH_HALF = 0.36;

export const INPUT_BUFFER = 9;
export const DOUBLE_TAP = 14;

export const IN = {
  LEFT: 1, RIGHT: 2, JUMP: 4, BLOCK: 8,
  LIGHT: 16, HEAVY: 32, SPECIAL: 64, ULT: 128, GRAB: 256,
  /** Arah bawah: jongkok. Bersama Light atau Heavy menjadi serangan bawah. */
  DOWN: 512,
} as const;
export const INPUT_MASK = 1023;
