import { ActionRowBuilder, ChannelSelectMenuBuilder, ChannelType } from 'discord.js';
import { buildPandaEmbed, pandaButtons } from '../panda.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';
import { trapProblem } from '../../services/trapService.js';

export async function renderTrapSubPanel(client, guild, { notice = null } = {}) {
  const config = await getGuildConfig(client, guild.id);
  const trap = config.trap ?? {};
  const problem = trapProblem(guild, config);
  const menu = new ChannelSelectMenuBuilder().setCustomId('setup:trap:channel').setPlaceholder('Channel jebakan')
    .setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1);
  if (trap.channelId) menu.setDefaultChannels(trap.channelId);

  return {
    embeds: [buildPandaEmbed({
      title: 'Channel jebakan',
      description: [
        notice,
        'Siapa pun yang mengirim pesan di channel ini langsung diban, dan pesannya selama satu jam terakhir dihapus. Founder, Admin, pemilik server, bot, dan webhook tidak pernah terkena.',
      ].filter(Boolean).join('\n\n'),
      tone: trap.enabled && !problem ? 'warning' : 'panel',
      fields: [
        { name: 'Status', value: trap.enabled ? (problem ? `Nyala, tetapi tidak bekerja. ${problem}` : 'Nyala') : `Mati. ${problem ?? 'Siap dinyalakan.'}` },
        { name: 'Channel', value: trap.channelId ? `<#${trap.channelId}>` : 'Belum dipilih', inline: true },
        { name: 'Pesan peringatan', value: trap.messageId ? 'Terpasang' : 'Belum dipasang', inline: true },
        { name: 'Cara mengajukan banding', value: trap.appeal || 'Belum diisi' },
        { name: 'Onboarding', value: 'Jangan masukkan channel ini ke channel bawaan onboarding, supaya anggota asli tidak nyasar.' },
      ],
    })],
    components: [
      new ActionRowBuilder().addComponents(menu),
      ...pandaButtons([
        { id: 'setup:trap:post', label: trap.messageId ? 'Perbarui pesan peringatan' : 'Pasang pesan peringatan', disabled: !trap.channelId },
        { id: 'setup:trap:appeal', label: 'Isi cara banding' },
        { id: 'setup:trap:toggle', label: trap.enabled ? 'Matikan jebakan' : 'Nyalakan jebakan', style: trap.enabled ? 'secondary' : 'danger' },
        { id: 'setup:back', label: 'Menu utama' },
      ]),
    ],
  };
}
