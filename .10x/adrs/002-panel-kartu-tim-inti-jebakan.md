# ADR-002: Panel Components V2, mesin kartu, tim inti, dan channel jebakan

**Status:** Accepted
**Date:** 2026-12-24
**Feature:** fase-1-fondasi

## Context
Fase 1 meminta tampilan panel yang seragam, kartu baru, tiket tiga jenis, eskalasi peringatan, dan channel jebakan. Kode lama membuat embed di tiap fitur, menggambar tiap kartu dengan kode sendiri (sekitar 2.700 baris), dan hanya mengenal satu role staf tiket. Channel jebakan bisa salah mem-ban orang, jadi siapa yang kebal harus jelas dan bisa diuji.

## Decision
1. **Panel publik** dibuat oleh `buildPandaPanel` di `src/ui/panda.js`. Hasilnya satu `ContainerBuilder` berisi judul, penjelasan, garis pemisah, gambar, dan tombol, lengkap dengan flag `IsComponentsV2`. Embed tetap dipakai untuk balasan pribadi, log, dan panel pengaturan.
2. **Kartu** memakai satu mesin gambar. Latar dan pose dirender sekali per tata letak lalu disimpan sebagai kanvas. Kartu panduan hanya baris data (judul, penjelasan, pose).
3. **Tim inti** disimpan sebagai `founderRoleId` dan `adminRoleId` di konfigurasi server. Modul `src/services/teamRoles.js` menjadi satu-satunya penentu Founder dan Admin untuk tiket dan jebakan. `ticketStaffRoleId` tidak dipakai lagi. Hanya pemilik server atau Founder yang bisa mengubah kedua role itu.
4. **Channel jebakan** berdiri di `src/services/trapService.js` dengan satu fungsi murni `trapExemption` yang memutuskan siapa yang kebal. Jebakan tidak bisa dinyalakan sebelum role Founder, role Admin, channel log moderasi, dan izin bot lengkap. Kalau data tidak bisa dibaca, bot memilih tidak mem-ban.
5. **Penghapusan tiket** menunggu transkrip benar-benar terkirim. Kalau gagal, channel tidak dihapus.

## Alternatives Considered
| Alternative | Why Not |
|-------------|---------|
| Tetap memakai embed untuk panel publik | Spesifikasi meminta Components V2, dan embed tidak bisa memuat tombol di dalam bingkai. |
| Merender kartu dengan browser seperti `buat.py` | Terlalu berat untuk server kecil. |
| Mengenali Founder dan Admin dari nama role | Nama role bisa ditiru atau diganti. |
| Menyalakan jebakan lalu memeriksa syaratnya saat ada pesan | Risiko salah ban muncul di saat yang paling buruk. |

## Consequences
- Panel lama berbentuk embed tidak diperbarui otomatis. Panda.in mulai dari server baru, jadi panel cukup dipasang ulang.
- Tes kartu lama yang mengunci ukuran 800 piksel ikut diganti.
- Batas pesan Components V2 adalah 40 komponen dan 4.000 karakter per pesan. Helper memotong teks yang terlalu panjang.
