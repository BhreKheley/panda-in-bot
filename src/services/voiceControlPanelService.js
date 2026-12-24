import { ActionRowBuilder, StringSelectMenuBuilder, VideoQualityMode } from 'discord.js';
import { buildPandaPanel, pandaButtons, pandaId } from '../ui/panda.js';
import { formatLimit, normalizeRoomRecord, regionLabel } from './voiceRoomLogic.js';
import { renderVoiceGuideCard } from '../utils/imageGenerator.js';
import { logger } from '../utils/logger.js';

const MAX_MENTIONS = 10;

function mentionList(ids) {
  if (!ids.length) return '—';
  const shown = ids.slice(0, MAX_MENTIONS).map((id) => `<@${id}>`).join(' ');
  return ids.length > MAX_MENTIONS ? `${shown} +${ids.length - MAX_MENTIONS}` : shown;
}

/** Panel kontrol ruang voice. Hanya membaca properti `channel` dan `record`. */
export async function buildVoicePanel(channel, rawRecord, { ownerPresent = true } = {}) {
  const room = normalizeRoomRecord(rawRecord);
  const fullVideo = channel.videoQualityMode === VideoQualityMode.Full;

  const content = {
    title: 'Kontrol ruang suara',
    tone: 'panel',
    description: ownerPresent
      ? `Ruang ini dikelola <@${room.ownerId}>. Pakai tombol di bawah untuk mengatur ruang.`
      : 'Pemilik sedang tidak ada di ruang. Siapa pun yang ada di sini bisa menekan **Klaim** untuk jadi pemilik baru.',
    fields: [
      { name: 'Akses', value: `${room.locked ? 'Terkunci' : 'Terbuka'}, ${room.hidden ? 'tersembunyi' : 'terlihat'}` },
      { name: 'Kapasitas', value: formatLimit(channel.userLimit) },
      { name: 'Kualitas', value: `${Math.round((channel.bitrate || 0) / 1000)} kbps, video ${fullVideo ? '720p' : 'otomatis'}` },
      { name: 'Region', value: regionLabel(channel.rtcRegion) },
      { name: 'Status ruang', value: room.status || '—' },
      { name: 'Diizinkan', value: mentionList(room.allowed) },
      { name: 'Diblokir', value: mentionList(room.blocked) },
    ],
    note: 'Hanya pemilik atau pengurus yang bisa mengubah.',
  };

  const id = (action) => pandaId('voiceControl', action, channel.id);
  const rows = pandaButtons([
    { id: id('lock'), label: room.locked ? 'Buka' : 'Kunci', emoji: room.locked ? '🔓' : '🔒', style: room.locked ? 'success' : 'secondary' },
    { id: id('hide'), label: room.hidden ? 'Tampilkan' : 'Sembunyikan', emoji: room.hidden ? '👁️' : '🙈', style: 'secondary' },
    { id: id('rename'), label: 'Nama', emoji: '✏️', style: 'primary' },
    { id: id('limit'), label: 'Batas', emoji: '👥', style: 'primary' },
    { id: id('bitrate'), label: 'Bitrate', emoji: '🎚️', style: 'primary' },
    { id: id('video'), label: fullVideo ? 'Video 720p' : 'Video Auto', emoji: '🎥', style: 'secondary' },
    { id: id('region'), label: 'Region', emoji: '🌐', style: 'secondary' },
    { id: id('status'), label: 'Status', emoji: '📝', style: 'secondary' },
    { id: id('claim'), label: 'Klaim', emoji: '👑', style: ownerPresent ? 'secondary' : 'success', disabled: ownerPresent },
  ]);

  const userMenu = new StringSelectMenuBuilder()
    .setCustomId(pandaId('voiceMenu', 'user', channel.id))
    .setPlaceholder('Kelola pengguna…')
    .addOptions(
      { label: 'Izinkan pengguna', value: 'allow', emoji: '✅', description: 'Boleh masuk walau ruang terkunci atau tersembunyi' },
      { label: 'Blokir pengguna', value: 'block', emoji: '⛔', description: 'Tidak bisa melihat atau masuk ke ruang' },
      { label: 'Cabut izin atau blokir', value: 'reset', emoji: '♻️', description: 'Kembalikan ke aturan umum ruang' },
      { label: 'Keluarkan dari ruang', value: 'kick', emoji: '🚪', description: 'Putuskan koneksi suaranya sekarang' },
      { label: 'Serahkan kepemilikan', value: 'transfer', emoji: '👑', description: 'Jadikan orang lain pemilik ruang' },
    );

  let card;
  try {
    card = { name: 'ruang-suara.png', buffer: await renderVoiceGuideCard({ channelName: channel.name }) };
  } catch (error) {
    logger.warn('Kartu ruang suara gagal dibuat:', error.message);
  }
  return buildPandaPanel({ ...content, card, rows: [...rows, new ActionRowBuilder().addComponents(userMenu)] });
}

/** Posting panel awal di chat ruang voice. Mengembalikan pesan agar ID-nya bisa disimpan. */
export async function postVoiceControlPanel(voiceChannel, owner, triggerChannel, record = { ownerId: owner.id }) {
  if (!voiceChannel || typeof voiceChannel.send !== 'function') return null;
  return voiceChannel.send(await buildVoicePanel(voiceChannel, { ...record, ownerId: owner.id }, { ownerPresent: true }));
}
