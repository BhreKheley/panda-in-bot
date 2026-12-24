# Handoff ke Fase 2

- Panel publik dibuat lewat `buildPandaPanel`. Pesan hasilnya tidak boleh ditambah `content` atau `embeds`.
- Embed untuk balasan pribadi, log, dan panel pengaturan tetap lewat `buildPandaEmbed`.
- Kartu baru cukup menambah baris data di `GUIDE_CARDS`, atau memakai ulang pola kartu profil di `imageGenerator.js`.
- Cek Founder dan Admin selalu lewat `src/services/teamRoles.js`.
- Tindakan moderasi baru dicatat lewat `logModerationAction` supaya mendapat nomor kasus.
- Server tiruan untuk tes fitur ada di `tests/fase1.test.js` (`makeServer`).
- Masih ada teks "kamu" di fitur Fase 2 ke atas. Perbaiki saat fase fiturnya dikerjakan.
- Workflow `Docker Publish` dan `Restore Drill` dimatikan lewat setelan GitHub.
