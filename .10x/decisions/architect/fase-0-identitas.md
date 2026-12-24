# Fase 0: identitas Panda.in

- Nama di kode ikut berganti (`src/ui/panda.js`, `/panda`, `/pengaturan`), bukan hanya teks yang terlihat.
- Verifikasi SSO UI, NPM, dan nama angkatan dihapus. `/verify` tetap ada sebagai verifikasi satu tombol.
- Caddy dihapus karena hanya melayani callback SSO. `/health` dan `/ready` tetap ada untuk pemeriksaan lokal.
- Nama dan user database bawaan menjadi `pajri`. Tidak ada jalur migrasi dari database lama; Panda.in mulai dari database kosong.
- Kartu gambar hanya diganti teks dan warnanya. Rancangan baru dikerjakan di Fase 1.
- Saklar modul: lihat ADR-001.
