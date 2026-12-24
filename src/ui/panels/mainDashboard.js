// Dashboard utama /pengaturan. Satu menu untuk semua modul; sub-panel dirender dengan interaction.update().

import { ActionRowBuilder, StringSelectMenuBuilder } from 'discord.js';
import { botConfig } from '../../config/bot.js';
import { buildPandaEmbed } from '../panda.js';

export const SETUP_MENU_ID = 'setup:menu';
export const SETUP_BACK_ID = 'setup:back';
export const setupActionId = (action) => `setup:act:${action}`;

/**
 * Daftar modul. kind 'panel' = sub-panel milik components/panels,
 * kind 'hub' = tampilan di configHub (view = nama view hub).
 */
export const SETUP_MODULES = Object.freeze([
  { value: 'team', kind: 'panel', emoji: '🧭', label: 'Tim inti', description: 'Role Founder dan Admin' },
  { value: 'modules', kind: 'panel', emoji: '🔌', label: 'Nyala / Mati Modul', description: 'Circle, menfess, ulang tahun, dan verifikasi' },
  { value: 'welcome', kind: 'panel', emoji: '👋', label: 'Welcome System', description: 'Pesan sambutan untuk anggota baru' },
  { value: 'verification', kind: 'panel', emoji: '✅', label: 'Verifikasi', description: 'Tombol verifikasi dan role terverifikasi' },
  { value: 'ticket', kind: 'panel', emoji: '🎫', label: 'Tiket', description: 'Tiket bantuan, laporan, dan saran' },
  { value: 'birthday', kind: 'panel', emoji: '🎂', label: 'Birthday System', description: 'Pengumuman ultah, role spesial, & kartu ucapan' },
  { value: 'leveling', kind: 'panel', emoji: '📊', label: 'Leveling & Keaktifan', description: 'XP obrolan, kartu rank, & papan peringkat' },
  { value: 'confession', kind: 'panel', emoji: '💌', label: 'Confession & Menfess', description: 'Menfess anonim, review moderator, & thread' },
  { value: 'jtc', kind: 'panel', emoji: '🎙️', label: 'Join to Create', description: 'Ruang voice mandiri sementara & panel pemilik' },
  { value: 'serverstats', kind: 'panel', emoji: '📈', label: 'Server Stats & Counter', description: 'Channel penghitung jumlah anggota' },
  { value: 'rules', kind: 'panel', emoji: '📜', label: 'Rules & Guide', description: 'Tata tertib dan panduan interaktif server' },
  { value: 'booster', kind: 'panel', emoji: '🎭', label: 'Booster Perks', description: 'Custom role hadiah Server Booster' },
  { value: 'music', kind: 'panel', emoji: '🎶', label: 'Music Bot Status', description: 'Status bot musik: tersedia, dipakai, offline' },
  { value: 'circle', kind: 'panel', emoji: '👥', label: 'Circle Manager', description: 'Ruang privat untuk kelompok belajar' },
  { value: 'moderation', kind: 'panel', emoji: '🛡️', label: 'Moderasi', description: 'Channel mod-logs, DM alasan, dan eskalasi peringatan' },
  { value: 'trap', kind: 'panel', emoji: '🪤', label: 'Channel jebakan', description: 'Ban otomatis untuk akun spam' },
  { value: 'sticky', kind: 'hub', view: 'sticky', emoji: '📌', label: 'Sticky Message', description: 'Pesan yang selalu muncul di bawah channel' },
  { value: 'perm', kind: 'hub', view: 'perm', emoji: '🔐', label: 'Izin Command', description: 'Role, channel, dan cooldown per command' },
  { value: 'access', kind: 'hub', view: 'access', emoji: '🚦', label: 'Aktif / Nonaktif Command', description: 'Matikan atau hidupkan command per kategori' },
  { value: 'other', kind: 'hub', view: 'other', emoji: '🧰', label: 'Fitur Lainnya', description: 'Logging, status, dan konfigurasi server' },
]);

export function renderMainDashboard(guild, { notice } = {}) {
  const embed = buildPandaEmbed({
    title: 'Pusat Pengaturan Pajri',
    icon: '🏛️',
    description: [
      `Atur semua fitur bot untuk **${guild?.name ?? 'server ini'}** dari satu tempat.`,
      'Pilih modul di menu bawah. Panel akan berganti tanpa membuat pesan baru.',
    ].join('\n'),
    tone: 'accent',
    fields: SETUP_MODULES.map((m) => ({ name: `${m.emoji} ${m.label}`, value: m.description, inline: true })),
    thumbnail: botConfig.embeds?.logo || undefined,
  });

  const menu = new StringSelectMenuBuilder()
    .setCustomId(SETUP_MENU_ID)
    .setPlaceholder('Pilih modul yang mau diatur…')
    .addOptions(SETUP_MODULES.map((m) => ({
      label: m.label, value: m.value, emoji: m.emoji, description: m.description,
    })));

  return {
    content: notice ?? '',
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(menu)],
  };
}
