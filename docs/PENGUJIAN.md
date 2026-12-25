# Pengujian

## Otomatis
| Perintah | Yang diuji |
|---|---|
| `npm run typecheck` | tipe di semua paket |
| `npm test` | 657 tes: aturan pertarungan, serangan arah, bantingan khas tiap petarung, racun, tahan pukulan, tangkisan, gada, balasan dari blok, titik temu HP vs HP, frame data, tanpa infinite combo, determinisme, AI, keseimbangan antarpetarung, isi berkas GLB, kualitas otomatis, naskah dan aturan Petualangan, dunia jelajah (peta bisa dilalui, aturan bertarung, tujuan, gerbang bos), kemajuan tersimpan, masukan keyboard dan sentuh pada FPS rendah, pilihan arena, token guest, input palsu, siklus room, daftar VS Lokal, tautan dan QR undangan, izin situs lain, reconnect, rematch, quick match, statistik, riwayat, hasil ganda, database gagal, server dimatikan paksa |
| `npx tsx tools/e2e.ts match 80` | dua Chrome terpisah bermain Krok lawan Pandu di Frozen Mountain sampai KO, satu di antaranya lewat jeda 80 ms tiap arah |
| `npx tsx tools/e2e.ts flow 80` | rematch, refresh di tengah match, menyerah, profil dan riwayat, sesi browser baru, batal mencari, Quick Match |
| `npx tsx tools/vs.ts` | VS Lokal lewat alamat Wi-Fi komputer ini: komputer lawan HP, lalu HP lawan HP. QR, daftar room, tautan undangan, stik dan tombol, hasil, orang ketiga ditolak, host pindah, muat ulang di tengah match, dan muat tidaknya layar di tiga ukuran HP |
| `npx tsx tools/phone.ts match` | HP lawan HP tanpa server game: kode, sambungan langsung, KO, tanding ulang, muat ulang di tengah match, dan Wi-Fi buruk |
| `npx tsx tools/phone.ts room` | HP lawan HP: scan QR, pindah aplikasi, orang ketiga ditolak, keluar, dan masuk lagi |
| `npx tsx tools/roster.ts` | lima belas petarung dan empat arena dipilih lewat menu Training, lalu semua jurus tiap petarung dikeluarkan dengan keyboard |
| `npx tsx tools/story.ts pandu 1280 730` | satu Petualangan utuh lewat layar dengan server diputus: pembuka, menjelajah, tumbang dan bangkit, tiga pecahan, duel, gerbang bos, muat ulang di tengah cerita, penutup, jelajah ulang, hapus kemajuan. Penjelajahan dan duelnya dimainkan robot dan dipercepat. Tambahkan `0-0` sampai `3-3` untuk satu wilayah saja |
| `npx tsx tools/roam.ts` | kontrol sentuh di dunia jelajah pada HP mendatar, tegak, dan kecil: arah, kamera, lompat, kombo, letak tombol |
| `npx tsx tools/sound.ts` | semua berkas suara termuat, dan tiap serangan serta kejadian di keempat wilayah memanggil suaranya, termasuk racun, tahan pukulan, tangkisan, gada, dan gulungan Sisik |
| `npx tsx tools/worldBalance.ts biasa` | waktu, sisa HP, dan banyaknya tumbang robot sampai ketiga pecahan terkumpul, di tiap wilayah |
| `npx tsx tools/storyBalance.ts 1 biasa` | persentase menang bot di tiap duel. Angka pertama kekuatan bot (0–2) |
| `npx tsx tools/throws.ts` | gambar bantingan tiap petarung langkah demi langkah, lewat simulasi dan mesin gambar game, ditulis ke `.data/throws` |
| `npx tsx tools/balance.ts 200 hard` | persentase menang AI lawan AI untuk setiap pasangan petarung |
| `npx tsx tools/fps.ts high` | FPS semua arena pada satu kualitas (`high`, `medium`, `low`), termasuk detik terburuk. Pasangan petarung diatur lewat variabel `PAIR`, misalnya `krok,pandu`. Tambahkan `dunia` untuk mengukur keempat wilayah jelajah. Jalankan satu per satu dan tutup aplikasi lain yang memakai GPU |
| `npx tsx tools/touch.ts` | kontrol sentuh, dua jari sekaligus, tombol huruf, permintaan layar penuh, dan HP tegak yang tampilannya diputar: stik, penggeser volume, gulir daftar |
| `npx tsx tools/training.ts [alamat]` | versi tanpa server di HP yang dipegang tegak (emulasi): menu, tombol nonaktif, Petualangan sampai menjelajah, stik dan serangan, lalu HP vs HP dengan dua pemain. Tanpa alamat, build lokal dari `npm run build:training` yang diuji |

`phone.ts` membutuhkan `npm run build:phone`. `e2e.ts` dan `vs.ts` membutuhkan build khusus: `npm run build:e2e`. Hasilnya ditulis ke `.data/e2e-dist`, jadi build yang sedang dimainkan tidak tersentuh.

`story.ts`, `roam.ts`, `sound.ts`, `touch.ts`, `roster.ts`, `throws.ts`, dan `fps.ts` membutuhkan `npm run dev` yang sedang menyala. Tes browser memakai Google Chrome yang terpasang.

## Hasil terakhir (25 Desember 2026, satu komputer)
- Typecheck bersih, 657 dari 657 tes lulus.
- Bantingan khas: tiap petarung dicoba lewat simulasi ke semua lawan (termasuk dirinya sendiri), di tengah dan di kedua sudut arena, saat KO, dan saat waktu habis. Gerakan Mao, King, Sisik, Cili, dan Kasu diperiksa dari gambar, masing-masing dengan satu lawan.
- Petualangan: Sisik ditamatkan dari pembuka sampai penutup di 844×390 dalam dua bagian, dan Kasu memainkan wilayah pertama di 1280×730. Semua cek lulus tanpa error. Petarung lain diuji lewat tes dan simulasi; Mao dan King pernah ditamatkan pada versi tiga belas babak.
- Kemajuan Petualangan dari versi delapan dan dua belas petarung pindah tanpa kehilangan kemenangan. Lawan baru di bab yang sedang berjalan tetap ditemui.
- Penjelajahan dengan robot: kelima belas petarung menyelesaikan keempat wilayah di ketiga tingkat. Di tingkat Santai dan Biasa tidak ada yang tumbang; di Berat, robot yang meniru pemula tumbang 13 kali dalam 60 perjalanan.
- HP vs HP: semua cek `phone.ts` lulus, termasuk Wi-Fi buruk (jeda terlama 100 ms). Kedua HP-nya browser di komputer yang sama.
- Titik temu di situs publik: kode ditemukan 219 dari 219 kali, termasuk 25 permintaan serentak.
- Suara: 111 dari 111 berkas termuat, dan semua kejadian memanggil suaranya.
- FPS dunia jelajah selagi bertarung, 1280×730, Kitsune. Diukur 24 Desember, sebelum tujuh petarung tambahan dibuat. Kecepatan prosesor saat itu normal:

| Wilayah | Tinggi | Sedang | Rendah |
|---|---|---|---|
| Jungle Temple | 60 | 59 | 60 |
| Neon City | 56 | 60 | 60 |
| Frozen Mountain | 58 | 60 | 60 |
| Lava Kingdom | 49 | 52 | 60 |

- Kelima belas petarung bisa dipilih, dan kedua belas jurusnya (termasuk bantingan) keluar tanpa error. Tiap petarung dicoba di satu arena, bukan di semua kombinasi.
- Match online sampai KO: hasil saling melengkapi, tabel hasil identik, 1.826 snapshot server identik di kedua browser, dan riwayat di profil sama dengan tabel hasil.
- VS Lokal lewat alamat Wi-Fi: semua cek lulus, HP pemain sama di kedua layar, ping 1–4 ms. Kedua perangkatnya browser di komputer yang sama, jadi sinyal Wi-Fi dan firewall belum ikut teruji. QR di layar terbaca oleh pembaca QR OpenCV. `MAIN-LOKAL.cmd` dijalankan sungguhan: siap dalam 8 detik dari keadaan belum dibangun.
- Alur online dan kontrol sentuh: semua cek lulus, tanpa error console.
- Ping terukur sekitar 193 ms, 60 FPS dengan dua browser berjalan bersamaan.
- Versi HP dipegang tegak (emulasi): semua cek lulus pada build lokal dan pada situs publiknya, sesudah dipasang 25 Desember 2026. Di situs publik, sampai ke menu butuh 8–10 detik dan 5,6 MB. Di 844×390 dan 667×375 kelima belas petarung terlihat sekaligus tanpa menggulir, dan tidak ada teks terpotong.
- FPS duel, satu browser di GPU AMD terintegrasi, 1280×730, diukur 25 Desember dengan Sisik (lawannya Cili di kualitas tinggi, Kasu di rendah). Kolom sedang masih dari pengukuran lama dengan Krok dan Pandu:

| Arena | Tinggi | Sedang | Rendah |
|---|---|---|---|
| Jungle Temple | 60 | 60 | 60 |
| Lava Kingdom | 54 | 60 | 60 |
| Neon City | 60 | 60 | 60 |
| Frozen Mountain | 59 | 60 | 60 |

Target 60 FPS **belum tercapai** di Lava Kingdom, pada kualitas tinggi untuk duel serta kualitas tinggi dan sedang untuk dunia jelajah.

**FPS yang kadang jatuh ke 6–17 selama sekitar 10 detik berasal dari laptop uji, bukan dari game.** Laptopnya HP 14-em0xxx (Ryzen 3 7320U), charger terpasang, dan baterai sedang diisi. Setiap kali FPS jatuh, kecepatan prosesor turun menjadi 17% (sekitar 400 MHz) dan daya chip dari sekitar 12 W menjadi 2 W, lalu pulih serentak.

Game dan halaman WebGL polos tanpa kode game dijalankan bergantian, masing-masing lima kali. Penurunan terjadi dua kali saat game berjalan, dua kali saat halaman polos berjalan, dan sekali saat browser baru dibuka. Suhu prosesor saat itu 69–73 °C, sedangkan 77 °C pernah tercapai tanpa penurunan. Pemicu di dalam laptop belum diketahui; uji dengan baterai saja dan dengan charger lain belum dilakukan.

Karena itu, setiap mengukur FPS, catat juga kecepatan prosesor. Pengukuran saat angkanya jauh di bawah 100 tidak berlaku:
```
typeperf "\Processor Information(_Total)\% Processor Performance"
```
Kualitas otomatis sekarang mengabaikan jeda sependek ini. Sebelumnya satu jeda menurunkan kualitas sampai game dimuat ulang.

Angka Neon City sedang di tabel adalah hasil tiga pengukuran ulang; pengukuran pertamanya 13.

- Keseimbangan, AI lawan AI: 150 match per pasangan di tingkat sulit dan sedang, 60 di tingkat mudah. Rata-rata menang:

| Tingkat AI | Ragnar | Fenrir | Brutus | Kitsune | Nox | Aeris | Krok | Pandu | Komo | Badra | Mao | King | Sisik | Cili | Kasu |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Sulit | 50% | 56% | 49% | 44% | 54% | 50% | 48% | 51% | 50% | 50% | 51% | 52% | 52% | 47% | 46% |
| Sedang | 49% | 43% | 54% | 51% | 51% | 46% | 52% | 46% | 46% | 50% | 52% | 50% | 54% | 49% | 57% |
| Mudah | 57% | 43% | 68% | 44% | 38% | 43% | 60% | 39% | 52% | 56% | 58% | 53% | 46% | 39% | 55% |

Pada tingkat sulit dan sedang, setiap pasangan berada di antara 31% dan 69%. Yang paling timpang adalah Sisik lawan Kasu dan Krok lawan Badra di tingkat sulit. Angka Fenrir, Brutus, Aeris, dan Komo ikut disetel ulang.

Saat menyetel, ditemukan celah lama di aturan blok: pukulan yang mengenai tepat ketika tahanan pukulan sebelumnya habis tembus walaupun blok masih ditahan. Sudah diperbaiki, dan ada tesnya.

Pada tingkat mudah AI jarang memblok dan jarang merangkai serangan, sehingga petarung berdamage besar unggul. Angka ini belum menggambarkan manusia lawan manusia.

- Tanjakan duel Petualangan, 105–120 match bot per duel. Persentase menang bot dari duel 1 sampai bos terakhir:

| Tingkat | Bot | 1–8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | Bos |
|---|---|---|---|---|---|---|---|---|---|---|
| Santai | Mudah | 100% | 100% | 100% | 100% | 99% | 97% | 93% | 70% | 57% |
| Biasa | Sedang | 100% | 99% | 96% | 95% | 93% | 91% | 84% | 72% | 39% |
| Berat | Sulit | 99–100% | 98% | 99% | 93% | 96% | 89% | 88% | 75% | 62% |

## Belum diuji
- Tingkat kesulitan Petualangan dengan pemain sungguhan, termasuk apakah dunia jelajahnya mudah dipahami. Tanjakannya baru disetel dengan bot.
- Keseimbangan dengan pemain sungguhan.
- Dua perangkat di dua jaringan berbeda. **Ini syarat kelulusan M2.**
- Server PostgreSQL sungguhan. SQL dan driver `pg` sudah diuji lewat jaringan, tetapi ke PGlite.
- VS Lokal antara dua HP sungguhan sampai match selesai. Pengguna sudah membuka VS Lokal di HP dan satu match berjalan sekitar 45 detik, lalu kedua pemain terputus sebelum selesai; sebabnya belum diketahui.
- HP vs HP dengan dua HP sungguhan, dan lewat dua jaringan berbeda.
- FPS dengan petarung tambahan di HP sungguhan.
- Bantingan khas dengan pemain sungguhan, dan suaranya didengar dengan telinga.
- Ponsel sungguhan, Safari, dan Firefox. Uji sentuh memakai emulasi Chrome.
- Layar penuh dan penguncian arah di HP sungguhan. Emulasi hanya membuktikan bahwa permintaannya dikirim.
- Kehilangan paket dan pindah jaringan (Wi-Fi ke seluler) saat bermain.
- Banyak room sekaligus di server sungguhan.
- Kualitas suara. Yang diperiksa keras, panjang, dan pemanggilannya; enak tidaknya belum didengarkan manusia.

## Uji manual VS Lokal
1. Klik dua kali `MAIN-LOKAL.cmd` di komputer.
2. Scan QR-nya dengan HP di Wi-Fi yang sama. Layar VS Lokal harus muncul mendatar.
3. Buat room di komputer, pilih room itu di HP, lalu main sampai selesai. Pemenangnya harus sama di keduanya.
4. Ulangi dengan dua HP.

## Uji manual HP vs HP
1. Sambungkan dua HP ke Wi-Fi yang sama, lalu buka https://wild-clash-beta.vercel.app di keduanya.
2. HP pertama: HP vs HP, Buat room. HP kedua: scan QR-nya.
3. Main sampai selesai. Pemenangnya harus sama di keduanya.
4. Ulangi dengan satu HP memakai hotspot HP lainnya.

## Uji manual dua jaringan
1. Deploy sesuai [DEPLOY.md](DEPLOY.md) lewat HTTPS.
2. Laptop memakai Wi-Fi, ponsel memakai data seluler.
3. Laptop membuat Private Room, ponsel masuk dengan kodenya.
4. Main sampai selesai. Pemenang dan tabel hasil harus sama di keduanya.
5. Tekan Rematch di keduanya.
6. Matikan data seluler 10 detik saat match, lalu nyalakan. Match harus berlanjut.
7. Ulangi dan biarkan mati lebih dari 20 detik. Laptop harus menang.
8. Keduanya menekan Quick Match dan harus saling bertemu.
