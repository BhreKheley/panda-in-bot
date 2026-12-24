# Fase 1: fondasi, sambutan, tiket, moderasi, jebakan

## Yang dibuat
- **Panel publik:** `buildPandaPanel` di `src/ui/panda.js`, isinya di `src/ui/publicPanels.js`.
- **Kartu:** `src/utils/imageGenerator.js` ditulis ulang dengan latar dan pose yang disimpan.
- **Tim inti:** `src/services/teamRoles.js`, dipilih lewat `/pengaturan` > Tim inti.
- **Tiket:** `src/services/ticket.js`. Satu tiket terbuka per jenis, dan channel hanya dihapus setelah transkrip terkirim.
- **Moderasi:** eskalasi dua tingkat, DM alasan, dan nomor kasus untuk semua tindakan `/mod`.
- **Jebakan:** `src/services/trapService.js` dan panelnya. Pengecualian ada di fungsi murni `trapExemption`.

## Tambahan di luar ADR-002
- Jebakan baru bisa nyala setelah pesan peringatan terpasang dan cara banding diisi.
- Channel bawaan onboarding dicek ke Discord sebelum jebakan nyala.
- Mengganti channel jebakan mematikannya. Mematikan jebakan boleh dilakukan Administrator, bukan hanya Founder.
- Pemegang izin Administrator ikut kebal.
- Daftar abaikan log tidak berlaku untuk tindakan moderasi.

## Bug lama yang diperbaiki
- `/mod warn` tidak pernah menjalankan eskalasi, dan `/mod cases` selalu kosong.
- Nomor kasus bisa kembar kalau dua tindakan terjadi bersamaan.

## Batas yang diketahui
- Bot belum pernah dijalankan ke Discord. Pengujian memakai server tiruan.
- Transkrip hanya menyimpan nama dan tautan lampiran. Tautannya mati setelah channel dihapus.
- Panel yang sudah terpasang dalam bentuk embed harus dipasang ulang.
- Belum ada tombol untuk menghapus satu peringatan.
