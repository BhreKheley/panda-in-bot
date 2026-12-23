# Pajri, bot Discord Panda.in

Panda.in adalah komunitas belajar UTBK-SNBT 2027. Banyak anggotanya masih SMA. Pajri adalah maskotnya.

Baca `docs/SPEK-PAJRI.md` sebelum mengerjakan fitur. Status tiap fase dicatat di bagian bawah file itu.

## Aturan kerja
- Balas pemilik repo dalam Bahasa Indonesia santai. Panggil dia "Bre".
- Branch utama kerjaan: `pajri`. Kerjakan per fase, satu branch dan satu PR ke `pajri` per fase. Jangan lompat fase.
- Jangan push ke `main`. Isinya kode lama, dan push ke sana menjalankan `docker-publish.yml`.
- Kode dasar datang dari `bot-pacil` (branch `pacil-redesign`), turunan TitanBot berlisensi MIT. `LICENSE` dan nama pemegang hak ciptanya jangan dihapus.
- Pakai service yang sudah ada sebelum menulis yang baru: `services/ticket.js`, `services/leveling`, `services/voiceRoomService.js`, `services/customRoleService.js`, `services/inviteTracker.js`, `services/moderation`, `utils/imageGenerator.js`.
- Tes: `node --test`. Skrip `npm test` memakai `node --test tests/` yang gagal di Node 22; perbaiki di fase 0.
- Logika baru wajib punya tes. Semua tes harus lolos sebelum PR.
- Jangan pernah menulis, meminta, atau mencetak token. `DISCORD_TOKEN` dan rahasia lain diisi pemilik sendiri di `.env` atau di server.
- Jangan menjalankan bot ke server Panda.in Academy yang asli. Uji di server percobaan.

## Teks dan tampilan
- Ada dua macam teks:
  - **Pajri yang ngomong** (sambutan, naik level, permainan, streak, pengingat): pakai "gw" dan "lu". Jangan pakai aku, kamu, kalian, guys, atau sobat. Kalimat pendek, satu info per kalimat, nadanya datar dan ngantuk. Dia sesama pejuang PTN 2027, bukan guru dan bukan admin.
  - **Teks resmi** (aturan, peringatan, ban, tiket, izin, pengaturan): netral dan jelas, tanpa kata ganti orang kalau bisa, tanpa bercanda.
- Tiap kalimat harus utuh dan susunannya rapi. Tanpa emoji hiasan.
- Warna: `#6763E2` ungu, `#101239` tinta, `#C3BFF5` lavender, `#ECEBFC` latar muda, `#F5C443` kuning, `#D94848` merah.
- Font: Outfit (`assets/fonts`). Pose Pajri: `assets/pajri`. Contoh kartu: `docs/referensi/kartu`.
- Jangan memakai gambar, nama bot, ikon, atau kalimat dari server Cozy Castle. Yang ditiru cuma fungsinya.
