# Aset 3D

## Asal dan lisensi
Seluruh model, rig, animasi, dan arena dibuat oleh kode di `tools/`. Tidak ada model, tekstur, atau animasi dari pihak lain. Efek suara dan musik disintesis saat game berjalan (`packages/client/src/game/audio.ts`).

| Komponen luar | Lisensi |
|---|---|
| Babylon.js 9.40 | Apache-2.0 |
| Colyseus 0.18, React 19, Express 5, node-postgres 8 | MIT |
| PGlite 0.6 | Apache-2.0 |
| Font Barlow Condensed dan Bowlby One | OFL-1.1 |

Font ikut dibundel. Saat dimainkan, game tidak memanggil CDN atau layanan pihak ketiga.

## Membuat ulang
```
npm run assets                                   # semua, sekitar satu menit
npx tsx tools/build-assets.ts jungle-temple      # satu aset
```
| Berkas | Isi |
|---|---|
| `tools/sculpt.ts` | bentuk SDF → mesh, bobot tulang, warna, bayangan sudut |
| `tools/fighters.ts` | anatomi, bulu, dan pakaian tiap petarung, serta proporsi rangkanya (`RESTS`) |
| `tools/poses.ts` | pose, IK dua tulang, dan pembuatan klip |
| `tools/arena-kit.ts` | perkakas arena bersama: muka datar, balok, batas gameplay |
| `tools/arena.ts` | Jungle Temple |
| `tools/lava.ts` | Lava Kingdom |
| `tools/sheet.ts` | lembar gambar semua klip satu petarung, untuk memeriksa pose |

## Ukuran saat ini
| Berkas | Ukuran | Segitiga |
|---|---|---|
| `ragnar.glb` | 3,75 MB | 143.820 |
| `ragnar.low.glb` | 1,67 MB | 53.192 |
| `fenrir.glb` | 3,57 MB | 135.324 |
| `fenrir.low.glb` | 1,62 MB | 49.968 |
| `brutus.glb` | 3,45 MB | 131.480 |
| `brutus.low.glb` | 1,55 MB | 48.460 |
| `kitsune.glb` | 3,90 MB | 148.756 |
| `kitsune.low.glb` | 1,74 MB | 54.536 |
| `jungle-temple.glb` | 4,85 MB | 163.248 |
| `lava-kingdom.glb` | 2,17 MB | 63.678 |

Hanya petarung dan arena yang dipilih yang dimuat.

Kualitas tinggi memakai model penuh. Kualitas sedang dan rendah memakai versi `.low`. Kualitas turun otomatis bila FPS di bawah 45.

## Spesifikasi petarung
Model buatan artis (misalnya dari Blender) dapat menggantikan model ini selama memenuhi syarat berikut.

| Bagian | Syarat |
|---|---|
| Format | `.glb` (glTF 2.0), satu berkas lengkap dan satu versi `.low` |
| Skala | 1 satuan = 1 meter, tinggi sekitar 1,8 m, titik nol di antara kedua kaki |
| Arah | menghadap +Z, Y ke atas |
| Mesh | target ≤150.000 segitiga penuh, ≤55.000 untuk `.low` |
| Rig | 22 tulang dengan nama yang sama seperti `BONES` di `tools/fighters.ts`, termasuk rahang dan ekor |
| Material | `fur`, `cloth`, `claw`, `eye`, dan `leather` bila perlu |
| Tekstur | model sekarang memakai warna verteks. Tekstur PBR boleh dipakai |

Klip wajib (22): `idle`, `walk`, `run`, `backdash`, `jump`, `block`, `blockhit`, `hit`, `hitHeavy`, `launched`, `knockdown`, `getup`, `grabbed`, `defeat`, `victory`, `light`, `light2`, `heavy`, `air`, `special`, `ultimate`, `grab`.

Klip serangan memakai **waktu penanda**, bukan detik: 0 = mulai, 1 = hit pertama aktif, 2 = hit pertama selesai, dan seterusnya sampai pemulihan. Game mencocokkannya dengan frame data, sehingga pukulan selalu mengenai pada gambar yang tepat walaupun angka combat diubah.

## Menambah petarung
1. Tambah data di `packages/shared/src/characters.ts`, **di urutan paling akhir** karena urutannya dipakai di jaringan.
2. Tambah bentuk di `tools/fighters.ts` dan gerakan di `tools/poses.ts`, atau taruh GLB jadi di `packages/client/public/assets/`.
3. Tambah warna efek, nada suara, dan sendi pemukul di `packages/client/src/game/looks.ts`, serta warna `--c` di `styles.css`.
4. Setel angka dengan `npx tsx tools/balance.ts 200 normal` dan `hard`.
5. Jalankan `npm test`. Frame data, keseimbangan AI, rangka, klip, dan jumlah segitiga diperiksa otomatis.

## Menambah arena
1. Tambah ID dan nama di `packages/shared/src/arenas.ts`.
2. Buat bentuknya di `tools/` lalu daftarkan di `tools/build-assets.ts`. Batas gameplay (`markers()`) sama di semua arena.
3. Tambah cahaya, kabut, dan partikel di `packages/client/src/game/arenaMoods.ts`, serta tema musik di `audio.ts`.
