// Tombol "Batalkan ban" di mod-logs. customId: trapUnban:<userId>
import { MessageFlags } from 'discord.js';
import { getGuildConfig } from '../../../services/config/guildConfig.js';
import { ModerationService } from '../../../services/moderation/moderationService.js';
import { isTeamMember } from '../../../services/teamRoles.js';
import { pandaButtons } from '../../../ui/panda.js';
import { logger } from '../../../utils/logger.js';

export default {
  name: 'trapUnban',
  async execute(interaction, client, [userId]) {
    const { guild, member } = interaction;
    if (!isTeamMember(member, await getGuildConfig(client, guild.id))) {
      return interaction.reply({ content: 'Hanya Founder dan Admin yang bisa membatalkan ban ini.', flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const user = await client.users.fetch(userId);
      const { caseId } = await ModerationService.unbanUser({ guild, user, moderator: member, reason: 'Ban dari channel jebakan dibatalkan.' });
      await interaction.message.edit({ components: pandaButtons([{ id: `trapUnban:${userId}`, label: 'Ban sudah dibatalkan', disabled: true }]) })
        .catch((error) => logger.warn('Tombol batal ban gagal diperbarui:', error.message));
      return interaction.editReply({ content: `Ban **${user.tag}** dibatalkan. Kasus #${caseId}.` });
    } catch (error) {
      logger.warn(`Batal ban ${userId} gagal:`, error);
      return interaction.editReply({ content: error.userMessage ?? 'Ban gagal dibatalkan. Periksa izin bot, lalu coba lagi.' });
    }
  },
};
