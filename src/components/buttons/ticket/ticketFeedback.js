import { TextInputStyle } from 'discord.js';
import { buildPandaEmbed } from '../../../ui/panda.js';
import { getTicketData, saveTicketData } from '../../../utils/database.js';
import { logTicketFeedback } from '../../../utils/ticket/ticketLogging.js';
import { safeModal, safeTextInputRow } from '../../../utils/modalHelper.js';

const notice = (title, description, tone = 'info') => ({ embeds: [buildPandaEmbed({ title, description, tone })], components: [] });

const feedbackHandler = {
  name: 'ticket_feedback',
  async execute(interaction, client, [guildId, channelId, value] = []) {
    await interaction.deferUpdate();
    const rating = Number(value);
    const ticket = guildId && channelId ? await getTicketData(guildId, channelId) : null;
    if (!ticket || ticket.userId !== interaction.user.id || !(rating >= 1 && rating <= 5)) {
      return interaction.editReply(notice('Penilaian tidak bisa disimpan', 'Data tiketnya tidak ditemukan.', 'error'));
    }
    if (ticket.feedback?.rating) {
      return interaction.editReply(notice('Penilaian sudah ada', `Tiket ini sudah dinilai ${ticket.feedback.rating} dari 5.`));
    }
    await saveTicketData(guildId, channelId, { ...ticket, feedback: { ...ticket.feedback, rating, submittedAt: new Date().toISOString() } });
    await logTicketFeedback({ client, guildId, ticketNumber: ticket.number ?? ticket.id, ticketChannelId: channelId, userId: interaction.user.id, rating });
    return interaction.editReply(notice('Penilaian tersimpan', `Nilai yang tercatat: ${rating} dari 5.`, 'success'));
  },
};

const commentHandler = {
  name: 'ticket_feedback_comment',
  async execute(interaction, client, [guildId, channelId] = []) {
    await interaction.showModal(safeModal({
      customId: `ticket_feedback_comment_modal:${guildId}:${channelId}`,
      title: 'Komentar tiket',
      rows: [safeTextInputRow({ id: 'feedback_comment', label: 'Komentar', style: TextInputStyle.Paragraph, required: true, max: 1000 })],
    }));
  },
};

export default [feedbackHandler, commentHandler];
