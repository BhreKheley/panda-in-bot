import { PermissionFlagsBits } from 'discord.js';

/** True kalau semua anggota bisa melihat channel ini. Dipakai untuk memperingatkan soal channel log. */
export function visibleToEveryone(guild, channelId) {
  const channel = guild.channels.cache.get(channelId);
  return Boolean(channel?.permissionsFor?.(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel));
}
