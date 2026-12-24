// Satu-satunya penentu siapa Founder dan Admin. Role-nya dipilih lewat /pengaturan > Tim inti.

import { getGuildConfig } from './config/guildConfig.js';

const hasRole = (member, roleId) => Boolean(roleId && member?.roles?.cache?.has(roleId));

/** Pemilik server selalu dianggap Founder. */
export function isFounder(member, config) {
  if (!member?.guild) return false;
  return member.id === member.guild.ownerId || hasRole(member, config?.founderRoleId);
}

/** Tim inti: Founder atau Admin. */
export function isTeamMember(member, config) {
  return isFounder(member, config) || hasRole(member, config?.adminRoleId);
}

/** Role tim yang masih ada di server, Founder lebih dulu. */
export function getTeamRoleIds(guild, config) {
  return [...new Set([config?.founderRoleId, config?.adminRoleId])].filter((id) => id && guild.roles.cache.has(id));
}

export async function isGuildFounder(client, member) {
  return isFounder(member, await getGuildConfig(client, member.guild.id));
}
