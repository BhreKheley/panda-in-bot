import { ActionRowBuilder, ChannelSelectMenuBuilder, ChannelType } from 'discord.js';
import { buildPandaEmbed, pandaButtons } from '../panda.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';
import { resolveLogChannel } from '../../services/loggingService.js';
import { formatMinutes, getModerationPolicy } from '../../services/moderation/moderationPolicy.js';
import { DEFAULT_MODERATION_TEMPLATES } from '../../services/moderation/moderationTemplates.js';

export async function renderModerationSubPanel(client, guild, { notice = null } = {}) {
  const policy = await getModerationPolicy(client, guild.id);
  const logChannelId = resolveLogChannel(await getGuildConfig(client, guild.id), 'audit');
  const esc = policy.escalation;
  const status = (on) => (on ? 'Nyala' : 'Mati');
  const timeoutLine = (at, minutes) => at > 0 && `• Peringatan ke-**${at}**: timeout **${formatMinutes(minutes)}**`;

  const logsMenu = new ChannelSelectMenuBuilder().setCustomId('setup:moderation:logs').setPlaceholder('Channel mod-logs')
    .setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1);
  if (logChannelId) logsMenu.setDefaultChannels(logChannelId);

  return {
    embeds: [buildPandaEmbed({
      title: 'Moderasi',
      description: [notice, 'Berlaku untuk semua tindakan lewat `/mod`. Setiap tindakan mendapat nomor kasus.'].filter(Boolean).join('\n\n'),
      tone: 'panel',
      fields: [
        { name: 'Channel mod-logs', value: logChannelId ? `<#${logChannelId}>` : 'Belum diatur', inline: true },
        { name: 'DM alasan ke anggota', value: status(policy.dmOnAction), inline: true },
        {
          name: `Eskalasi peringatan: ${status(esc.enabled)}`,
          value: [
            timeoutLine(esc.timeoutAt, esc.timeoutMinutes),
            timeoutLine(esc.timeout2At, esc.timeout2Minutes),
            esc.kickAt > 0 && `• Peringatan ke-**${esc.kickAt}**: dikeluarkan`,
          ].filter(Boolean).join('\n') || 'Belum ada batas.',
        },
        { name: 'Pilihan alasan di `/mod`', value: DEFAULT_MODERATION_TEMPLATES.map((t) => `• ${t.name}`).join('\n') },
      ],
    })],
    components: [
      new ActionRowBuilder().addComponents(logsMenu),
      ...pandaButtons([
        { id: 'setup:moderation:dm', label: policy.dmOnAction ? 'Matikan DM' : 'Nyalakan DM' },
        { id: 'setup:moderation:esc', label: esc.enabled ? 'Matikan eskalasi' : 'Nyalakan eskalasi' },
        { id: 'setup:moderation:thresholds', label: 'Atur batas' },
        { id: 'setup:back', label: 'Menu utama' },
      ]),
    ],
  };
}
