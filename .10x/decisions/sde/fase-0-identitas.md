# Fase 0: yang dikerjakan

- Rename identitas di kode, teks, warna, command, Docker, dan dokumen.
- SSO, NPM, angkatan, dan Caddy dihapus beserta tesnya.
- Saklar modul per server, dengan tes di `tests/modules.test.js`.

## Di luar rencana awal
- Role tamu dulu hanya dilepas lewat alur SSO. Sekarang `verifyUser` yang melepasnya, supaya pengaturan di panel tetap berfungsi.
- Panel verifikasi dibuat di satu tempat (`src/ui/verificationPanel.js`); sebelumnya ada tiga salinan.
- Tombol menfess dari `/pengaturan` memakai customId tanpa handler (`confession:open`). Sekarang memakai `confessOpen`.
- Emoji di kartu gambar dibuang karena tampil sebagai kotak kosong.

## Pemeriksaan
- Tes otomatis lolos semua. Bot belum dijalankan ke server Discord.
- Keamanan: endpoint web tinggal `/`, `/health`, dan `/ready`. Saklar modul hanya bisa diubah Administrator, dan nama modul dari tombol dicocokkan dengan daftar tetap.
