/** Tampilan tiap petarung di luar GLB: warna efek, bulu, mata, suara, dan bagian tubuh yang memukul. */
import type { MoveId } from '@wild-clash/shared';

export interface Look {
  /** [panas, dalam] untuk percikan dan jejak energi. */
  aura: [string, string];
  sheen: string; eye: string;
  /** Pengali nada geraman dan jurus. */
  voice: number;
  /** Paling banyak dua sendi per jurus. */
  striker: Record<MoveId, string[]>;
  /** Jurus yang menghantam tanah: tick hantamannya memunculkan gelombang dan debu. */
  quake?: Partial<Record<MoveId, number>>;
  /** Jurus yang menampilkan bayangan ilusi. */
  illusion?: boolean;
}
export const LOOKS: Record<string, Look> = {
  ragnar: { aura: ['#ffb02e', '#ff3d0a'], sheen: '#ffb067', eye: '#7a4a00', voice: 1, striker: { light: ['handL'], light2: ['lowerArmR'], heavy: ['footR'], air: ['shinR'], special: ['handR'], ultimate: ['handL', 'handR'], grab: [] } },
  fenrir: { aura: ['#a9f1ff', '#2a6bff'], sheen: '#9ed7ff', eye: '#0a6a86', voice: 1.3, striker: { light: ['handL'], light2: ['handR'], heavy: ['footL'], air: ['footL'], special: ['handR'], ultimate: ['handR', 'footR'], grab: [] } },
  brutus: { aura: ['#e4ff8a', '#3f9e2a'], sheen: '#a9b8c9', eye: '#7a3c00', voice: 0.68, quake: { special: 18, ultimate: 62 }, striker: { light: ['handL'], light2: ['handR'], heavy: ['handR'], air: ['handL', 'handR'], special: ['handL', 'handR'], ultimate: ['handR'], grab: [] } },
  kitsune: { aura: ['#ffb3f4', '#8a2bff'], sheen: '#ffd9ec', eye: '#8a5a00', voice: 1.75, illusion: true, striker: { light: ['handL'], light2: ['footR'], heavy: ['tail4', 'tail3'], air: ['footR'], special: ['handR', 'handL'], ultimate: ['handR', 'tail4'], grab: [] } },
};
