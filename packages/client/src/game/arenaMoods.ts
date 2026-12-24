/** Cahaya, kabut, dan partikel tiap arena. */
export interface Atmosphere { count: number; colors: [string, string]; size: [number, number]; life: [number, number]; rise: [number, number]; drift: number; power: [number, number] }
interface Mood {
  clear: string; fog: [string, number, number]; vignette: [number, number, number]; exposure: number;
  hemi: [number, string, string]; key: [number, string]; rim: [number, string]; dust: [string, string];
  /** Warna cahaya lampu panggung, kiri lalu kanan. lamp = lampu neon: cahaya tetap tanpa api. */
  torch: [string, string]; lamp?: boolean; air: Atmosphere; shafts?: boolean; haze?: boolean; rain?: boolean;
  /** Salju tertiup angin: serpihan jatuh miring, kain berkibar lebih kencang. */
  snow?: boolean;
}
const MOODS: Record<string, Mood> = {
  'jungle-temple': {
    clear: '#bfd1b3', fog: ['#b8cc8f', 12, 58], vignette: [0.02, 0.05, 0.03], exposure: 1.05,
    hemi: [0.8, '#cfe4e0', '#5c5a44'], key: [4.3, '#ffe2b0'], rim: [3, '#ffb566'], dust: ['#cbb994', '#a89a78'], torch: ['#ff8a3a', '#ff8a3a'], shafts: true,
    air: { count: 70, colors: ['#ffe7a0', '#d8ff9a'], size: [0.018, 0.05], life: [4, 8], rise: [0.05, 0.2], drift: 0.25, power: [0.3, 1] },
  },
  'lava-kingdom': {
    clear: '#5a2230', fog: ['#7a3226', 13, 64], vignette: [0.07, 0.01, 0.01], exposure: 1.08,
    hemi: [0.72, '#d9c3cf', '#b04a20'], key: [3.7, '#ffe0cc'], rim: [4.6, '#ff6a24'], dust: ['#9a8a84', '#5e4c48'], torch: ['#ff6a22', '#ff6a22'], haze: true,
    air: { count: 130, colors: ['#ffb04a', '#ff4a12'], size: [0.016, 0.045], life: [2.5, 5.5], rise: [0.5, 1.3], drift: 0.45, power: [0.5, 1.2] },
  },
  'neon-city': {
    clear: '#4a2a72', fog: ['#6a3f8e', 14, 66], vignette: [0.02, 0.01, 0.07], exposure: 1.08,
    hemi: [0.85, '#c3cfff', '#8a4a9c'], key: [3.7, '#e6eaff'], rim: [5, '#ff7ac8'], dust: ['#9aa2c0', '#666c90'], torch: ['#2fe4ff', '#ff3fa8'], lamp: true, rain: true,
    air: { count: 50, colors: ['#8fe9ff', '#ff9fd4'], size: [0.014, 0.034], life: [4, 8], rise: [0.03, 0.16], drift: 0.3, power: [0.3, 0.9] },
  },
  'frozen-mountain': {
    clear: '#a9c1dc', fog: ['#a9c1dc', 13, 74], vignette: [0.01, 0.03, 0.09], exposure: 0.98,
    hemi: [0.78, '#c4dcff', '#5f7396'], key: [3.5, '#e8f1ff'], rim: [4.4, '#a8d4ff'], dust: ['#eef5ff', '#b9cdea'], torch: ['#6fcaff', '#6fcaff'], lamp: true, snow: true,
    air: { count: 40, colors: ['#ffffff', '#bfe4ff'], size: [0.012, 0.028], life: [3, 6], rise: [0.02, 0.14], drift: 0.6, power: [0.4, 1.1] },
  },
};
export const arenaMood = (id: string) => MOODS[id];
