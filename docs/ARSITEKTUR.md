# Rancangan Arsitektur Pajri

Dokumen ini berisi arah pengembangan Pajri supaya bot bisa dipakai sebagai alat administrator utama server Discord Panda.in. Isinya mencakup prinsip desain, arsitektur yang dituju, penyederhanaan command, identitas visual, saklar modul, dan urutan migrasi.

Status: rancangan. Bagian "Sudah dikerjakan" di akhir dokumen menandai apa yang sudah masuk ke kode.

## 1. Prinsip

1. **Satu pintu untuk admin.** Semua konfigurasi fitur hanya lewat `/pengaturan`. Tidak ada lagi subcommand `setup`, `configure`, atau `setchannel` yang tersebar di command lain.
2. **Satu command per tugas member.** Member cukup mengingat sedikit command dengan nama Bahasa Indonesia yang jelas. Aksi lanjutan memakai tombol dan menu, bukan subcommand baru.
3. **Satu command per tugas moderator.** Semua tindakan moderasi ada di `/mod`. Command lepas seperti `/ban` dan `/kick` dihapus.
4. **Tampilan seragam.** Semua embed dibuat lewat `src/ui/panda.js`. Tidak ada `new EmbedBuilder()` langsung di command.
5. **Aman secara default.** Data dari pengguna (nama server, nama role, isi menfess) selalu di-escape atau dibatasi sebelum ditampilkan. Secret wajib diisi lewat environment dan tidak punya nilai cadangan.

## 2. Arsitektur saat ini

Dependensi berjalan satu arah.

```
index.js
  └─ src/app.js (PajriBot)
       ├─ handlers/loaders/*         memuat event, command, komponen
       ├─ events/*                    gateway Discord (interactionCreate, messageCreate, ...)
       │    └─ commands/* , components/* , handlers/*
       │         └─ services/*        logika fitur
       │              ├─ ui/*         tampilan embed dan panel
       │              ├─ utils/database/*  PostgreSQL
       │              └─ utils/*      logger, errorHandler, interactionHelper
       └─ /health, /ready             Express, pemeriksaan kesehatan
```

Masalah utamanya ada di lapisan command, bukan di lapisan service:

- Ada 40 slash command tingkat atas.
- Banyak yang duplikat. `/ban`, `/kick`, `/timeout`, `/unban`, `/warn`, dan `/purge` sama dengan subcommand `/mod`. `/play` sama dengan `/music play`. `/rank` dan `/leaderboard` terpisah dari `/level`.
- Konfigurasi ada di dua tempat: subcommand `setup`/`configure` di tiap command, dan panel di `/pengaturan`. Akibatnya admin bingung harus memakai yang mana, dan dua jalur ini bisa berperilaku berbeda.

## 3. Arsitektur yang dituju

```
                ┌──────────────────────────────────────────────┐
   Admin  ────► │ /pengaturan  (hub panel, satu-satunya config) │
                └──────────────────────────────────────────────┘
   Pengurus ──► /kelola  /umumkan      Moderator ─► /mod      Staff tiket ─► /tiket
   Member ────► /panda  /verify  /menfess  /level  /musik
                /circle /ultah   /acara    /booster

   Semua command ─► services/* (tidak berubah) ─► ui/panda.js ─► database
```

Lapisan service tidak perlu dirombak. Perubahan dilakukan di:

1. `src/commands/*`: menggabungkan command sesuai peta di bagian 4.
2. `src/ui/panels/*`: memindahkan semua konfigurasi yang masih berupa subcommand ke panel `/pengaturan`.
3. `src/services/commandPolicyService.js`: memindahkan izin per command yang tersimpan di database dari nama lama ke nama baru (lihat bagian 7).

## 4. Peta command: 40 menjadi 14

Status: sudah diterapkan. Daftar lengkapnya ada di README bagian "Daftar command".

| Command | Untuk | Menggantikan |
|---|---|---|
| `/pengaturan` | Administrator | tetap, dashboard semua pengaturan |
| `/kelola` | Pengurus | `/ticket` (setup, deploy, dashboard), `/verification`, `/level` (pengaturan), `/logging`, `/reactroles`, `/serverstats`, `/jointocreate`, `/sticky`, `/commands`, `/confession` (pengaturan), `/giveaway`, subcommand `setchannel` di `/birthday` dan `/report`, subcommand `panel` di `/circle`, `/staff`, `/customrole`, dan `test` di `/boosthall` |
| `/mod` | Moderator | `/ban`, `/kick`, `/timeout`, `/unban`, `/warn`, `/purge`, `/confession lookup` |
| `/tiket` | Staff tiket | `/ticket claim`, `close`, `priority` |
| `/umumkan` | Pengurus | `/embedbuilder` |
| `/panda` | Semua | `/help`, `/status`, `/info`, `/report file`, `/apply`, `/staff view`, `/welcome`, `/guide`, `/wipedata` |
| `/verify` | Semua | tetap |
| `/menfess` | Semua | `/confession send` |
| `/level` | Semua | `/rank`, `/leaderboard` |
| `/musik` | Semua | `/music`, `/play` |
| `/ultah` | Semua | `/birthday` |
| `/circle` | Semua | `/circle` tanpa `panel` |
| `/acara` | Semua | `/poll`, `/countdown` |
| `/booster` | Server Booster | `/customrole info`, `/boosthall view` |

Perbedaan dari rancangan awal: pengaturan yang belum punya panel di `/pengaturan` (logging, reaction role, giveaway, dan lainnya) tidak dibuatkan panel baru. Pengaturan itu dikumpulkan di `/kelola`, sehingga pengurus tetap punya satu tempat untuk mengetik pengaturan, dan `/pengaturan` tetap menjadi tempat untuk klik.

Cara kerjanya (`src/utils/compositeCommand.js`):

- File command lama tetap ada dan tetap memegang logikanya, tetapi diberi `register: false` sehingga tidak didaftarkan sendiri.
- Command baru menyusun ulang subcommand dari modul lama. Saat dijalankan, modul lama tetap menerima nama subcommand aslinya.
- Izin bawaan modul lama (mis. Administrator untuk reaction role) dicek ulang saat dijalankan.
- Fitur aktif/nonaktif per kategori tetap memakai kategori modul asal. Contoh: menonaktifkan kategori Ticket juga menonaktifkan `/kelola tiket` dan `/tiket`.
- Izin per command dan command nonaktif yang tersimpan dengan nama lama dipindah otomatis (`src/config/commands/legacyCommandNames.js`).
- Prefix `!` tidak mendukung subcommand group, jadi `/panda info` dan `/panda daftar` hanya bisa lewat slash.

## 5. Identitas visual Panda.in

Token warna ada di `src/config/bot.js` dan hanya memakai palet Panda.in. Embed dibuat lewat `src/ui/panda.js`.

| Peran | Warna | Dipakai untuk |
|---|---|---|
| `ink` | `#101239` | Panel dan informasi netral (tone `panel`) |
| `brand` | `#6763E2` | Aksi utama dan sorotan (tone `accent`), sukses |
| `info` | `#C3BFF5` | Informasi |
| `warning` | `#F5C443` | Peringatan |
| `error` | `#D94848` | Gagal dan tindakan berbahaya |

Hasil aksi selalu disertai penanda teks, karena warna saja tidak cukup jelas. Aturan bahasa ada di `CLAUDE.md`: Pajri memakai "gw" dan "lu", sedangkan teks resmi netral. Kartu gambar di `src/utils/imageGenerator.js` baru diganti teks dan warnanya; rancangan barunya dikerjakan di Fase 1.

## 6. Saklar modul

Circle, menfess, ulang tahun, dan verifikasi mati sampai dinyalakan lewat `/pengaturan` → **Nyala / Mati Modul**. Nilainya disimpan di `modules` pada konfigurasi server, dan daftar modulnya ada di `src/config/modules.js`.

Saat modul mati:

- Command-nya ditolak (`isCommandEnabledInConfig` di `src/services/commandAccessService.js`).
- Tombol dan formulir yang sudah terpasang dijawab dengan keterangan (`src/handlers/componentRouter.js`).
- Ucapan ulang tahun dan verifikasi otomatis saat bergabung tidak jalan.
- Data dan pengaturannya tetap tersimpan, dan panel pengaturannya tetap bisa dibuka.

## 7. Urutan migrasi

Setiap fase bisa dirilis sendiri dan diuji dengan `npm test`.

1. **Fase 1, moderasi (selesai).** Hapus `/ban`, `/kick`, `/timeout`, `/unban`, `/warn`, dan `/purge`. Pindahkan `confession lookup` ke `/mod menfess`. Risikonya paling kecil karena `/mod` sudah punya semua subcommand itu.
2. **Fase 2, konfigurasi (selesai).** Pengaturan dikumpulkan di `/kelola`; lihat bagian 4.
3. **Fase 3, member (selesai).** `/panda`, `/level`, `/musik`, `/tiket`, `/ultah`, `/acara`, `/booster`, dan `/menfess`.
4. **Fase 4, tampilan.** Digantikan oleh identitas Panda.in di bagian 5.

Hal yang harus dijaga di setiap fase:

- **Izin per command.** Izin role, channel, dan cooldown disimpan berdasarkan nama command. Buat skrip migrasi di `scripts/` yang memetakan nama lama ke nama baru, lalu jalankan sebelum command lama dihapus.
- **Registrasi ulang.** Command yang dihapus harus ikut dihapus dari Discord saat bot mendaftarkan ulang command. Kalau tidak, command lama tetap muncul di daftar member.
- **Test.** Perbarui `tests/subpanelsAndCommands.test.js` dan `tests/commandPolicyLogic.test.js` di fase yang sama.

## 8. Keamanan

Sudah dikerjakan:

- Deploy Docker: container bot jalan sebagai user non-root, port 3000 hanya terbuka untuk VPS itu sendiri, dan password database wajib diisi.

Catatan:

- `lavalink/nodes.json` berisi node Lavalink publik beserta password-nya. Password itu dipublikasikan oleh penyedia node, jadi bukan rahasia server ini. Kalau memakai Lavalink sendiri, isi `LAVALINK_NODES` di `.env`; nilai itu menggantikan isi file.

## 9. Sudah dikerjakan

- Perbaikan panel menfess di `/pengaturan` yang selalu menampilkan nilai default (`src/ui/panels/confessionSubPanel.js`).
- **Fase 1 (moderasi) selesai.**
  - `/ban`, `/kick`, `/timeout`, `/unban`, `/warn`, dan `/purge` dihapus dari kode. Ternyata keenamnya sudah `register: false`, jadi tidak pernah muncul di Discord. Namun alias prefix (`!ban`, `!kick`, `!mute`, `!warn`, `!clear`, `!purge`) masih menunjuk ke sana dan tidak berfungsi. Alias itu ikut dihapus, dan `/mod` dijadikan slash-only.
  - `/mod` sekarang mengecek izin per subcommand. Sebelumnya, siapa pun yang punya izin Timeout Members bisa memakai `/mod ban` dan `/mod kick`.
  - `timeout`, `untimeout` (baru), `kick`, `ban`, dan `unban` di `/mod` sekarang lewat `ModerationService`. Hasilnya: hierarki role dicek, target mendapat DM, dan setiap tindakan mendapat nomor kasus.
  - Opsi alasan di `/mod` punya autocomplete template moderasi.
  - `/confession lookup` pindah ke `/mod menfess` (butuh izin Manage Server).
  - Izin per command yang tersimpan dengan kunci lama (`ban`, `confession lookup`, dan lainnya) otomatis dipetakan ke kunci `/mod` yang baru (`migrateLegacyPolicyKeys` di `src/services/commandPolicyLogic.js`).
  - Test: `tests/modConsolidation.test.js`.
- **Fase 2 dan 3 selesai:** 33 command menjadi 14 (lihat bagian 4). Test: `tests/commandLayout.test.js`.
- **Fase 4 (tampilan) digantikan** oleh identitas Panda.in di bagian 5.
