import { ActionRowBuilder, ChannelSelectMenuBuilder, ChannelType } from 'discord.js';
import { buildPandaEmbed, pandaButtons } from '../panda.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';
import { ticketSetupProblem, TICKET_CATEGORIES } from '../../services/ticket/ticketCategoryPanels.js';

function channelMenu(id, placeholder, types, current) {
  const menu = new ChannelSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).setChannelTypes(types).setMinValues(0).setMaxValues(1);
  if (current) menu.setDefaultChannels(current);
  return new ActionRowBuilder().addComponents(menu);
}

export async function renderTicketSubPanel(client, guild, { notice = null } = {}) {
  const config = await getGuildConfig(client, guild.id);
  const mention = (id, empty) => (id ? `<#${id}>` : empty);
  const role = (id) => (id ? `<@&${id}>` : 'belum diatur');
  const dmOnClose = config.dmOnClose !== false;

  return {
    embeds: [buildPandaEmbed({
      title: 'Tiket',
      description: [notice, 'Isi tiket hanya terlihat oleh pembuatnya, Founder, dan Admin. Satu orang bisa membuka satu tiket per jenis.'].filter(Boolean).join('\n\n'),
      tone: 'accent',
      fields: [
        { name: 'Status', value: ticketSetupProblem(guild, config) ?? 'Siap dipakai.' },
        { name: 'Tim yang melihat tiket', value: `Founder: ${role(config.founderRoleId)}\nAdmin: ${role(config.adminRoleId)}`, inline: true },
        { name: 'Kategori tiket', value: mention(config.ticketCategoryId, 'Otomatis, bernama Tiket'), inline: true },
        { name: 'Channel ticket-logs', value: mention(config.ticketLogsChannelId, 'Belum diatur'), inline: true },
        { name: 'DM saat ditutup', value: dmOnClose ? 'Nyala' : 'Mati', inline: true },
      ],
    })],
    components: [
      channelMenu('setup:ticket:category', 'Kategori untuk tiket baru', [ChannelType.GuildCategory], config.ticketCategoryId),
      channelMenu('setup:ticket:logs', 'Channel ticket-logs', [ChannelType.GuildText], config.ticketLogsChannelId),
      channelMenu('setup:ticket:target_channel', 'Channel tujuan panel (kosong berarti channel ini)', [ChannelType.GuildText]),
      ...pandaButtons(Object.values(TICKET_CATEGORIES).map((c) => ({ id: `setup:ticket:deploy:${c.key}`, label: `Pasang panel ${c.name.toLowerCase()}`, style: c.style }))),
      ...pandaButtons([
        { id: 'setup:ticket:toggle_dm', label: dmOnClose ? 'Matikan DM penutupan' : 'Nyalakan DM penutupan' },
        { id: 'setup:back', label: 'Menu utama' },
      ]),
    ],
  };
}
