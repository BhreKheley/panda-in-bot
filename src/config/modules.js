// Modul yang mati secara bawaan. Dinyalakan per server lewat /pengaturan > Nyala / Mati Modul.
// `commands` memuat awalan command, `components` memuat segmen pertama customId.

export const TOGGLE_MODULES = Object.freeze({
  circle: {
    label: 'Circle',
    description: 'Ruang privat untuk kelompok belajar',
    commands: ['circle', 'kelola circle'],
    components: ['circleRequest', 'circleReview', 'circleCreateModal'],
  },
  confession: {
    label: 'Menfess',
    description: 'Pesan tanpa nama. `/mod menfess` tetap bisa dipakai moderator saat modul ini mati',
    commands: ['menfess', 'kelola menfess'],
    components: ['confessOpen', 'confessReply', 'confessApprove', 'confessReject', 'confession_modal', 'confessReplyModal'],
  },
  birthday: {
    label: 'Ulang tahun',
    description: 'Catatan tanggal dan ucapan otomatis',
    commands: ['ultah', 'kelola ultah'],
    components: [],
  },
  verification: {
    label: 'Verifikasi',
    description: 'Tombol verifikasi dan verifikasi otomatis saat bergabung',
    commands: ['verify', 'kelola verifikasi'],
    components: ['verify_user'],
  },
});

export function isModuleEnabled(config, key) {
  return config?.modules?.[key] === true;
}

/** Modul pemilik command ("kelola circle panel" -> "circle"), atau null. */
export function moduleForCommand(commandName) {
  const name = `${String(commandName ?? '').trim().toLowerCase()} `;
  return Object.keys(TOGGLE_MODULES).find((key) => TOGGLE_MODULES[key].commands.some((prefix) => name.startsWith(`${prefix} `))) ?? null;
}

/** Modul pemilik komponen (segmen pertama customId), atau null. */
export function moduleForComponent(componentName) {
  return Object.keys(TOGGLE_MODULES).find((key) => TOGGLE_MODULES[key].components.includes(componentName)) ?? null;
}

export function moduleOffMessage(key) {
  return `Modul ${TOGGLE_MODULES[key].label} belum dinyalakan di server ini.`;
}
