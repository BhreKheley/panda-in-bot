import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  AttachmentBuilder,
} from 'discord.js';
import { buildPandaEmbed } from '../../ui/panda.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getModerationCases, logModerationAction, moderationActionLabel } from '../../utils/moderation.js';
import { WarningService } from '../../services/moderation/warningService.js';
import { applyWarnEscalation, formatMinutes, getModerationPolicy, notifyModerationTarget } from '../../services/moderation/moderationPolicy.js';
import { getCachedGuideCard, renderModGuideCard } from '../../utils/imageGenerator.js';
import { logger } from '../../utils/logger.js';
import { ModerationService } from '../../services/moderation/moderationService.js';
import { handleModerationReasonAutocomplete } from '../../services/moderation/moderationTemplates.js';
import { lookupConfession } from '../Community/confession.js';

function checkHierarchy(interaction, targetMember, botMember) {
  if (targetMember.id === interaction.user.id) {
    return 'Tindakan moderasi tidak bisa dilakukan terhadap diri sendiri.';
  }
  if (targetMember.id === botMember?.id) {
    return 'Tindakan moderasi tidak bisa dilakukan terhadap bot ini.';
  }
  if (targetMember.id === interaction.guild.ownerId) {
    return 'Pemilik server tidak bisa ditindak.';
  }
  if (interaction.guild.ownerId !== interaction.user.id && targetMember.roles?.highest?.position >= interaction.member?.roles?.highest?.position) {
    return 'Role anggota itu setara atau lebih tinggi dari role moderator.';
  }
  if (botMember && targetMember.roles?.highest?.position >= botMember.roles?.highest?.position) {
    return 'Role bot tidak cukup tinggi untuk menindak anggota ini.';
  }
  return null;
}

/**
 * Izin Discord minimum per subcommand. `/mod` terlihat oleh pemegang ModerateMembers,
 * jadi tindakan yang lebih berat (kick, ban) dicek ulang di sini agar moderator
 * tanpa izin Ban/Kick tidak bisa memakai `/mod` untuk melewati batas itu.
 */
export const MOD_SUBCOMMAND_PERMISSIONS = Object.freeze({
  timeout: PermissionFlagsBits.ModerateMembers,
  untimeout: PermissionFlagsBits.ModerateMembers,
  warn: PermissionFlagsBits.ModerateMembers,
  warnings: PermissionFlagsBits.ModerateMembers,
  cases: PermissionFlagsBits.ModerateMembers,
  kick: PermissionFlagsBits.KickMembers,
  ban: PermissionFlagsBits.BanMembers,
  unban: PermissionFlagsBits.BanMembers,
  purge: PermissionFlagsBits.ManageMessages,
  lock: PermissionFlagsBits.ManageChannels,
  menfess: PermissionFlagsBits.ManageGuild,
});

const PERMISSION_LABELS = Object.freeze({
  [String(PermissionFlagsBits.ModerateMembers)]: 'Timeout Members',
  [String(PermissionFlagsBits.KickMembers)]: 'Kick Members',
  [String(PermissionFlagsBits.BanMembers)]: 'Ban Members',
  [String(PermissionFlagsBits.ManageMessages)]: 'Manage Messages',
  [String(PermissionFlagsBits.ManageChannels)]: 'Manage Channels',
  [String(PermissionFlagsBits.ManageGuild)]: 'Manage Server',
});

/** Pesan galat bila member tidak punya izin untuk subcommand, atau null bila boleh. */
export function missingModPermission(sub, memberPermissions) {
  const required = MOD_SUBCOMMAND_PERMISSIONS[sub];
  if (!required) return null;
  if (memberPermissions?.has(required)) return null;
  return `Perintah \`/mod ${sub}\` butuh izin **${PERMISSION_LABELS[String(required)] ?? 'tambahan'}**.`;
}

function moderationErrorMessage(error) {
  return error?.userMessage || error?.message || 'Tindakan moderasi gagal.';
}

function reasonOption(opt, description = 'Alasan tindakan (pilih template atau ketik sendiri)') {
  return opt.setName('reason').setDescription(description).setAutocomplete(true);
}

export default {
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Pusat tindakan dan audit ketertiban server (Staff Moderasi)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName('timeout')
        .setDescription('Bungkam sementara member yang melanggar aturan')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('duration').setDescription('Durasi bungkam dalam menit (default: 10, maks 40320)').setMinValue(1).setMaxValue(40320).setRequired(false))
        .addStringOption((opt) => reasonOption(opt).setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('untimeout')
        .setDescription('Cabut timeout member sebelum waktunya habis')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => reasonOption(opt, 'Alasan pencabutan').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('kick')
        .setDescription('Keluarkan member dari server')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => reasonOption(opt).setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('ban')
        .setDescription('Ban anggota dari server')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => reasonOption(opt).setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('unban')
        .setDescription('Buka ban member berdasarkan User ID')
        .addStringOption((opt) => opt.setName('userid').setDescription('User ID atau mention member').setRequired(true))
        .addStringOption((opt) => reasonOption(opt, 'Alasan unban').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('warn')
        .setDescription('Beri peringatan resmi atas pelanggaran aturan server')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addStringOption((opt) => reasonOption(opt, 'Alasan peringatan').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('warnings')
        .setDescription('Lihat seluruh riwayat peringatan seorang member')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('purge')
        .setDescription('Hapus sejumlah pesan di channel saat ini (1-100)')
        .addIntegerOption((opt) => opt.setName('count').setDescription('Jumlah pesan').setMinValue(1).setMaxValue(100).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('cases')
        .setDescription('Lihat riwayat log penindakan moderasi di server')
        .addUserOption((opt) => opt.setName('user').setDescription('Filter berdasarkan target user (opsional)'))
        .addIntegerOption((opt) => opt.setName('limit').setDescription('Jumlah case (default: 5)').setMinValue(1).setMaxValue(20))
    )
    .addSubcommand((sub) =>
      sub
        .setName('lock')
        .setDescription('Kunci atau buka kembali izin kirim pesan channel ini')
        .addBooleanOption((opt) => opt.setName('locked').setDescription('True untuk mengunci, False untuk membuka').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('menfess')
        .setDescription('Telusuri pengirim menfess atau balasan (khusus pengurus)')
        .addStringOption((opt) => opt.setName('id').setDescription('ID menfess atau balasan (ada di footer)').setRequired(true))
    ),

  async autocomplete(interaction) {
    return handleModerationReasonAutocomplete(interaction);
  },

  async execute(interaction, config, client) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const botMember = guild.members.me;

    const permissionError = missingModPermission(sub, interaction.memberPermissions);
    if (permissionError) {
      return interaction.reply({ content: permissionError, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'menfess') {
      return lookupConfession(interaction, client);
    }

    if (sub === 'cases') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      const targetUser = interaction.options.getUser('user');
      const limit = interaction.options.getInteger('limit') || 5;

      const cases = await getModerationCases(guild.id, {
        userId: targetUser?.id,
        limit,
      });

      let files = [];
      try {
        const guideBuffer = await getCachedGuideCard('mod-guide-card', () =>
          renderModGuideCard({ guildName: guild.name })
        );
        if (guideBuffer) {
          files.push(new AttachmentBuilder(guideBuffer, { name: 'mod-guide.png' }));
        }
      } catch (err) {
        logger.debug('Failed to render mod guide card:', err?.message);
      }

      if (!cases || cases.length === 0) {
        const emptyEmbed = buildPandaEmbed({
          title: 'Riwayat Moderasi Bersih',
          description: targetUser
            ? `Tidak ada catatan pelanggaran untuk ${targetUser.toString()}.`
            : 'Belum ada riwayat kasus moderasi yang tercatat di server ini.',
          tone: 'panel',
        });
        if (files.length) emptyEmbed.setImage('attachment://mod-guide.png');
        return InteractionHelper.safeEditReply(interaction, { embeds: [emptyEmbed], files });
      }

      const caseLines = cases.map((c) => {
        const time = c.createdAt ? `<t:${Math.floor(new Date(c.createdAt).getTime() / 1000)}:R>` : '';
        const target = c.targetUserId ? `<@${c.targetUserId}>` : c.target ?? '-';
        const reason = (c.reason || 'Tidak disebutkan').slice(0, 120);
        return `**Kasus #${c.caseId}: ${moderationActionLabel(c.action)}** untuk ${target} ${time}\nAlasan: ${reason}`;
      });

      const embed = buildPandaEmbed({
        title: `Riwayat Kasus Moderasi (${cases.length})`,
        description: caseLines.join('\n\n'),
        tone: 'accent',
      });
      if (files.length) embed.setImage('attachment://mod-guide.png');

      return InteractionHelper.safeEditReply(interaction, { embeds: [embed], files });
    }

    if (sub === 'warn') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      return warnMember(interaction, client);
    }

    if (sub === 'warnings') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      const targetUser = interaction.options.getUser('user');

      const warnings = await WarningService.getWarnings(guild.id, targetUser.id);

      if (!warnings || warnings.length === 0) {
        const cleanEmbed = buildPandaEmbed({
          title: 'Tidak Ada Peringatan',
          description: `Member ${targetUser.toString()} tidak memiliki catatan peringatan aktif di server ini.`,
          tone: 'panel',
        });
        return InteractionHelper.safeEditReply(interaction, { embeds: [cleanEmbed] });
      }

      const warnLines = warnings.map((w, idx) => {
        const timeStr = w.timestamp ? `<t:${Math.floor(w.timestamp / 1000)}:R>` : '';
        return `\`#${idx + 1}\` Alasan: ${w.reason}\n  Moderator: <@${w.moderatorId}> ${timeStr}`;
      });

      const embed = buildPandaEmbed({
        title: `Riwayat Peringatan • ${targetUser.username} (${warnings.length})`,
        description: warnLines.join('\n\n'),
        tone: 'warning',
      });

      return InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    }

    if (sub === 'purge') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      const count = interaction.options.getInteger('count');
      const deleted = await interaction.channel.bulkDelete(count, true).catch((e) => {
        logger.error('Error in bulkDelete:', e);
        return null;
      });

      if (!deleted) {
        return InteractionHelper.safeEditReply(interaction, { content: 'Pesan gagal dihapus. Periksa izin bot di channel ini.' });
      }

      const deletedCount = deleted.size;
      const caseId = await logModerationAction({ client, guild, event: {
        action: 'Messages Purged',
        target: interaction.channel.toString(),
        executor: `${interaction.user.tag} (${interaction.user.id})`,
        metadata: { moderatorId: interaction.user.id, count: deletedCount },
      } });
      const embed = buildPandaEmbed({
        title: 'Pembersihan Pesan Selesai',
        description: `Berhasil menghapus **${deletedCount}** pesan di channel ${interaction.channel.toString()}. Kasus #${caseId}.`,
        tone: 'success',
      });

      return InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    }

    if (sub === 'lock') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      const locked = interaction.options.getBoolean('locked');
      const everyoneRole = guild.roles.everyone;

      await interaction.channel.permissionOverwrites.edit(everyoneRole, {
        SendMessages: !locked,
      });
      const caseId = await logModerationAction({ client, guild, event: {
        action: locked ? 'Channel Locked' : 'Channel Unlocked',
        target: interaction.channel.toString(),
        executor: `${interaction.user.tag} (${interaction.user.id})`,
        metadata: { moderatorId: interaction.user.id },
      } });

      const embed = buildPandaEmbed({
        title: locked ? 'Channel Dikunci' : 'Channel Dibuka Kembali',
        description: locked
          ? `Channel ${interaction.channel.toString()} dikunci untuk @everyone. Kasus #${caseId}.`
          : `Channel ${interaction.channel.toString()} dibuka kembali. Anggota bisa mengirim pesan. Kasus #${caseId}.`,
        tone: locked ? 'warning' : 'success',
      });

      return InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    }

    if (sub === 'timeout' || sub === 'untimeout' || sub === 'kick' || sub === 'ban' || sub === 'unban') {
      await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
      try {
        const embed = await runMemberAction(sub, interaction, client);
        return InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
      } catch (error) {
        logger.debug(`/mod ${sub} failed:`, error?.message);
        return InteractionHelper.safeEditReply(interaction, { content: moderationErrorMessage(error) });
      }
    }
  },
};


/**
 * Tindakan terhadap member lewat ModerationService: cek hierarki role, kirim DM ke target,
 * lalu catat kasus moderasi (case ID) agar muncul di `/mod cases`.
 */
async function runMemberAction(sub, interaction, client) {
  const guild = interaction.guild;
  const moderator = interaction.member;

  if (sub === 'unban') {
    const rawTarget = interaction.options.getString('userid');
    const targetId = String(rawTarget).replace(/[<@!>]/g, '').trim();
    if (!/^\d{17,20}$/.test(targetId)) {
      throw new Error('Masukkan User ID atau mention yang valid.');
    }
    const user = await client.users.fetch(targetId).catch(() => null);
    if (!user) throw new Error(`User dengan ID \`${targetId}\` tidak ditemukan.`);
    const reason = interaction.options.getString('reason') || 'Unban oleh moderator';
    const result = await ModerationService.unbanUser({ guild, user, moderator, reason });
    return buildPandaEmbed({
      title: 'Unban Berhasil',
      description: `**${user.tag}** (\`${user.id}\`) sudah bisa masuk lagi.\nAlasan: ${reason}\nKasus: #${result.caseId}`,
      tone: 'success',
    });
  }

  const targetUser = interaction.options.getUser('user');
  if (targetUser.id === interaction.user.id) throw new Error('Tindakan moderasi tidak bisa dilakukan terhadap diri sendiri.');
  if (targetUser.id === client.user.id) throw new Error('Tindakan moderasi tidak bisa dilakukan terhadap bot ini.');

  if (sub === 'ban') {
    const reason = interaction.options.getString('reason') || 'Diban oleh moderator';
    const result = await ModerationService.banUser({ guild, user: targetUser, moderator, reason });
    return buildPandaEmbed({
      title: 'Anggota diban',
      description: `**${targetUser.tag}** (\`${targetUser.id}\`) diban dari server.\nAlasan: ${reason}\nKasus: #${result.caseId}`,
      tone: 'error',
    });
  }

  const member = await guild.members.fetch(targetUser.id).catch(() => null);
  if (!member) throw new Error('Member tidak ditemukan di server.');

  if (sub === 'kick') {
    const reason = interaction.options.getString('reason') || 'Dikeluarkan oleh moderator';
    const result = await ModerationService.kickUser({ guild, member, moderator, reason });
    return buildPandaEmbed({
      title: 'Anggota dikeluarkan',
      description: `**${targetUser.tag}** telah dikeluarkan dari server.\nAlasan: ${reason}\nKasus: #${result.caseId}`,
      tone: 'error',
    });
  }

  if (sub === 'untimeout') {
    const reason = interaction.options.getString('reason') || 'Timeout dicabut oleh moderator';
    const result = await ModerationService.removeTimeoutUser({ guild, member, moderator, reason });
    return buildPandaEmbed({
      title: 'Timeout Dicabut',
      description: `${member.toString()} sudah bisa mengirim pesan lagi.\nAlasan: ${reason}${result?.caseId ? `\nKasus: #${result.caseId}` : ''}`,
      tone: 'success',
    });
  }

  // timeout
  const durationMin = interaction.options.getInteger('duration') || 10;
  const reason = interaction.options.getString('reason') || 'Melanggar tata tertib server';
  const result = await ModerationService.timeoutUser({
    guild,
    member,
    moderator,
    durationMs: durationMin * 60 * 1000,
    reason,
  });
  return buildPandaEmbed({
    title: 'Anggota terkena timeout',
    description: `${member.toString()} terkena timeout selama **${formatMinutes(durationMin)}**.\nAlasan: ${reason}\nKasus: #${result.caseId}`,
    tone: 'warning',
  });
}

/** Peringatan resmi: simpan, kirim DM, catat kasus, lalu jalankan eskalasi bila batasnya tercapai. */
async function warnMember(interaction, client) {
  const { guild } = interaction;
  const targetUser = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason') || 'Melanggar tata tertib server';
  const member = await guild.members.fetch(targetUser.id).catch(() => null);

  const hierarchyError = member && checkHierarchy(interaction, member, guild.members.me);
  if (hierarchyError) return InteractionHelper.safeEditReply(interaction, { content: hierarchyError });

  const { totalCount } = await WarningService.addWarning({
    guildId: guild.id,
    userId: targetUser.id,
    moderatorId: interaction.user.id,
    reason,
  });
  const policy = await getModerationPolicy(client, guild.id);
  const dm = await notifyModerationTarget({ guild, user: targetUser, action: 'warn', reason, detail: `Jumlah peringatan aktif: ${totalCount}`, policy });
  const caseId = await logModerationAction({ client, guild, event: {
    action: 'User Warned',
    target: `${targetUser.tag} (${targetUser.id})`,
    executor: `${interaction.user.tag} (${interaction.user.id})`,
    reason,
    metadata: { userId: targetUser.id, moderatorId: interaction.user.id, totalWarns: totalCount, dm: dm ? 'Terkirim' : 'Tidak terkirim' },
  } });
  const escalation = await applyWarnEscalation({ guild, member, totalCount, policy, reason });

  return InteractionHelper.safeEditReply(interaction, { embeds: [buildPandaEmbed({
    title: 'Peringatan tercatat',
    description: [
      `${targetUser} mendapat peringatan resmi.`,
      `Alasan: ${reason}\nPeringatan aktif: **${totalCount}**\nKasus: #${caseId}\nDM: ${dm ? 'terkirim' : 'tidak terkirim'}`,
      escalation,
    ].filter(Boolean).join('\n\n'),
    tone: 'warning',
  })] });
}
