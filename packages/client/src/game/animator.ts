/** Pemutar klip skeletal: waktu klip ditentukan oleh simulasi, transisi memakai blend dari pose terakhir. */
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

interface Track { joint: number; rot: Quaternion[] | null; pos: Vector3[] | null }
interface Clip { duration: number; tracks: Track[] }
const q0 = new Quaternion(), v0 = new Vector3();

export class Animator {
  private clips = new Map<string, Clip>();
  private joints: TransformNode[] = [];
  private fromQ: Quaternion[] = [];
  private fromP: Vector3[] = [];
  private blend = 1;
  private blendDur = 0.1;
  current = '';

  constructor(groups: AnimationGroup[]) {
    const index = new Map<TransformNode, number>();
    for (const g of groups) {
      g.stop();
      const tracks: Track[] = [];
      let end = 0;
      for (const { target, animation } of g.targetedAnimations) {
        const node = target as TransformNode;
        if (!index.has(node)) { index.set(node, this.joints.length); this.joints.push(node); }
        const keys = animation.getKeys();
        end = Math.max(end, keys.at(-1)!.frame / animation.framePerSecond);
        const isRot = animation.targetProperty === 'rotationQuaternion';
        tracks.push({ joint: index.get(node)!, rot: isRot ? keys.map((k) => k.value) : null, pos: isRot ? null : keys.map((k) => k.value) });
      }
      this.clips.set(g.name.replace(/^Clone of /, ''), { duration: end, tracks });
    }
    for (const j of this.joints) {
      j.rotationQuaternion ??= Quaternion.Identity();
      this.fromQ.push(j.rotationQuaternion.clone());
      this.fromP.push(j.position.clone());
    }
  }

  has(name: string) { return this.clips.has(name); }
  duration(name: string) { return this.clips.get(name)!.duration; }

  /** @param time detik klip. @param fade lama transisi bila klip berganti. */
  play(name: string, time: number, dt: number, fade = 0.1, restart = false) {
    const clip = this.clips.get(name);
    if (!clip) throw new Error(`Klip ${name} tidak ada`);
    if (name !== this.current || restart) {
      this.joints.forEach((j, i) => { this.fromQ[i].copyFrom(j.rotationQuaternion!); this.fromP[i].copyFrom(j.position); });
      this.blend = this.current ? 0 : 1;
      this.blendDur = fade;
      this.current = name;
    }
    this.blend = Math.min(1, this.blend + dt / Math.max(0.001, this.blendDur));
    const w = this.blend * this.blend * (3 - 2 * this.blend);
    const u = Math.min(1, Math.max(0, time / clip.duration));
    for (const t of clip.tracks) {
      const keys = (t.rot ?? t.pos)!;
      const f = u * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f)), r = f - i;
      const node = this.joints[t.joint];
      if (t.rot) {
        Quaternion.SlerpToRef(t.rot[i], t.rot[i + 1], r, q0);
        if (w < 1) Quaternion.SlerpToRef(this.fromQ[t.joint], q0, w, q0);
        node.rotationQuaternion!.copyFrom(q0);
      } else {
        Vector3.LerpToRef(t.pos![i], t.pos![i + 1], r, v0);
        if (w < 1) Vector3.LerpToRef(this.fromP[t.joint], v0, w, v0);
        node.position.copyFrom(v0);
      }
    }
  }
  joint(name: string) { return this.joints.find((j) => j.name.endsWith(name)); }
}
