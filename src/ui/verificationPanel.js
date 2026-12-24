import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { botConfig } from '../config/bot.js';
import { renderVerifyGuideCard } from '../utils/imageGenerator.js';
import { buildPandaEmbed } from './panda.js';

/** Pesan panel verifikasi publik. Dipakai /pengaturan dan /kelola verifikasi setup. */
export async function buildVerificationPanelMessage(guild, { message, buttonText } = {}) {
  const card = await renderVerifyGuideCard({ guildName: guild.name });
  return {
    embeds: [buildPandaEmbed({
      title: 'Verifikasi anggota',
      description: message || botConfig.verification.defaultMessage,
      tone: 'accent',
      image: 'attachment://verify-guide.png',
    })],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_user')
        .setLabel(buttonText || botConfig.verification.defaultButtonText)
        .setStyle(ButtonStyle.Success),
    )],
    files: [new AttachmentBuilder(card, { name: 'verify-guide.png' })],
  };
}
