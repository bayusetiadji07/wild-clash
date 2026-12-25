# Arsitektur

```
packages/
  shared/   simulasi pertarungan 60 Hz, data petarung, AI, kontrak pesan. Tanpa DOM, tanpa Babylon.
  client/   Babylon.js (3D), React (UI), prediksi jaringan, audio, input
  server/   Colyseus: identitas guest, room, matchmaking, simulasi yang menentukan hasil
tools/      pembuat aset GLB dan uji dua browser
docs/
```

UI React, tampilan 3D, dan simulasi dipisah. Tampilan 3D hanya membaca state simulasi dan tidak pernah mengubahnya.

## Petualangan
Berjalan seluruhnya di browser, tanpa server. `packages/client/src/story/script.ts` berisi naskah, `story.ts` berisi urutan duel, aturan arena, tingkat kesulitan, dan kemajuan. Aturan arena diterapkan `LocalSession` tepat sebelum tiap tick, jadi simulasi bersama tidak berubah. Kemajuan ada di `localStorage`, kunci `wc.story`; isinya diperiksa saat dibaca, dan data rusak dianggap awal baru. Simpanan sekarang versi 3 (16 duel). Versi 1 dan 2 dipindahkan otomatis saat dibaca (`FROM_1` dan `FROM_2` di `story.ts`); kalau susunan babak berubah lagi, naikkan versinya dan tambah tabel perpindahannya.

Dunia jelajahnya ada di `packages/client/src/world/`:
| Berkas | Isi |
|---|---|
| `maps.ts` | peta empat wilayah: jalan, bukit, kolam, benda, dan rintangannya. Dibuat dari benih tetap, jadi selalu sama |
| `sim.ts` | aturan bertarung dan menjelajah, 60 tick per detik, tanpa DOM dan tanpa Babylon. Memakai frame data petarung yang sama dengan duel |
| `quest.ts` | tujuan berikutnya, siapa yang bisa ditantang, dan kapan gerbang terbuka |
| `session.ts` | menjalankan `sim.ts` mengikuti waktu layar |
| `regionView.ts`, `roam.ts` | tampilan: wilayah, kamera di belakang pemain, bayangan, efek, dan suara |

`maps.ts` juga dibaca `tools/world.ts` saat membuat GLB, sehingga rintangan yang terlihat dan yang menghalangi selalu sama. Benda digambar per jenis sekaligus (thin instance) dan hanya yang dekat dengan pemain.

Dunia yang ditinggalkan untuk berduel disimpan di memori dan dilanjutkan di tempat yang sama. Yang tersimpan permanen hanya pecahan dan duel yang selesai.

Karena tersimpan di browser, kemajuan bisa diubah pemiliknya. Jangan memakainya untuk hal yang bersaing dengan pemain lain.

## Layar HP
Selama HP dipegang tegak, `#stage` dan `#root` diputar 90° lewat CSS. Karena itu ukuran di `styles.css` memakai `cqw`, `cqh`, dan `@container`, bukan `vw`, `vh`, dan `@media`: yang dihitung adalah ukuran game, bukan ukuran layar. Kode yang membaca posisi jari harus memakai `along` dan `span` dari `game/screen.ts`. Tablet tidak diputar.

## Alur online
1. Client meminta identitas ke `POST /api/guest`. Server membuat ID dan nama, lalu menandatanganinya (HMAC, 30 hari).
2. Token dipakai saat masuk room. Server memeriksa tanda tangannya di `onAuth`.
3. Selama match, client hanya mengirim `[nomor urut, tombol]`. Damage, HP, waktu, dan pemenang dihitung server.
4. Server menjalankan simulasi yang sama pada 60 Hz dan mengirim snapshot 30 kali per detik.
5. Client menjalankan input sendiri lebih dulu supaya terasa langsung. Saat snapshot datang, client kembali ke state server, memutar ulang input yang belum diakui, lalu menghaluskan selisih posisi.

### VS Lokal
Room bernama `lan`, dengan alur yang sama seperti Private Room. Bedanya, room yang masih punya kursi kosong terlihat oleh semua perangkat lewat `GET /api/lan`, yang menjawab `LanInfo`: alamat komputer tuan rumah (`packages/server/src/lan.ts`) dan daftar room. Layar VS Lokal memintanya tiap 2 detik. Tautan undangan dan QR ada di `packages/client/src/invite.ts`: `/?vs` membuka daftar, `/?room=KODE` langsung bergabung.

Halamannya dibuka lewat `http://` biasa, jadi fitur browser yang mensyaratkan HTTPS tidak tersedia. Jangan memakainya tanpa cadangan; contohnya `copyText` di `invite.ts`.

### HP vs HP
Tidak ada server game. HP pembuat room menjalankan `Duel` (`packages/shared/src/duel.ts`), kode yang sama dengan yang dipakai room di server, dan menentukan hasilnya. HP kedua memprediksi seperti pada match online. Keduanya tersambung lewat dua saluran data WebRTC (`packages/client/src/peer.ts`): satu yang urut dan pasti sampai untuk alur lobby, satu yang boleh hilang untuk input dan snapshot.

Kedua HP dipertemukan oleh `POST /api/meet` (`packages/server/src/meet.ts`, di Vercel lewat `meet.vercel.ts`): undangan dan jawabannya dititipkan di sana, lalu tidak dipakai lagi kecuali harus menyambung ulang. Tidak ada server perantara (TURN), jadi dua jaringan yang sama-sama tertutup tidak bisa tersambung.

Karena hasilnya ditentukan salah satu HP, pembuat room bisa berbuat curang. Hasilnya tidak dicatat ke statistik.

### Pesan
| Arah | Nama | Isi |
|---|---|---|
| C→S | `hello` `select` `ready` `start` `loaded` `rematch` `toLobby` `surrender` | alur lobby |
| C→S | `i` | input: `[seq, bits]`, 10 bit |
| dua arah | `p` | pengukuran ping |
| S→C | `lobby` | `{ l: LobbyState, slot }` |
| C→S | `arena` | ID arena. Diterima hanya dari host Private Room atau VS Lokal yang belum siap. Quick Match diundi server |
| S→C | `start` | ID match, arena, slot, petarung, nama |
| S→C | `snap` | `{ a: [ack0, ack1], s: state }` |
| S→C | `result` | `MatchResult` |
| S→C | `bye` | alasan room ditutup |

## Perlindungan server
- Input diperiksa jenis, rentang, dan urutannya. Input ulang atau mundur ditolak, dan membanjiri input tidak mempercepat serangan.
- Pesan maksimum 2 KB, 240 pesan per detik per client.
- Batas laju per IP: 30 identitas, 10 ganti nama, 40 percobaan masuk room, 60 permintaan profil, 90 permintaan daftar VS Lokal per menit.
- Situs lain tidak bisa membaca jawaban server, kecuali yang disebut di `ALLOWED_ORIGIN`. Colyseus mengizinkan semuanya secara bawaan; `limitOrigins` di `app.ts` menutupnya.
- Room yang error hanya menutup dirinya sendiri.
- Log berisi ID room dan ID match, tanpa token dan tanpa nama.

## Model data
SQL-nya PostgreSQL, dengan dua cara menjalankan (`packages/server/src/db.ts`):
- **Di komputer sendiri:** PGlite, yaitu PostgreSQL yang tertanam di proses server. Tidak perlu memasang apa pun. Datanya di `.data/db`.
- **Di server:** PostgreSQL lewat `DATABASE_URL`.

| Tabel | Kolom |
|---|---|
| `guests` | `id uuid pk`, `name`, `created_at`, `last_seen_at` |
| `matches` | `id uuid pk`, `seq` (urutan simpan), `mode`, `arena`, `reason`, `winner_slot` (null = seri), `rounds`, `started_at`, `ended_at` |
| `match_players` | `match_id fk`, `slot`, `guest_id fk`, `name` (nama saat match), `character`, `damage`, `best_combo`; pk (`match_id`, `slot`) |
| `schema_migrations` | versi skema yang sudah dijalankan |

- **Statistik tidak disimpan terpisah.** Total, menang, kalah, seri, dan petarung favorit selalu dihitung dari match yang tercatat, sehingga keduanya tidak bisa berbeda.
- **Hasil ganda dicegah** oleh `matches.id`. Satu match disimpan dalam satu transaksi: semuanya tercatat atau tidak sama sekali.
- **Bila database bermasalah**, permainan tetap jalan. Server mencoba menyimpan hasil 4 kali dalam sekitar 10 detik. Setelah itu hasilnya hilang dan tercatat di log sebagai `match_save_failed`.
- **Match yang dihentikan server** (dimatikan atau room error) tidak dicatat sebagai kekalahan siapa pun.
- **Training dan Petualangan tidak dicatat**, karena berjalan di browser dan hasilnya tidak bisa diverifikasi server.
- Guest yang tidak pernah bertanding dan tidak kembali 40 hari dihapus. Tidak ada email, IP, atau data pribadi yang disimpan.

| API | Isi |
|---|---|
| `POST /api/profile` `{ token }` | statistik dan 10 match terakhir |
| `POST /api/history` `{ token, before }` | 10 match sebelum `seq` tertentu |

Keduanya hanya menjawab untuk pemilik token. ID guest lawan tidak pernah dikirim.

## Batas skala
Room dan matchmaking ada di memori satu proses. Menjalankan lebih dari satu proses membutuhkan Redis (presence dan driver Colyseus), dan itu belum dipasang.
