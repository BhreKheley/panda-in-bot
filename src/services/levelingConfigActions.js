import { AttachmentBuilder } from 'discord.js';
import { getGuildConfig, setGuildConfig } from './config/guildConfig.js';
import { renderLevelingSubPanel } from '../ui/panels/levelingSubPanel.js';
import { renderLevelGuideCard } from '../utils/imageGenerator.js';
import { logger } from '../utils/logger.js';
import { pandaEmbed, PANDA_COLORS } from '../ui/panda.js';

export async function handleLevelingConfigAction(interaction, client) {
  const customId = interaction.customId;
  const guildId = interaction.guildId;
  const guildConfig = await getGuildConfig(client, guildId);

  guildConfig.leveling = guildConfig.leveling || {};
  let notice = null;

  try {
    if (customId === 'setup:leveling:channel') {
      const channelId = interaction.values?.[0] || null;
      guildConfig.leveling.levelUpChannel = channelId;
      guildConfig.leveling.announceChannel = channelId;
      await setGuildConfig(client, guildId, guildConfig);
      notice = channelId
        ? `✅ Channel pengumuman naik level diatur ke <#${channelId}>.`
        : '⚪ Channel khusus dinonaktifkan (pengumuman akan dikirim di channel obrolan aktif).';
    } else if (customId === 'setup:leveling:rate') {
      const rate = parseFloat(interaction.values?.[0] || '1.0');
      guildConfig.leveling.xpRate = rate;
      await setGuildConfig(client, guildId, guildConfig);
      notice = `✅ Multiplier XP berhasil diatur ke **${rate.toFixed(2)}x**.`;
    } else if (customId === 'setup:leveling:toggle') {
      const current = Boolean(guildConfig.leveling.enabled);
      guildConfig.leveling.enabled = !current;
      await setGuildConfig(client, guildId, guildConfig);
      notice = !current
        ? '🟢 Sistem level dan XP berhasil **diaktifkan**.'
        : '⚪ Sistem level dan XP telah **dinonaktifkan**.';
    } else if (customId === 'setup:leveling:toggle_announce') {
      const current = guildConfig.leveling.announceLevelUp ?? true;
      guildConfig.leveling.announceLevelUp = !current;
      await setGuildConfig(client, guildId, guildConfig);
      notice = !current
        ? '🔔 Notifikasi pesan naik level telah **diaktifkan**.'
        : '🔕 Notifikasi pesan naik level dibuat **senyap**.';
    } else if (customId === 'setup:leveling:send_card') {
      const cardBuffer = await renderLevelGuideCard();
      const files = [new AttachmentBuilder(cardBuffer, { name: 'level-guide.png' })];

      const guideEmbed = pandaEmbed()
        .setColor(PANDA_COLORS.accent)
        .setTitle('Level dan XP')
        .setDescription(
          'Setiap pesan di channel diskusi memberi XP. XP menentukan level dan posisi di papan peringkat.\n\n' +
          '• **Level:** Gunakan `/level rank` untuk melihat kartu profil XP.\n' +
          '• **Papan Peringkat:** Gunakan `/level top` untuk melihat sepuluh anggota paling aktif.'
        )
        .setImage('attachment://level-guide.png');

      await interaction.channel.send({
        embeds: [guideEmbed],
        files,
      });

      notice = `Panduan level sudah dikirim ke channel ini.`;
    }

    const updated = await renderLevelingSubPanel(client, interaction.guild, { notice });
    return await interaction.update(updated);
  } catch (err) {
    logger.error('Failed to handle leveling config action:', err);
    return await interaction.update(await renderLevelingSubPanel(client, interaction.guild, {
      notice: `❌ Terjadi kesalahan: ${err?.message || 'Gagal menyimpan pengaturan'}`
    }));
  }
}
