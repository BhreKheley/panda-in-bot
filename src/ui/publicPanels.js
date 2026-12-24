// Isi panel publik yang dipasang admin di channel. Dipakai command dan /pengaturan supaya teksnya tidak ganda.

import {
  getCachedGuideCard,
  renderConfessionGuideCard,
  renderLevelGuideCard,
  renderRulesGuideCard,
  renderServerStatsGuideCard,
  renderVoiceGuideCard,
} from '../utils/imageGenerator.js';
import { logger } from '../utils/logger.js';
import { buildPandaPanel, pandaButtons } from './panda.js';

/** Kartu untuk `buildPandaPanel`. Panel tetap terkirim tanpa gambar kalau kartunya gagal dibuat. */
export async function panelCard(name, render) {
  try {
    return { name: `${name}.png`, buffer: await getCachedGuideCard(`${name}-guide-card`, render) };
  } catch (error) {
    logger.warn(`Kartu panel ${name} gagal dibuat:`, error.message);
    return undefined;
  }
}

export function buildCirclePanel() {
  return buildPandaPanel({
    title: 'Circle',
    description:
      'Circle adalah ruang privat untuk kelompok belajar.\n\n' +
      'Tekan tombol di bawah untuk mengajukan Circle. Kelompok mendapat role, kategori, channel teks, dan channel suara sendiri.',
    fields: [
      { name: 'Aturan Circle', value: '• Channel hanya terlihat oleh anggota Circle.\n• Anggota baru ditambahkan lewat `/circle add`.\n• Satu orang hanya bisa memiliki satu Circle.' },
    ],
    rows: pandaButtons([{ id: 'circleRequest', label: 'Ajukan Circle', style: 'primary' }]),
  });
}

export async function buildConfessionPanel() {
  return buildPandaPanel({
    title: 'Menfess',
    description: 'Kirim salam, apresiasi, atau curhat lewat tombol di bawah. Nama pengirim tidak ditampilkan ke publik, tetapi moderator dapat melihatnya.',
    fields: [
      { name: 'Isi formulir', value: '• **Dari:** nama samaran, inisial, atau dikosongkan.\n• **Untuk:** orang atau kelompok yang dituju.\n• **Pesan:** isi menfess.' },
      { name: 'Aturan', value: 'Gunakan bahasa yang sopan. Pelecehan, penyebaran data pribadi, dan ujaran kebencian ditindak oleh moderator.' },
    ],
    card: await panelCard('menfess', renderConfessionGuideCard),
    rows: pandaButtons([{ id: 'confessOpen', label: 'Kirim menfess', style: 'primary' }]),
  });
}

export async function buildRulesPanel() {
  return buildPandaPanel({
    title: 'Aturan server Panda.in',
    description: 'Aturan ini berlaku untuk semua anggota.',
    fields: [
      {
        name: 'Etika komunitas',
        value:
          '• **Saling menghargai.** Jaga sopan santun kepada semua anggota.\n' +
          '• **Tanpa diskriminasi.** Perundungan, ujaran kebencian, pelecehan, dan provokasi SARA dilarang.\n' +
          '• **Jujur saat belajar.** Bocoran soal, joki, dan jual beli materi tanpa izin dilarang.',
      },
      {
        name: 'Ketertiban diskusi',
        value:
          '• **Pakai channel yang sesuai.** Bahas soal di channel belajar dan mengobrol di channel santai.\n' +
          '• **Jaga data pribadi.** Data orang lain tidak boleh disebarkan tanpa izin.\n' +
          '• **Tanpa spam.** Mention beruntun, link undangan, dan pesan berulang dilarang.',
      },
    ],
    card: await panelCard('aturan', renderRulesGuideCard),
  });
}

export async function buildVoiceGuidePanel() {
  return buildPandaPanel({
    title: 'Ruang suara sementara',
    description:
      '• Masuk ke channel pembuat ruang. Bot membuat ruang baru dan memindahkan anggota ke sana.\n' +
      '• Atur nama, kuota, dan kunci ruang lewat panel di chat ruang tersebut.\n' +
      '• Ruang dihapus otomatis saat semua orang sudah keluar.',
    card: await panelCard('ruang-suara', () => renderVoiceGuideCard()),
  });
}

export async function buildLevelGuidePanel() {
  return buildPandaPanel({
    title: 'Level dan XP',
    description:
      'Setiap pesan di channel diskusi memberi XP. XP menentukan level dan posisi di papan peringkat.\n\n' +
      '• `/level rank` menampilkan kartu level.\n' +
      '• `/level top` menampilkan sepuluh anggota teratas.',
    card: await panelCard('level', renderLevelGuideCard),
  });
}

export async function buildServerStatsPanel() {
  return buildPandaPanel({
    title: 'Statistik server',
    description: 'Channel statistik menampilkan jumlah anggota dan diperbarui otomatis. Channel itu terkunci dan hanya untuk dilihat.',
    card: await panelCard('statistik', renderServerStatsGuideCard),
  });
}
