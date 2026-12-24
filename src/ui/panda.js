// Builder bersama untuk tampilan Panda.in.
// Panel publik (Components V2) lewat buildPandaPanel, embed lewat buildPandaEmbed.
// SATU-SATUNYA tempat keduanya dibuat: warna, footer, dan format teks diambil dari
// botConfig.embeds (sumber kebenaran tunggal), sehingga semua fitur tampil seragam.

import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  EmbedBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SeparatorBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { getColor, botConfig } from '../config/bot.js';

/** Nama tone → kunci warna di botConfig.embeds.colors. */
export const PANDA_TOKENS = Object.freeze({
  panel: 'ink',    // panel / informasi netral
  accent: 'brand',  // aksen utama: ungu Panda.in
  primary: 'primary',
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'info',
});

/** Warna siap pakai (angka) untuk kode yang butuh nilai langsung, mis. role Discord. */
export const PANDA_COLORS = Object.freeze({
  ink: getColor('ink'),
  accent: getColor('brand'),
  success: getColor('success'),
  error: getColor('error'),
  warning: getColor('warning'),
  info: getColor('info'),
});

export const PANDA_FOOTER = botConfig.embeds?.footer?.text ?? 'Panda.in';

const clip = (value, max) => String(value).slice(0, max);

// Status tidak boleh bergantung pada warna saja (WCAG 1.4.1): tone status otomatis diberi penanda teks.
const STATUS_ICONS = Object.freeze({ success: '✅', warning: '⚠️', error: '❌' });
const STARTS_WITH_EMOJI = /^\p{Extended_Pictographic}/u;

const BRAND_PREFIX = /^Panda\.in(?:\s*•\s*)?/i;

/**
 * Footer seragam: selalu "Panda.in", diikuti petunjuk kontekstual bila ada.
 * Awalan "Panda.in" dari pemanggil dibuang agar tidak dobel.
 */
export function pandaFooter(hint) {
  const rest = String(hint ?? '').replace(BRAND_PREFIX, '').trim();
  return rest ? clip(`${PANDA_FOOTER} • ${rest}`, 2048) : PANDA_FOOTER;
}

function cleanText(text = '') {
  if (typeof text !== 'string') return text;
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]\n/g, '\n')
    .replace(/\n[ \t]/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function resolveColor(color, tone) {
  try {
    const value = getColor(color ?? PANDA_TOKENS[tone] ?? PANDA_TOKENS.panel);
    return typeof value === 'number' ? value : PANDA_COLORS.ink;
  } catch {
    return PANDA_COLORS.ink;
  }
}

/**
 * Fungsi pusat pembuat embed. Semua embed bot WAJIB lewat sini.
 * @param {{
 *   title?: string, description?: string, icon?: string,
 *   tone?: keyof typeof PANDA_TOKENS, color?: string | number,
 *   fields?: {name:string,value:string,inline?:boolean}[],
 *   footer?: string | {text:string,iconURL?:string}, thumbnail?: string, image?: string,
 *   author?: string | {name:string,iconURL?:string,url?:string}, timestamp?: boolean | Date, url?: string
 * }} opts
 */
export function buildPandaEmbed({
  title, description, icon, tone = 'panel', color, fields = [], footer, thumbnail, image,
  author, timestamp = true, url,
} = {}) {
  const embed = new EmbedBuilder().setColor(resolveColor(color, tone));

  const marker = icon ?? (title && !STARTS_WITH_EMOJI.test(title) ? STATUS_ICONS[tone] : undefined);
  if (title || icon) embed.setTitle(clip(marker ? `${marker}  ${title ?? ''}`.trim() : title, 256));
  if (description) embed.setDescription(clip(cleanText(description), 4096));

  const validFields = (Array.isArray(fields) ? fields : []).filter((f) => f?.name && f?.value);
  if (validFields.length) {
    embed.addFields(validFields.slice(0, 25).map((f) => ({
      name: clip(cleanText(f.name), 256),
      value: clip(cleanText(String(f.value)), 1024),
      inline: Boolean(f.inline),
    })));
  }

  const authorValue = author ?? (botConfig.embeds?.author?.name
    ? { name: botConfig.embeds.author.name, iconURL: botConfig.embeds.author.icon ?? undefined, url: botConfig.embeds.author.url ?? undefined }
    : null);
  if (typeof authorValue === 'string' && authorValue) embed.setAuthor({ name: clip(authorValue, 256) });
  else if (authorValue?.name) embed.setAuthor(authorValue);

  if (footer && typeof footer === 'object' && footer.text) {
    embed.setFooter({ ...footer, text: pandaFooter(footer.text) });
  } else {
    embed.setFooter({ text: pandaFooter(typeof footer === 'string' ? footer : '') });
  }

  const thumb = thumbnail ?? botConfig.embeds?.thumbnail;
  if (thumb) embed.setThumbnail(typeof thumb === 'object' ? thumb.url : thumb);
  if (image) embed.setImage(typeof image === 'object' ? image.url : image);
  if (url) { try { embed.setURL(url); } catch { /* URL tidak valid: abaikan */ } }

  if (timestamp instanceof Date) embed.setTimestamp(timestamp);
  else if (timestamp) embed.setTimestamp();

  return embed;
}

const PANEL_TEXT_MAX = 4000; // batas Discord untuk seluruh teks satu pesan Components V2

/**
 * Pesan panel publik: gambar, judul, penjelasan, garis pemisah, lalu tombol dalam satu bingkai.
 * Hasilnya langsung dipakai di `channel.send()`. Pesan Components V2 tidak boleh ditambah `content` atau `embeds`.
 * Mention dimatikan karena, berbeda dengan embed, mention di teks panel benar-benar mengirim notifikasi.
 * @param {{
 *   title: string, description?: string, fields?: {name:string,value:string}[], note?: string,
 *   card?: {name:string, buffer:Buffer}, rows?: ActionRowBuilder[], tone?: keyof typeof PANDA_TOKENS,
 * }} opts
 */
export function buildPandaPanel({ title, description, fields = [], note, card, rows = [], tone = 'accent' }) {
  const container = new ContainerBuilder().setAccentColor(resolveColor(undefined, tone));
  const files = [];
  let left = PANEL_TEXT_MAX;
  const addText = (text) => {
    const content = clip(cleanText(text), left);
    if (!content) return;
    left -= content.length;
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(content));
  };
  const addSeparator = () => container.addSeparatorComponents(new SeparatorBuilder());

  if (card?.buffer) {
    files.push(new AttachmentBuilder(card.buffer, { name: card.name }));
    container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(
      new MediaGalleryItemBuilder().setURL(`attachment://${card.name}`).setDescription(clip(title, 256)),
    ));
  }
  addText([`## ${title}`, description].filter(Boolean).join('\n'));
  const body = fields.filter((f) => f?.name && f?.value).map((f) => `**${f.name}**\n${f.value}`).join('\n\n');
  if (body) {
    addSeparator();
    addText(body);
  }
  if (rows.length) {
    addSeparator();
    container.addActionRowComponents(...rows);
  }
  if (note) addText(`-# ${note}`);

  return { components: [container], files, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

/** Embed dasar Panda.in (warna + footer + timestamp) untuk dirangkai lewat method EmbedBuilder. */
export function pandaEmbed(opts = {}) {
  return buildPandaEmbed(opts);
}

/** Embed panel Panda.in (judul diberi satu emoji). Alias dari buildPandaEmbed dengan tone aksen. */
export function pandaPanel({ tone = 'accent', ...rest } = {}) {
  return buildPandaEmbed({ tone, ...rest });
}

/** Notifikasi singkat (sukses, info, peringatan, error). */
export function pandaNotice({ tone = 'info', title, body, icon }) {
  const icons = { success: '✅', info: 'ℹ️', warning: '⚠️', error: '❌' };
  return buildPandaEmbed({ title: title ?? '', description: body, icon: icon ?? icons[tone] ?? 'ℹ️', tone });
}

/** Ubah daftar tombol menjadi baris-baris ActionRow (maksimal 5 tombol per baris). */
export function pandaButtons(buttons, { style = 'secondary' } = {}) {
  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    const row = new ActionRowBuilder();
    for (const b of buttons.slice(i, i + 5)) {
      const btn = new ButtonBuilder()
        .setCustomId(b.id)
        .setLabel(b.label.slice(0, 80))
        .setStyle(ButtonStyle[capitalize(b.style ?? style)] ?? ButtonStyle.Secondary);
      if (b.emoji) btn.setEmoji(b.emoji);
      if (b.disabled) btn.setDisabled(true);
      row.addComponents(btn);
    }
    rows.push(row);
  }
  return rows;
}

/** Pola customId seragam: "<modul>:<aksi>[:<argumen>...]". */
export function pandaId(...parts) {
  return parts.filter((p) => p !== undefined && p !== null && p !== '').join(':');
}

/** Pecah customId kembali ke bagian-bagiannya. */
export function parsePandaId(customId = '') {
  const [module, action, ...args] = String(customId).split(':');
  return { module, action, args };
}

/** Balasan ephemeral standar: pemanggil selalu tahu hasilnya. */
export function ephemeral(payload) {
  return { ...payload, flags: (payload.flags ?? 0) | MessageFlags.Ephemeral };
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
