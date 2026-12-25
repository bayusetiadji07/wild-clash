# Deployment

- **Versi HP** (Petualangan, Training, dan HP vs HP) dipasang di Vercel: https://wild-clash-beta.vercel.app. Terakhir dipasang 25 Desember 2026, dengan lima belas petarung. Kodenya sama dengan cabang `main` di GitHub.
- **Server game online** belum di-deploy ke mana pun. Panduannya di bawah baru dicoba di komputer lokal.

## Versi HP di Vercel
Halaman statis, ditambah satu fungsi kecil di `/api/meet`: titik temu untuk HP vs HP. Quick Match, Private Room, dan Profil dinonaktifkan dan diberi keterangan.

Titik temu menyimpan undangan di Runtime Cache Vercel, paling lama satu jam. Tidak ada data pertandingan yang lewat sana. Runtime Cache sesekali terlambat lalu menjawab seolah titipannya tidak ada; pada pemasangan pertama, sekitar 1 dari 10 pencarian kode gagal karena ini. `steady` di `packages/server/src/meet.ts` mengatasinya dengan mencari ulang dan memeriksa bahwa tiap titipan benar-benar tersimpan.
```
npm run build:training
npx tsx tools/training.ts
cd .data/training
vercel deploy --prebuilt --prod
```
Sesudah memasang, uji situsnya: `npx tsx tools/training.ts https://wild-clash-beta.vercel.app`. Bagian terakhirnya mempertemukan dua HP lewat titik temu yang asli.

Proyek Vercel-nya bernama `wild-clash`. Folder `.data/training` tidak ikut ke GitHub, jadi di komputer lain jalankan dulu `vercel link --project wild-clash` di folder itu. Proyek ini tidak tersambung ke GitHub: push tidak mengubah situsnya.

# Server game online

## Kebutuhan
- Host yang menjalankan satu proses Node terus-menerus dan mendukung WebSocket (VPS, Railway, Render, Fly.io, dan sejenisnya). Vercel Functions tidak cocok untuk server game ini walau mendukung WebSocket: dua pemain bisa masuk ke instance yang berbeda, dan koneksi diputus saat batas durasi tercapai (300 detik di paket Hobby).
- Node 22 atau lebih baru. Dikembangkan dengan Node 26.
- HTTPS. Tanpa itu, halaman HTTPS tidak bisa membuka koneksi game.
- Lokasi server dekat pemain. Untuk Indonesia, Singapura atau Jakarta.

## Satu server untuk halaman dan game
```
npm ci --include=dev
npm run build
npm run server
```
Bila `packages/client/dist` ada, server juga menyajikan halaman game di alamat yang sama.

| Variabel | Wajib | Isi |
|---|---|---|
| `NODE_ENV` | ya | `production` |
| `GUEST_SECRET` | ya | acak, minimal 32 karakter. Server menolak menyala tanpa ini. Bila diganti, semua guest mendapat identitas baru |
| `DATABASE_URL` | salah satu | alamat PostgreSQL. Bila penyedia mewajibkan TLS, tambahkan `?sslmode=require` |
| `DATA_DIR` | salah satu | folder untuk database tertanam, bila tidak memakai PostgreSQL. Harus folder yang tidak terhapus saat deploy, dan hanya untuk satu proses server |
| `PORT` | tidak | default 2567 |
| `TRUST_PROXY` | bila ada proxy | jumlah proxy di depan server, biasanya `1`. Tanpa ini, semua pemain di balik proxy terhitung satu IP oleh pembatas laju |
| `ALLOWED_ORIGIN` | bila halaman di domain lain | misalnya `https://game.contoh.id`. Situs lain tidak bisa membaca jawaban server |
| `LAN` | tidak | `1` membuka VS Lokal, yang memperlihatkan alamat dalam komputer dan nama host room. Mati secara bawaan bila `NODE_ENV=production` |

## Halaman dan server terpisah
Build dengan `VITE_SERVER_URL=https://server.contoh.id npm run build`, unggah `packages/client/dist` ke hosting statis, lalu isi `ALLOWED_ORIGIN` di server.

Jangan memakai `VITE_E2E=1` untuk build publik. Itu membuka pegangan uji `window.wc`.

## Sesudah menyala
- `GET /health` harus menjawab `{"ok":true}`.
- Restart server menghentikan semua match yang sedang berjalan. Match itu tidak dicatat.
- Tabel dibuat dan diperbarui otomatis saat server menyala.
- Jalankan uji dua jaringan di [PENGUJIAN.md](PENGUJIAN.md) sebelum menyebut M2 selesai.
