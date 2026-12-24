/**
 * Arah layar di HP. Game selalu mendatar: selama HP dipegang tegak, seluruh tampilan diputar 90° lewat CSS
 * ("HP tegak" di styles.css), sehingga sumbu mendatar game menjadi sumbu tegak layar.
 */
export const turned = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)');
export const coarse = matchMedia('(pointer: coarse)').matches;

/** Posisi jari pada sumbu mendatar game. */
export const along = (e: { clientX: number; clientY: number }) => (turned.matches ? e.clientY : e.clientX);
/** Letak jari dari tengah elemen pada sumbu game: [kanan, atas], 1 = tepi elemen. */
export function toward(e: { clientX: number; clientY: number }, el: Element): [number, number] {
  const r = el.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
  return turned.matches ? [y, x] : [x, -y];
}
/** Pergeseran jari pada sumbu game: [kanan, atas], dalam piksel. */
export const glide = (dx: number, dy: number): [number, number] => (turned.matches ? [dy, dx] : [dx, -dy]);
/** Awal dan panjang elemen pada sumbu yang sama. */
export function span(el: Element): [number, number] {
  const r = el.getBoundingClientRect();
  return turned.matches ? [r.top, r.height] : [r.left, r.width];
}

/** Ketukan pertama meminta layar penuh dan mengunci arah mendatar. Browser yang menolak, seperti di iPhone, tetap memakai putaran CSS. */
export function holdLandscape() {
  if (!coarse || Math.min(screen.width, screen.height) > 600) return;
  addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
    } catch { /* tidak didukung */ }
  }, { once: true });
}
