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

## Alur online
1. Client meminta identitas ke `POST /api/guest`. Server membuat ID dan nama, lalu menandatanganinya (HMAC, 30 hari).
2. Token dipakai saat masuk room. Server memeriksa tanda tangannya di `onAuth`.
3. Selama match, client hanya mengirim `[nomor urut, tombol]`. Damage, HP, waktu, dan pemenang dihitung server.
4. Server menjalankan simulasi yang sama pada 60 Hz dan mengirim snapshot 30 kali per detik.
5. Client menjalankan input sendiri lebih dulu supaya terasa langsung. Saat snapshot datang, client kembali ke state server, memutar ulang input yang belum diakui, lalu menghaluskan selisih posisi.

### Pesan
| Arah | Nama | Isi |
|---|---|---|
| C→S | `hello` `select` `ready` `start` `loaded` `rematch` `toLobby` `surrender` | alur lobby |
| C→S | `i` | input: `[seq, bits]`, 9 bit |
| dua arah | `p` | pengukuran ping |
| S→C | `lobby` | `{ l: LobbyState, slot }` |
| C→S | `arena` | ID arena. Diterima hanya dari host Private Room yang belum siap. Quick Match diundi server |
| S→C | `start` | ID match, arena, slot, petarung, nama |
| S→C | `snap` | `{ a: [ack0, ack1], s: state }` |
| S→C | `result` | `MatchResult` |
| S→C | `bye` | alasan room ditutup |

## Perlindungan server
- Input diperiksa jenis, rentang, dan urutannya. Input ulang atau mundur ditolak, dan membanjiri input tidak mempercepat serangan.
- Pesan maksimum 2 KB, 240 pesan per detik per client.
- Batas laju per IP: 30 identitas, 10 ganti nama, 40 percobaan masuk room, 60 permintaan profil per menit.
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
- **Training tidak dicatat**, karena berjalan di browser dan hasilnya tidak bisa diverifikasi server.
- Guest yang tidak pernah bertanding dan tidak kembali 40 hari dihapus. Tidak ada email, IP, atau data pribadi yang disimpan.

| API | Isi |
|---|---|
| `POST /api/profile` `{ token }` | statistik dan 10 match terakhir |
| `POST /api/history` `{ token, before }` | 10 match sebelum `seq` tertentu |

Keduanya hanya menjawab untuk pemilik token. ID guest lawan tidak pernah dikirim.

## Batas skala
Room dan matchmaking ada di memori satu proses. Menjalankan lebih dari satu proses membutuhkan Redis (presence dan driver Colyseus), dan itu belum dipasang.
