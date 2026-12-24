import { handleConfigInteraction } from '../../../services/configHubService.js';

// Hub /config (button): semua customId berawalan "pandacfg".
export default {
  name: 'pandacfg',
  execute: (interaction, client, args) => handleConfigInteraction(interaction, client, args),
};
