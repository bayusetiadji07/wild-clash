/** Menjalankan dunia jelajah pada 60 tick per detik dan menghaluskan geraknya untuk layar secepat apa pun. */
import { DT } from '@wild-clash/shared';
import { step, type Body, type World, type WorldEvent, type WorldInput } from './sim.ts';

export interface Pose { x: number; y: number; z: number; yaw: number }
export class WorldSession {
  paused = false;
  private acc = 0;
  private prev = new Map<number, Pose>();
  constructor(readonly world: World, private read: () => WorldInput) {}
  update(dt: number): WorldEvent[] {
    if (this.paused) return [];
    this.acc = Math.min(this.acc + dt, 0.1);
    const out: WorldEvent[] = [];
    while (this.acc >= DT) {
      this.acc -= DT;
      for (const b of [this.world.hero, ...this.world.foes]) this.prev.set(b.id, { x: b.x, y: b.y, z: b.z, yaw: b.yaw });
      out.push(...step(this.world, this.read()));
    }
    return out;
  }
  get alpha() { return this.world.hitstop > 0 ? 1 : this.acc / DT; }
  pose(b: Body): Pose {
    const p = this.prev.get(b.id), k = this.alpha;
    if (!p || Math.hypot(b.x - p.x, b.z - p.z) > 1.2) return { x: b.x, y: b.y, z: b.z, yaw: b.yaw };
    const turn = Math.atan2(Math.sin(b.yaw - p.yaw), Math.cos(b.yaw - p.yaw));
    return { x: p.x + (b.x - p.x) * k, y: p.y + (b.y - p.y) * k, z: p.z + (b.z - p.z) * k, yaw: p.yaw + turn * k };
  }
}
