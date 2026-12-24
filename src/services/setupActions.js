import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  AttachmentBuilder,
} from 'discord.js';
import { buildPandaEmbed } from '../ui/panda.js';
import { getGuildConfig, patchGuildConfig } from '../services/config/guildConfig.js';
import { getConfessionConfig } from '../services/confessionService.js';
import { guildCirclesListKey, getCircle } from '../services/circleService.js';
import { getGuideOverrides } from '../services/guideService.js';
import { renderRulesGuidePublicEmbed } from '../ui/panels/rulesGuideSubPanel.js';
import { renderBoosterPublicPanel } from '../ui/panels/boosterSubPanel.js';
import { getTrackedBotIds } from '../services/musicTrackerService.js';
import { renderMusicStatusEmbed } from '../ui/panels/musicSubPanel.js';
import { buildStaffListEmbed } from '../commands/Community/staff.js';
import { buildCategoryTicketPanel } from './ticket/ticketCategoryPanels.js';
import { buildVerificationPanelMessage } from '../ui/verificationPanel.js';
import { buildCustomRolePanel } from './customRoleService.js';
import { getCachedGuideCard, renderRulesGuideCard } from '../utils/imageGenerator.js';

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
      const panelEmbed = buildPandaEmbed({
        title: 'Panda.in Circle',
        description:
          'Circle adalah ruang privat untuk kelompok belajar.\n\n' +
          'Tekan tombol di bawah untuk mengajukan **Private Circle**. Kelompok mendapat role, kategori, channel teks, dan channel suara yang hanya bisa diakses anggotanya.',
        tone: 'accent',
        fields: [
          {
            name: 'Fitur Circle',
            value:
              '• Kategori & Channel 100% Privat\n• Text & Voice Channel eksklusif\n• Bebas undang teman pakai `/circle add @user`',
            inline: false,
          },
          {
            name: 'Catatan',
            value: 'Setiap anggota hanya dapat memiliki satu Circle aktif.',
            inline: false,
          },
        ],
      });

      const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('circleRequest')
          .setLabel('Request Circle Room')
          .setEmoji('👥')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.channel.send({
        embeds: [panelEmbed],
        components: [buttonRow],
      });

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
      const panelEmbed = buildPandaEmbed({
        title: 'Panda.in Menfess',
        description:
          'Kirim salam, apresiasi, atau curhat lewat tombol di bawah. Nama pengirim tidak ditampilkan ke publik, tetapi moderator dapat melihatnya.',
        tone: 'accent',
        fields: [
          {
            name: 'Format Menfess',
            value:
              '• **From:** Nama samaran / inisial / anonim\n• **To:** Penerima (orang atau kelompok)\n• **Message:** Isi pesan',
            inline: false,
          },
          {
            name: 'Balasan anonim',
            value: 'Setiap menfess yang terbit dapat dibalas secara anonim lewat thread.',
            inline: false,
          },
          {
            name: 'Keamanan dan etika',
            value:
              'Harap gunakan bahasa yang sopan. Pesan berisi pelecehan, doxxing, atau ujaran kebencian akan ditindak oleh moderator.',
            inline: false,
          },
        ],
      });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('confessOpen')
          .setLabel('Kirim Menfess')
          .setEmoji('💌')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.channel.send({ embeds: [panelEmbed], components: [row] });
      return interaction.reply({
        content: `✅ Panel Menfess berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 8. Pasang Embed Rules
    if (action === 'deploy_rules') {
      const rulesEmbed = buildPandaEmbed({
        title: 'Tata Tertib Panda.in',
        description:
          'Seluruh anggota wajib mematuhi aturan berikut.',
        tone: 'accent',
        fields: [
          {
            name: 'Etika komunitas',
            value:
              '• **Saling Menghargai:** Jaga sopan santun kepada semua anggota.\n' +
              '• **Inklusif & Bebas Diskriminasi:** Dilarang keras melakukan perundungan (cyberbullying), ujaran kebencian, pelecehan, atau provokasi SARA.\n' +
              '• **Kejujuran Belajar:** Dilarang membagikan bocoran soal, menawarkan joki, atau memperjualbelikan materi tanpa izin.',
            inline: false,
          },
          {
            name: 'Ketertiban diskusi',
            value:
              '• **Gunakan Channel yang Relevan:** Bahas soal di channel belajar dan mengobrol di channel santai.\n' +
              '• **Privasi Terjaga:** Dilarang membocorkan data pribadi (*doxxing*) siapa pun tanpa izin.\n' +
              '• **Bebas Spam:** Dilarang spam mention, invite link liar, atau flood pesan/media.',
            inline: false,
          },
        ],
        footer: 'Tata tertib',
      });

      let files = [];
      try {
        const cardBuffer = await getCachedGuideCard('rules-guide-card', renderRulesGuideCard, { guildName: interaction.guild?.name });
        if (cardBuffer) {
          files.push(new AttachmentBuilder(cardBuffer, { name: 'rules-guide.png' }));
          rulesEmbed.setImage('attachment://rules-guide.png');
        }
      } catch {}

      await interaction.channel.send({ embeds: [rulesEmbed], files });
      return interaction.reply({
        content: `✅ Embed Tata Tertib berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 9. Pasang Interactive Guide
    if (action === 'deploy_guide') {
      const guidePayload = renderRulesGuidePublicEmbed('server', await getGuideOverrides(client, interaction.guildId));
      await interaction.channel.send(guidePayload);
      return interaction.reply({
        content: `✅ Interactive Guide berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 10. Pasang Panel Publik Booster
    if (action === 'deploy_booster_panel') {
      const boosterPayload = renderBoosterPublicPanel();
      await interaction.channel.send(boosterPayload);
      return interaction.reply({
        content: `✅ Panel Booster Lounge berhasil dikirim ke <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 11. Pasang Tracker Live Music
    if (action === 'deploy_music_tracker') {
      const trackerEmbed = renderMusicStatusEmbed(interaction.guild, await getTrackedBotIds(client, interaction.guildId));
      await interaction.channel.send({ embeds: [trackerEmbed] });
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

    // 13. Pasang Panel Tiket
    if (action === 'deploy_ticket_panel') {
      const panelEmbed = buildPandaEmbed({
        title: 'Pusat Bantuan',
        description:
          'Tiket dipakai untuk kendala server, bot, atau hal yang memerlukan moderator.\n\n' +
          'Tekan tombol di bawah untuk membuat tiket bantuan privat bersama tim staf Panda.in.',
        tone: 'accent',
        fields: [
          {
            name: 'Ketentuan tiket',
            value: '• Jelaskan pertanyaan atau kendala dengan sopan dan rinci.\n• Tiket hanya dapat dibuka oleh pembuatnya dan tim staf.',
            inline: false,
          },
        ],
      });

      const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('create_ticket')
          .setLabel('Buka Tiket Bantuan')
          .setEmoji('📩')
          .setStyle(ButtonStyle.Primary)
      );

      const sent = await interaction.channel.send({ embeds: [panelEmbed], components: [buttonRow] });
      await patchGuildConfig(client, interaction.guildId, {
        ticketPanelChannelId: interaction.channelId,
        ticketPanelMessageId: sent.id,
      });

      return interaction.reply({
        content: `✅ Panel Tiket Bantuan berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 14. Pasang Panel Verifikasi
    if (action === 'deploy_verify_panel') {
      const config = await getGuildConfig(client, interaction.guildId);
      const sent = await interaction.channel.send(await buildVerificationPanelMessage(interaction.guild, config.verification));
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
      const embed = await buildStaffListEmbed(interaction.guild);
      await interaction.channel.send({ embeds: [embed] });
      return interaction.reply({
        content: `✅ Panel Daftar Staff berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 16. Pasang Panel Kategori Tiket
    if (action.startsWith('deploy_ticket_cat_')) {
      const catKey = action.replace('deploy_ticket_cat_', '');
      const panel = buildCategoryTicketPanel(catKey);
      await interaction.channel.send(panel);
      return interaction.reply({
        content: `✅ Panel Tiket **${catKey.toUpperCase()}** berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 17. Pasang Panel Custom Role
    if (action === 'deploy_customrole_panel') {
      const panel = buildCustomRolePanel();
      await interaction.channel.send(panel);
      return interaction.reply({
        content: `✅ Panel Custom Role berhasil dipasang di <#${interaction.channelId}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  }
}
