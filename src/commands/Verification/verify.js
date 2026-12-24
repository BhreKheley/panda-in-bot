import { SlashCommandBuilder } from 'discord.js';
import { handleVerificationButton } from '../../handlers/verificationButtons.js';

export default {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Verifikasi akun untuk membuka akses server')
    .setDMPermission(false),

  async execute(interaction, config, client) {
    return handleVerificationButton(interaction, client, { source: 'command_self' });
  },
};
