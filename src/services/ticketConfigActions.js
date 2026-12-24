import { getGuildConfig, patchGuildConfig } from './config/guildConfig.js';
import { renderTicketSubPanel } from '../ui/panels/ticketSubPanel.js';
import { deployTicketPanel, ticketCategory } from './ticket/ticketCategoryPanels.js';
import { visibleToEveryone } from '../utils/channelPrivacy.js';
import { logger } from '../utils/logger.js';

const targetChannels = new Map(); // pilihan channel tujuan per server dan per admin

export async function handleTicketConfigAction(interaction, client) {
  const { guild } = interaction;
  const [, , action, arg] = interaction.customId.split(':');
  const picked = interaction.values?.[0] ?? null;
  const targetKey = `${guild.id}:${interaction.user.id}`;
  const show = async (notice) => interaction.update(await renderTicketSubPanel(client, guild, { notice }));

  if (action === 'category') {
    await patchGuildConfig(client, guild.id, { ticketCategoryId: picked });
    return show(picked ? `Tiket baru dibuat di kategori <#${picked}>.` : 'Kategori dikosongkan. Bot memakai kategori bernama Tiket.');
  }
  if (action === 'logs') {
    await patchGuildConfig(client, guild.id, { ticketLogsChannelId: picked, ticketTranscriptChannelId: picked });
    if (!picked) return show('Channel ticket-logs dikosongkan. Tiket tidak bisa dihapus sampai channel ini diatur.');
    return show(`Catatan dan transkrip tiket dikirim ke <#${picked}>.${visibleToEveryone(guild, picked) ? '\n**Peringatan:** channel itu terlihat oleh semua anggota, jadi isi transkrip ikut terbaca.' : ''}`);
  }
  if (action === 'target_channel') {
    if (picked) targetChannels.set(targetKey, picked);
    else targetChannels.delete(targetKey);
    return show(picked ? `Channel tujuan: <#${picked}>. Tekan tombol jenis tiket untuk memasang panelnya.` : 'Channel tujuan dikosongkan. Panel dipasang di channel ini.');
  }

  const config = await getGuildConfig(client, guild.id);
  if (action === 'toggle_dm') {
    const next = config.dmOnClose === false;
    await patchGuildConfig(client, guild.id, { dmOnClose: next });
    return show(next ? 'Pembuat tiket dikirimi DM saat tiketnya ditutup.' : 'DM penutupan tiket dimatikan.');
  }
  if (action === 'deploy') {
    const channel = guild.channels.cache.get(targetChannels.get(targetKey) ?? interaction.channelId);
    if (!channel) return show('Channel tujuan tidak ditemukan.');
    try {
      await deployTicketPanel(guild, config, channel, arg);
      return show(`Panel tiket ${ticketCategory(arg).name.toLowerCase()} terpasang di <#${channel.id}>.`);
    } catch (error) {
      if (!error.userMessage) logger.error(`Panel tiket ${arg} gagal dipasang:`, error);
      return show(error.userMessage ?? 'Panel gagal dipasang. Periksa izin bot di channel tujuan.');
    }
  }
}
