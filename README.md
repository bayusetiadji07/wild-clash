# WILD CLASH: Animal Fighting Arena

Game pertarungan 3D di browser dengan lima belas petarung: melawan teman, atau sendirian lewat Petualangan. Tanpa akun.

**Main di HP:** buka https://wild-clash-beta.vercel.app. Isinya Petualangan, Training, dan HP vs HP.

## Menjalankan
Butuh Node 22 atau lebih baru.
```
npm install
npm run server     # server game, port 2567
npm run dev        # halaman game, buka http://localhost:5180
```
Jalankan keduanya di terminal terpisah. Untuk mencoba online di satu komputer, buka halaman di dua browser berbeda, atau di satu jendela biasa dan satu jendela penyamaran. Dua tab biasa memakai identitas guest yang sama dan akan ditolak masuk ke room yang sama.

Petualangan dan Training tetap bisa dimainkan tanpa server.

Sesudah `npm run build`, game juga bisa dibuka langsung dari server di http://localhost:2567, tanpa `npm run dev`.

## HP vs HP: tanpa komputer
1. Di kedua HP, buka https://wild-clash-beta.vercel.app dan pilih **HP vs HP**.
2. HP pertama menekan **Buat room**. Muncul kode lima huruf dan QR.
3. HP kedua mengetik kodenya, atau scan QR-nya.
4. Pilih petarung, tekan **Siap**, lalu pembuat room memulai.

- Kedua HP sebaiknya di Wi-Fi yang sama, atau yang satu memakai hotspot yang lain. Lewat dua jaringan berbeda bisa berhasil, tetapi sering gagal karena tidak ada server perantara.
- Internet dibutuhkan untuk membuka halaman dan mempertemukan kedua HP. Sesudah itu pertandingannya berjalan langsung dari HP ke HP.
- HP pembuat room menjalankan pertandingannya. Kalau pindah aplikasi, pertandingan menunggu sampai ia kembali.

## VS Lokal: komputer sebagai tuan rumah
Satu komputer menjadi tuan rumah. HP dan komputer lain cukup memakai browser, tanpa memasang apa pun.

1. Di komputer tuan rumah, klik dua kali `MAIN-LOKAL.cmd` (atau `npm run lokal`). Game terbuka di layar VS Lokal.
2. Di HP, scan kode QR di layar itu. Di komputer lain, ketik alamat yang tertulis di bawahnya.
3. Satu orang menekan **Buat room**. Yang lain memilih room itu di layarnya, atau scan QR room-nya.
4. Pilih petarung, tekan **Siap**, lalu host menekan **Mulai match**.

- Lawannya boleh HP dengan HP, HP dengan komputer, atau komputer dengan komputer. Komputer tuan rumah tidak harus ikut bermain, tetapi harus tetap menyala.
- Semua perangkat harus di Wi-Fi atau hotspot yang sama. Internet tidak dibutuhkan selama bermain.
- Kalau Windows bertanya soal firewall, pilih Izinkan. Tanpa itu, perangkat lain tidak bisa masuk.
- Alamat tidak mau terbuka di HP? Beberapa Wi-Fi umum memblokir sambungan antarperangkat. Nyalakan hotspot di HP, lalu sambungkan komputer dan HP lain ke sana.

**Data pemain** ada di folder `.data`. Menghapusnya menghapus semua statistik dan identitas guest. Untuk cadangan, matikan server lalu salin folder itu.

## Petualangan
Mode cerita untuk satu pemain. Empat lonceng purba bungkam, dan bayangan tiap petarung lepas dari pemiliknya. Pilih satu dari lima belas petarung, lalu jelajahi empat wilayah terbuka. Tiap petarung punya pembuka, dialog, dan penutupnya sendiri.

Di tiap wilayah:
1. Berjalan bebas dari api unggun. Panah di atas layar dan peta kecil menunjukkan tujuan terdekat.
2. Kalahkan bayangan penjaga di tiga tempat, lalu ambil pecahan loncengnya.
3. Tantang tiga petarung setempat berduel.
4. Sesudah semuanya selesai, gerbang terbuka dan bosnya menunggu di dalam.

- Tumbang saat menjelajah berarti bangkit di api unggun. Pecahan yang sudah diambil tetap milikmu.
- Duel di tiga wilayah punya [aturan khusus](docs/ATURAN-MATCH.md#petualangan): meter terisi sendiri, angin, dan lantai yang membakar.
- Ada tiga tingkat kesulitan yang bisa diganti kapan saja di peta. Kalah duel tidak mengurangi apa pun.
- Kemajuan disimpan per petarung di browser, bukan di server. Menghapus data browser menghapusnya.

## Kontrol
| Keyboard | HP | Aksi |
|---|---|---|
| A D | stik kiri, kanan | gerak. Dua kali untuk lari atau mundur cepat |
| W | stik atas, atau A | lompat |
| S | stik bawah | jongkok. Di keyboard sekaligus menangkis |
| H | L | tangkis |
| J, K | X, Y | pukulan, tendangan |
| S + J, S + K | bawah + X, bawah + Y | pukulan bawah, sapuan |
| W + J, W + K | atas + X, atas + Y | pukulan naik, tendangan udara |
| L | B | Special (25 meter) |
| U | Z | Ultimate (100 meter) |
| I | R | Grab: menembus block, lalu bantingan khas tiap petarung |

Serangan bisa dirangkai selama mengenai lawan, misalnya J, J, K atau J, J, W + J, lalu J dan K di udara. Daftar lengkapnya ada di menu jeda.

Saat menjelajah, W A S D atau stik berjalan ke segala arah, dan kamera diputar dengan Q dan E, mouse, atau geseran jari. Lompat memakai Spasi atau A. Pukulan bawah dan sapuan memakai H + J dan H + K, atau L + X dan L + Y. F atau tombol di layar untuk menantang petarung dan masuk gerbang.

Di layar sentuh, stik dan tombolnya muncul otomatis. Arti hurufnya ada di menu jeda dan Pengaturan.

Di HP, game selalu mendatar, juga saat HP dipegang tegak. Ketukan pertama meminta layar penuh dan mengunci arah layar. Bila browser menolak, tampilannya diputar oleh game sendiri.

## Status milestone
Petualangan, VS Lokal, HP vs HP, dan tujuh petarung tambahan (Komo, Badra, Mao, King, Sisik, Cili, Kasu) bukan bagian dari milestone PRD. Petualangan ditempatkan PRD sesudah mode online stabil, tetapi pengguna memintanya lebih dulu. VS Lokal lulus uji di satu komputer lewat alamat Wi-Fi-nya. Di HP sungguhan sudah bisa dibuka dan dimainkan, tetapi belum ada match yang sampai selesai. HP vs HP lulus uji dengan dua browser di satu komputer, juga di situs publiknya, tetapi belum dicoba dengan dua HP sungguhan.

| | Status |
|---|---|
| M1 Pertarungan 3D lokal | Selesai: dua petarung, satu arena, AI 4 tingkat |
| M2 Private Room | Kode selesai dan lulus uji dua browser di satu komputer. **Belum diterima**: syaratnya dua perangkat di dua jaringan berbeda |
| M3 Server menentukan hasil | Kode selesai dan lulus uji lokal |
| M4 Quick Match | Kode selesai dan lulus uji lokal, satu proses server |
| M5 Profil, statistik, dan riwayat | Selesai dan lulus uji lokal. Memakai PostgreSQL tertanam; server PostgreSQL terpisah belum dicoba |
| M6 8 petarung, 4 arena | Selesai dan lulus uji lokal: 8 petarung dan 4 arena bisa dipilih, dan semua jurusnya keluar. Keseimbangan baru diuji dengan AI lawan AI, belum dengan pemain sungguhan |
| M7 Rilis publik lewat HTTPS | Belum. Baru [versi tanpa online](https://wild-clash-beta.vercel.app), berisi Petualangan, Training, dan HP vs HP, yang bisa dibuka umum |

## Dokumen
- [Arsitektur dan model data](docs/ARSITEKTUR.md)
- [Aturan match, seri, dan terputus](docs/ATURAN-MATCH.md)
- [Aset 3D dan lisensi](docs/ASET.md)
- [Pengujian](docs/PENGUJIAN.md)
- [Deployment](docs/DEPLOY.md)
