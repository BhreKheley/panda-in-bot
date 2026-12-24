// Aksi panel Moderasi di /pengaturan: setup:moderation:<dm|esc|thresholds|logs>.
import { MessageFlags, TextInputStyle } from 'discord.js';
import { ESCALATION_LIMITS, escalationProblem, getModerationPolicy, saveModerationPolicy } from './moderation/moderationPolicy.js';
import { setLogChannel } from './loggingService.js';
import { renderModerationSubPanel } from '../ui/panels/moderationSubPanel.js';
import { visibleToEveryone } from '../utils/channelPrivacy.js';
import { safeModal, safeTextInputRow } from '../utils/modalHelper.js';

const THRESHOLDS = [
  ['timeoutAt', 'Timeout 1 pada peringatan ke- (0=mati)'],
  ['timeoutMinutes', 'Lama timeout 1 dalam menit'],
  ['timeout2At', 'Timeout 2 pada peringatan ke- (0=mati)'],
  ['timeout2Minutes', `Lama timeout 2, menit (maks ${ESCALATION_LIMITS.maxTimeoutMinutes})`],
  ['kickAt', 'Kick pada peringatan ke- (0=mati)'],
];

export async function handleModerationButton(interaction, client, [action]) {
  const policy = await getModerationPolicy(client, interaction.guildId);
  if (action === 'dm') {
    await saveModerationPolicy(client, interaction.guildId, { dmOnAction: !policy.dmOnAction });
    return interaction.update(await renderModerationSubPanel(client, interaction.guild));
  }
  if (action === 'esc') {
    const esc = policy.escalation;
    if (!esc.enabled && !(esc.timeoutAt > 0 || esc.timeout2At > 0 || esc.kickAt > 0)) {
      return interaction.update(await renderModerationSubPanel(client, interaction.guild, { notice: 'Atur batas peringatan dulu sebelum menyalakan eskalasi.' }));
    }
    await saveModerationPolicy(client, interaction.guildId, { escalation: { enabled: !esc.enabled } });
    return interaction.update(await renderModerationSubPanel(client, interaction.guild));
  }
  if (action === 'thresholds') {
    return interaction.showModal(safeModal({
      customId: 'setup:moderation:thresholds',
      title: 'Batas eskalasi peringatan',
      rows: THRESHOLDS.map(([id, label]) => safeTextInputRow({
        id, label, style: TextInputStyle.Short, required: true, max: 5, value: policy.escalation[id],
      })),
    }));
  }
}

export async function handleModerationSelect(interaction, client, [field]) {
  if (field !== 'logs') return;
  const channelId = interaction.values?.[0] ?? null;
  const saved = await setLogChannel(client, interaction.guildId, 'audit', channelId);
  const notice = !saved ? 'Channel mod-logs gagal disimpan. Coba lagi.'
    : !channelId ? 'Channel mod-logs dikosongkan. Tindakan moderasi tidak dicatat ke channel.'
    : `Tindakan moderasi dicatat di <#${channelId}>.${visibleToEveryone(interaction.guild, channelId) ? '\n**Peringatan:** channel itu terlihat oleh semua anggota.' : ''}`;
  return interaction.update(await renderModerationSubPanel(client, interaction.guild, { notice }));
}

export async function handleModerationModal(interaction, client, [action]) {
  if (action !== 'thresholds') return;
  const escalation = Object.fromEntries(THRESHOLDS.map(([id]) => {
    const raw = interaction.fields.getTextInputValue(id).trim();
    return [id, raw === '' ? NaN : Number(raw)];
  }));
  const problem = escalationProblem(escalation);
  if (problem) return interaction.reply({ content: problem, flags: MessageFlags.Ephemeral });
  await saveModerationPolicy(client, interaction.guildId, { escalation });
  const payload = await renderModerationSubPanel(client, interaction.guild, { notice: 'Batas eskalasi tersimpan.' });
  return interaction.isFromMessage?.() ? interaction.update(payload) : interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
}
