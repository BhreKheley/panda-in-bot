// Aksi panel Channel jebakan di /pengaturan: setup:trap:<channel|post|appeal|toggle>.
import { MessageFlags, TextInputStyle } from 'discord.js';
import { getGuildConfig, patchGuildConfig } from './config/guildConfig.js';
import { isFounder } from './teamRoles.js';
import { buildTrapPanel, onboardingProblem, trapProblem } from './trapService.js';
import { renderTrapSubPanel } from '../ui/panels/trapSubPanel.js';
import { safeModal, safeTextInputRow } from '../utils/modalHelper.js';
import { logger } from '../utils/logger.js';

export async function handleTrapConfigAction(interaction, client, [action]) {
  const { guild } = interaction;
  const config = await getGuildConfig(client, guild.id);
  const trap = config.trap ?? {};
  const save = (changes) => patchGuildConfig(client, guild.id, { trap: changes });
  const show = async (notice) => {
    const payload = await renderTrapSubPanel(client, guild, { notice });
    return interaction.deferred ? interaction.editReply(payload) : interaction.update(payload);
  };

  // Mematikan jebakan boleh dilakukan siapa pun yang bisa membuka /pengaturan, karena itu arah yang aman.
  if (action === 'toggle' && trap.enabled) {
    await save({ enabled: false });
    return show('Jebakan dimatikan.');
  }
  if (!isFounder(interaction.member, config)) {
    return interaction.reply({ content: 'Hanya Founder atau pemilik server yang bisa mengatur channel jebakan.', flags: MessageFlags.Ephemeral });
  }

  if (action === 'appeal' && !interaction.isModalSubmit?.()) {
    return interaction.showModal(safeModal({
      customId: 'setup:trap:appeal',
      title: 'Cara mengajukan banding',
      rows: [safeTextInputRow({
        id: 'appeal', label: 'Dikirim lewat DM sebelum ban', style: TextInputStyle.Paragraph, required: true, max: 500, value: trap.appeal ?? '',
        placeholder: 'Contoh: kirim email ke alamat admin, sertakan nama akun Discord.',
      })],
    }));
  }

  if (action === 'appeal') {
    const appeal = interaction.fields.getTextInputValue('appeal').trim();
    if (!appeal) return interaction.reply({ content: 'Cara mengajukan banding tidak boleh kosong.', flags: MessageFlags.Ephemeral });
    await save({ appeal });
    return show('Cara mengajukan banding tersimpan.');
  }
  if (action === 'channel') {
    const channelId = interaction.values?.[0] ?? null;
    await save({ channelId, messageId: null, enabled: false });
    return show(channelId ? `Channel jebakan: <#${channelId}>. Pasang pesan peringatannya, lalu nyalakan.` : 'Channel jebakan dikosongkan.');
  }

  await interaction.deferUpdate();
  if (action === 'post') {
    const channel = guild.channels.cache.get(trap.channelId);
    if (!channel) return show('Pilih channel jebakan dulu.');
    try {
      const old = trap.messageId ? await channel.messages.fetch(trap.messageId).catch(() => null) : null;
      const panel = await buildTrapPanel();
      const message = old ? await old.edit(panel) : await channel.send(panel);
      await save({ messageId: message.id });
      return show(`Pesan peringatan terpasang di <#${channel.id}>.`);
    } catch (error) {
      logger.error('Pesan peringatan jebakan gagal dipasang:', error);
      return show('Pesan peringatan gagal dipasang. Periksa izin bot di channel jebakan.');
    }
  }
  if (action === 'toggle') {
    const problem = trapProblem(guild, config) ?? await onboardingProblem(guild, trap.channelId);
    if (problem) return show(`Jebakan belum bisa dinyalakan. ${problem}`);
    await save({ enabled: true });
    return show(`Jebakan nyala di <#${trap.channelId}>.`);
  }
}
