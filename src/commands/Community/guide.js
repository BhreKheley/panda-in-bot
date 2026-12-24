import { SlashCommandBuilder } from 'discord.js';
import { ephemeral } from '../../ui/panda.js';
import { getGuideOverrides } from '../../services/guideService.js';
import { buildGuidePanel } from '../../ui/panels/rulesGuideSubPanel.js';

// Tidak didaftarkan sendiri: dipasang lewat command gabungan (src/config/commands/commandLayout.js).
export default {
  register: false,
  data: new SlashCommandBuilder()
    .setName('guide')
    .setDescription('Buka panduan server Panda.in')
    .setDMPermission(false),
  category: 'Community',

  async execute(interaction, config, client) {
    const guidePayload = buildGuidePanel('server', await getGuideOverrides(client, interaction.guildId));
    return await interaction.reply(ephemeral(guidePayload));
  },
};

