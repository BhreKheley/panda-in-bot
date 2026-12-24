// Pilihan role Founder dan Admin di /pengaturan: setup:team:<founder|admin>.
import { MessageFlags } from 'discord.js';
import { getGuildConfig, patchGuildConfig } from './config/guildConfig.js';
import { isFounder } from './teamRoles.js';
import { renderTeamSubPanel } from '../ui/panels/teamSubPanel.js';

const FIELDS = { founder: ['founderRoleId', 'Founder'], admin: ['adminRoleId', 'Admin'] };

export async function handleTeamSelect(interaction, client, [field]) {
  if (!Object.hasOwn(FIELDS, field)) return;
  const { guild } = interaction;
  const [key, label] = FIELDS[field];
  if (!isFounder(interaction.member, await getGuildConfig(client, guild.id))) {
    return interaction.reply({ content: 'Hanya pemilik server atau Founder yang bisa mengubah tim inti.', flags: MessageFlags.Ephemeral });
  }
  const roleId = interaction.values?.[0] ?? null;
  // @everyone sebagai tim inti akan membuka semua tiket ke semua orang.
  if (roleId === guild.id) return interaction.update(await renderTeamSubPanel(client, guild, { notice: 'Role @everyone tidak bisa dipakai.' }));
  await patchGuildConfig(client, guild.id, { [key]: roleId });
  return interaction.update(await renderTeamSubPanel(client, guild, { notice: roleId ? `Role ${label}: <@&${roleId}>.` : `Role ${label} dikosongkan.` }));
}
