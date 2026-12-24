# Aturan match

Semua angka ada di `packages/shared/src/config.ts`, `characters.ts`, dan `TIMES` di `packages/server/src/room.ts`.

## Ronde dan kemenangan
- Best of 3, 99 detik per ronde, 1000 HP.
- Waktu habis: HP lebih tinggi menang.
- Waktu habis dengan HP sama: **sudden death** 15 detik, damage pertama menang.
- Sudden death tanpa damage, atau KO bersamaan: ronde seri dan diulang.
- Setelah 5 ronde tanpa pemenang, match dinyatakan **seri**.

## Serangan
- Light → Light → Heavy → Special/Ultimate dapat disambung bila serangan mengenai atau diblok.
- Damage menyusut selama combo. Combo berhenti di 9 hit, lalu lawan terlempar.
- Special memakai 25 meter, Ultimate 100. Tanpa meter, tombolnya tidak melakukan apa-apa.
- Blok menahan serangan biasa. Special dan Ultimate tetap memberi sedikit chip damage, tetapi chip tidak bisa meng-KO.
- Grab menembus blok. Dua grab bersamaan saling melepas.

## Terputus dan keluar
| Kejadian | Akibat |
|---|---|
| Koneksi putus atau halaman di-refresh saat match | Match dijeda, ada 20 detik untuk kembali ke match yang sama |
| Tidak kembali dalam 20 detik | Kalah (`disconnect`) |
| Menyerah | Kalah (`surrender`) |
| Putus di lobby atau layar hasil | Tempat ditahan 15 detik |
| Host keluar | Pemain yang tersisa menjadi host |
| Private Room tidak dipakai 10 menit | Room ditutup, kode tidak berlaku lagi |
| Salah satu gagal memuat aset | Match tetap dimulai setelah 25 detik |

## Quick Match
- Hanya memasangkan guest sungguhan. Tidak pernah diganti AI. Bila tidak ada lawan, pencarian terus berjalan sampai dibatalkan.
- Waktu memilih petarung 40 detik. Setelah itu match dimulai dengan pilihan terakhir.
- Rematch hanya terjadi bila kedua pemain setuju, dan selalu memakai ID match baru.
