# Pengujian

## Otomatis
| Perintah | Yang diuji |
|---|---|
| `npm run typecheck` | tipe di semua paket |
| `npm test` | 90 tes: aturan pertarungan, frame data, tanpa infinite combo, determinisme, AI, keseimbangan antarpetarung, isi berkas GLB, pilihan arena, token guest, input palsu, siklus room, reconnect, rematch, quick match, statistik, riwayat, hasil ganda, database gagal, server dimatikan paksa |
| `npx tsx tools/e2e.ts match 80` | dua Chrome terpisah bermain sampai KO, satu di antaranya lewat jeda 80 ms tiap arah |
| `npx tsx tools/e2e.ts flow 80` | rematch, refresh di tengah match, menyerah, profil dan riwayat, sesi browser baru, batal mencari, Quick Match |
| `npx tsx tools/balance.ts 200 hard` | persentase menang AI lawan AI untuk setiap pasangan petarung |
| `npx tsx tools/fps.ts` | FPS tiap arena dan kualitas |
| `npx tsx tools/touch.ts` | kontrol sentuh, dua jari sekaligus, tata letak ponsel mendatar dan tegak |

`e2e.ts` membutuhkan build khusus: `npm run build:e2e`. Hasilnya ditulis ke `.data/e2e-dist`, jadi build yang sedang dimainkan tidak tersentuh.

`touch.ts` membutuhkan `npm run dev` yang sedang menyala. Tes browser memakai Google Chrome yang terpasang.

## Hasil terakhir (24 Desember 2026, satu komputer)
- Typecheck bersih, 90 dari 90 tes lulus.
- Match online sampai KO: hasil saling melengkapi, tabel hasil identik, 1.164 snapshot server identik di kedua browser, dan riwayat di profil sama dengan tabel hasil.
- Alur online dan kontrol sentuh: semua cek lulus, tanpa error console.
- Ping terukur sekitar 201 ms, 38 FPS dengan dua browser berjalan bersamaan.
- FPS satu browser di GPU AMD terintegrasi, 1280×730, memakai baterai: Jungle Temple tinggi 44, sedang 60, rendah 60; Lava Kingdom tinggi 50, sedang 60, rendah 60. Target 60 FPS **belum tercapai** pada kualitas tinggi di GPU ini.

- Keseimbangan, 200 match AI per pasangan. Rata-rata menang:

| Tingkat AI | Ragnar | Fenrir | Brutus | Kitsune |
|---|---|---|---|---|
| Sulit | 50% | 51% | 49% | 49% |
| Sedang | 52% | 42% | 53% | 53% |
| Mudah | 58% | 36% | 71% | 35% |

Pada tingkat mudah AI jarang memblok dan jarang merangkai serangan, sehingga petarung berdamage besar unggul. Angka ini belum menggambarkan manusia lawan manusia.

## Belum diuji
- Keseimbangan dengan pemain sungguhan.
- Dua perangkat di dua jaringan berbeda. **Ini syarat kelulusan M2.**
- Server PostgreSQL sungguhan. SQL dan driver `pg` sudah diuji lewat jaringan, tetapi ke PGlite.
- Ponsel sungguhan, Safari, dan Firefox. Uji sentuh memakai emulasi Chrome.
- Kehilangan paket dan pindah jaringan (Wi-Fi ke seluler) saat bermain.
- Banyak room sekaligus di server sungguhan.
- Kualitas suara. Kodenya berjalan tanpa error, tetapi belum didengarkan.

## Uji manual dua jaringan
1. Deploy sesuai [DEPLOY.md](DEPLOY.md) lewat HTTPS.
2. Laptop memakai Wi-Fi, ponsel memakai data seluler.
3. Laptop membuat Private Room, ponsel masuk dengan kodenya.
4. Main sampai selesai. Pemenang dan tabel hasil harus sama di keduanya.
5. Tekan Rematch di keduanya.
6. Matikan data seluler 10 detik saat match, lalu nyalakan. Match harus berlanjut.
7. Ulangi dan biarkan mati lebih dari 20 detik. Laptop harus menang.
8. Keduanya menekan Quick Match dan harus saling bertemu.
