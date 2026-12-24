import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { buildPandaEmbed } from '../../ui/panda.js';

/**
 * Builds the Staff List embed from current guild members.
 */
export async function buildStaffListEmbed(guild) {
  // Fetch members to ensure cache is populated
  await guild.members.fetch().catch(() => {});

  const members = guild.members.cache;

  // 1. Administrators / Pembina
  const admins = members.filter(
    (m) => !m.user.bot && (m.id === guild.ownerId || m.permissions.has(PermissionFlagsBits.Administrator))
  );

  // 2. Moderators
  const mods = members.filter(
    (m) =>
      !m.user.bot &&
      !admins.has(m.id) &&
      (m.permissions.has(PermissionFlagsBits.ModerateMembers) ||
        m.permissions.has(PermissionFlagsBits.ManageGuild) ||
        m.permissions.has(PermissionFlagsBits.ManageMessages) ||
        m.roles.cache.some((r) => /mod|moderator|ketertiban/i.test(r.name)))
  );

  // 3. Support / Academic Mentors
  const supports = members.filter(
    (m) =>
      !m.user.bot &&
      !admins.has(m.id) &&
      !mods.has(m.id) &&
      m.roles.cache.some((r) => /support|helper|mentor|tutor|pengajar/i.test(r.name))
  );

  const formatList = (col) => {
    if (col.size === 0) return '*Belum ada anggota yang terdaftar.*';
    return col
      .map((m) => {
        const statusEmoji = {
          online: '🟢',
          idle: '🟡',
          dnd: '🔴',
          offline: '⚪',
        }[m.presence?.status || 'offline'];
        return `${statusEmoji} ${m.user.toString()} \`@${m.user.username}\``;
      })
      .slice(0, 15)
      .join('\n');
  };

  return buildPandaEmbed({
    title: 'Daftar staf Panda.in',
    description:
      'Daftar admin, moderator, dan mentor di server ini.\n\n' +
      'Hubungi staf bila menemukan kendala.',
    tone: 'accent',
    fields: [
      {
        name: 'Admin',
        value: formatList(admins),
        inline: false,
      },
      {
        name: 'Moderator',
        value: formatList(mods),
        inline: false,
      },
      {
        name: 'Mentor dan bantuan',
        value: formatList(supports),
        inline: false,
      },
    ],
  });
}

// Tidak didaftarkan sendiri: dipasang lewat command gabungan (src/config/commands/commandLayout.js).
export default {
  register: false,
  data: new SlashCommandBuilder()
    .setName('staff')
    .setDescription('Tampilkan daftar admin, moderator, dan mentor')
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('Lihat daftar staff yang aktif di server saat ini')
    )
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('(Admin) Pasang panel daftar staff di channel tertentu')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel tujuan untuk memasang panel staff')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === 'view') {
      await interaction.deferReply();
      const embed = await buildStaffListEmbed(guild);
      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'panel') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
          content: '❌ Perintah memasang panel khusus untuk Administrator.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
      const embed = await buildStaffListEmbed(guild);

      await targetChannel.send({ embeds: [embed] });
      return interaction.editReply({
        content: `✅ Panel daftar staff berhasil dipasang di ${targetChannel.toString()}!`,
      });
    }
  },
};
