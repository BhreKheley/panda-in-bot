import { TOGGLE_MODULES, isModuleEnabled } from '../../config/modules.js';
import { getGuildConfig } from '../../services/config/guildConfig.js';
import { buildPandaEmbed, pandaButtons } from '../panda.js';

/** Panel saklar modul. customId tombol: setup:module:<modul>:<on|off> */
export async function renderModulesSubPanel(client, guild) {
  const config = await getGuildConfig(client, guild.id);
  const modules = Object.entries(TOGGLE_MODULES).map(([key, module]) => ({ key, ...module, on: isModuleEnabled(config, key) }));

  return {
    content: '',
    embeds: [buildPandaEmbed({
      title: 'Nyala / Mati Modul',
      description: 'Modul di bawah ini mati sampai dinyalakan. Saat mati, command, tombol, dan jadwal otomatisnya ikut berhenti. Data dan pengaturannya tetap tersimpan.',
      tone: 'panel',
      fields: modules.map((m) => ({ name: `${m.label}: ${m.on ? 'nyala' : 'mati'}`, value: `${m.description}.`, inline: false })),
    })],
    components: pandaButtons([
      ...modules.map((m) => ({
        id: `setup:module:${m.key}:${m.on ? 'off' : 'on'}`,
        label: `${m.on ? 'Matikan' : 'Nyalakan'} ${m.label}`,
        style: m.on ? 'secondary' : 'primary',
      })),
      { id: 'setup:back', label: 'Menu Utama', style: 'secondary' },
    ]),
  };
}
