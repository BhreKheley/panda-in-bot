import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  UserSelectMenuBuilder,
} from 'discord.js';
import { buildPandaEmbed, buildPandaPanel } from '../panda.js';
import { MAX_TRACKED_BOTS, getTrackedBotIds } from '../../services/musicTrackerService.js';

const MUSIC_BOT_KEYWORDS = ['jockie', 'flavi', 'lofi', 'rythm', 'fredboat', 'chip', 'groovy', 'music'];

/**
 * Daftar bot musik: prioritas ID eksplisit (opsi `musicBotIds` atau env MUSIC_BOT_IDS, dipisah koma),
 * cadangan: tebakan dari nama. Bot sedang di voice = In Use; presence 'offline' eksplisit = Offline;
 * selain itu Available (presence hanya tersedia bila intent GuildPresences aktif).
 */
export function getMusicBotsStatus(guild, musicBotIds = []) {
  const ids = new Set([...(musicBotIds ?? []), ...(process.env.MUSIC_BOT_IDS ?? '').split(',')].map((v) => String(v).trim()).filter(Boolean));
  const botMembers = guild.members.cache.filter((m) => m.user.bot && m.id !== guild.client.user.id);
  const detectedMusicBots = [];

  for (const [, member] of botMembers) {
    const username = member.user.username.toLowerCase();
    const isCandidate = ids.size > 0 ? ids.has(member.id) : MUSIC_BOT_KEYWORDS.some((k) => username.includes(k));
    if (!isCandidate) continue;

    const voiceChannel = member.voice?.channel;
    let status = 'available';
    if (voiceChannel) status = 'in_use';
    else if (member.presence?.status === 'offline') status = 'offline';

    detectedMusicBots.push({ id: member.id, name: member.user.username, status, channelName: voiceChannel?.name ?? '' });
  }
  return detectedMusicBots;
}

function musicStatusContent(guild, botIds) {
  const bots = getMusicBotsStatus(guild, botIds);
  const label = { in_use: 'Dipakai', available: 'Tersedia', offline: 'Mati' };
  const lines = bots.map((b) => `• **${b.name}**: ${label[b.status]}${b.channelName ? ` di ${b.channelName}` : ''}`);
  return {
    title: 'Status bot musik',
    description: 'Status bot musik di channel suara server ini.',
    tone: 'accent',
    fields: [
      { name: 'Bot musik', value: lines.join('\n') || 'Belum ada bot musik yang dipantau. Admin dapat memilih bot lewat `/pengaturan`.' },
      { name: 'Musik dari Pajri', value: 'Musik juga bisa diputar dengan `/musik play`.' },
    ],
  };
}

export const renderMusicStatusEmbed = (guild, botIds = []) => buildPandaEmbed(musicStatusContent(guild, botIds));
export const renderMusicStatusPanel = (guild, botIds = []) => buildPandaPanel(musicStatusContent(guild, botIds));

export async function renderMusicSubPanel(client, guild) {
  const botIds = await getTrackedBotIds(client, guild.id);
  if (botIds.length) await guild.members.fetch({ user: botIds }).catch(() => {});
  const embed = renderMusicStatusEmbed(guild, botIds);
  const picker = new UserSelectMenuBuilder()
    .setCustomId('setup:music:bots')
    .setPlaceholder('Pilih bot musik yang dipantau (maks. 10)')
    .setMinValues(0)
    .setMaxValues(MAX_TRACKED_BOTS);
  if (botIds.length) picker.setDefaultUsers(botIds.slice(0, MAX_TRACKED_BOTS));
  const pickerRow = new ActionRowBuilder().addComponents(picker);


  const buttonRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('setup:act:deploy_music_tracker')
      .setLabel('Pasang Tracker Publik')
      .setEmoji('📌')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('setup:act:refresh_music_panel')
      .setLabel('Refresh Status')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('setup:back')
      .setLabel('🔙 Back to Main Menu')
      .setStyle(ButtonStyle.Primary)
  );

  return {
    embeds: [embed],
    components: [pickerRow, buttonRow],
  };
}
