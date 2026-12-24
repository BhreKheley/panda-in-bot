// moderationService.js

import { PermissionFlagsBits, RESTJSONErrorCodes } from 'discord.js';
import { logger } from '../../utils/logger.js';
import { PajriBotError, ErrorTypes } from '../../utils/errorHandler.js';
import { logModerationAction } from '../../utils/moderation.js';
import { formatMinutes, notifyModerationTarget } from './moderationPolicy.js';

function getTargetLabel(target) {
  return target.user?.tag ?? target.displayName ?? 'anggota ini';
}

/** Galat dengan pesan yang aman ditampilkan ke moderator. */
const refuse = (message, type = ErrorTypes.PERMISSION) => new PajriBotError(message, type, message);
const cannotAct = (action, member) => refuse(`Bot tidak bisa ${action} **${getTargetLabel(member)}**. Anggota itu mungkin punya izin Administrator atau role dari integrasi.`);

function getHighestRole(member) {
  return member?.roles?.highest ?? null;
}

export class ModerationService {

  static buildHierarchyMessage({ actor, actorRole, targetRole, targetLabel, action }) {
    const who = actor === 'moderator' ? 'role moderator' : 'role bot';
    return `Tidak bisa ${action} **${targetLabel}**. Role anggota itu (**${targetRole.name}**) setara atau lebih tinggi dari ${who} (**${actorRole.name}**).`;
  }

  static validateHierarchy(moderator, target, action) {
    if (!moderator || !target) {
      return { valid: false, error: 'Moderator atau anggota tidak dikenali.' };
    }

    if (moderator.guild?.ownerId === moderator.id) {
      return { valid: true };
    }

    const modRole = getHighestRole(moderator);
    const targetRole = getHighestRole(target);

    if (!modRole || !targetRole) {
      return {
        valid: false,
        error: 'Urutan role tidak terbaca. Coba lagi.',
      };
    }

    if (modRole.position <= targetRole.position) {
      return {
        valid: false,
        error: this.buildHierarchyMessage({
          actor: 'moderator',
          actorRole: modRole,
          targetRole,
          targetLabel: getTargetLabel(target),
          action,
        }),
      };
    }

    return { valid: true };
  }

  static validateBotHierarchy(target, action) {
    if (!target) {
      return { valid: false, error: 'Anggota tidak dikenali.' };
    }

    const botMember = target.guild?.members?.me;
    if (!botMember) {
      return { valid: false, error: 'Data bot di server ini tidak terbaca. Coba lagi.' };
    }

    const botRole = getHighestRole(botMember);
    const targetRole = getHighestRole(target);

    if (!botRole || !targetRole) {
      return {
        valid: false,
        error: 'Urutan role bot tidak terbaca. Coba lagi.',
      };
    }

    if (botRole.position <= targetRole.position) {
      return {
        valid: false,
        error: this.buildHierarchyMessage({
          actor: 'bot',
          actorRole: botRole,
          targetRole,
          targetLabel: getTargetLabel(target),
          action,
        }),
      };
    }

    return { valid: true };
  }

  static assertModerationHierarchy(moderator, target, action) {
    const botCheck = this.validateBotHierarchy(target, action);
    if (!botCheck.valid) {
      throw new PajriBotError(botCheck.error, ErrorTypes.PERMISSION, botCheck.error);
    }

    const modCheck = this.validateHierarchy(moderator, target, action);
    if (!modCheck.valid) {
      throw new PajriBotError(modCheck.error, ErrorTypes.PERMISSION, modCheck.error);
    }
  }

  static async banUser({
    guild,
    user,
    moderator,
    reason = 'Tidak disebutkan'
  }) {
    try {
      if (!guild || !user || !moderator) {
        throw refuse('Data tindakan tidak lengkap.', ErrorTypes.VALIDATION);
      }

      let targetMember = null;
      try {
        targetMember = await guild.members.fetch(user.id).catch(() => null);
      } catch (err) {
        logger.debug('Target not in guild, proceeding with ban');
      }

      if (targetMember) {
        this.assertModerationHierarchy(moderator, targetMember, 'mem-ban');
        // Dicek sebelum DM supaya orang tidak diberi tahu soal ban yang gagal.
        if (targetMember.bannable === false) throw cannotAct('mem-ban', targetMember);
      } else {

        const isOwner = guild.ownerId === moderator.id;
        const hasHighPerms = moderator.permissions.has(PermissionFlagsBits.ManageGuild);

        if (!isOwner && !hasHighPerms) {
            throw refuse('Mem-ban orang yang tidak ada di server butuh izin Kelola Server.');
        }
      }

      await notifyModerationTarget({ guild, user, action: 'ban', reason });
      await guild.members.ban(user.id, { reason });

      const caseId = await logModerationAction({
        client: guild.client,
        guild,
        event: {
          action: 'Member Banned',
          target: `${user.tag} (${user.id})`,
          executor: `${moderator.user.tag} (${moderator.id})`,
          reason,
          metadata: {
            userId: user.id,
            moderatorId: moderator.id
          }
        }
      });

      logger.info(`User banned: ${user.tag} by ${moderator.user.tag} in ${guild.name}`);
      
      return {
        caseId,
        user: user.tag,
        reason
      };
    } catch (error) {
      logger.error('Error banning user:', error);
      throw error;
    }
  }

  static async kickUser({
    guild,
    member,
    moderator,
    reason = 'Tidak disebutkan'
  }) {
    try {
      if (!guild || !member || !moderator) {
        throw refuse('Data tindakan tidak lengkap.', ErrorTypes.VALIDATION);
      }

      this.assertModerationHierarchy(moderator, member, 'mengeluarkan');

      if (!member.kickable) {
        throw cannotAct('mengeluarkan', member);
      }

      await notifyModerationTarget({ guild, user: member.user, action: 'kick', reason });
      await member.kick(reason);

      const caseId = await logModerationAction({
        client: guild.client,
        guild,
        event: {
          action: 'Member Kicked',
          target: `${member.user.tag} (${member.id})`,
          executor: `${moderator.user.tag} (${moderator.id})`,
          reason,
          metadata: {
            userId: member.id,
            moderatorId: moderator.id
          }
        }
      });

      logger.info(`User kicked: ${member.user.tag} by ${moderator.user.tag} in ${guild.name}`);
      
      return {
        caseId,
        user: member.user.tag,
        reason
      };
    } catch (error) {
      logger.error('Error kicking user:', error);
      throw error;
    }
  }

  static async timeoutUser({
    guild,
    member,
    moderator,
    durationMs,
    reason = 'Tidak disebutkan'
  }) {
    try {
      if (!guild || !member || !moderator || !durationMs) {
        throw refuse('Data tindakan tidak lengkap.', ErrorTypes.VALIDATION);
      }

      this.assertModerationHierarchy(moderator, member, 'memberi timeout ke');

      if (!member.moderatable) {
        throw cannotAct('memberi timeout ke', member);
      }

      await notifyModerationTarget({ guild, user: member.user, action: 'timeout', reason, detail: `Lama: ${formatMinutes(Math.round(durationMs / 60000))}` });
      await member.timeout(durationMs, reason);

      const durationMinutes = Math.floor(durationMs / 60000);
      const caseId = await logModerationAction({
        client: guild.client,
        guild,
        event: {
          action: 'Member Timed Out',
          target: `${member.user.tag} (${member.id})`,
          executor: `${moderator.user.tag} (${moderator.id})`,
          reason,
          duration: formatMinutes(durationMinutes),
          metadata: {
            userId: member.id,
            moderatorId: moderator.id,
            durationMs
          }
        }
      });

      logger.info(`User timed out: ${member.user.tag} by ${moderator.user.tag} in ${guild.name}`);
      
      return {
        caseId,
        user: member.user.tag,
        duration: durationMinutes,
        reason
      };
    } catch (error) {
      logger.error('Error timing out user:', error);
      throw error;
    }
  }

  static async removeTimeoutUser({
    guild,
    member,
    moderator,
    reason = 'Timeout dicabut oleh moderator'
  }) {
    try {
      if (!guild || !member || !moderator) {
        throw refuse('Data tindakan tidak lengkap.', ErrorTypes.VALIDATION);
      }

      this.assertModerationHierarchy(moderator, member, 'mencabut timeout');

      if (!member.moderatable) {
        throw cannotAct('mengubah timeout', member);
      }

      if (!member.isCommunicationDisabled()) {
        throw refuse(`${member.user.tag} tidak sedang terkena timeout.`, ErrorTypes.VALIDATION);
      }

      await member.timeout(null, reason);

      const caseId = await logModerationAction({
        client: guild.client,
        guild,
        event: {
          action: 'Member Untimeouted',
          target: `${member.user.tag} (${member.id})`,
          executor: `${moderator.user.tag} (${moderator.id})`,
          reason,
          metadata: {
            userId: member.id,
            moderatorId: moderator.id
          }
        }
      });

      logger.info(`Timeout removed: ${member.user.tag} by ${moderator.user.tag} in ${guild.name}`);
      
      return {
        caseId,
        user: member.user.tag
      };
    } catch (error) {
      logger.error('Error removing timeout:', error);
      throw error;
    }
  }

  static async unbanUser({
    guild,
    user,
    moderator,
    reason = 'Tidak disebutkan'
  }) {
    try {
      if (!guild || !user || !moderator) {
        throw refuse('Data tindakan tidak lengkap.', ErrorTypes.VALIDATION);
      }

      const banned = await guild.bans.fetch(user.id).catch((error) => {
        if (error.code === RESTJSONErrorCodes.UnknownBan) return null;
        throw error;
      });
      if (!banned) {
        throw refuse(`${user.tag} tidak sedang diban dari server ini.`, ErrorTypes.VALIDATION);
      }

      await guild.members.unban(user.id, reason);

      const caseId = await logModerationAction({
        client: guild.client,
        guild,
        event: {
          action: 'Member Unbanned',
          target: `${user.tag} (${user.id})`,
          executor: `${moderator.user.tag} (${moderator.id})`,
          reason,
          metadata: {
            userId: user.id,
            moderatorId: moderator.id
          }
        }
      });

      logger.info(`User unbanned: ${user.tag} by ${moderator.user.tag} in ${guild.name}`);
      
      return {
        caseId,
        user: user.tag,
        reason
      };
    } catch (error) {
      logger.error('Error unbanning user:', error);
      throw error;
    }
  }
}
