import { MessageFlags } from 'discord.js';
import { buildPandaEmbed } from '../../../ui/panda.js';
import { getTicketData, saveTicketData } from '../../../utils/database.js';
import { logTicketFeedback } from '../../../utils/ticket/ticketLogging.js';
import { InteractionHelper } from '../../../utils/interactionHelper.js';

export default {
  name: 'ticket_feedback_comment_modal',
  async execute(interaction, client, [guildId, channelId] = []) {
    if (!(await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral }))) return;
    const comment = interaction.fields.getTextInputValue('feedback_comment')?.trim();
    const ticket = guildId && channelId ? await getTicketData(guildId, channelId) : null;
    if (!comment || !ticket || ticket.userId !== interaction.user.id) {
      await interaction.editReply({ embeds: [buildPandaEmbed({ title: 'Komentar tidak bisa disimpan', description: 'Data tiketnya tidak ditemukan atau komentarnya kosong.', tone: 'error' })] });
      return;
    }
    await saveTicketData(guildId, channelId, { ...ticket, feedback: { ...ticket.feedback, comment, commentSubmittedAt: new Date().toISOString() } });
    await logTicketFeedback({
      client, guildId, ticketNumber: ticket.number ?? ticket.id, ticketChannelId: channelId, userId: interaction.user.id, rating: ticket.feedback?.rating ?? null, comment,
    });
    await interaction.editReply({ embeds: [buildPandaEmbed({ title: 'Komentar tersimpan', description: 'Komentar sudah diteruskan ke tim server.', tone: 'success' })] });
  },
};
