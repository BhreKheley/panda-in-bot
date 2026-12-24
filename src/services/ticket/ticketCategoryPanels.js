import { buildPandaPanel, pandaButtons } from '../../ui/panda.js';
import { panelCard } from '../../ui/publicPanels.js';
import { renderTicketGuideCard } from '../../utils/imageGenerator.js';
import { createError, ErrorTypes } from '../../utils/errorHandler.js';
import { getTeamRoleIds } from '../teamRoles.js';

/** Tiga jenis tiket. `key` tersimpan di data tiket dan di customId tombol. */
export const TICKET_CATEGORIES = Object.freeze({
  bantuan: {
    key: 'bantuan',
    name: 'Bantuan',
    channelPrefix: 'bantuan',
    description: 'Tiket ini untuk pertanyaan dan kendala di server.',
    examples: ['Pertanyaan tentang server dan channel belajar', 'Kendala saat memakai bot', 'Role atau akses yang belum sesuai'],
    prompt: 'Pertanyaan atau kendala',
    style: 'primary',
    tone: 'accent',
  },
  report: {
    key: 'report',
    name: 'Laporan',
    channelPrefix: 'laporan',
    description: 'Tiket ini untuk melaporkan pelanggaran di server. Sertakan bukti kalau ada.',
    examples: ['Spam atau penipuan', 'Perundungan atau pelecehan', 'Banding atas peringatan, timeout, atau ban'],
    prompt: 'Kejadian dan orang yang dilaporkan',
    style: 'danger',
    tone: 'error',
  },
  suggestion: {
    key: 'suggestion',
    name: 'Saran',
    channelPrefix: 'saran',
    description: 'Tiket ini untuk ide dan masukan tentang server.',
    examples: ['Ide fitur bot', 'Ide channel baru', 'Ide acara'],
    prompt: 'Isi saran',
    style: 'primary',
    tone: 'accent',
  },
});

export const ticketCategory = (key) => (Object.hasOwn(TICKET_CATEGORIES, key ?? '') ? TICKET_CATEGORIES[key] : TICKET_CATEGORIES.bantuan);

export async function buildCategoryTicketPanel(categoryKey) {
  const cat = ticketCategory(categoryKey);
  return buildPandaPanel({
    title: `Tiket ${cat.name.toLowerCase()}`,
    description: `${cat.description}\n\n${cat.examples.map((line) => `• ${line}`).join('\n')}`,
    note: 'Isi tiket hanya terlihat oleh pembuatnya, Founder, dan Admin. Satu orang bisa membuka satu tiket per jenis.',
    tone: cat.tone,
    card: await panelCard(`tiket-${cat.key}`, () => renderTicketGuideCard({ category: cat.key })),
    rows: pandaButtons([{ id: `ticket_create_cat:${cat.key}`, label: `Buka tiket ${cat.name.toLowerCase()}`, style: cat.style }]),
  });
}

/** Hal yang belum diatur, atau null kalau tiket sudah siap dipakai. */
export function ticketSetupProblem(guild, config) {
  if (!getTeamRoleIds(guild, config).length) return 'Role Founder dan Admin belum diatur. Atur lewat `/pengaturan`, menu Tim inti.';
  if (!config.ticketLogsChannelId) return 'Channel ticket-logs belum diatur. Atur lewat `/pengaturan`, menu Tiket.';
  return null;
}

/** Pasang panel tiket. Dipakai /pengaturan dan /kelola tiket deploy. */
export async function deployTicketPanel(guild, config, channel, categoryKey) {
  const problem = ticketSetupProblem(guild, config);
  if (problem) throw createError('Ticket setup incomplete', ErrorTypes.CONFIGURATION, problem);
  await channel.send(await buildCategoryTicketPanel(categoryKey));
}
