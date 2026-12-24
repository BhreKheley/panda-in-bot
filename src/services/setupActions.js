import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} from 'discord.js';
import { buildPandaEmbed } from '../ui/panda.js';
import { getGuildConfig, patchGuildConfig } from '../services/config/guildConfig.js';
import { getConfessionConfig } from '../services/confessionService.js';
import { guildCirclesListKey, getCircle } from '../services/circleService.js';
import { getGuideOverrides } from '../services/guideService.js';
import { buildGuidePanel } from '../ui/panels/rulesGuideSubPanel.js';
import { getTrackedBotIds } from '../services/musicTrackerService.js';
import { renderMusicStatusEmbed, renderMusicStatusPanel } from '../ui/panels/musicSubPanel.js';
import { buildStaffListPanel } from '../commands/Community/staff.js';
import { deployTicketPanel, ticketCategory } from './ticket/ticketCategoryPanels.js';
import { buildVerificationPanelMessage } from '../ui/verificationPanel.js';
import { buildCustomRolePanel } from './customRoleService.js';
import { buildCirclePanel, buildConfessionPanel, buildRulesPanel } from '../ui/publicPanels.js';

export async function handleSetupAction(interaction, client, action) {
  {
    if (action === 'circle_approval_on' || action === 'circle_approval_off') {
      const on = action === 'circle_approval_on';
      await patchGuildConfig(client, interaction.guildId, {
        circle: { requireApproval: on, reviewChannelId: on ? interaction.channelId : null },
      });
      return interaction.reply({
        content: on
          ? `✅ Permintaan Circle kini butuh persetujuan; antrean dikirim ke <#${interaction.channelId}>.`
          : '✅ Persetujuan Circle dimatikan; circle langsung dibuat.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Pasang Panel Publik Circle
    if (action === 'deploy_circle_panel') {
      await interaction.channel.send(buildCirclePanel());

      return interaction.reply({
        content: `✅ Panel Circle Hub berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Daftar Circle Aktif
    if (action === 'list_circles') {
      const circlesList = (await client.db.get(guildCirclesListKey(interaction.guildId), [])) || [];
      if (circlesList.length === 0) {
        return interaction.reply({
          content: 'Belum ada Private Circle aktif yang tercatat di server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const fields = [];
      for (const circleId of circlesList.slice(0, 15)) {
        const c = await getCircle(client, interaction.guildId, circleId);
        if (c) {
          fields.push({
            name: `🔒 ${c.name}`,
            value: `• Owner: <@${c.ownerId}>\n• Role: <@&${c.roleId}>\n• Anggota: ${c.members?.length || 1} orang`,
            inline: true,
          });
        }
      }

      const listEmbed = buildPandaEmbed({
        title: '📋 Daftar Private Circle Aktif',
        description: `Menampilkan ${fields.length} circle dari total ${circlesList.length} circle:`,
        tone: 'panel',
        fields,
      });

      return interaction.reply({ embeds: [listEmbed], flags: MessageFlags.Ephemeral });
    }

    // 3. Pasang Panel Publik Menfess
    if (action === 'deploy_confess_panel') {
      await interaction.channel.send(await buildConfessionPanel());
      return interaction.reply({
        content: `✅ Panel Menfess berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 8. Pasang Panel Aturan
    if (action === 'deploy_rules') {
      await interaction.channel.send(await buildRulesPanel());
      return interaction.reply({
        content: `✅ Panel aturan berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 9. Pasang Interactive Guide
    if (action === 'deploy_guide') {
      const guidePayload = buildGuidePanel('server', await getGuideOverrides(client, interaction.guildId));
      await interaction.channel.send(guidePayload);
      return interaction.reply({
        content: `✅ Interactive Guide berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 10. Pasang Panel Publik Booster
    if (action === 'deploy_booster_panel') {
      await interaction.channel.send(await buildCustomRolePanel());
      return interaction.reply({
        content: `✅ Panel Booster Lounge berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 11. Pasang Tracker Live Music
    if (action === 'deploy_music_tracker') {
      await interaction.channel.send(renderMusicStatusPanel(interaction.guild, await getTrackedBotIds(client, interaction.guildId)));
      return interaction.reply({
        content: `✅ Live Music Bot Tracker berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 12. Refresh Music Panel
    if (action === 'refresh_music_panel') {
      const trackerEmbed = renderMusicStatusEmbed(interaction.guild, await getTrackedBotIds(client, interaction.guildId));
      const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('setup:act:deploy_music_tracker')
          .setLabel('Pasang Tracker Publik')
          .setEmoji('📌')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('setup:act:refresh_music_panel')
          .setLabel('Refresh Status')
          .setEmoji('🔄')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('setup:back')
          .setLabel('🔙 Back to Main Menu')
          .setStyle(ButtonStyle.Primary)
      );

      return interaction.update({
        embeds: [trackerEmbed],
        components: [buttonRow],
      });
    }

    // 14. Pasang Panel Verifikasi
    if (action === 'deploy_verify_panel') {
      const config = await getGuildConfig(client, interaction.guildId);
      const sent = await interaction.channel.send(await buildVerificationPanelMessage(config.verification));
      await patchGuildConfig(client, interaction.guildId, {
        verification: {
          ...(config.verification || {}),
          enabled: true,
          channelId: interaction.channelId,
          messageId: sent.id,
        },
      });

      return interaction.reply({
        content: `✅ Panel Verifikasi berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 15. Pasang Panel Staff
    if (action === 'deploy_staff_panel') {
      await interaction.channel.send(await buildStaffListPanel(interaction.guild));
      return interaction.reply({
        content: `✅ Panel Daftar Staff berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 16. Pasang Panel Kategori Tiket
    if (action.startsWith('deploy_ticket_cat_')) {
      const catKey = action.replace('deploy_ticket_cat_', '');
      await deployTicketPanel(interaction.guild, await getGuildConfig(client, interaction.guildId), interaction.channel, catKey);
      return interaction.reply({
        content: `✅ Panel tiket ${ticketCategory(catKey).name.toLowerCase()} berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 17. Pasang Panel Custom Role
    if (action === 'deploy_customrole_panel') {
      await interaction.channel.send(await buildCustomRolePanel());
      return interaction.reply({
        content: `✅ Panel Custom Role berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  }
}
