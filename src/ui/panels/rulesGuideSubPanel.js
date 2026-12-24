import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import { buildPandaEmbed } from '../panda.js';
import { applyGuideOverride, getGuideOverrides } from '../../services/guideService.js';

export const GUIDE_PAGES = {
  server: {
    title: 'Panduan Server Panda.in',
    description:
      'Panda.in adalah komunitas belajar untuk persiapan UTBK-SNBT 2027.\n\n' +
      '• **Tujuan server:** Tempat belajar bareng, membahas soal, dan saling mengingatkan jadwal.\n' +
      '• **Mulai dari mana:** Baca tata tertib, ambil role yang sesuai, lalu buka channel belajar.\n' +
      '• **Bertanya:** Tulis soal, langkah yang sudah dicoba, dan bagian yang belum jelas.',
    tone: 'panel',
  },
  roles: {
    title: 'Panduan Role',
    description:
      'Role menentukan akses channel dan pengingat yang diterima.\n\n' +
      '• **Mengambil role:** Buka channel pilihan role, lalu pilih yang sesuai.\n' +
      '• **Melepas role:** Pilih role yang sama sekali lagi.\n' +
      '• **Role tim:** Role staf dan moderator hanya diberikan oleh admin.',
    tone: 'accent',
  },
  voice: {
    title: 'Panduan Ruang Suara',
    description:
      'Ruang suara sementara dapat dibuat oleh semua anggota.\n\n' +
      '• **Membuat ruang:** Masuk ke channel suara pembuat ruang. Bot membuat ruang baru dan memindahkan anggota ke sana.\n' +
      '• **Mengatur ruang:** Pemilik ruang dapat mengunci, mengganti nama, dan membatasi jumlah orang lewat panel di chat ruang.\n' +
      '• **Penghapusan:** Ruang dihapus otomatis setelah kosong.',
    tone: 'panel',
  },
  ticket: {
    title: 'Panduan Tiket Bantuan',
    description:
      'Tiket dipakai untuk kendala teknis, bantuan moderator, dan laporan pelanggaran.\n\n' +
      '• Buka tiket lewat tombol di channel bantuan.\n' +
      '• Jelaskan masalahnya dengan rinci dan sertakan bukti bila ada.\n' +
      '• Isi tiket hanya dapat dibaca oleh pembuat tiket dan tim staf.',
    tone: 'accent',
  },
  bot: {
    title: 'Panduan Fitur Pajri',
    description:
      'Command yang sering dipakai:\n\n' +
      '• `/level rank`: melihat level dan XP.\n' +
      '• `/musik play <lagu>`: memutar musik di channel suara.\n' +
      '• `/panda bantuan`: melihat semua command.\n' +
      '• `/panda panduan`: membuka panduan ini lagi.',
    tone: 'panel',
  },
};

export function renderRulesGuidePublicEmbed(category = 'server', overrides = {}) {
  const key = GUIDE_PAGES[category] ? category : 'server';
  const page = applyGuideOverride(GUIDE_PAGES[key], overrides[key]);

  const embed = buildPandaEmbed({
    title: page.title,
    description: page.description,
    tone: page.tone,
    footer: 'Panduan Interaktif',
  });

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('guideMenuSelect')
    .setPlaceholder('Pilih topik panduan yang ingin dibaca...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Navigasi Server')
        .setDescription('Channel penting & pengenalan Panda.in')
        .setValue('server')
        .setEmoji('🗺️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Role')
        .setDescription('Cara mengambil dan melepas role')
        .setValue('roles')
        .setEmoji('🎭'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Ruang Suara')
        .setDescription('Cara membuat dan mengatur ruang')
        .setValue('voice')
        .setEmoji('🔊'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Tiket & Moderasi')
        .setDescription('Cara lapor kendala & hubungi pengurus')
        .setValue('ticket')
        .setEmoji('🎫'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Daftar Fitur Bot')
        .setDescription('Command yang sering dipakai')
        .setValue('bot')
        .setEmoji('🤖')
    );

  const row = new ActionRowBuilder().addComponents(selectMenu);
  return { embeds: [embed], components: [row] };
}

export async function renderRulesGuideSubPanel(client, guild, { notice = null } = {}) {
  const overrides = await getGuideOverrides(client, guild.id);
  const edited = Object.keys(overrides).filter((k) => GUIDE_PAGES[k]);
  const embed = buildPandaEmbed({
    title: '📜 Sub-Panel: Rules & Interactive Guide',
    description:
      (notice ? `${notice}\n\n` : '') +
      'Kelola panduan interaktif dan tata tertib server.\n\n' +
      'Gunakan tombol di bawah untuk memasang pesan embed peraturan resmi (Community Guidelines & Server Etiquette) atau panel panduan interaktif.',
    tone: 'accent',
    fields: [
      {
        name: '🛡️ Tata Tertib (Rules)',
        value: 'Terbagi menjadi 2 pilar:\n1. **Community Guidelines** (Saling menghargai, anti-SARA, kejujuran belajar).\n2. **Server Etiquette** (Gunakan channel sesuai topik, hargai privasi, no spam/doxxing).',
        inline: false,
      },
      {
        name: '✏️ Halaman yang Disesuaikan',
        value: edited.length ? edited.map((k) => `• ${GUIDE_PAGES[k].title}`).join('\n') : 'Belum ada — semua halaman memakai isi bawaan.',
        inline: false,
      },
      {
        name: '📖 Interactive Guide',
        value: 'Embed yang dapat diganti topiknya secara dinamis via StringSelectMenu (Server, Roles, Voice, Ticket, Bot).',
        inline: false,
      },
    ],
    footer: 'Panda.in',
  });

  const editor = new StringSelectMenuBuilder()
    .setCustomId('setup:guide:edit')
    .setPlaceholder('Edit isi halaman panduan…')
    .addOptions(Object.entries(GUIDE_PAGES).map(([value, page]) => new StringSelectMenuOptionBuilder()
      .setLabel(page.title.slice(0, 100)).setValue(value).setDescription(overrides[value] ? 'Sudah disesuaikan' : 'Isi bawaan')));
  const editorRow = new ActionRowBuilder().addComponents(editor);

  const buttonRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('setup:act:deploy_rules')
      .setLabel('Pasang Embed Rules')
      .setEmoji('📜')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('setup:act:deploy_guide')
      .setLabel('Pasang Interactive Guide')
      .setEmoji('📖')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('setup:back')
      .setLabel('Menu Utama')
      .setEmoji('🔙')
      .setStyle(ButtonStyle.Primary)
  );

  return {
    embeds: [embed],
    components: [editorRow, buttonRow],
  };
}

