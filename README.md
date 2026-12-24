# WILD CLASH: Animal Fighting Arena

Game pertarungan 3D di browser untuk dua pemain. Tanpa akun.

## Menjalankan
Butuh Node 22 atau lebih baru.
```
npm install
npm run server     # server game, port 2567
npm run dev        # halaman game, buka http://localhost:5180
```
Jalankan keduanya di terminal terpisah. Untuk mencoba online di satu komputer, buka halaman di dua browser berbeda, atau di satu jendela biasa dan satu jendela penyamaran. Dua tab biasa memakai identitas guest yang sama dan akan ditolak masuk ke room yang sama.

Training tetap bisa dimainkan tanpa server.

Sesudah `npm run build`, game juga bisa dibuka langsung dari server di http://localhost:2567, tanpa `npm run dev`.

**Data pemain** ada di folder `.data`. Menghapusnya menghapus semua statistik dan identitas guest. Untuk cadangan, matikan server lalu salin folder itu.

## Kontrol
| Tombol | Aksi |
|---|---|
| A D | gerak. Ketuk dua kali untuk lari atau mundur cepat |
| W | lompat |
| S | blok |
| J, K | Light, Heavy |
| L | Special (25 meter) |
| U | Ultimate (100 meter) |
| I | Grab |

Di layar sentuh, kontrolnya muncul otomatis.

## Status milestone
| | Status |
|---|---|
| M1 Pertarungan 3D lokal | Selesai: dua petarung, satu arena, AI 4 tingkat |
| M2 Private Room | Kode selesai dan lulus uji dua browser di satu komputer. **Belum diterima**: syaratnya dua perangkat di dua jaringan berbeda |
| M3 Server menentukan hasil | Kode selesai dan lulus uji lokal |
| M4 Quick Match | Kode selesai dan lulus uji lokal, satu proses server |
| M5 Profil, statistik, dan riwayat | Selesai dan lulus uji lokal. Memakai PostgreSQL tertanam; server PostgreSQL terpisah belum dicoba |
| M6 8 petarung, 4 arena | **Sebagian**: 4 petarung (Ragnar, Fenrir, Brutus, Kitsune) dan 2 arena (Jungle Temple, Lava Kingdom). Masih kurang Nox, Aeris, Krok, Pandu, Neon City, dan Frozen Mountain |
| M7 Rilis publik lewat HTTPS | Belum |

## Dokumen
- [Arsitektur dan model data](docs/ARSITEKTUR.md)
- [Aturan match, seri, dan terputus](docs/ATURAN-MATCH.md)
- [Aset 3D dan lisensi](docs/ASET.md)
- [Pengujian](docs/PENGUJIAN.md)
- [Deployment](docs/DEPLOY.md)
