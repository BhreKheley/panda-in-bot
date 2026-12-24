import { MessageFlags } from 'discord.js';
import { buildPandaEmbed } from '../ui/panda.js';
import { verifyUser } from '../services/verificationService.js';
import { handleInteractionError, replyUserError, ErrorTypes } from '../utils/errorHandler.js';
import { logger } from '../utils/logger.js';
import { InteractionHelper } from '../utils/interactionHelper.js';

/** Verifikasi satu klik. Dipakai tombol panel dan /verify. */
export async function handleVerificationButton(interaction, client, { source = 'button_click' } = {}) {
  try {
    await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });

    if (!interaction.guild) {
      return await replyUserError(interaction, { type: ErrorTypes.UNKNOWN, message: 'Verifikasi hanya bisa dilakukan di dalam server.' });
    }

    const result = await verifyUser(client, interaction.guild.id, interaction.user.id, {
      source: typeof source === 'string' ? source : 'button_click',
      moderatorId: null,
    });

    const embed = result.status === 'already_verified'
      ? buildPandaEmbed({
        title: 'Sudah terverifikasi',
        description: 'Akun ini sudah terverifikasi sebelumnya.',
        tone: 'info',
      })
      : buildPandaEmbed({
        title: 'Verifikasi berhasil',
        description: `Role **${result.roleName}** sudah diberikan. Akses channel server sudah terbuka.`,
        tone: 'success',
      });

    return await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
  } catch (error) {
    logger.error('Error in verification button handler', {
      error: error.message,
      guildId: interaction.guild?.id,
      userId: interaction.user.id,
    });

    await handleInteractionError(
      interaction,
      error,
      { command: 'verify_button', action: 'verification' }
    );
  }
}

export default {
  customId: 'verify_user',
  execute: (interaction, client) => handleVerificationButton(interaction, client),
};
