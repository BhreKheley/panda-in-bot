# Fase 1: fondasi, sambutan, tiket, moderasi

Keputusan utama ada di ADR-002.

- **Tiket:** jenis disimpan di `ticketData.type` (`bantuan`, `report`, `suggestion`). Satu tiket terbuka per orang per jenis. Tiket yang channel-nya sudah hilang tidak ikut dihitung.
- **Moderasi:** eskalasi punya dua tingkat (`timeoutAt`/`timeoutMinutes` dan `timeout2At`/`timeout2Minutes`) dan aktif sejak awal. Yang dihitung hanya peringatan aktif.
- **Log moderasi:** memakai tujuan `audit` di `loggingService`. Pilihan channel-nya ada di panel moderasi.
- **Jebakan:** ban lewat `guild.members.ban` dengan `deleteMessageSeconds: 3600`. Tombol batal memeriksa ulang peran penekan di server, bukan hanya menyembunyikan tombol.

## Kegagalan yang dipikirkan
- Pengguna mengirim beberapa pesan cepat di channel jebakan: diproses sekali.
- DM ditolak: ban tetap jalan, dan log mencatat DM gagal.
- Ban ditolak Discord: log mencatat kegagalan, tanpa tombol batal.
- Klik ganda pada tombol tiket: dikunci per orang per jenis.
