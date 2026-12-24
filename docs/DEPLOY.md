# Deployment

Belum di-deploy ke mana pun. Panduan ini baru dicoba di komputer lokal.

## Kebutuhan
- Host yang menjalankan satu proses Node terus-menerus dan mendukung WebSocket (VPS, Railway, Render, Fly.io, dan sejenisnya). Hosting serverless seperti Vercel Functions tidak cocok untuk server game ini.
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
| `ALLOWED_ORIGIN` | bila halaman di domain lain | misalnya `https://game.contoh.id` |

## Halaman dan server terpisah
Build dengan `VITE_SERVER_URL=https://server.contoh.id npm run build`, unggah `packages/client/dist` ke hosting statis, lalu isi `ALLOWED_ORIGIN` di server.

Jangan memakai `VITE_E2E=1` untuk build publik. Itu membuka pegangan uji `window.wc`.

## Sesudah menyala
- `GET /health` harus menjawab `{"ok":true}`.
- Restart server menghentikan semua match yang sedang berjalan. Match itu tidak dicatat.
- Tabel dibuat dan diperbarui otomatis saat server menyala.
- Jalankan uji dua jaringan di [PENGUJIAN.md](PENGUJIAN.md) sebelum menyebut M2 selesai.
