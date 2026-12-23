# Spesifikasi bot Pajri

Tujuan: fungsi setara bot di server Cozy Castle, dengan tampilan dan isi milik Panda.in sendiri.

Catatan sumber: fitur Cozy Castle di bawah dibaca sebagai anggota biasa pada 24 Desember 2026. Fitur internal staf mereka tidak kelihatan, jadi bagian moderasi memakai rancangan kita sendiri.

## Keputusan
- **Satu bot, banyak modul.** Cozy Castle memakai empat bot (Rex, Regina, Turris, Eques). Kita memakai satu proses dan satu token, dibagi per modul yang bisa dinyalakan dan dimatikan.
- **Repo privat baru**, mulai dari kode `pacil-redesign`.
- **Bot lama dilepas bertahap.** Sapphire, Ticket Tool, VoiceMaster, LionBot, dan Asian Lofi baru dilepas pemilik setelah fitur penggantinya terbukti jalan.
- **Branch `pajri`** jadi dasar semua kerjaan. `main` masih kode lama.
- **Slash command**, bukan awalan seperti `c!` atau `g!`.

## Peta fitur

| Modul | Rujukan | Fungsi | Modal di kode | Fase |
|---|---|---|---|---|
| Panel seragam | semua bot | Judul, penjelasan, garis pemisah, tombol | belum ada, `src/ui/pacil.js` masih embed lama | 1 |
| Sambutan | Rex | Kartu anggota baru, urutan anggota, siapa yang mengundang | `welcomeService`, `inviteTracker` | 1 |
| Tiket | Rex | Panel, channel privat, tutup, transkrip | `services/ticket.js` | 1 |
| Moderasi | rancangan kita | Peringatan, timeout, kasus, log | `/mod`, `ModerationService` | 1 |
| Channel jebakan | castle-security | Yang mengirim pesan langsung kena ban | belum ada | 1 |
| Ruang belajar | Regina | Voice sementara dengan panel tombol | `voiceRoomService` | 2 |
| Level | Rex | Poin dari chat, reaksi, dan voice, plus role hadiah | `leveling`, poin voice belum ada | 2 |
| Profil | CozyBot | Kartu profil bergambar | `imageGenerator`, kartu rank | 2 |
| Custom role | Rex | Buat, hadiahkan, ubah nama, warna, ikon, hapus | `customRoleService` | 3 |
| Duo streak | CozyBot | Streak harian berdua | belum ada | 3 |
| Boost | Rex | Kartu terima kasih booster | `boostHallService` | 3 |
| Daftar tim | Rex | Pesan yang ikut berubah saat role berubah | `/staff` | 3 |
| Pengingat bump | Rex | Ingatkan tiap 2 jam, catat yang bump | belum ada | 3 |
| Info partner | Rex | Panel syarat dan tiket partner | tiket | 3 |
| Trivia | Eques | Pilihan ganda bareng | belum ada | 4 |
| Sambung kata | Eques | Giliran kata | belum ada | 4 |
| Mancing | Eques | Koleksi ikan, koin, toko | belum ada | 4 |
| Penjaga voice | Turris | Bot diam di voice sepanjang hari | `services/music` | 5 |

## Fase 0: ganti identitas
1. Ganti nama, warna, footer, status, dan README ke Panda.in. Ada sekitar 1.100 sebutan Pacil atau Fasilkom di `src`.
2. Hapus verifikasi SSO UI, role angkatan, NPM, dan Caddy beserta tesnya. Server ini tidak memakainya.
3. Matikan modul Circle, menfess, ulang tahun, dan verifikasi secara bawaan.
4. `/pacilsetup` menjadi `/pengaturan`, `/pacil` menjadi `/panda`.
5. Perbaiki skrip `npm test`.
6. Periksa `.github/workflows`. `docker-publish.yml` jalan tiap push ke `main`, dan `restore-drill.yml` jalan tiap Senin. Matikan yang belum dipakai.

Selesai kalau: semua tes lolos, dan `grep -riE 'pacil|fasilkom|sso' src` cuma menyisakan yang memang perlu.

## Fase 1: fondasi, sambutan, tiket, moderasi
**Panel seragam.** Buat satu helper panel memakai Components V2 dari discord.js (`ContainerBuilder`, `SeparatorBuilder`, `MediaGalleryBuilder`). Semua panel publik lewat helper ini. Ingat: pesan Components V2 tidak bisa digabung dengan `content` atau `embeds`.

**Kartu gambar.** Rancang ulang `imageGenerator.js` mengikuti `docs/referensi/kartu`. Latar dan pose dirender sekali lalu disimpan; yang digambar tiap kali cuma avatar, nama, dan angka. `buat.py` di folder itu adalah sumber contohnya, bukan kode produksi. Nama panjang harus mengecil atau dipotong, jangan menabrak Pajri.

**Sambutan.** Kirim ke welcome-goodbye: kartu, sapaan, dan pengundang. Kalau pengundang tidak ketahuan, barisnya tidak ditampilkan.

**Tiket.** Tiga jenis: bantuan, laporan, saran. Satu tiket terbuka per orang per jenis. Channel cuma terlihat oleh pembuat, Founder, dan Admin. Tutup pakai konfirmasi. Transkrip otomatis masuk ke ticket-logs sebelum channel dihapus.

**Moderasi.** `/mod` yang ada dipakai. Tambah: peringatan ke-3 membuat timeout 1 jam dan ke-5 timeout 1 hari (angkanya bisa diatur), DM alasan ke orangnya, dan semua tindakan masuk mod-logs dengan nomor kasus.

**Channel jebakan.** Aturannya:
- Bawaan mati. Dinyalakan Founder lewat panel.
- Isi channel: satu pesan peringatan yang jelas dalam Bahasa Indonesia dan Inggris.
- Pesan dari siapa pun di situ membuat ban dan menghapus pesannya selama 1 jam terakhir.
- Founder, Admin, bot, webhook, dan pemilik server tidak pernah kena.
- Sebelum ban, coba kirim DM berisi alasan dan cara mengajukan banding.
- Semua kejadian masuk mod-logs dengan tombol "Batalkan ban" khusus Founder dan Admin.
- Channel ini tidak masuk channel bawaan onboarding, supaya anggota asli kecil kemungkinannya nyasar.
- Wajib ada tes untuk pengecualian di atas.

## Fase 2: ruang belajar, level, profil
**Ruang belajar.** Masuk ke Create Channel membuat ruang baru, dan ruang kosong dihapus. Tombol panel: nama, batas, privasi, ruang tunggu, panggung, percaya, cabut percaya, undang, keluarkan, wilayah, blokir, buka blokir, klaim, serahkan, hapus. Yang belum ada di kode: ruang tunggu, panggung, undang, dan hapus.

**Level.** Poin dari tiga sumber: chat, reaksi, dan voice. Angka awal, semua bisa diatur:
- Chat: 5 poin, paling sering 1 kali per menit.
- Reaksi: 1 poin, paling banyak 20 per hari.
- Voice: 3 poin per menit di ruang belajar, 1 poin di voice lain.
- Voice tidak dihitung kalau sendirian, atau di channel AFK. Pengecualian: Ruang Hening dan Ruang Pomodoro tetap dihitung walau mikrofon mati, karena memang tempat belajar.
- Jawaban yang ditandai Terjawab oleh pemilik soal di tanya-soal: 25 poin. Tidak berlaku untuk soal sendiri.

Naik level mengirim kartu ke satu channel khusus, bukan ke general. Role hadiah per level diatur lewat panel.

**Profil (`/profil`).** Kartu berisi total waktu belajar minggu ini, hari beruntun, jumlah soal yang dibantu, dan waktu per subtes. Waktu per subtes diambil dari pilihan anggota lewat `/belajar`, misalnya `/belajar subtes:PK`. Tanpa pilihan, waktunya masuk "Umum". Anggota bisa menyembunyikan profilnya dan menghapus datanya sendiri.

## Fase 3: komunitas
**Custom role.** Tujuh aksi: buat, hadiahkan, atur penerima, hapus, ubah nama, ubah warna (polos, gradien, holografik), ubah ikon. Satu role per orang. Nama disaring kata kasar dan nama role tim. Posisi role selalu di bawah role tim, tanpa izin apa pun. Ada pilihan "semua anggota" atau "khusus booster". Kalau khusus booster dan boost berakhir, role dilepas tapi disimpan, lalu dipasang lagi saat boost kembali. Gradien, holografik, dan ikon bergantung level boost server; sembunyikan tombolnya kalau belum tersedia.

**Duo streak (`/streak`).** Sepasang anggota dapat satu hari valid kalau keduanya saling mention atau membalas pesan di hari yang sama (WIB). Bot memberi reaksi pada pesan yang melengkapinya. Tampilkan: daftar streak sendiri, detail berdua, rekor, total hari, status hari ini, dan peringkat. Simpan cuma ID dan tanggal, bukan isi pesan.

**Pengingat bump.** Untuk DISBOARD: deteksi bump berhasil, ucapkan terima kasih, lalu ping role Bump setelah 2 jam. Bawaan mati, karena server masih lewat undangan.

**Boost, daftar tim, info partner.** Ikuti tabel di atas. Info partner bawaan mati.

## Fase 4: permainan
Semua permainan cuma jalan di channel khusus, bisa dimatikan, dan tidak memakai uang asli.

**Trivia.** 2 sampai 10 pemain, tombol gabung dan keluar, 4 pilihan, 15 detik per soal, 10 poin per jawaban benar, dan peringkat di akhir. Soalnya bertema UTBK. Tiap soal punya kolom `diperiksa`; soal yang belum diperiksa Fikri atau Almas tidak boleh keluar di server asli.

**Sambung kata.** Sampai 10 pemain, bergiliran dengan batas waktu, kata dicek ke daftar kata Bahasa Indonesia yang lisensinya boleh dipakai, dan kata yang sudah dipakai ditolak.

**Mancing.** Satu tombol "Mancing lagi", jeda antar lemparan, 6 tingkat kelangkaan, sekitar 20 jenis ikan, koleksi, level mancing, streak, misi harian, toko joran dan umpan, daya tahan joran, jual ikan, kirim koin, dan peringkat. Ikan dan nama barangnya dibuat sendiri dengan tema Panda.in. Batas harian bisa diatur supaya tidak mengalahkan waktu belajar.

## Fase 5: penjaga voice
Bot masuk ke satu voice atau stage, diam di sana, dan masuk lagi setelah terputus. Bisa memutar lofi dari sumber yang lisensinya boleh dipakai. Asian Lofi tetap dipakai sampai fase ini selesai.

## Server Panda.in Academy
ID server: `1584527345480499222`. ID channel dan role jangan ditanam di kode; simpan lewat panel pengaturan. Daftar ini cuma untuk mengisi awal.

| Kegunaan | Channel | ID |
|---|---|---|
| Sambutan | welcome-goodbye | 1584527352640311386 |
| Mulai | start-here | 1584527352640311387 |
| Aturan | rules | 1584527762507571272 |
| Tiket | bantuan | 1584527346441134131 |
| Tiket | report | 1584527346441134132 |
| Tiket | suggestion | 1584527346441134133 |
| Log tiket | ticket-logs | 1585336682394427462 |
| Log moderasi | mod-logs | 1585336662085472256 |
| Perintah bot | bot-command | 1585336643047522345 |
| Tanya soal | tanya-soal (forum) | 1584527353143492651 |
| Buat ruang | Create Channel (Ambis) | 1584552280219455628 |
| Buat ruang | Create Channel (lounge) | 1584531136539918428 |
| Pomodoro | Ruang Pomodoro | 1585336599552721107 |
| Hening | Ruang Hening | 1585336618355790024 |
| Musik | auditorium (stage) | 1584528845460078663 |

Role: Founder, Admin, Pengajar, Kandidat Private, Mentor Aktif, Volunteer Baru, PanFams, Pelajar, Kelas 12, Gap Year, Kelas 10-11, Info Kelas, Info Modul, Info SNBT, dan tujuh role subtes (PU, PBM, PPU, PK, PM, LBE, LIP).

## Izin bot
Jangan minta Administrator. Yang diperlukan: kelola channel, kelola role, kick, ban, timeout, kelola pesan, lihat log audit, lihat channel, kirim pesan, embed, lampiran, reaksi, riwayat pesan, connect, speak, pindahkan anggota, kelola server (cuma untuk membaca undangan). Intent: Server Members dan Message Content.

## Yang harus disiapkan pemilik
1. Aplikasi bot baru di Discord Developer Portal, dengan dua intent di atas menyala.
2. Server Discord percobaan.
3. Tempat bot menyala terus dan database PostgreSQL. Panduannya di `docs/DEPLOY.md`.

## Status
- [ ] Fase 0
- [ ] Fase 1
- [ ] Fase 2
- [ ] Fase 3
- [ ] Fase 4
- [ ] Fase 5
