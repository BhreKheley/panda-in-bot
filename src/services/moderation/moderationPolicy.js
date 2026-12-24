// Kebijakan moderasi per server (dapat diubah di /pengaturan → Moderasi):
// DM ke member saat dikenai tindakan, dan eskalasi otomatis dari jumlah peringatan.

import { buildPandaEmbed } from '../../ui/panda.js';
import { logModerationAction } from '../../utils/moderation.js';
import { logger } from '../../utils/logger.js';

export const MODERATION_DEFAULTS = Object.freeze({
  dmOnAction: true,
  escalation: Object.freeze({ enabled: true, timeoutAt: 3, timeoutMinutes: 60, timeout2At: 5, timeout2Minutes: 1440, kickAt: 0 }),
});
export const ESCALATION_LIMITS = Object.freeze({ maxWarns: 20, maxTimeoutMinutes: 40320 }); // 28 hari (batas Discord)

const key = (guildId) => `guild:${guildId}:moderation_policy`;

export async function getModerationPolicy(client, guildId) {
  const saved = (await client.db.get(key(guildId), {})) ?? {};
  return {
    ...MODERATION_DEFAULTS,
    ...saved,
    escalation: { ...MODERATION_DEFAULTS.escalation, ...(saved.escalation ?? {}) },
  };
}

export async function saveModerationPolicy(client, guildId, changes) {
  const current = await getModerationPolicy(client, guildId);
  const next = { ...current, ...changes, escalation: { ...current.escalation, ...(changes.escalation ?? {}) } };
  await client.db.set(key(guildId), next);
  return next;
}

/** 60 → "1 jam", 1440 → "1 hari", 90 → "90 menit". */
export function formatMinutes(minutes) {
  if (minutes % 1440 === 0) return `${minutes / 1440} hari`;
  if (minutes % 60 === 0) return `${minutes / 60} jam`;
  return `${minutes} menit`;
}

/** Pesan galat bila batas eskalasi tidak masuk akal, atau null. Batas 0 berarti tingkat itu mati. */
export function escalationProblem({ timeoutAt, timeoutMinutes, timeout2At, timeout2Minutes, kickAt }) {
  const { maxWarns, maxTimeoutMinutes } = ESCALATION_LIMITS;
  const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (![timeoutAt, timeout2At, kickAt].every((v) => inRange(v, 0, maxWarns))) return `Batas peringatan harus bilangan bulat 0 sampai ${maxWarns}.`;
  if (![timeoutMinutes, timeout2Minutes].every((v) => inRange(v, 1, maxTimeoutMinutes))) return `Lama timeout harus 1 sampai ${maxTimeoutMinutes} menit.`;
  const active = [timeoutAt, timeout2At, kickAt].filter((v) => v > 0);
  if (active.some((v, i) => i > 0 && v <= active[i - 1])) return 'Batas harus berurutan: timeout pertama, timeout kedua, lalu kick.';
  return null;
}

/** Hukuman untuk jumlah peringatan tertentu. Tingkat terberat yang sudah tercapai yang dipakai. */
export function warnPenalty(escalation, totalCount) {
  const reached = (at) => at > 0 && totalCount >= at;
  if (!escalation?.enabled) return null;
  if (reached(escalation.kickAt)) return { type: 'kick' };
  if (reached(escalation.timeout2At)) return { type: 'timeout', minutes: escalation.timeout2Minutes };
  if (reached(escalation.timeoutAt)) return { type: 'timeout', minutes: escalation.timeoutMinutes };
  return null;
}

const ACTION_LABEL = { warn: 'Peringatan', timeout: 'Timeout', kick: 'Dikeluarkan', ban: 'Ban' };

/** DM ke member yang dikenai tindakan. Gagal DM (DM tertutup) tidak boleh menggagalkan tindakan. */
export async function notifyModerationTarget({ guild, user, action, reason, detail, policy }) {
  try {
    const p = policy ?? await getModerationPolicy(guild.client, guild.id);
    if (!p.dmOnAction || !user || user.bot) return false;
    const embed = buildPandaEmbed({
      title: `${ACTION_LABEL[action] ?? 'Tindakan moderasi'} di ${guild.name}`,
      description: 'Pesan otomatis dari moderator server.',
      tone: action === 'warn' ? 'warning' : 'error',
      fields: [
        { name: 'Alasan', value: reason || 'Tidak disebutkan', inline: false },
        ...(detail ? [{ name: 'Detail', value: detail, inline: false }] : []),
      ],
    });
    await user.send({ embeds: [embed] });
    return true;
  } catch {
    return false;
  }
}

/** Eskalasi otomatis setelah peringatan baru. Mengembalikan catatan untuk moderator, atau null. */
export async function applyWarnEscalation({ guild, member, totalCount, policy, reason }) {
  const penalty = warnPenalty(policy.escalation, totalCount);
  if (!penalty || !member) return null;
  const bot = guild.client.user;
  const why = `Eskalasi otomatis: ${totalCount} peringatan`;
  const log = (action, extra = {}) => logModerationAction({ client: guild.client, guild, event: {
    action, target: `${member.user.tag} (${member.id})`, executor: `${bot?.tag ?? 'Pajri'} (otomatis)`,
    reason: `${why}. Terakhir: ${reason}`, metadata: { userId: member.id, moderatorId: bot?.id }, ...extra,
  } });

  try {
    if (penalty.type === 'kick') {
      if (!member.kickable) return `Batas kick tercapai (${totalCount} peringatan), tetapi bot tidak bisa mengeluarkan anggota ini.`;
      await notifyModerationTarget({ guild, user: member.user, action: 'kick', reason: `Mencapai ${totalCount} peringatan.`, policy });
      await member.kick(why);
      const caseId = await log('Member Kicked');
      return `Anggota **dikeluarkan** otomatis karena mencapai ${totalCount} peringatan. Kasus #${caseId}.`;
    }

    const ms = penalty.minutes * 60_000;
    const duration = formatMinutes(penalty.minutes);
    if (!member.moderatable) return `Batas timeout tercapai (${totalCount} peringatan), tetapi bot tidak bisa memberi timeout ke anggota ini.`;
    if ((member.communicationDisabledUntilTimestamp ?? 0) > Date.now() + ms) return 'Anggota sedang menjalani timeout yang lebih lama, jadi lamanya tidak diubah.';
    await notifyModerationTarget({ guild, user: member.user, action: 'timeout', reason: `Mencapai ${totalCount} peringatan.`, detail: `Lama: ${duration}`, policy });
    await member.timeout(ms, why);
    const caseId = await log('Member Timed Out', { duration });
    return `Anggota otomatis terkena **timeout ${duration}** karena mencapai ${totalCount} peringatan. Kasus #${caseId}.`;
  } catch (error) {
    logger.warn('Eskalasi peringatan gagal:', error);
    return 'Eskalasi otomatis gagal dijalankan. Periksa izin bot.';
  }
}
