// Tiket: satu channel privat per tiket, terlihat oleh pembuat, Founder, dan Admin.

import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits } from 'discord.js';
import { buildPandaEmbed, pandaButtons } from '../ui/panda.js';
import { getGuildConfig } from './config/guildConfig.js';
import { getTeamRoleIds } from './teamRoles.js';
import { ticketCategory } from './ticket/ticketCategoryPanels.js';
import { getOpenTicketsForUser, getTicketData, incrementTicketCounter, saveTicketData } from '../utils/database.js';
import { PRIORITY_MAP } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';
import { logTicketEvent } from '../utils/ticket/ticketLogging.js';
import { createError, ErrorTypes } from '../utils/errorHandler.js';
import { ensureTypedServiceError } from '../utils/serviceErrorBoundary.js';

const DELETE_DELAY_MS = 3000;
const UNKNOWN_CHANNEL = 10003;
const MEMBER_ACCESS = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.AttachFiles,
  PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.ReadMessageHistory,
];
const BOT_ACCESS = [...MEMBER_ACCESS, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages];

const refuse = (message, userMessage, type = ErrorTypes.VALIDATION) => { throw createError(message, type, userMessage); };

/** Bungkus operasi supaya kegagalan tak terduga tetap memberi pesan yang bisa dibaca. */
const guarded = (operation, userMessage, fn) => async (...args) => {
  try {
    return await fn(...args);
  } catch (error) {
    throw ensureTypedServiceError(error, { service: 'ticketService', operation, message: `Ticket operation failed: ${operation}`, userMessage });
  }
};

async function requireTicket(channel) {
  return await getTicketData(channel.guild.id, channel.id) ?? refuse('Not a ticket channel', 'Channel ini bukan tiket.');
}

const save = (channel, ticket) => saveTicketData(channel.guild.id, channel.id, ticket);

const logEvent = (channel, ticket, type, executorId, extra = {}) => logTicketEvent({
  client: channel.client,
  guildId: channel.guild.id,
  event: { type, ticketId: channel.id, ticketNumber: ticket.number ?? ticket.id, userId: ticket.userId, executorId, ...extra },
});

// ---------------------------------------------------------------- pesan tiket

/** Pesan utama tiket, selalu dibentuk ulang dari data supaya isinya tidak pernah ketinggalan. */
function ticketMessage(ticket) {
  const open = ticket.status === 'open';
  const priority = PRIORITY_MAP[ticket.priority];
  return {
    embeds: [buildPandaEmbed({
      title: `Tiket ${ticketCategory(ticket.type).name.toLowerCase()} #${ticket.number}`,
      description: ticket.reason,
      tone: open ? ticketCategory(ticket.type).tone : 'error',
      fields: [
        { name: 'Pembuat', value: `<@${ticket.userId}>`, inline: true },
        { name: 'Status', value: open ? 'Terbuka' : 'Ditutup', inline: true },
        { name: 'Ditangani oleh', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Belum ada', inline: true },
        ...(priority && ticket.priority !== 'none' ? [{ name: 'Prioritas', value: priority.label, inline: true }] : []),
      ],
    })],
    components: open
      ? pandaButtons([
        ticket.claimedBy ? { id: 'ticket_unclaim', label: 'Lepas tiket' } : { id: 'ticket_claim', label: 'Tangani', style: 'primary' },
        { id: 'ticket_pin', label: 'Sematkan' },
        { id: 'ticket_close', label: 'Tutup tiket', style: 'danger' },
      ])
      : [],
  };
}

async function editStored(channel, messageId, payload) {
  if (!messageId) return;
  const message = await channel.messages.fetch(messageId).catch(() => null);
  await message?.edit(payload).catch((error) => logger.warn(`Pesan tiket ${channel.id} gagal diperbarui: ${error.message}`));
}

const notice = (channel, content) => channel.send({ content, allowedMentions: { parse: [] } });

// ---------------------------------------------------------------- buka

/**
 * Tiket terbuka milik `userId` untuk satu jenis, atau null.
 * Tiket yang channel-nya sudah hilang (misalnya dihapus saat bot mati) ditandai terhapus.
 */
export async function findOpenTicket(guild, userId, type) {
  for (const ticket of await getOpenTicketsForUser(guild.id, userId)) {
    if ((ticket.type ?? 'bantuan') !== type) continue;
    const channel = await guild.channels.fetch(ticket.id).catch((error) => {
      if (error.code === UNKNOWN_CHANNEL) return null;
      throw error;
    });
    if (channel) return ticket;
    await saveTicketData(guild.id, ticket.id, { ...ticket, status: 'deleted', closedAt: new Date().toISOString() });
  }
  return null;
}

export async function assertNoOpenTicket(guild, userId, type) {
  const existing = await findOpenTicket(guild, userId, type);
  if (existing) refuse('Ticket already open', `Masih ada tiket ${ticketCategory(type).name.toLowerCase()} yang terbuka di <#${existing.id}>. Tutup tiket itu dulu sebelum membuka yang baru.`);
}

const allowOnly = (me, id, wanted) => ({ id, allow: wanted.filter((permission) => me.permissions.has(permission)) });

async function ticketParent(guild, categoryId) {
  const parent = categoryId ? await guild.channels.fetch(categoryId).catch(() => null) : null;
  if (parent) return parent;
  return guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === 'tiket')
    ?? guild.channels.create({
      name: 'Tiket',
      type: ChannelType.GuildCategory,
      permissionOverwrites: [{ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] }],
    });
}

const creating = new Set(); // cegah klik ganda membuat dua tiket

export const createTicket = guarded('createTicket', 'Tiket gagal dibuat. Coba lagi sebentar lagi.', async (guild, member, { type = 'bantuan', reason }) => {
  const category = ticketCategory(type);
  const lock = `${guild.id}:${member.id}:${category.key}`;
  if (creating.has(lock)) refuse('Ticket creation in progress', 'Tiket sedang dibuat. Tunggu sebentar.', ErrorTypes.RATE_LIMIT);
  creating.add(lock);
  try {
    await assertNoOpenTicket(guild, member.id, category.key);
    const config = await getGuildConfig(guild.client, guild.id);
    const parent = await ticketParent(guild, config.ticketCategoryId);
    const number = await incrementTicketCounter(guild.id);
    const me = guild.members.me;
    const teamRoles = getTeamRoleIds(guild, config);

    const channel = await guild.channels.create({
      name: `${category.channelPrefix}-${number}`,
      type: ChannelType.GuildText,
      parent: parent.id,
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        allowOnly(me, me.id, BOT_ACCESS),
        allowOnly(me, member.id, MEMBER_ACCESS),
        ...teamRoles.map((roleId) => allowOnly(me, roleId, MEMBER_ACCESS)),
      ],
    });

    const ticket = {
      id: channel.id,
      number,
      type: category.key,
      userId: member.id,
      guildId: guild.id,
      createdAt: new Date().toISOString(),
      status: 'open',
      claimedBy: null,
      priority: 'none',
      reason,
    };
    try {
      await save(channel, ticket);
    } catch (error) {
      await channel.delete('Data tiket gagal disimpan').catch(() => {});
      throw error;
    }

    const message = await channel.send({
      content: [`<@${member.id}>`, ...teamRoles.map((id) => `<@&${id}>`)].join(' '),
      ...ticketMessage(ticket),
      allowedMentions: { users: [member.id], roles: teamRoles },
    });
    ticket.messageId = message.id;
    await save(channel, ticket);
    await message.pin().catch(() => {});
    await logEvent(channel, ticket, 'open', member.id, { reason });
    return { channel, ticketData: ticket };
  } finally {
    creating.delete(lock);
  }
});

// ---------------------------------------------------------------- tutup dan buka lagi

async function sendCloseDm(channel, ticket) {
  const base = `${channel.guild.id}:${channel.id}`;
  const stars = [1, 2, 3, 4, 5].map((n) => new ButtonBuilder().setCustomId(`ticket_feedback:${base}:${n}`).setLabel(String(n)).setEmoji('⭐').setStyle(ButtonStyle.Secondary));
  const user = await channel.client.users.fetch(ticket.userId);
  await user.send({
    embeds: [buildPandaEmbed({
      title: `Tiket #${ticket.number} ditutup`,
      description: `Tiket ${ticketCategory(ticket.type).name.toLowerCase()} di ${channel.guild.name} sudah ditutup.\n\nPenanganannya bisa dinilai lewat tombol di bawah.`,
      tone: 'info',
      fields: [{ name: 'Alasan', value: ticket.closeReason }],
    })],
    components: [
      new ActionRowBuilder().addComponents(stars),
      ...pandaButtons([{ id: `ticket_feedback_comment:${base}`, label: 'Tulis komentar' }]),
    ],
  });
}

export const closeTicket = guarded('closeTicket', 'Tiket gagal ditutup. Coba lagi sebentar lagi.', async (channel, closer, reason) => {
  const ticket = await requireTicket(channel);
  if (ticket.status !== 'open') refuse('Ticket not open', 'Tiket ini sudah ditutup.');
  Object.assign(ticket, { status: 'closed', closedBy: closer.id, closedAt: new Date().toISOString(), closeReason: reason || 'Tidak ada alasan yang ditulis.' });
  await save(channel, ticket);

  await channel.permissionOverwrites.edit(ticket.userId, { ViewChannel: false, SendMessages: false })
    .catch((error) => logger.warn(`Akses pembuat tiket ${channel.id} gagal dicabut: ${error.message}`));

  const config = await getGuildConfig(channel.client, channel.guild.id);
  let dmSent = false;
  if (config.dmOnClose !== false) {
    dmSent = await sendCloseDm(channel, ticket).then(() => true, (error) => {
      logger.info(`DM penutupan tiket ${channel.id} tidak terkirim: ${error.message}`);
      return false;
    });
  }

  await editStored(channel, ticket.messageId, ticketMessage(ticket));
  const closeMessage = await channel.send({
    embeds: [buildPandaEmbed({
      title: 'Tiket ditutup',
      description: 'Channel ini bisa dihapus setelah transkripnya terkirim ke ticket-logs.',
      tone: 'error',
      fields: [
        { name: 'Ditutup oleh', value: `<@${closer.id}>`, inline: true },
        { name: 'DM ke pembuat', value: dmSent ? 'Terkirim' : 'Tidak terkirim', inline: true },
        { name: 'Alasan', value: ticket.closeReason },
      ],
    })],
    components: pandaButtons([
      { id: 'ticket_reopen', label: 'Buka lagi' },
      { id: 'ticket_delete', label: 'Kirim transkrip dan hapus', style: 'danger' },
    ]),
  });
  ticket.closeMessageId = closeMessage.id;
  await save(channel, ticket);
  await logEvent(channel, ticket, 'close', closer.id, { reason: ticket.closeReason });
  return ticket;
});

export const reopenTicket = guarded('reopenTicket', 'Tiket gagal dibuka lagi. Coba lagi sebentar lagi.', async (channel, reopener) => {
  const ticket = await requireTicket(channel);
  if (ticket.status !== 'closed') refuse('Ticket not closed', 'Tiket ini belum ditutup.');
  await assertNoOpenTicket(channel.guild, ticket.userId, ticket.type ?? 'bantuan');

  const closeMessageId = ticket.closeMessageId;
  Object.assign(ticket, { status: 'open', closedBy: null, closedAt: null, closeReason: null, closeMessageId: null });
  await save(channel, ticket);

  await channel.permissionOverwrites.edit(ticket.userId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true })
    .catch((error) => logger.warn(`Akses pembuat tiket ${channel.id} gagal dikembalikan: ${error.message}`));
  await editStored(channel, ticket.messageId, ticketMessage(ticket));
  await editStored(channel, closeMessageId, { components: [] });
  await notice(channel, `<@${reopener.id}> membuka lagi tiket ini.`);
  await logEvent(channel, ticket, 'reopen', reopener.id);
  return ticket;
});

// ---------------------------------------------------------------- penanganan

export const claimTicket = guarded('claimTicket', 'Tiket gagal diambil. Coba lagi sebentar lagi.', async (channel, claimer) => {
  const ticket = await requireTicket(channel);
  if (ticket.claimedBy) refuse('Ticket already claimed', `Tiket ini sudah ditangani oleh <@${ticket.claimedBy}>.`);
  ticket.claimedBy = claimer.id;
  await save(channel, ticket);
  await editStored(channel, ticket.messageId, ticketMessage(ticket));
  await notice(channel, `<@${claimer.id}> menangani tiket ini.`);
  await logEvent(channel, ticket, 'claim', claimer.id);
  return ticket;
});

export const unclaimTicket = guarded('unclaimTicket', 'Tiket gagal dilepas. Coba lagi sebentar lagi.', async (channel, unclaimer) => {
  const ticket = await requireTicket(channel);
  if (!ticket.claimedBy) refuse('Ticket not claimed', 'Tiket ini belum ditangani siapa pun.');
  ticket.claimedBy = null;
  await save(channel, ticket);
  await editStored(channel, ticket.messageId, ticketMessage(ticket));
  await notice(channel, `<@${unclaimer.id}> melepas tiket ini.`);
  await logEvent(channel, ticket, 'unclaim', unclaimer.id);
  return ticket;
});

export const updateTicketPriority = guarded('updateTicketPriority', 'Prioritas tiket gagal diubah. Coba lagi sebentar lagi.', async (channel, priority, updater) => {
  const ticket = await requireTicket(channel);
  const info = PRIORITY_MAP[priority] ?? refuse('Invalid priority level', 'Tingkat prioritas itu tidak dikenal.');
  ticket.priority = priority;
  await save(channel, ticket);
  await editStored(channel, ticket.messageId, ticketMessage(ticket));
  await notice(channel, `<@${updater.id}> mengubah prioritas tiket menjadi ${info.label}.`);
  await logEvent(channel, ticket, 'priority', updater.id, { priority });
  return ticket;
});

// ---------------------------------------------------------------- transkrip dan hapus

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function transcriptBody(message) {
  const parts = [];
  if (message.content) parts.push(escapeHtml(message.content));
  for (const embed of message.embeds ?? []) {
    const lines = [embed.title, embed.description, ...(embed.fields ?? []).map((f) => `${f.name}: ${f.value}`)].filter(Boolean);
    if (lines.length) parts.push(`<div class="embed">${lines.map(escapeHtml).join('\n')}</div>`);
  }
  // shortcut: hanya nama dan tautan lampiran, tautannya mati setelah channel dihapus; unggah ulang filenya kalau bukti gambar perlu disimpan.
  for (const file of message.attachments?.values?.() ?? []) {
    parts.push(`Lampiran: <a href="${escapeHtml(file.url)}">${escapeHtml(file.name)}</a>`);
  }
  return parts.join('\n') || '(kosong)';
}

/** Transkrip HTML dari pesan yang sudah urut waktu. */
export function buildTranscriptHtml(ticket, channelName, messages) {
  const rows = messages.map((m) => {
    const time = new Date(m.createdTimestamp).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
    return `<tr><td>${escapeHtml(time)}</td><td>${escapeHtml(m.author?.username ?? 'Tidak dikenal')}<br><small>${escapeHtml(m.author?.id)}</small></td><td>${transcriptBody(m)}</td></tr>`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Transkrip tiket #${escapeHtml(ticket.number)}</title>
<style>
body{font-family:Outfit,system-ui,sans-serif;background:#ECEBFC;color:#101239;margin:0;padding:24px}
h1{font-size:1.4rem;margin:0 0 4px}
table{width:100%;border-collapse:collapse;margin-top:16px;background:#fff}
th,td{padding:8px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #C3BFF5}
th{background:#6763E2;color:#fff}
td:nth-child(-n+2){white-space:nowrap}
td:last-child{white-space:pre-wrap;word-break:break-word;width:100%}
.embed{border-left:4px solid #6763E2;padding-left:8px}
</style>
</head>
<body>
<h1>Tiket ${escapeHtml(ticketCategory(ticket.type).name.toLowerCase())} #${escapeHtml(ticket.number)}</h1>
<p>Channel ${escapeHtml(channelName)}. ${messages.length} pesan. Waktu memakai WIB.</p>
<table>
<thead><tr><th>Waktu</th><th>Pengirim</th><th>Pesan</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
</body>
</html>`;
}

async function fetchAllMessages(channel) {
  const messages = [];
  let batch;
  do {
    batch = await channel.messages.fetch({ limit: 100, ...(messages.length ? { before: messages.at(-1).id } : {}) });
    messages.push(...batch.values());
  } while (batch.size === 100);
  return messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
}

async function sendTranscript(channel, ticket, deleter) {
  const config = await getGuildConfig(channel.client, channel.guild.id);
  const targetId = config.ticketTranscriptChannelId || config.ticketLogsChannelId;
  const target = targetId ? await channel.guild.channels.fetch(targetId).catch(() => null) : null;
  if (!target?.isSendable?.()) {
    refuse('Transcript channel unavailable', 'Channel ticket-logs belum diatur atau tidak bisa ditulisi bot. Tiket tidak dihapus supaya isinya tidak hilang.', ErrorTypes.CONFIGURATION);
  }
  const messages = await fetchAllMessages(channel);
  await target.send({
    embeds: [buildPandaEmbed({
      title: `Transkrip tiket #${ticket.number}`,
      tone: 'panel',
      fields: [
        { name: 'Jenis', value: ticketCategory(ticket.type).name, inline: true },
        { name: 'Pembuat', value: `<@${ticket.userId}>`, inline: true },
        { name: 'Dihapus oleh', value: `<@${deleter.id}>`, inline: true },
        { name: 'Jumlah pesan', value: String(messages.length), inline: true },
      ],
    })],
    files: [new AttachmentBuilder(Buffer.from(buildTranscriptHtml(ticket, channel.name, messages), 'utf8'), { name: `tiket-${ticket.number}.html` })],
    allowedMentions: { parse: [] },
  });
}

const deleting = new Set();

/** Kirim transkrip lalu hapus channel. Channel tidak pernah dihapus kalau transkripnya gagal terkirim. */
export const deleteTicket = guarded('deleteTicket', 'Transkrip gagal terkirim ke ticket-logs. Tiket tidak dihapus.', async (channel, deleter, { delayMs = DELETE_DELAY_MS } = {}) => {
  if (deleting.has(channel.id)) refuse('Ticket deletion in progress', 'Tiket ini sedang dihapus.', ErrorTypes.RATE_LIMIT);
  deleting.add(channel.id);
  try {
    const ticket = await requireTicket(channel);
    if (ticket.status !== 'closed') refuse('Ticket not closed', 'Tutup tiket ini dulu sebelum menghapusnya.');
    await sendTranscript(channel, ticket, deleter);
    await logEvent(channel, ticket, 'delete', deleter.id);
    setTimeout(() => {
      channel.delete('Tiket dihapus setelah transkrip terkirim')
        .catch((error) => logger.error(`Channel tiket ${channel.id} gagal dihapus: ${error.message}`))
        .finally(() => deleting.delete(channel.id));
    }, delayMs);
    return ticket;
  } catch (error) {
    deleting.delete(channel.id);
    throw error;
  }
});
