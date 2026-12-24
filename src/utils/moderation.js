// moderation.js

import { logEvent as logAuditEvent, EVENT_TYPES } from '../services/loggingService.js';
import { formatLogLine } from './logging/logEmbeds.js';
import { logger } from './logger.js';
import { getFromDb, setInDb } from './database.js';
import { Mutex } from './mutex.js';

const ACTION_TO_EVENT_TYPE = {
  'Member Banned': EVENT_TYPES.MODERATION_BAN,
  'Trap Ban Failed': EVENT_TYPES.MODERATION_BAN,
  'Member Kicked': EVENT_TYPES.MODERATION_KICK,
  'Member Timed Out': EVENT_TYPES.MODERATION_TIMEOUT,
  'Member Untimeouted': EVENT_TYPES.MODERATION_UNTIMEOUT,
  'Member Unbanned': EVENT_TYPES.MODERATION_UNBAN,
  'User Warned': EVENT_TYPES.MODERATION_WARN,
  'Warnings Viewed': EVENT_TYPES.MODERATION_WARN,
  'Messages Purged': EVENT_TYPES.MODERATION_PURGE,
  'Channel Locked': EVENT_TYPES.MODERATION_LOCK,
  'Channel Unlocked': EVENT_TYPES.MODERATION_UNLOCK,
  'DM Sent': EVENT_TYPES.MODERATION_DM,
  'Bot Message Sent': EVENT_TYPES.MODERATION_CONFIG,
  'Log Channel Activated': EVENT_TYPES.MODERATION_CONFIG,
  'Log Filter Updated': EVENT_TYPES.MODERATION_CONFIG,
  'Case Created': EVENT_TYPES.MODERATION_CONFIG,
  'Case Updated': EVENT_TYPES.MODERATION_CONFIG,
};

const ACTION_LABELS = {
  'Member Banned': 'Ban',
  'Trap Ban Failed': 'Ban dari channel jebakan gagal',
  'Member Kicked': 'Dikeluarkan',
  'Member Timed Out': 'Timeout',
  'Member Untimeouted': 'Timeout dicabut',
  'Member Unbanned': 'Ban dibatalkan',
  'User Warned': 'Peringatan',
  'Messages Purged': 'Pesan dihapus',
  'Channel Locked': 'Channel dikunci',
  'Channel Unlocked': 'Channel dibuka',
};
export const moderationActionLabel = (action) => ACTION_LABELS[action] ?? action;

const META_LABELS = { count: 'Jumlah pesan', totalWarns: 'Peringatan aktif', dm: 'DM ke anggota' };

function buildModerationLogData(event) {
  const targetId = event.target?.match(/\((\d+)\)/)?.[1];
  const userId = event.metadata?.userId || targetId;

  const lines = [];
  if (event.target) lines.push(formatLogLine(userId ? 'Anggota' : 'Channel', event.target));
  if (event.executor) lines.push(formatLogLine('Moderator', event.executor));
  if (event.reason) {
    lines.push(formatLogLine('Alasan', event.reason.length > 900 ? `${event.reason.substring(0, 897)}...` : event.reason));
  }
  if (event.duration) lines.push(formatLogLine('Lama', event.duration));
  for (const [key, label] of Object.entries(META_LABELS)) {
    const value = event.metadata?.[key];
    if (value !== undefined && value !== null) lines.push(formatLogLine(label, String(value)));
  }

  const label = moderationActionLabel(event.action);
  return {
    title: event.caseId ? `Kasus #${event.caseId}: ${label}` : label,
    lines,
    userId: userId || undefined,
  };
}

export async function logEvent({ client, guild, guildId, event, components }) {
  try {
    if (!guild && guildId) {
      guild = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId).catch(() => null);
    }
    if (!guild) {
      logger.warn('logEvent invoked without valid guild or guildId');
      return;
    }

    const eventType = ACTION_TO_EVENT_TYPE[event.action] || EVENT_TYPES.MODERATION_CONFIG;
    const data = buildModerationLogData(event);

    await logAuditEvent({
      client,
      guildId: guild.id,
      eventType,
      data,
      components,
    });

    logger.info(`Moderation action logged: ${event.action} by ${event.executor} on ${event.target} in guild ${guild.id}`);
  } catch (error) {
    logger.error('Error logging moderation event:', error);
  }
}

export async function generateCaseId(client, guildId) {
  try {
    const caseKey = `moderation_cases_${guildId}`;
    const currentCase = await getFromDb(caseKey, 0);
    const nextCase = currentCase + 1;
    await setInDb(caseKey, nextCase);
    return nextCase;
  } catch (error) {
    logger.error("Error generating case ID:", error);
return Date.now();
  }
}

export async function storeModerationCase({ guildId, caseId, caseData }) {
  try {
    const caseKey = `moderation_case_${guildId}_${caseId}`;
    const caseDataWithTimestamp = {
      ...caseData,
      createdAt: new Date().toISOString(),
      caseId
    };
    
    await setInDb(caseKey, caseDataWithTimestamp);
    
    const caseListKey = `moderation_cases_list_${guildId}`;
    const caseList = await getFromDb(caseListKey, []);
    caseList.push(caseDataWithTimestamp);
    
    if (caseList.length > 1000) {
      caseList.splice(0, caseList.length - 1000);
    }
    
    await setInDb(caseListKey, caseList);
    return true;
  } catch (error) {
    logger.error("Error storing moderation case:", error);
    return false;
  }
}

export async function getModerationCases(guildId, filters = {}) {
  try {
    const { userId, moderatorId, action, limit = 50, offset = 0 } = filters;
    
    const allCases = [];
    
    const caseListKey = `moderation_cases_list_${guildId}`;
    const caseList = await getFromDb(caseListKey, []);
    
    let filteredCases = caseList;
    
    if (userId) {
      filteredCases = filteredCases.filter(case_ => case_.targetUserId === userId);
    }
    
    if (moderatorId) {
      filteredCases = filteredCases.filter(case_ => case_.moderatorId === moderatorId);
    }
    
    if (action) {
      filteredCases = filteredCases.filter(case_ => case_.action === action);
    }
    
    filteredCases.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    return filteredCases.slice(offset, offset + limit);
  } catch (error) {
    logger.error("Error getting moderation cases:", error);
    return [];
  }
}

export async function logModerationAction({ client, guild, event, components }) {
  // Nomor kasus dan daftar kasus dibaca lalu ditulis ulang, jadi dikunci supaya dua tindakan bersamaan tidak bertabrakan.
  const caseId = await Mutex.runExclusive(`moderation-case:${guild.id}`, async () => {
    const id = await generateCaseId(client, guild.id);
    await storeModerationCase({
      guildId: guild.id,
      caseId: id,
      caseData: {
        action: event.action,
        target: event.target,
        executor: event.executor,
        reason: event.reason,
        duration: event.duration,
        metadata: event.metadata,
        targetUserId: event.metadata?.userId,
        moderatorId: event.metadata?.moderatorId,
      },
    });
    return id;
  });

  await logEvent({ client, guild, components, event: { ...event, caseId } });
  return caseId;
}
