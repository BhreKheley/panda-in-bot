import { ActionRowBuilder, RoleSelectMenuBuilder } from 'discord.js';
import { buildPandaEmbed, pandaButtons } from '../panda.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';

function roleMenu(field, label, current) {
  const menu = new RoleSelectMenuBuilder().setCustomId(`setup:team:${field}`).setPlaceholder(`Role ${label}`).setMinValues(0).setMaxValues(1);
  if (current) menu.setDefaultRoles(current);
  return new ActionRowBuilder().addComponents(menu);
}

export async function renderTeamSubPanel(client, guild, { notice = null } = {}) {
  const { founderRoleId, adminRoleId } = await getGuildConfig(client, guild.id);
  const role = (id) => (id ? `<@&${id}>` : 'Belum dipilih');
  return {
    embeds: [buildPandaEmbed({
      title: 'Tim inti',
      description: [
        notice,
        'Kedua role ini bisa melihat semua tiket, membatalkan ban dari channel jebakan, dan tidak terkena jebakan. Hanya pemilik server atau Founder yang bisa mengubahnya.',
      ].filter(Boolean).join('\n\n'),
      tone: 'panel',
      fields: [
        { name: 'Founder', value: role(founderRoleId), inline: true },
        { name: 'Admin', value: role(adminRoleId), inline: true },
      ],
    })],
    components: [
      roleMenu('founder', 'Founder', founderRoleId),
      roleMenu('admin', 'Admin', adminRoleId),
      ...pandaButtons([{ id: 'setup:back', label: 'Menu utama' }]),
    ],
  };
}
