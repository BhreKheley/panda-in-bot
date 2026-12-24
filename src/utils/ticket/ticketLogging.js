import { getGuildConfig } from '../../services/config/guildConfig.js';
import { buildPandaEmbed } from '../../ui/panda.js';
import { PRIORITY_MAP } from '../helpers.js';
import { logger } from '../logger.js';

const EVENTS = {
  open: { title: 'Tiket dibuka', tone: 'accent', actor: 'Pembuat' },
  close: { title: 'Tiket ditutup', tone: 'error', actor: 'Ditutup oleh' },
  reopen: { title: 'Tiket dibuka lagi', tone: 'accent', actor: 'Dibuka oleh' },
  delete: { title: 'Tiket dihapus', tone: 'error', actor: 'Dihapus oleh' },
  claim: { title: 'Tiket ditangani', tone: 'accent', actor: 'Ditangani oleh' },
  unclaim: { title: 'Tiket dilepas', tone: 'warning', actor: 'Dilepas oleh' },
  priority: { title: 'Prioritas tiket diubah', tone: 'warning', actor: 'Diubah oleh' },
  pin: { title: 'Tiket disematkan', tone: 'info', actor: 'Disematkan oleh' },
  unpin: { title: 'Sematan tiket dilepas', tone: 'info', actor: 'Dilepas oleh' },
  feedback: { title: 'Penilaian tiket', tone: 'info', actor: 'Penilai' },
};

/** Catat kejadian tiket ke ticket-logs. Kegagalan log tidak pernah menghentikan tindakan tiketnya. */
export async function logTicketEvent({ client, guildId, event }) {
  try {
    const { ticketLogsChannelId } = await getGuildConfig(client, guildId);
    if (!ticketLogsChannelId) return;
    const guild = client.guilds.cache.get(guildId) ?? await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(ticketLogsChannelId);
    const style = EVENTS[event.type];
    const actorId = event.executorId ?? event.userId;
    const { rating, comment } = event.metadata ?? {};
    await channel.send({
      embeds: [buildPandaEmbed({
        title: `${style.title}: #${event.ticketNumber}`,
        tone: style.tone,
        fields: [
          { name: style.actor, value: `<@${actorId}>`, inline: true },
          ...(event.type === 'delete' || event.type === 'feedback' ? [] : [{ name: 'Channel', value: `<#${event.ticketId}>`, inline: true }]),
          ...(event.priority ? [{ name: 'Prioritas', value: PRIORITY_MAP[event.priority]?.label ?? event.priority, inline: true }] : []),
          ...(rating ? [{ name: 'Nilai', value: `${rating} dari 5`, inline: true }] : []),
          ...(event.reason ? [{ name: event.type === 'open' ? 'Isi' : 'Alasan', value: event.reason }] : []),
          ...(comment ? [{ name: 'Komentar', value: comment }] : []),
        ],
      })],
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    logger.error(`Log tiket (${event.type}) gagal dikirim:`, error);
  }
}

export async function logTicketFeedback({ client, guildId, ticketNumber, ticketChannelId, userId, rating = null, comment = null }) {
  await logTicketEvent({ client, guildId, event: { type: 'feedback', ticketId: ticketChannelId, ticketNumber, userId, metadata: { rating, comment } } });
}
