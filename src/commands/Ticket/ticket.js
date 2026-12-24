import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { successEmbed } from '../../utils/embeds.js';
import { buildPandaEmbed, pandaButtons } from '../../ui/panda.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';
import { assertTicketAccess } from '../../handlers/ticketButtons.js';
import { claimTicket, updateTicketPriority } from '../../services/ticket.js';
import { deployTicketPanel, ticketCategory, TICKET_CATEGORIES } from '../../services/ticket/ticketCategoryPanels.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { createError, ErrorTypes } from '../../utils/errorHandler.js';

const reply = (interaction, title, body) => InteractionHelper.safeEditReply(interaction, { embeds: [successEmbed(title, body)] });

const ACTIONS = {
  async deploy(interaction, client) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      throw createError('Ticket deploy denied', ErrorTypes.PERMISSION, 'Memasang panel tiket butuh izin Kelola Server.');
    }
    const type = interaction.options.getString('category');
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    await deployTicketPanel(interaction.guild, await getGuildConfig(client, interaction.guildId), channel, type);
    await reply(interaction, 'Panel tiket terpasang', `Panel tiket ${ticketCategory(type).name.toLowerCase()} ada di ${channel}.`);
  },
  async claim(interaction, client) {
    await assertTicketAccess(interaction, client);
    await claimTicket(interaction.channel, interaction.user);
    await reply(interaction, 'Tiket diambil', 'Nama penanggung jawab sudah tercatat di tiket ini.');
  },
  /** Penutupan selalu lewat formulir konfirmasi yang sama dengan tombol di tiket. */
  async close(interaction, client) {
    await assertTicketAccess(interaction, client, { allowCreator: true });
    await InteractionHelper.safeEditReply(interaction, {
      embeds: [buildPandaEmbed({ title: 'Tutup tiket ini?', description: 'Pembuat tiket tidak bisa melihat channel ini lagi setelah tiket ditutup.', tone: 'warning' })],
      components: pandaButtons([{ id: 'ticket_close', label: 'Tutup tiket', style: 'danger' }]),
    });
  },
  async priority(interaction, client) {
    await assertTicketAccess(interaction, client);
    await updateTicketPriority(interaction.channel, interaction.options.getString('level'), interaction.user);
    await reply(interaction, 'Prioritas diubah', 'Prioritas tiket sudah diperbarui.');
  },
};

// Tidak didaftarkan sendiri: dipasang lewat command gabungan (/tiket dan /kelola tiket).
export default {
  register: false,
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Kelola tiket server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((sub) => sub.setName('deploy').setDescription('Pasang panel tiket')
      .addStringOption((opt) => opt.setName('category').setDescription('Jenis tiket').setRequired(true)
        .addChoices(...Object.values(TICKET_CATEGORIES).map((c) => ({ name: c.name, value: c.key }))))
      .addChannelOption((opt) => opt.setName('channel').setDescription('Channel tujuan (opsional)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((sub) => sub.setName('claim').setDescription('Tangani tiket di channel ini'))
    .addSubcommand((sub) => sub.setName('close').setDescription('Tutup tiket di channel ini'))
    .addSubcommand((sub) => sub.setName('priority').setDescription('Atur prioritas tiket di channel ini')
      .addStringOption((opt) => opt.setName('level').setDescription('Tingkat prioritas').setRequired(true).addChoices(
        { name: 'Mendesak', value: 'urgent' },
        { name: 'Tinggi', value: 'high' },
        { name: 'Sedang', value: 'medium' },
        { name: 'Rendah', value: 'low' },
        { name: 'Tanpa prioritas', value: 'none' },
      ))),
  category: 'ticket',

  async execute(interaction, config, client) {
    if (!(await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral }))) return;
    await ACTIONS[interaction.options.getSubcommand()](interaction, client);
  },
};
