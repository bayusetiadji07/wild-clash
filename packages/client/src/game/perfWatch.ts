/**
 * Menentukan kapan kualitas otomatis perlu turun.
 * Perangkat yang sejak awal lambat diturunkan segera. Perangkat yang tadinya lancar diberi waktu dulu: sebagian laptop
 * mengunci prosesornya sekitar 10 detik lalu pulih sendiri, dan menurunkan kualitas tidak menolong saat itu.
 */
export class PerfWatch {
  static readonly FRAMES = 180;
  static readonly MIN_FPS = 45;
  constructor(private grace = 15) {}
  private n = 0;
  private sum = 0;
  private smooth = false;
  private slowFor = 0;

  reset() { this.n = this.sum = this.slowFor = 0; this.smooth = false; }
  /** Buang frame yang belum dinilai, tetapi ingat bahwa perangkat ini pernah lancar. */
  pause() { this.n = this.sum = 0; }

  /** Dipanggil tiap frame dengan lamanya (detik). `true` berarti kualitas perlu turun satu tingkat. */
  frame(dt: number) {
    this.sum += dt;
    if (++this.n < PerfWatch.FRAMES) return false;
    const fps = this.n / this.sum, took = this.sum;
    this.pause();
    if (fps >= PerfWatch.MIN_FPS) { this.smooth = true; this.slowFor = 0; return false; }
    this.slowFor += took;
    return !this.smooth || this.slowFor >= this.grace;
  }
}
