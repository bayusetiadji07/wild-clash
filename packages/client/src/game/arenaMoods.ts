/** Cahaya, kabut, dan partikel tiap arena. */
export interface Atmosphere { count: number; colors: [string, string]; size: [number, number]; life: [number, number]; rise: [number, number]; drift: number; power: [number, number] }
interface Mood {
  clear: string; fog: [string, number, number]; vignette: [number, number, number]; exposure: number;
  hemi: [number, string, string]; key: [number, string]; rim: [number, string]; dust: [string, string];
  torch: string; air: Atmosphere; shafts?: boolean; haze?: boolean;
}
const MOODS: Record<string, Mood> = {
  'jungle-temple': {
    clear: '#bfd1b3', fog: ['#b8cc8f', 12, 58], vignette: [0.02, 0.05, 0.03], exposure: 1.05,
    hemi: [0.8, '#cfe4e0', '#5c5a44'], key: [4.3, '#ffe2b0'], rim: [3, '#ffb566'], dust: ['#cbb994', '#a89a78'], torch: '#ff8a3a', shafts: true,
    air: { count: 70, colors: ['#ffe7a0', '#d8ff9a'], size: [0.018, 0.05], life: [4, 8], rise: [0.05, 0.2], drift: 0.25, power: [0.3, 1] },
  },
  'lava-kingdom': {
    clear: '#5a2230', fog: ['#7a3226', 13, 64], vignette: [0.07, 0.01, 0.01], exposure: 1.08,
    hemi: [0.72, '#d9c3cf', '#b04a20'], key: [3.7, '#ffe0cc'], rim: [4.6, '#ff6a24'], dust: ['#9a8a84', '#5e4c48'], torch: '#ff6a22', haze: true,
    air: { count: 130, colors: ['#ffb04a', '#ff4a12'], size: [0.016, 0.045], life: [2.5, 5.5], rise: [0.5, 1.3], drift: 0.45, power: [0.5, 1.2] },
  },
};
export const arenaMood = (id: string) => MOODS[id];
