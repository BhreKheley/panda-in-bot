// Channel jebakan: siapa pun yang mengirim pesan di channel itu langsung diban, kecuali yang kebal.
// Kalau datanya tidak lengkap atau tidak terbaca, bot memilih tidak mem-ban.

import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { getGuildConfig } from './config/guildConfig.js';
import { EVENT_TYPES, isEventEnabled, resolveLogChannel } from './loggingService.js';
import { isFounder, isTeamMember } from './teamRoles.js';
import { buildPandaEmbed, buildPandaPanel, pandaButtons } from '../ui/panda.js';
import { panelCard } from '../ui/publicPanels.js';
import { renderTrapGuideCard } from '../utils/imageGenerator.js';
import { logModerationAction } from '../utils/moderation.js';
import { logger } from '../utils/logger.js';

const DELETE_MESSAGE_SECONDS = 3600;
const BURST_WINDOW_MS = 60_000;
const BAN_REASON = 'Mengirim pesan di channel jebakan.';
const handled = new Set(); // satu orang diproses sekali walau pesannya beruntun

/** Alasan seseorang kebal dari jebakan, atau null kalau pesannya harus ditindak. */
export function trapExemption(message, member, config) {
  if (message.webhookId) return 'webhook';
  if (message.author.bot) return 'bot';
  if (message.system) return 'pesan sistem Discord';
  if (message.author.id === message.guild.ownerId) return 'pemilik server';
  if (!member) return 'data anggota tidak terbaca';
  if (isFounder(member, config)) return 'Founder';
  if (isTeamMember(member, config)) return 'Admin';
  if (member.permissions?.has(PermissionFlagsBits.Administrator)) return 'Administrator server';
  return null;
}

/** Hal yang masih kurang sebelum jebakan boleh bekerja, atau null. Dicek saat dinyalakan dan setiap ada pesan masuk. */
export function trapProblem(guild, config) {
  const { channelId, messageId, appeal } = config.trap ?? {};
  const me = guild.members.me;
  const can = (channel, permissions) => Boolean(me && channel?.permissionsFor?.(me)?.has(permissions));

  for (const [label, roleId] of [['Founder', config.founderRoleId], ['Admin', config.adminRoleId]]) {
    if (!roleId || !guild.roles.cache.has(roleId)) return `Role ${label} belum dipilih di panel Tim inti.`;
  }
  const channel = guild.channels.cache.get(channelId);
  if (!channel) return 'Channel jebakan belum dipilih.';
  if (!can(channel, [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles])) {
    return 'Bot butuh izin melihat channel, mengirim pesan, dan mengirim lampiran di channel jebakan.';
  }
  if (!me.permissions.has(PermissionFlagsBits.BanMembers)) return 'Bot belum punya izin Ban Members.';
  const logs = guild.channels.cache.get(resolveLogChannel(config, 'audit'));
  if (logs?.type !== ChannelType.GuildText || !isEventEnabled(config, EVENT_TYPES.MODERATION_BAN)) {
    return 'Channel mod-logs belum diatur di panel Moderasi, atau catatan ban dimatikan.';
  }
  if (logs.id === channel.id) return 'Channel jebakan tidak boleh sama dengan mod-logs.';
  if (!can(logs, [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    return 'Bot tidak bisa menulis di channel mod-logs.';
  }
  if (!appeal) return 'Cara mengajukan banding belum diisi.';
  if (!messageId) return 'Pesan peringatan belum dipasang di channel jebakan.';
  return null;
}

/** Channel bawaan onboarding dilihat semua anggota baru, jadi jebakan dilarang ada di sana. */
export async function onboardingProblem(guild, channelId) {
  const onboarding = await guild.fetchOnboarding().catch(() => null);
  if (!onboarding) return 'Setelan onboarding tidak terbaca. Coba lagi sebentar lagi.';
  return onboarding.enabled && onboarding.defaultChannels.has(channelId)
    ? 'Channel ini termasuk channel bawaan onboarding. Keluarkan dulu dari Pengaturan Server, bagian Onboarding.'
    : null;
}

export async function buildTrapPanel() {
  return buildPandaPanel({
    title: 'Jangan kirim pesan di channel ini',
    description:
      'Channel ini dibuat untuk menjaring akun spam. Siapa pun yang mengirim pesan di sini langsung diban. ' +
      'Pesannya selama satu jam terakhir ikut dihapus.',
    fields: [{
      name: 'Do not send messages in this channel',
      value: 'This channel exists to catch spam accounts. Anyone who posts here is banned immediately. Their messages from the last hour are also deleted.',
    }],
    card: await panelCard('trap', renderTrapGuideCard),
    tone: 'error',
  });
}

/** Mengembalikan true kalau pesan ada di channel jebakan, supaya fitur lain tidak ikut memprosesnya. */
export async function handleTrapMessage(message, client) {
  const { guild, author, channel } = message;
  const config = await getGuildConfig(client, guild.id);
  const trap = config.trap;
  if (!trap?.enabled || !trap.channelId) return false;
  const trapped = message.channelId === trap.channelId || (channel?.isThread?.() && channel.parentId === trap.channelId);
  if (!trapped) return false;

  const member = message.member ?? await guild.members.fetch(author.id).catch(() => null);
  const exemption = trapExemption(message, member, config);
  if (exemption) {
    logger.info(`Jebakan di ${guild.id}: ${author.id} dilewati (${exemption}).`);
    return true;
  }
  const problem = trapProblem(guild, config);
  if (problem) {
    logger.warn(`Jebakan di ${guild.id} tidak bekerja: ${problem}`);
    return true;
  }

  const key = `${guild.id}:${author.id}`;
  if (handled.has(key)) return true;
  handled.add(key);
  setTimeout(() => handled.delete(key), BURST_WINDOW_MS).unref();

  await banTrapped({ guild, member, client, appeal: trap.appeal });
  return true;
}

async function banTrapped({ guild, member, client, appeal }) {
  const { user } = member;
  const log = (action, reason, dm, components) => logModerationAction({ client, guild, components, event: {
    action, reason, target: `${user.tag} (${user.id})`, executor: `${client.user.tag} (otomatis)`,
    metadata: { userId: user.id, moderatorId: client.user.id, dm },
  } });

  if (!member.bannable) {
    await log('Trap Ban Failed', `${BAN_REASON} Role anggota ini setara atau lebih tinggi dari role bot.`);
    return;
  }

  // DM harus sebelum ban: setelah ban, bot dan orangnya tidak lagi satu server.
  const dm = await user.send({ embeds: [buildPandaEmbed({
    title: `Ban di ${guild.name}`,
    description: 'Akun ini diban otomatis dari server.',
    tone: 'error',
    fields: [
      { name: 'Alasan', value: `${BAN_REASON} Channel itu dibuat untuk menjaring akun spam.` },
      { name: 'Cara mengajukan banding', value: appeal },
    ],
  })] }).then(() => 'Terkirim', () => 'Tidak terkirim');

  try {
    await guild.members.ban(user.id, { deleteMessageSeconds: DELETE_MESSAGE_SECONDS, reason: BAN_REASON });
  } catch (error) {
    logger.error(`Jebakan gagal mem-ban ${user.id} di ${guild.id}:`, error);
    await log('Trap Ban Failed', `${BAN_REASON} Discord menolak perintah ban.`, dm);
    return;
  }
  await log('Member Banned', BAN_REASON, dm, pandaButtons([{ id: `trapUnban:${user.id}`, label: 'Batalkan ban' }]));
}
