import { getGuildConfig } from '../../services/config/guildConfig.js';
import { isTeamMember } from '../../services/teamRoles.js';
import { getTicketData } from '../database.js';

/** Founder dan Admin mengelola tiket. Pembuatnya hanya bisa menutup. */
export async function getTicketPermissionContext({ client, interaction }) {
  const [config, ticketData] = await Promise.all([
    getGuildConfig(client, interaction.guildId),
    getTicketData(interaction.guildId, interaction.channelId),
  ]);
  const canManageTicket = isTeamMember(interaction.member, config);
  return { config, ticketData, canManageTicket, canCloseTicket: canManageTicket || ticketData?.userId === interaction.user.id };
}
