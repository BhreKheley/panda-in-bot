import { MessageFlags, TextInputStyle } from 'discord.js';
import { safeModal, safeTextInputRow } from '../utils/modalHelper.js';
import { successEmbed } from '../utils/embeds.js';
import {
  assertNoOpenTicket, claimTicket, closeTicket, createTicket, deleteTicket, reopenTicket, unclaimTicket,
} from '../services/ticket.js';
import { ticketCategory } from '../services/ticket/ticketCategoryPanels.js';
import { logTicketEvent } from '../utils/ticket/ticketLogging.js';
import { InteractionHelper } from '../utils/interactionHelper.js';
import { checkRateLimit } from '../utils/rateLimiter.js';
import { createError, ErrorTypes, handleInteractionError } from '../utils/errorHandler.js';
import { getTicketPermissionContext } from '../utils/ticket/ticketPermissions.js';

/** Tolak kalau channel ini bukan tiket atau pelakunya tidak berhak. */
export async function assertTicketAccess(interaction, client, { allowCreator = false } = {}) {
  const context = await getTicketPermissionContext({ client, interaction });
  if (!context.ticketData) throw createError('Not a ticket channel', ErrorTypes.VALIDATION, 'Channel ini bukan tiket.');
  if (!(allowCreator ? context.canCloseTicket : context.canManageTicket)) {
    throw createError('Ticket permission denied', ErrorTypes.PERMISSION, `Tindakan ini khusus Founder dan Admin${allowCreator ? ', atau pembuat tiket' : ''}.`);
  }
  return context;
}

const handler = (name, run) => ({
  name,
  async execute(interaction, client, args) {
    try {
      if (!interaction.inGuild()) throw createError('Outside guild', ErrorTypes.VALIDATION, 'Tombol ini hanya bisa dipakai di server.');
      await run(interaction, client, args ?? []);
    } catch (error) {
      await handleInteractionError(interaction, error, { type: 'button', handler: 'ticket', customId: interaction.customId });
    }
  },
});

/** Tindakan di channel tiket: cek izin, kerjakan, lalu balas pribadi dengan pesan dari `run`. */
const action = (name, run, access) => handler(name, async (interaction, client) => {
  await assertTicketAccess(interaction, client, access);
  if (!(await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral }))) return;
  const [title, body] = await run(interaction);
  await interaction.editReply({ embeds: [successEmbed(title, body)] });
});

async function openCreateForm(interaction, type) {
  if (!(await checkRateLimit(`${interaction.user.id}:create_ticket`, 3, 60_000))) {
    throw createError('Ticket rate limit', ErrorTypes.RATE_LIMIT, 'Terlalu sering membuka formulir tiket. Coba lagi satu menit lagi.');
  }
  const category = ticketCategory(type);
  await assertNoOpenTicket(interaction.guild, interaction.user.id, category.key);
  await interaction.showModal(safeModal({
    customId: `create_ticket_modal:${category.key}`,
    title: `Tiket ${category.name.toLowerCase()}`,
    rows: [safeTextInputRow({ id: 'reason', label: category.prompt, style: TextInputStyle.Paragraph, placeholder: 'Tulis dengan rinci.', required: true, max: 1000 })],
  }));
}

async function togglePin(interaction) {
  const { channel } = interaction;
  const pinned = channel.name.startsWith('📌');
  const name = pinned ? channel.name.replace(/^📌[\s-]*/u, '') : `📌${channel.name}`;
  await channel.edit(pinned ? { name } : { name, position: 0 });
  await logTicketEvent({
    client: interaction.client,
    guildId: interaction.guildId,
    event: { type: pinned ? 'unpin' : 'pin', ticketId: channel.id, ticketNumber: name.replace(/\D/g, ''), executorId: interaction.user.id },
  });
  return pinned ? ['Sematan dilepas', 'Tiket ini tidak lagi disematkan.'] : ['Tiket disematkan', 'Tiket ini dipindah ke urutan teratas di kategorinya.'];
}

export const ticketButtons = [
  // Tombol dari panel lama yang belum mengenal jenis tiket.
  handler('create_ticket', (interaction) => openCreateForm(interaction, 'bantuan')),
  handler('ticket_create_cat', (interaction, client, [type]) => openCreateForm(interaction, type)),
  handler('ticket_close', async (interaction, client) => {
    await assertTicketAccess(interaction, client, { allowCreator: true });
    await interaction.showModal(safeModal({
      customId: 'ticket_close_modal',
      title: 'Tutup tiket ini?',
      rows: [safeTextInputRow({ id: 'reason', label: 'Alasan (boleh kosong)', style: TextInputStyle.Paragraph, placeholder: 'Kirim formulir ini untuk menutup tiket.', required: false, max: 1000 })],
    }));
  }),
  action('ticket_claim', async (interaction) => {
    await claimTicket(interaction.channel, interaction.user);
    return ['Tiket diambil', 'Nama penanggung jawab sudah tercatat di tiket ini.'];
  }),
  action('ticket_unclaim', async (interaction) => {
    await unclaimTicket(interaction.channel, interaction.user);
    return ['Tiket dilepas', 'Tiket ini bisa ditangani orang lain.'];
  }),
  action('ticket_pin', togglePin),
  action('ticket_reopen', async (interaction) => {
    await reopenTicket(interaction.channel, interaction.user);
    return ['Tiket dibuka lagi', 'Pembuat tiket bisa melihat channel ini lagi.'];
  }),
  action('ticket_delete', async (interaction) => {
    await deleteTicket(interaction.channel, interaction.user);
    return ['Transkrip terkirim', 'Channel ini dihapus dalam beberapa detik.'];
  }),
];

export const ticketModals = [
  handler('create_ticket_modal', async (interaction, client, [type]) => {
    if (!(await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral }))) return;
    const reason = interaction.fields.getTextInputValue('reason');
    const { channel } = await createTicket(interaction.guild, interaction.member, { type, reason });
    await interaction.editReply({ embeds: [successEmbed('Tiket dibuat', `Tiket ada di ${channel}. Founder dan Admin sudah diberi tahu.`)] });
  }),
  action('ticket_close_modal', async (interaction) => {
    await closeTicket(interaction.channel, interaction.user, interaction.fields.getTextInputValue('reason')?.trim());
    return ['Tiket ditutup', 'Akses pembuat tiket ke channel ini sudah dicabut.'];
  }, { allowCreator: true }),
];
