# ADR-001: Saklar modul per server

**Status:** Accepted
**Date:** 2026-12-24
**Feature:** fase-0-identitas

## Context
Circle, menfess, ulang tahun, dan verifikasi harus mati secara bawaan di Panda.in. Keempatnya punya pola nyala/mati yang berbeda: circle dan ulang tahun tidak punya saklar sama sekali, sedangkan `features` di `src/config/bot.js` berlaku global dan kategorinya terlalu lebar (`community` juga memuat custom role, booster, dan staff).

## Decision
Simpan satu objek `modules` di konfigurasi server. Fungsi `isModuleEnabled(config, key)` di `src/config/modules.js` menjadi satu-satunya penentu. Nilai yang belum diisi berarti mati. Pemeriksaan dilakukan di pintu masuk: command, komponen (tombol, menu, modal), dan jadwal ulang tahun. Saklarnya ada di `/pengaturan`, dan panel pengaturan modul tetap bisa dibuka saat modulnya mati.

## Alternatives Considered
| Alternative | Why Not |
|-------------|---------|
| Memakai `disabledCommands` yang sudah ada | Hanya menutup command. Tombol lama dan jadwal otomatis tetap jalan. |
| Flag `enabled` terpisah di tiap fitur | Empat tempat berbeda untuk satu keputusan, dan mudah terlewat. |

## Consequences
- Modul baru cukup ditambahkan ke satu daftar.
- Menfess dan verifikasi tetap punya pengaturan `enabled` sendiri. Keduanya jalan hanya bila modul dan pengaturan itu sama-sama aktif.
