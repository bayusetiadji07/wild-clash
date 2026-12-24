/** Naskah Petualangan. Hanya teks: urutan babak dan aturan ada di story.ts. `{hero}` diganti nama petarung pemain. */

/** Siapa yang bicara: pemain, lawan, atau narator (null). `bell` membunyikan lonceng. */
export interface Line { who: 'hero' | 'foe' | null; text: string; bell?: boolean }
const n = (text: string, bell = false): Line => (bell ? { who: null, text, bell } : { who: null, text });
const h = (text: string): Line => ({ who: 'hero', text });
const f = (text: string): Line => ({ who: 'foe', text });

export const INTRO: Line[] = [
  n('Empat lonceng purba menjaga supaya setiap makhluk dan bayangannya berjalan bersama.', true),
  n('Tadi malam keempatnya bungkam.'),
];
export const FINALE = n('Lonceng Api berbunyi. Tiga lonceng lain menjawab, dan di seluruh negeri bayangan kembali ke kaki pemiliknya.', true);

/** Diucapkan lawan kepada siapa pun yang datang, dan sesudah ia kalah. */
export const FOES: Record<string, { open: string; lose: [string, string]; hint: string }> = {
  ragnar: {
    open: 'Berani juga kau kembali, {hero}. Tadi malam kau membungkam lonceng kuilku.',
    lose: ['Cukup. Pukulanmu berat dan hangat. Yang datang semalam dingin seperti air sumur.', 'Berarti ada yang memakai wajahmu. Loncengnya di belakangku. Pergilah ke sana.'],
    hint: 'Ragnar kuat di semua jarak. Tahan rangkaiannya dengan blok, lalu balas begitu ia selesai menendang.',
  },
  krok: {
    open: 'Air rawaku surut sejak kau lewat, {hero}. Kembalikan.',
    lose: ['Hm. Kau berkeringat. Yang semalam tidak.', 'Ia jalan di lumpurku. Tidak ada jejaknya.'],
    hint: 'Gigitan Krok menembus blok. Lompati begitu ia menerjang, lalu serang selagi ia pulih.',
  },
  kitsune: {
    open: 'Wah, {hero} yang asli atau yang palsu? Semalam kau menipuku, padahal itu pekerjaanku.',
    lose: ['Baik, baik, yang asli! Yang palsu tidak tertawa waktu kugoda.', 'Sejak lonceng di atap ini bungkam, papan neon ikut mati satu per satu. Tolong, ya.'],
    hint: 'Kitsune mundur meninggalkan bayangan, lalu masuk lagi. Jangan dikejar. Tunggu, blok, balas.',
  },
  nox: {
    open: 'Langkahmu berisik. Semalam tidak. Yang mana dirimu, {hero}?',
    lose: ['Berisik berarti hidup. Kau lolos.', 'Aku membuntutinya sampai batas kota. Ia menoleh dan tersenyum dengan wajahmu.'],
    hint: 'Nox menghilang sekejap, lalu mencakar dua kali. Begitu ia lenyap, tahan blok.',
  },
  fenrir: {
    open: 'Kawananku mencium baumu di tempat yang tidak kau datangi. Jelaskan, {hero}. Atau lari.',
    lose: ['Baumu sama, tetapi kau bernapas. Maaf, aku salah buru.', 'Semua bayangan di lereng ini berjalan ke gunung api. Bayanganku juga.'],
    hint: 'Fenrir menekan tanpa jeda. Blok dua pukulan pertamanya, lalu Grab.',
  },
  pandu: {
    open: 'Selamat datang, {hero}. Maaf, semalam engkau memecahkan guci teh guruku. Aku harus meminta ganti.',
    lose: ['Terima kasih atas pelajarannya. Yang semalam tidak memberi hormat lebih dulu. Engkau memberi.', 'Bayangan itu tidak jahat. Ia hanya lama tidak diajak bicara. Ingat itu di kawah nanti.'],
    hint: 'Pusaran Pandu mengenai depan dan belakang. Jaga jarak, lalu masuk setelah ia berhenti berputar.',
  },
  aeris: {
    open: 'Dari atas kulihat dua {hero}. Satu berjalan, satu merayap. Aku akan menjatuhkan keduanya.',
    lose: ['Kau berdiri lagi setelah jatuh. Yang satunya tidak pernah jatuh, jadi ia tidak tahu caranya.', 'Ia menunggu di balairung. Hati-hati, tepinya membakar siapa pun yang terpojok.'],
    hint: 'Aeris berbahaya dari jauh dan dari udara. Lari mendekat dengan mengetuk arah dua kali, lalu tekan.',
  },
  brutus: {
    open: 'Murid-muridku sekarang takut padaku, {hero}. Karena kau meninju tembok sasanaku sambil tertawa.',
    lose: ['Tinju orang marah lain rasanya. Kau tidak marah. Kau khawatir.', 'Lewatlah. Lonceng terakhir ada di ujung balairung, dan ia sudah duduk di bawahnya.'],
    hint: 'Hantaman tanah Brutus menyapu jauh. Lompati, jangan ditahan. Pukulannya lambat, jadi serang di antaranya.',
  },
};

export const SHADOW_HINT = 'Bayangan memakai semua jurusmu. Kelemahanmu juga kelemahannya.';
export const BOSS_HINT = 'Meter bayangan selalu penuh di awal ronde. Simpan blok untuk ultimate pertamanya, baru menyerang.';

interface Tale {
  pitch: string; // satu kalimat di layar pilih petarung
  prologue: Line[];
  reply: Record<string, string>; // jawaban untuk tiap lawan
  meet: [Line[], Line[]]; // pertemuan pertama dengan bayangan, sebelum dan sesudah
  boss: [Line[], Line[]];
  end: Line[];
}

export const TALES: Record<string, Tale> = {
  ragnar: {
    pitch: 'Penjaga kuil yang belum pernah mengaku lelah.',
    prologue: [n('Ragnar menjaga kuil di tengah rimba. Ia belum pernah meninggalkan gerbangnya, dan belum pernah mengaku lelah.'), n('Pagi ini matahari terbit di belakangnya, tetapi tanah di depannya kosong. Bayangannya tidak ada.'), h('Pencuri macam apa yang mengambil bayangan? Baik. Akan kukejar.')],
    reply: {
      krok: 'Rawamu termasuk yang kujaga, Krok. Untuk apa aku mengeringkannya?',
      kitsune: 'Aku tidak menipu siapa-siapa. Berbohong saja aku tidak pandai.',
      nox: 'Yang berisik. Aku tidak punya alasan untuk mengendap.',
      fenrir: 'Harimau tidak lari. Dengarkan dulu, baru gigit.',
      pandu: 'Guci itu akan kuganti, setelah kau tahu siapa pemecahnya.',
      aeris: 'Turunlah, dan coba jatuhkan yang ini dulu.',
      brutus: 'Kalau aku yang meninju, tembokmu sudah tidak ada.',
    },
    meet: [[f('Lama sekali kau bangun, Ragnar. Aku sudah selesai berjaga.'), h('Kembali ke kakiku.')], [f('Masih kuat rupanya. Kau tidak capek?'), n('Bayangan itu larut di antara akar sebelum Ragnar sempat menjawab.')]],
    boss: [[f('Seribu malam aku berdiri di belakangmu. Kau tidak pernah duduk. Aku ingin duduk.'), h('Kuil itu tanggung jawabku.'), f('Kalau begitu jatuhkan aku. Baru aku percaya kau sanggup memikulnya sendirian.')], [h('Aku menang, dan kakiku gemetar.'), f('Akhirnya kau mengaku.'), h('Duduklah. Aku juga.')]],
    end: [n('Ragnar pulang ke kuil bersama bayangannya. Sekarang gerbang itu dijaga bergantian dengan Krok.'), n('Setiap sore penjaganya tidur siang, dan sejauh ini tidak ada yang mencuri kuilnya.')],
  },
  krok: {
    pitch: 'Pegulat rawa yang ditakuti semua tetangganya.',
    prologue: [n('Krok tinggal di rawa belakang kuil. Semua penghuni rimba memberi jalan kalau ia lewat, jadi ia jarang mengobrol.'), n('Pagi ini air rawa memantulkan langit, pohon, dan capung. Krok tidak ada di sana.'), h('Hm. Bayanganku pergi. Kususul.')],
    reply: {
      ragnar: 'Aku tidak masuk kuil. Kakiku berlumpur, dan kau selalu marah.',
      kitsune: 'Aku lambat. Penipu harus cepat.',
      nox: 'Yang lambat.',
      fenrir: 'Aku tidak lari. Tidak bisa.',
      pandu: 'Bukan aku. Tapi maaf soal tehnya. Aku suka teh.',
      aeris: 'Aku tidak merayap. Aku berjalan rendah.',
      brutus: 'Anak-anak takut padaku juga. Aku tahu rasanya.',
    },
    meet: [[f('Mereka lari waktu melihatku, Krok. Persis seperti melihatmu.'), h('Diam. Pulang.')], [f('Coba hitung temanmu. Aku tunggu.'), n('Air beriak sekali, lalu tenang. Tidak ada siapa-siapa lagi di sana.')]],
    boss: [[f('Kalau semua takut, sekalian saja. Kubuatkan alasannya di empat negeri.'), h('Aku tidak mau ditakuti.'), f('Dengan gigi sebanyak itu? Tunjukkan.')], [f('Rahangmu sudah di leherku. Kenapa tidak kau katupkan?'), h('Karena kau juga aku. Ayo pulang. Kita undang mereka.')]],
    end: [n('Minggu itu rawa kedatangan tamu. Seekor harimau membawa ikan, seekor panda merah membawa teh.'), n('Krok tidak banyak bicara. Ia hanya bergeser supaya semua kebagian tempat duduk.')],
  },
  kitsune: {
    pitch: 'Penipu bersembilan ekor yang menyembunyikan nama aslinya.',
    prologue: [n('Kitsune punya sembilan ekor dan sembilan nama. Tidak satu pun nama yang asli.'), n('Malam ini ia bergaya di depan papan iklan. Lampunya menyala, tetapi bayangannya tidak keluar.'), h('Hei, itu lelucon punyaku! Siapa yang berani mencurinya?')],
    reply: {
      ragnar: 'Membungkam lonceng? Terlalu sepi. Aku lebih suka penonton.',
      krok: 'Mencuri air? Mau kusimpan di mana, di ekor?',
      nox: 'Begitu sama tetangga sendiri? Kita kan berbagi atap.',
      fenrir: 'Lari? Boleh. Tapi kau pasti ikut, kan?',
      pandu: 'Guci yang mana? Eh, maksudku, bukan aku!',
      aeris: 'Cuma dua? Biasanya aku sembilan. Hitung lagi.',
      brutus: 'Aku memang suka tertawa, tapi tidak pernah untuk menakuti anak-anak.',
    },
    meet: [[f('Tebak, aku yang ke berapa?'), h('Yang paling tidak lucu.')], [f('Kau memukulku tanpa menipu. Tumben.'), n('Sosok itu pecah menjadi sembilan, lalu tidak ada satu pun.')]],
    boss: [[f('Semua orang kau beri nama palsu. Cuma aku yang tahu nama aslimu. Berarti akulah yang asli.'), h('Kalau tahu, sebutkan.'), f('Kau saja. Kalau masih ingat.')], [h('Suzu. Namaku Suzu. Artinya lonceng. Lucu, ya?'), f('Sudah lama sekali kau tidak menyebutnya.')]],
    end: [n('Papan iklan di atap itu sekarang memasang satu kata berisi empat huruf.'), n('Kitsune masih menipu siapa pun yang lewat. Hanya saja, teman-temannya tahu harus memanggil siapa.')],
  },
  nox: {
    pitch: 'Pemburu malam yang tidak pernah mau dilihat.',
    prologue: [n('Nox bekerja di malam hari dan pulang sebelum matahari terbit. Tidak ada yang pernah melihatnya datang.'), n('Malam ini ia lewat di bawah lampu jalan, dan aspal di kakinya tetap terang.'), h('Bayanganku pergi tanpa suara. Setidaknya ia belajar dari yang terbaik.')],
    reply: {
      ragnar: 'Kalau aku yang datang, kau tidak akan sempat melihat wajahku.',
      krok: 'Aku tidak suka air.',
      kitsune: 'Kau tetanggaku. Kau tahu aku tidak bercanda.',
      fenrir: 'Aku tidak lari. Aku menghilang. Beda.',
      pandu: 'Aku tidak memecahkan barang. Barang pecah itu berbunyi.',
      aeris: 'Kau melihatku? Berarti itu bukan aku.',
      brutus: 'Aku tidak pernah tertawa. Tanya siapa saja.',
    },
    meet: [[f('Bertahun-tahun kau bersembunyi di dalamku, Nox. Sekarang giliranku keluar.'), h('Kembali, sebelum ada yang melihat.')], [f('Justru aku ingin dilihat.'), n('Ia melompat ke cahaya papan neon dan hilang di sana.')]],
    boss: [[f('Lihat, di sini terang. Aku punya bentuk. Di sampingmu aku cuma gelap di atas gelap.'), h('Gelap itu aman.'), f('Buatmu.')], [h('Sebenarnya kau mau apa?'), f('Satu pagi saja. Di luar.'), h('Satu pagi.')]],
    end: [n('Orang-orang yang berangkat kerja melihat seekor macan kumbang duduk di tepi atap, menghadap matahari terbit.'), n('Bayangannya panjang sekali. Nox membiarkannya sampai siang.')],
  },
  fenrir: {
    pitch: 'Pelari terdepan yang lupa menoleh ke belakang.',
    prologue: [n('Fenrir selalu berlari paling depan. Kawanannya hafal punggungnya, tetapi jarang melihat wajahnya.'), n('Pagi ini ia berhenti di puncak dan melihat ke salju. Hanya ada jejak kakinya. Bayangannya tidak ikut sampai.'), h('Tidak ada yang lebih cepat dariku. Termasuk kau.')],
    reply: {
      ragnar: 'Semalam aku di puncak gunung. Tanya anginnya.',
      krok: 'Aku tidak pernah berhenti cukup lama untuk minum, apalagi mencuri rawa.',
      kitsune: 'Yang asli. Yang tidak sabar.',
      nox: 'Yang cepat. Coba ikuti.',
      pandu: 'Aku memang sering menabrak barang. Tapi semalam aku tidak lewat sini.',
      aeris: 'Terbang lebih rendah sedikit. Nanti kujemput.',
      brutus: 'Berhenti hanya untuk meninju tembok? Buang waktu.',
    },
    meet: [[f('Terlalu pelan, Fenrir. Sekarang kau yang di belakang.'), h('Berhenti dulu, baru sombong.')], [f('Kawananmu tertinggal di bawah sana. Kau bahkan tidak menoleh.'), n('Angin menutup jejaknya sebelum Fenrir sempat mencium arah.')]],
    boss: [[f('Seumur hidup aku berlari di sampingmu. Kau tidak pernah bertanya aku mau ke mana.'), h('Karena kau selalu ikut.'), f('Kawananmu juga selalu ikut. Sampai mereka lelah.')], [h('Jadi, kau mau ke mana?'), f('Ke mana saja. Asal pelan-pelan, dan bersama yang lain.')]],
    end: [n('Kawanan itu sekarang turun gunung berjajar. Yang paling cepat berlari di tengah.'), n('Kalau ada yang tertinggal, Fenrir yang pertama menoleh.')],
  },
  pandu: {
    pitch: 'Murid terkecil di biara, dan yang paling sering minta maaf.',
    prologue: [n('Pandu murid terkecil di biara. Ia menyapu halaman, menyeduh teh, dan tidak pernah mengeluh.'), n('Pagi ini ia membungkuk memberi hormat pada matahari. Di belakangnya, tidak ada yang ikut membungkuk.'), h('Maaf, Bayangan. Rupanya aku kurang memperhatikanmu.')],
    reply: {
      ragnar: 'Hormatku, Penjaga. Izinkan aku membuktikannya dengan sopan.',
      krok: 'Airnya akan kembali, Krok. Aku janji.',
      kitsune: 'Yang asli. Maaf kalau kurang meyakinkan.',
      nox: 'Aku yang tersandung di tangga tadi. Maaf.',
      fenrir: 'Kita bertetangga, Fenrir. Tehmu selalu kusiapkan.',
      aeris: 'Mohon jangan dijatuhkan. Topiku mudah terbang.',
      brutus: 'Aku akan bantu menambal temboknya. Tapi bukan aku pelakunya.',
    },
    meet: [[f('Berhentilah minta maaf.'), h('Maaf.'), f('Nah, kan.')], [f('Tadi itu marah, Pandu? Bagus. Simpan untukku.'), n('Bayangan itu membungkuk mengejek, lalu lenyap di balik salju.')]],
    boss: [[f('Semua kau telan. Ejekan, giliran menyapu, panggilan "si kecil". Semuanya turun kepadaku.'), h('Aku tidak tahu kau yang menanggungnya.'), f('Sekarang kau tahu. Lawan aku, dan jangan minta maaf.')], [h('Aku marah. Dan aku tidak minta maaf untuk itu.'), f('Terima kasih. Itu saja yang kutunggu.')]],
    end: [n('Di biara, untuk pertama kalinya Pandu menolak giliran menyapu. Gurunya tertawa dan mengambil sapu itu.'), n('Tehnya tetap yang terbaik di gunung. Sekarang ia ikut meminumnya.')],
  },
  aeris: {
    pitch: 'Penguasa langit yang tidak kenal siapa pun di bawahnya.',
    prologue: [n('Aeris bersarang di tebing tertinggi di atas kawah. Dari sana, semua makhluk tampak sama kecilnya.'), n('Siang ini ia melintas di atas lava. Di tempat bayangannya biasa meluncur, hanya ada api.'), h('Dicuri dari bawahku? Pencurinya pasti harus mendongak dulu.')],
    reply: {
      ragnar: 'Kuilmu bahkan tidak kelihatan dari ketinggianku.',
      krok: 'Aku minum air hujan sebelum jatuh. Rawamu tidak kubutuhkan.',
      kitsune: 'Aku tidak perlu menipu mereka yang tidak bisa mengejarku.',
      nox: 'Aku tidak melangkah. Aku mendarat.',
      fenrir: 'Lari? Aku punya sayap.',
      pandu: 'Kirim saja tagihannya ke atas. Kalau sampai.',
      brutus: 'Aku tidak pernah masuk sasana. Langit-langitnya terlalu rendah.',
    },
    meet: [[f('Dari bawah sini kau tidak kelihatan besar, Aeris. Cuma jauh.'), h('Yang jauh dan tinggi itu namanya puncak.')], [f('Tadi kakimu menyentuh tanah. Tidak buruk, kan?'), n('Bayangan itu meluncur di atas lava dan lenyap di asapnya.')]],
    boss: [[f('Aku selalu di tanah. Aku kenal semua yang kau lewati. Kau tahu nama mereka?'), h('Untuk apa?'), f('Sudah kuduga.')], [h('Ragnar. Krok. Kitsune. Nox. Fenrir. Pandu. Brutus. Aku ingat semuanya.'), f('Dari bawah sini kelihatan lebih jelas, kan?')]],
    end: [n('Sarang di tebing itu masih ada. Tetapi sekarang orang sering melihat seekor elang berjalan kaki di pasar.'), n('Langkahnya kaku dan jambulnya miring. Tidak ada yang berani menertawakannya, kecuali Kitsune.')],
  },
  brutus: {
    pitch: 'Mantan juara tinju yang kini melatih anak-anak.',
    prologue: [n('Brutus pernah menjadi juara tinju. Sekarang ia melatih anak-anak di sasana tua dekat balairung lava.'), n('Sore ini ia memberi contoh jab. Di dinding, hanya bayangan murid-muridnya yang bergerak.'), h('Latihan selesai dulu, ya. Ada yang harus kucari.')],
    reply: {
      ragnar: 'Sekarang aku cuma memukul sansak. Kecuali terpaksa.',
      krok: 'Rawamu surut? Nanti kubantu menggali. Sekarang dengar dulu.',
      kitsune: 'Aku tidak bisa menipu. Telingaku memerah kalau berbohong.',
      nox: 'Semua yang kulakukan berisik, Nak.',
      fenrir: 'Lututku terlalu tua untuk lari. Jadi, penjelasan saja.',
      pandu: 'Gucinya kuganti dua, Nak. Tapi bukan aku pelakunya.',
      aeris: 'Silakan. Aku sering jatuh, dan selalu bangun sebelum hitungan sepuluh.',
    },
    meet: [[f('Ingat sorakannya, Juara? Aku masih mendengarnya.'), h('Aku sudah gantung sarung tinju.')], [f('Sarungnya memang kau gantung. Tinjunya tidak.'), n('Bayangan itu mundur ke dinding batu dan tidak keluar lagi.')]],
    boss: [[f('Dulu mereka datang untuk melihat kita memukul. Sekarang kau mengajari anak-anak menangkis.'), h('Menangkis itu lebih sulit.'), f('Buktikan. Satu pertandingan lagi.')], [f('Kita menang?'), h('Kita menang. Sekarang bantu aku mengajari mereka.')]],
    end: [n('Sasana itu punya dua pelatih sekarang. Satu memegang sansak, satu lagi memperagakan jab di dinding.'), n('Kata anak-anak, yang di dinding lebih galak. Brutus pura-pura tidak mendengar.')],
  },
};
