import { getGuildConfig, patchGuildConfig } from './config/guildConfig.js';
import { renderVerificationSubPanel } from '../ui/panels/verificationSubPanel.js';
import { buildVerificationPanelMessage } from '../ui/verificationPanel.js';
import { logger } from '../utils/logger.js';

export async function handleVerificationConfigAction(interaction, client) {
  const customId = interaction.customId;
  const guild = interaction.guild;
  const guildConfig = await getGuildConfig(client, guild.id);
  const verif = guildConfig.verification || {};

  // 1. Channel Select
  if (customId === 'setup:verif:channel') {
    const channelId = interaction.values?.[0] || null;
    await patchGuildConfig(client, guild.id, {
      verification: { ...verif, channelId },
    });
    const panel = await renderVerificationSubPanel(client, guild, {
      notice: channelId ? `✅ Channel verifikasi diatur ke <#${channelId}>.` : 'ℹ️ Channel verifikasi dikosongkan.',
    });
    return interaction.update(panel);
  }

  // 2. Role Select (Verified Role)
  if (customId === 'setup:verif:role') {
    const roleId = interaction.values?.[0] || null;
    await patchGuildConfig(client, guild.id, {
      verification: { ...verif, roleId },
    });
    const panel = await renderVerificationSubPanel(client, guild, {
      notice: roleId ? `✅ Role terverifikasi diatur ke <@&${roleId}>.` : 'ℹ️ Role terverifikasi dikosongkan.',
    });
    return interaction.update(panel);
  }

  // 3. Unverified Role Select
  if (customId === 'setup:verif:unverified_role') {
    const unverifiedRoleId = interaction.values?.[0] || null;
    await patchGuildConfig(client, guild.id, {
      verification: { ...verif, unverifiedRoleId },
    });
    const panel = await renderVerificationSubPanel(client, guild, {
      notice: unverifiedRoleId ? `✅ Role tamu (unverified) diatur ke <@&${unverifiedRoleId}>.` : 'ℹ️ Role tamu dikosongkan.',
    });
    return interaction.update(panel);
  }

  // 4. Toggle Enabled
  if (customId === 'setup:verif:toggle') {
    const next = !Boolean(verif.enabled);
    await patchGuildConfig(client, guild.id, {
      verification: { ...verif, enabled: next },
    });
    const panel = await renderVerificationSubPanel(client, guild, {
      notice: next ? '✅ Sistem verifikasi diaktifkan.' : '⏸️ Sistem verifikasi dinonaktifkan.',
    });
    return interaction.update(panel);
  }

  // 5. Deploy Verification Panel
  if (customId === 'setup:verif:deploy') {
    const channelId = verif.channelId || interaction.channelId;
    const channel = guild.channels.cache.get(channelId);

    if (!channel) {
      const panel = await renderVerificationSubPanel(client, guild, {
        notice: '❌ Channel tujuan tidak ditemukan. Pilih channel terlebih dahulu.',
      });
      return interaction.update(panel);
    }

    try {
      const message = await channel.send(await buildVerificationPanelMessage(guild, verif));
      await patchGuildConfig(client, guild.id, { verification: { ...verif, channelId: channel.id, messageId: message.id } });

      const panel = await renderVerificationSubPanel(client, guild, {
        notice: `🚀 Panel verifikasi berhasil dipasang di ${channel.toString()}!`,
      });
      return interaction.update(panel);
    } catch (err) {
      logger.error('Error deploying verification panel:', err);
      const panel = await renderVerificationSubPanel(client, guild, {
        notice: `❌ Gagal memasang panel verifikasi: ${err.message}`,
      });
      return interaction.update(panel);
    }
  }
}
