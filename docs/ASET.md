# Aset

## Asal dan lisensi
Seluruh model, rig, animasi, dan arena dibuat oleh kode di `tools/`. Tidak ada model, tekstur, atau animasi dari pihak lain.

**Efek suara** dibuat dengan ElevenLabs Sound Effects v3, lalu dipotong, dicampur, dan diratakan kerasnya oleh `tools/sfx.ts`: serangan, auman tiap petarung, langkah kaki, dan suasana tiap wilayah. Hasilnya 111 berkas, 1,4 MB. Hak pakainya mengikuti paket akun ElevenLabs yang dipakai; periksa sebelum rilis komersial.

**Musik** disintesis saat game berjalan (`packages/client/src/game/audio.ts`).

| Komponen luar | Lisensi |
|---|---|
| Babylon.js 9.40 | Apache-2.0 |
| Colyseus 0.18, React 19, Express 5, node-postgres 8 | MIT |
| PGlite 0.6 | Apache-2.0 |
| Font Barlow Condensed dan Bowlby One | OFL-1.1 |

Font dan suara ikut dibundel. Saat dimainkan, game tidak memanggil CDN atau layanan pihak ketiga.

## Membuat ulang
```
npm run assets                                   # semua, sekitar satu menit
npx tsx tools/build-assets.ts jungle-temple      # satu aset
npx tsx tools/sfx.ts                             # efek suara, butuh ffmpeg
```
| Berkas | Isi |
|---|---|
| `tools/sculpt.ts` | bentuk SDF → mesh, bobot tulang, warna, bayangan sudut |
| `tools/fighters.ts` | anatomi, bulu, dan pakaian tiap petarung, serta proporsi rangkanya (`RESTS`) |
| `tools/poses.ts` | pose, IK dua tulang, dan pembuatan klip |
| `tools/arena-kit.ts` | perkakas arena bersama: muka datar, balok, batas gameplay |
| `tools/arena.ts` | Jungle Temple |
| `tools/lava.ts` | Lava Kingdom |
| `tools/neon.ts` | Neon City. Tulisan dan lambang neon adalah garis buatan sendiri, tanpa font atau logo pihak lain |
| `tools/frost.ts` | Frozen Mountain |
| `tools/world.ts` | empat wilayah jelajah: tanah, jalan, gerbang, dan benda-bendanya. Letaknya dibaca dari `packages/client/src/world/maps.ts` |
| `tools/sfx.ts` | resep tiap efek suara; prompt ElevenLabs-nya di `tools/sfx-prompts.json`. Rekaman mentahnya di `.data/sfx-raw`, yang **tidak ikut ke GitHub**: simpan salinannya bila ingin mengolah ulang |
| `tools/sheet.ts` | lembar gambar semua klip satu petarung, untuk memeriksa pose |
| `tools/throws.ts` | lembar gambar bantingan tiap petarung bersama lawannya, langkah demi langkah |

## Ukuran saat ini
| Berkas | Ukuran | Segitiga |
|---|---|---|
| `ragnar.glb` | 4,16 MB | 143.820 |
| `ragnar.low.glb` | 1,98 MB | 53.192 |
| `fenrir.glb` | 3,96 MB | 135.324 |
| `fenrir.low.glb` | 1,91 MB | 49.968 |
| `brutus.glb` | 3,84 MB | 131.480 |
| `brutus.low.glb` | 1,85 MB | 48.460 |
| `kitsune.glb` | 4,30 MB | 148.756 |
| `kitsune.low.glb` | 2,04 MB | 54.536 |
| `nox.glb` | 4,13 MB | 142.032 |
| `nox.low.glb` | 1,99 MB | 53.016 |
| `aeris.glb` | 4,19 MB | 134.916 |
| `aeris.low.glb` | 2,16 MB | 51.536 |
| `krok.glb` | 4,26 MB | 146.120 |
| `krok.low.glb` | 2,06 MB | 54.564 |
| `pandu.glb` | 4,12 MB | 141.392 |
| `pandu.low.glb` | 2,01 MB | 53.424 |
| `komo.glb` | 4,11 MB | 140.608 |
| `komo.low.glb` | 1,98 MB | 51.852 |
| `badra.glb` | 4,21 MB | 145.728 |
| `badra.low.glb` | 2,02 MB | 54.660 |
| `mao.glb` | 4,26 MB | 147.752 |
| `mao.low.glb` | 2,01 MB | 53.796 |
| `king.glb` | 4,39 MB | 141.914 |
| `king.low.glb` | 2,26 MB | 53.702 |
| `sisik.glb` | 4,44 MB | 147.832 |
| `sisik.low.glb` | 2,15 MB | 53.048 |
| `cili.glb` | 4,31 MB | 148.400 |
| `cili.low.glb` | 1,94 MB | 49.660 |
| `kasu.glb` | 3,54 MB | 111.756 |
| `kasu.low.glb` | 1,86 MB | 42.976 |
| `jungle-temple.glb` | 5,08 MB | 163.248 |
| `lava-kingdom.glb` | 2,27 MB | 63.678 |
| `neon-city.glb` | 1,83 MB | 38.574 |
| `frozen-mountain.glb` | 3,42 MB | 69.164 |
| `world-jungle-temple.glb` | 2,07 MB | 59.208 |
| `world-lava-kingdom.glb` | 2,07 MB | 59.040 |
| `world-neon-city.glb` | 1,74 MB | 49.869 |
| `world-frozen-mountain.glb` | 1,96 MB | 53.425 |

Tiap petarung juga punya `.mini.glb` (1,23–1,60 MB, paling banyak 26.464 segitiga) untuk bayangan di dunia jelajah.

Hanya petarung, arena, dan wilayah yang dipakai yang dimuat.

Kualitas tinggi memakai model penuh. Kualitas sedang dan rendah memakai versi `.low`. Kualitas turun otomatis bila FPS di bawah 45; pada perangkat yang tadinya lancar, baru sesudah 15 detik berturut-turut.

## Spesifikasi petarung
Model buatan artis (misalnya dari Blender) dapat menggantikan model ini selama memenuhi syarat berikut.

| Bagian | Syarat |
|---|---|
| Format | `.glb` (glTF 2.0), satu berkas lengkap, satu versi `.low`, dan satu `.mini` |
| Skala | 1 satuan = 1 meter, tinggi sekitar 1,8 m, titik nol di antara kedua kaki |
| Arah | menghadap +Z, Y ke atas |
| Mesh | target ≤150.000 segitiga penuh, ≤55.000 untuk `.low`, ≤30.000 untuk `.mini` |
| Rig | 22 tulang dengan nama yang sama seperti `BONES` di `tools/fighters.ts`, termasuk rahang dan ekor. Tulang tambahan hanya boleh di belakang daftar itu; Aeris memakai empat untuk sayap (`wingL`, `wingTipL`, `wingR`, `wingTipR`) |
| Material | `fur`, `cloth`, `claw`, `eye`, serta `leather` dan `metal` bila perlu |
| Tekstur | model sekarang memakai warna verteks. Tekstur PBR boleh dipakai |

Klip wajib (30): `idle`, `walk`, `run`, `backdash`, `jump`, `block`, `blockhit`, `hit`, `hitHeavy`, `launched`, `knockdown`, `getup`, `grabbed`, `defeat`, `victory`, `crouch`, `crouchBlock`, `light`, `light2`, `heavy`, `low`, `sweep`, `rise`, `air`, `airKick`, `special`, `ultimate`, `grab`, `throw`, `held`.

Klip serangan memakai **waktu penanda**, bukan detik: 0 = mulai, 1 = hit pertama aktif, 2 = hit pertama selesai, dan seterusnya sampai pemulihan. Game mencocokkannya dengan frame data, sehingga pukulan selalu mengenai pada gambar yang tepat walaupun angka combat diubah.

Bantingan memakai dua klip. `throw` adalah gerakan pelemparnya, dengan penanda dari `hold.marks`. `held` adalah tubuh lawan yang sedang diangkat (awal = terentang, akhir = meringkuk). Letak, rebah, dan putaran tubuh lawan tidak ada di klip, melainkan di `hold.path`, sehingga satu bantingan cocok untuk semua lawan. Klip `grab` hanya berisi menjangkau dan meleset.

## Menambah petarung
1. Tambah data di `packages/shared/src/characters.ts`, **di urutan paling akhir** karena urutannya dipakai di jaringan.
2. Tambah bentuk di `tools/fighters.ts` dan gerakan di `tools/poses.ts`, atau taruh GLB jadi di `packages/client/public/assets/`.
3. Tambah warna efek, nada suara, dan sendi pemukul di `packages/client/src/game/looks.ts`, serta warna `--c` di `styles.css`. Efek khas yang tersedia: hantaman tanah (`quake`), bayangan (`illusion`), menghilang (`vanish`), gelombang angin (`gust`), pusaran (`vortex`), semburan (`spit`), dan roh naga (`dragon`). `slam` memberi bunyi besi pada hantaman tanah. `skull` adalah letak dan jari-jari tengkorak, supaya kepala besar tidak tembus lantai saat terbanting. `cue` menambah suara pada tick tertentu.
   Bantingannya ditulis dengan `hurl(...)`; periksa dengan `npx tsx tools/throws.ts <id>`.
4. Beri tempat di Petualangan: babaknya di `story/story.ts` (termasuk `RAMP` dan perpindahan simpanan lama), naskahnya di `story/script.ts`, dan tempat berdirinya di `world/maps.ts`. Bangun ulang GLB wilayahnya.
5. Setel angka dengan `npx tsx tools/balance.ts 200 normal` dan `hard`.
6. Jalankan `npm test`. Frame data, keseimbangan AI, rangka, klip, dan jumlah segitiga diperiksa otomatis.

## Menambah arena
1. Tambah ID dan nama di `packages/shared/src/arenas.ts`.
2. Buat bentuknya di `tools/` lalu daftarkan di `tools/build-assets.ts`. Batas gameplay (`markers()`) sama di semua arena.
3. Tambah cahaya, kabut, dan partikel di `packages/client/src/game/arenaMoods.ts`, serta tema musik di `audio.ts`. `torch_L` dan `torch_R` menjadi obor berapi, atau lampu tanpa api bila suasananya memakai `lamp`. `snow` menyalakan salju dan angin; simpul yang namanya diawali `sway_` ikut bergoyang.
