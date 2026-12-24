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
- Arah mengubah serangan. Bawah + Light: pukulan bawah. Bawah + Heavy: sapuan yang menjatuhkan. Atas + Light: pukulan naik yang melontarkan lawan, lalu bisa disambung di udara. Atas + Heavy: tendangan udara.
- Jongkok menghindari serangan setinggi kepala. Menangkis bisa sambil berdiri atau jongkok.
- Tekanan tombol diingat 9 tick (0,15 detik), juga selama jeda pukulan.
- Damage menyusut selama combo. Combo berhenti di 9 hit, lalu lawan terlempar.
- Special memakai 25 meter, Ultimate 100. Tanpa meter, tombolnya tidak melakukan apa-apa.
- Blok menahan serangan biasa. Special dan Ultimate tetap memberi sedikit chip damage, tetapi chip tidak bisa meng-KO.
- Grab menembus blok. Dua grab bersamaan saling melepas.

### Bantingan
Grab yang mengenai membuka bantingan khas petarungnya. Datanya ada di `throw` tiap petarung di `packages/shared/src/characters.ts`.

| Petarung | Bantingan | Yang terjadi | Damage | Lawan jatuh |
|---|---|---|---|---|
| Ragnar | Clinch dua lutut | leher ditarik, dua lutut ke perut, lalu dipuntir jatuh | 36 + 36 + 48 | tepat di depan |
| Fenrir | Sapu tendang bulan | kaki disapu, lalu ditendang selagi melayang. Paling cepat | 40 + 74 | jauh di depan |
| Brutus | Angkat hantam | diangkat ke atas kepala, ditahan, lalu dihantamkan | 145 | di depan |
| Kitsune | Roda rubah | menjatuhkan diri dan menendang lawan melewati kepala | 42 + 60 | di belakang, posisi bertukar |
| Nox | Jerat bayangan | menghilang, muncul di belakang, mengunci leher, lalu menyeret jatuh | 40 + 76 | di depan Nox yang sudah pindah sisi |
| Aeris | Terkam langit | dibawa terbang 2,5 m, lalu dihunjamkan | 108 | di depan |
| Krok | Kincir rawa | kedua kaki ditangkap, diputar dua kali, lalu dilempar | 34 + 130 | paling jauh |
| Pandu | Puntir tapak naga | pergelangan dipuntir sampai bersalto, lalu dihantam tapak | 44 + 66 | di depan |

- Bantingan yang sudah dimulai tidak bisa dilepas atau diganggu, dan hanya pukulan terakhirnya yang bisa meng-KO.
- Lawan yang jatuh kebal sampai berdiri, jadi tidak ada pukulan gratis sesudahnya.
- Di dekat batas arena, pelemparnya yang mundur. Lawan tidak pernah keluar arena.
- Kalau waktu habis di tengah bantingan, damage berhenti, tetapi gerakannya diselesaikan sampai lawan mendarat.

## Petualangan
### Menjelajah
Angkanya ada di `packages/client/src/world/sim.ts`, petanya di `maps.ts`, dan tujuannya di `quest.ts`.

- Jurus, damage, dan meter sama dengan duel. Serangan berbelok sendiri ke lawan terdekat.
- Satu bayangan yang melihatmu membangunkan seluruh kelompoknya, tetapi hanya satu yang menyerang pada satu waktu. Tiap serangan didahului aba-aba.
- Pecahan lonceng baru bisa diambil sesudah semua penjaganya kalah. Mengambilnya menambah 200 HP, dan buah menambah 300 HP.
- Lava membakar 12 HP tiap 0,2 detik. Air memperlambat langkah.
- Tumbang: kembali ke api unggun dengan HP penuh. Pecahan dan duel yang sudah selesai tetap tersimpan.
- Gerbang bos terbuka sesudah tiga pecahan dan semua petarung setempat kalah.
- Wilayah berikutnya terbuka sesudah bosnya kalah. Wilayah lama boleh dijelajahi lagi.

### Duel
Memakai aturan ronde dan serangan yang sama, ditambah aturan arena di bawah ini. Aturan arena hanya ada di Petualangan; match online dan Training tidak mengenalnya. Kodenya di `packages/client/src/story/story.ts`.

| Arena | Aturan |
|---|---|
| Jungle Temple | tidak ada |
| Neon City | Meter kedua petarung terisi sendiri, dari kosong sampai penuh dalam 16 detik |
| Frozen Mountain | Angin mendorong kedua petarung: 4 detik tenang, 2,5 detik berembus, bergantian ke kanan dan ke kiri |
| Lava Kingdom | Berdiri di 1,4 meter terluar arena membakar 15 HP per detik. Lompatan menghindarinya. Api tidak bisa meng-KO dan padam saat sudden death |
| Bos | Aturan Lava Kingdom, dan bayangan memulai tiap ronde dengan meter penuh |

Seri dihitung belum menang: duelnya diulang.

## Terputus dan keluar
| Kejadian | Akibat |
|---|---|
| Koneksi putus atau halaman di-refresh saat match | Match dijeda, ada 20 detik untuk kembali ke match yang sama |
| Tidak kembali dalam 20 detik | Kalah (`disconnect`) |
| Menyerah | Kalah (`surrender`) |
| Putus di lobby atau layar hasil | Tempat ditahan 15 detik |
| Host keluar | Pemain yang tersisa menjadi host |
| Lawan keluar di layar hasil, lalu orang lain bergabung | Host dibawa kembali ke lobby bersama lawan barunya |
| Private Room atau VS Lokal tidak dipakai 10 menit | Room ditutup, kode tidak berlaku lagi |
| Salah satu gagal memuat aset | Match tetap dimulai setelah 25 detik |

## Quick Match
- Hanya memasangkan guest sungguhan. Tidak pernah diganti AI. Bila tidak ada lawan, pencarian terus berjalan sampai dibatalkan.
- Waktu memilih petarung 40 detik. Setelah itu match dimulai dengan pilihan terakhir.
- Rematch hanya terjadi bila kedua pemain setuju, dan selalu memakai ID match baru.
