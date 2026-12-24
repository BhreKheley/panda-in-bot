import { botConfig } from '../config/bot.js';
import { renderVerifyGuideCard } from '../utils/imageGenerator.js';
import { buildPandaPanel, pandaButtons } from './panda.js';
import { panelCard } from './publicPanels.js';

/** Pesan panel verifikasi publik. Dipakai /pengaturan dan /kelola verifikasi. */
export async function buildVerificationPanelMessage({ message, buttonText } = {}) {
  return buildPandaPanel({
    title: 'Verifikasi anggota',
    description: message || botConfig.verification.defaultMessage,
    card: await panelCard('verifikasi', renderVerifyGuideCard),
    rows: pandaButtons([{ id: 'verify_user', label: buttonText || botConfig.verification.defaultButtonText, style: 'success' }]),
  });
}
