// Kartu gambar Pajri. Rancangannya ada di docs/referensi/kartu.
// Latar, pose, dan teks tetap dirender sekali per kartu lalu disimpan di BASES.
// Yang digambar setiap kali hanya avatar, nama, dan angka.

import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import axios from 'axios';
import { logger } from './logger.js';

const asset = (path) => fileURLToPath(new URL(`../../assets/${path}`, import.meta.url));

if (!GlobalFonts.registerFromPath(asset('fonts/outfit-latin-wght-normal.woff2'), 'Outfit')) {
  logger.warn('Font Outfit gagal dimuat; kartu memakai font bawaan sistem.');
}

const C = Object.freeze({
  ink: '#101239', violet: '#6763E2', ground: '#544EC2', lavender: '#C3BFF5', pale: '#ECEBFC', yellow: '#F5C443', white: '#ffffff',
});
const TEXT_X = 56;
const POSE_CENTER_X = 955;
const POSE_MAX_WIDTH = 420;

export const PROFILE_CARD_SIZE = Object.freeze({ width: 1200, height: 480 });
export const GUIDE_CARD_SIZE = Object.freeze({ width: 1200, height: 400 });

// ---------------------------------------------------------------- teks

/**
 * Nama Discord boleh berisi huruf hias, emoji, dan aksara yang tidak ada di font Outfit.
 * Huruf hias dikembalikan ke huruf biasa, sisanya dibuang supaya tidak muncul kotak kosong.
 */
export function cardText(value, fallback = '') {
  const text = String(value ?? '')
    .normalize('NFKC')
    .replace(/[^\u0000-\u00FF]/g, (ch) => (/[\u2010-\u2026]/.test(ch) ? ch : ch.normalize('NFD').replace(/[^\u0020-\u00FF]/g, '')))
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text || fallback;
}

function setFont(ctx, size, weight) {
  ctx.font = `${weight} ${size}px Outfit, sans-serif`;
  ctx.letterSpacing = `${size * (size > 50 ? -0.03 : -0.01)}px`;
}

function truncate(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = [...text].slice(0, 200);
  while (chars.length && ctx.measureText(`${chars.join('').trimEnd()}…`).width > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Satu baris. Teks mengecil sampai `min`, lalu dipotong dengan elipsis kalau masih kepanjangan. */
export function fitLine(ctx, text, { size, weight = 800, maxWidth, min = Math.round(size * 0.6) }) {
  let current = size;
  setFont(ctx, current, weight);
  while (current > min && ctx.measureText(text).width > maxWidth) {
    current -= 2;
    setFont(ctx, current, weight);
  }
  return { size: current, text: truncate(ctx, text, maxWidth) };
}

/** `y` adalah sisi atas baris berukuran `size`, sama seperti di contoh kartu. */
function drawLine(ctx, text, x, y, { size, weight = 800, color = C.white, maxWidth, min }) {
  const fitted = fitLine(ctx, text, { size, weight, maxWidth, min });
  ctx.fillStyle = color;
  ctx.fillText(fitted.text, x, y + size * 0.93);
}

function drawParagraph(ctx, text, x, y, { size, weight = 600, color = C.white, maxWidth, maxLines }) {
  setFont(ctx, size, weight);
  const lines = [];
  for (const part of String(text).split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines) shown[maxLines - 1] = `${shown[maxLines - 1]} ${lines[maxLines]}`;
  ctx.fillStyle = color;
  shown.forEach((line, i) => ctx.fillText(truncate(ctx, line, maxWidth), x, y + size * (0.93 + i * 1.12)));
}

const count = (value) => Math.max(0, Math.floor(Number.isFinite(Number(value)) ? Number(value) : 0));
const number = (value) => count(value).toLocaleString('id-ID');

// ---------------------------------------------------------------- bentuk

function circle(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function box(ctx, x, y, w, h, radius, fill, border = 6) {
  ctx.beginPath();
  ctx.roundRect(x + border / 2, y + border / 2, w - border, h - border, Math.max(0, radius - border / 2));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = border;
  ctx.stroke();
}

function drawSnow(ctx, width, height, amount = 26) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ctx.globalAlpha = 0.55;
  for (let placed = 0; placed < amount;) {
    const x = 10 + random() * (width - 24);
    const y = 10 + random() * (height - 20);
    if (x <= 730 && y >= 42) continue; // jangan menimpa teks
    circle(ctx, x, y, [2, 2.5, 3, 4][Math.floor(random() * 4)], C.lavender);
    placed += 1;
  }
  ctx.globalAlpha = 1;
}

/** Kain sarung kotak-kotak di tepi bawah kartu. */
function drawSarung(ctx, width, height, tall) {
  const top = height - tall;
  const reach = width + height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, width, tall);
  ctx.clip();
  ctx.fillStyle = C.violet;
  ctx.fillRect(0, top, width, tall);
  ctx.translate(0, top);
  ctx.rotate((28 * Math.PI) / 180);
  for (const [color, alpha, offset, thick] of [[C.ink, 0.5, 0, 60], [C.white, 1, 87.5, 5]]) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    for (let i = -Math.ceil(reach / 120); i <= reach / 120; i++) {
      ctx.fillRect(i * 120 + offset, -reach, thick, reach * 2);
      ctx.fillRect(-reach, i * 120 + offset, reach * 2, thick);
    }
  }
  ctx.restore();
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, top, width, 10);
}

/** Label kain "panda.in" yang ditempel miring. */
function drawLabel(ctx, x, y, degrees) {
  setFont(ctx, 30, 800);
  const parts = [['panda', C.ink], ['.', C.violet], ['in', C.ink]].map(([text, color]) => ({ text, color, width: ctx.measureText(text).width }));
  const width = parts.reduce((sum, part) => sum + part.width, 0) + 56;
  const height = 72;
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.translate(-width / 2, -height / 2);
  box(ctx, 0, 0, width, height, 10, C.white);
  ctx.setLineDash([9, 6]);
  ctx.strokeStyle = C.violet;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(12.5, 12.5, width - 25, height - 25, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  let cursor = 28;
  for (const part of parts) {
    ctx.fillStyle = part.color;
    ctx.fillText(part.text, cursor, 46);
    cursor += part.width;
  }
  ctx.restore();
}

/** Kotak angka: label kecil di atas, nilai besar di bawah. */
function drawStat(ctx, x, y, w, label, value) {
  box(ctx, x, y, w, 100, 18, C.pale);
  drawLine(ctx, label, x + 26, y + 17, { size: 23, weight: 600, color: C.ink, maxWidth: w - 52 });
  drawLine(ctx, value, x + 26, y + 41, { size: 38, color: C.ink, maxWidth: w - 52, min: 20 });
}

function drawBar(ctx, x, y, w, ratio, h = 34) {
  box(ctx, x, y, w, h, h / 2, C.pale);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, w - 12, h - 12, h / 2 - 6);
  ctx.clip();
  ctx.fillStyle = C.yellow;
  ctx.fillRect(x + 6, y + 6, (w - 12) * Math.min(1, Math.max(0, ratio)), h - 12);
  ctx.restore();
}

// ---------------------------------------------------------------- latar tersimpan

const BASES = new Map();

/** Latar satu kartu: bulan, sarung, pose, label, dan teks yang tidak pernah berubah. */
function cardBase(key, { width, height }, pose, drawStatic) {
  if (!BASES.has(key)) {
    const pending = (async () => {
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      const sarung = height > 420 ? 64 : 56;
      const moon = height - 40;
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, 28);
      ctx.clip();
      ctx.fillStyle = C.ground;
      ctx.fillRect(0, 0, width, height);
      drawSnow(ctx, width, height - sarung - 10);
      circle(ctx, POSE_CENTER_X, height / 2 + 10, moon / 2, C.lavender);
      drawSarung(ctx, width, height, sarung);
      const image = await loadImage(asset(`pajri/${pose}.png`));
      const scale = Math.min((height - 60) / image.height, POSE_MAX_WIDTH / image.width);
      const poseHeight = image.height * scale;
      ctx.drawImage(image, POSE_CENTER_X - (image.width * scale) / 2, height - 36 - poseHeight, image.width * scale, poseHeight);
      if (height > 420) drawLabel(ctx, 978, 398, -3);
      else drawLabel(ctx, TEXT_X, 304, -2);
      drawStatic?.(ctx);
      return canvas;
    })();
    pending.catch(() => BASES.delete(key));
    BASES.set(key, pending);
  }
  return BASES.get(key);
}

async function compose(base, draw) {
  const canvas = createCanvas(base.width, base.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(base, 0, 0);
  await draw?.(ctx);
  return canvas.encode('png');
}

// ---------------------------------------------------------------- avatar

async function fetchImageSafe(url, timeoutMs = 3500) {
  if (!url || typeof url !== 'string' || !url.startsWith('http')) return null;
  try {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: timeoutMs, headers: { 'User-Agent': 'PajriBot' } });
    return await loadImage(Buffer.from(res.data));
  } catch (err) {
    logger.warn('Gagal mengunduh avatar untuk kartu:', err.message);
    return null;
  }
}

/** Avatar pengganti: lingkaran kuning dengan huruf depan nama. */
export function drawAvatarFallback(ctx, x, y, radius, name = 'P') {
  circle(ctx, x, y, radius, C.yellow);
  ctx.save();
  setFont(ctx, radius * 0.9, 800);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'center';
  ctx.fillStyle = C.ink;
  ctx.fillText((cardText(name).match(/[\p{L}\p{N}]/u)?.[0] ?? 'P').toUpperCase(), x, y + radius * 0.32);
  ctx.restore();
}

function memberName(member) {
  const user = member?.user;
  return [member?.displayName, user?.globalName, user?.username].map((name) => cardText(name)).find(Boolean) ?? 'Anggota';
}

async function drawAvatar(ctx, member, name) {
  const [radius, border] = [56, 8];
  const [x, y] = [TEXT_X + radius, 56 + radius];
  let url = null;
  try {
    const source = typeof member?.displayAvatarURL === 'function' ? member : member?.user;
    url = source?.displayAvatarURL?.({ extension: 'png', size: 256, forceStatic: true });
  } catch (err) {
    logger.warn('Alamat avatar tidak bisa dibaca:', err.message);
  }
  const image = await fetchImageSafe(url);
  circle(ctx, x, y, radius, C.ink);
  if (!image) {
    drawAvatarFallback(ctx, x, y, radius - border, name);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius - border, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, x - radius + border, y - radius + border, (radius - border) * 2, (radius - border) * 2);
  ctx.restore();
}

/** Kepala kartu anggota: avatar, baris kecil, lalu baris besar. */
async function drawHeader(ctx, member, { small, big }) {
  await drawAvatar(ctx, member, memberName(member));
  drawLine(ctx, small, 192, 64, { size: 30, weight: 600, color: C.lavender, maxWidth: 530, min: 24 });
  drawLine(ctx, big, 192, 98, { size: 64, maxWidth: 530, min: 34 });
}

// ---------------------------------------------------------------- kartu anggota

const bodyText = (text) => (ctx) => drawParagraph(ctx, text, TEXT_X, 204, { size: 36, maxWidth: 660, maxLines: 2 });

export async function renderWelcomeCard({ member, memberCount } = {}) {
  const base = await cardBase('welcome', PROFILE_CARD_SIZE, 'lari', bodyText('Selamat datang di Panda.in.\nBaca aturannya, lalu kenalan dulu ya.'));
  return compose(base, async (ctx) => {
    await drawHeader(ctx, member, { small: 'Anggota baru', big: memberName(member) });
    if (count(memberCount)) drawStat(ctx, TEXT_X, 304, 240, 'Anggota ke', number(memberCount));
  });
}

export async function renderRankCard({ member, level = 1, xp = 0, xpNeeded = 1000, totalXp = 0, rankPosition = 1 } = {}) {
  const base = await cardBase('rank', PROFILE_CARD_SIZE, 'kopi');
  return compose(base, async (ctx) => {
    const needed = count(xpNeeded);
    await drawHeader(ctx, member, { small: memberName(member), big: `Level ${number(level)}` });
    drawLine(ctx, `Peringkat ${number(Math.max(1, count(rankPosition)))}, total ${number(totalXp)} poin.`, TEXT_X, 212, { size: 34, weight: 600, maxWidth: 640 });
    drawBar(ctx, TEXT_X, 312, 640, needed ? count(xp) / needed : 0);
    drawLine(ctx, `${number(xp)} dari ${number(needed)} poin ke level ${number(count(level) + 1)}`, TEXT_X, 356, { size: 26, weight: 600, color: C.lavender, maxWidth: 640 });
  });
}

export async function renderBoostCard({ member, totalBoosts = 1, boostTier = 1 } = {}) {
  const base = await cardBase('boost', PROFILE_CARD_SIZE, 'kasir', bodyText('Makasih udah boost server ini.\nGw catat namanya.'));
  return compose(base, async (ctx) => {
    await drawHeader(ctx, member, { small: 'Boost baru', big: memberName(member) });
    drawStat(ctx, TEXT_X, 304, 220, 'Total boost', number(totalBoosts));
    drawStat(ctx, 296, 304, 220, 'Level server', number(boostTier));
  });
}

export async function renderBirthdayCard({
  member,
  dateString = 'Hari ini',
  wish = 'Selamat ulang tahun. Libur ngerjain soal sehari juga nggak apa-apa.',
} = {}) {
  const base = await cardBase('birthday', PROFILE_CARD_SIZE, 'kopi');
  return compose(base, async (ctx) => {
    await drawHeader(ctx, member, { small: 'Ulang tahun', big: memberName(member) });
    bodyText(cardText(wish))(ctx);
    drawStat(ctx, TEXT_X, 304, 320, 'Tanggal', cardText(dateString, 'Hari ini'));
  });
}

// ---------------------------------------------------------------- kartu panduan

const GUIDE_CARDS = Object.freeze({
  welcome: ['Mulai di sini', 'Baca aturan, ambil role, lalu kenalan di channel perkenalan.', 'lari'],
  help: ['Daftar perintah', 'Pilih kategori di bawah untuk melihat perintah yang tersedia.', 'catat'],
  verify: ['Verifikasi', 'Tekan tombol di bawah untuk membuka channel lain.', 'stempel'],
  'ticket:bantuan': ['Tiket bantuan', 'Untuk pertanyaan dan kendala. Hanya terlihat oleh pembuat dan tim.', 'pusing'],
  'ticket:report': ['Tiket laporan', 'Untuk melaporkan pelanggaran. Sertakan bukti kalau ada.', 'jaga'],
  'ticket:suggestion': ['Tiket saran', 'Untuk ide dan masukan soal server.', 'catat'],
  customrole: ['Custom role', 'Buat role sendiri, lalu atur nama, warna, dan ikonnya.', 'stempel'],
  level: ['Level', 'Poin didapat dari obrolan. Level naik saat poinnya cukup.', 'kopi'],
  confession: ['Menfess', 'Kirim pesan tanpa nama. Moderator tetap bisa melihat pengirimnya.', 'toa'],
  rules: ['Aturan server', 'Berlaku untuk semua anggota di semua channel.', 'jaga'],
  voice: ['Ruang belajar', 'Atur nama, kuota, dan siapa yang boleh masuk lewat tombol di bawah.', 'catat'],
  birthday: ['Ulang tahun', 'Simpan tanggal lahir supaya diumumkan di harinya.', 'kopi'],
  mod: ['Moderasi', 'Riwayat tindakan moderator.', 'jaga'],
  stats: ['Statistik server', 'Jumlah anggota diperbarui otomatis di daftar channel.', 'toa'],
  trap: ['Jangan kirim pesan', 'Siapa pun yang mengirim pesan di channel ini langsung diban.', 'jaga'],
});

async function guideCard(key, title) {
  const [defaultTitle, description, pose] = GUIDE_CARDS[key];
  const base = await cardBase(`guide:${key}`, GUIDE_CARD_SIZE, pose, (ctx) => drawParagraph(ctx, description, TEXT_X, 176, { size: 34, maxWidth: 620, maxLines: 3 }));
  return compose(base, (ctx) => drawLine(ctx, cardText(title, defaultTitle), TEXT_X, 60, { size: 92, maxWidth: 650, min: 48 }));
}

export const renderWelcomeGuideCard = () => guideCard('welcome');
export const renderHelpGuideCard = () => guideCard('help');
export const renderVerifyGuideCard = () => guideCard('verify');
export const renderTicketGuideCard = ({ category = 'bantuan' } = {}) => guideCard(GUIDE_CARDS[`ticket:${category}`] ? `ticket:${category}` : 'ticket:bantuan');
export const renderCustomRoleCard = () => guideCard('customrole');
export const renderLevelGuideCard = () => guideCard('level');
export const renderConfessionGuideCard = () => guideCard('confession');
export const renderRulesGuideCard = () => guideCard('rules');
export const renderVoiceGuideCard = ({ channelName } = {}) => guideCard('voice', channelName);
export const renderBirthdayGuideCard = () => guideCard('birthday');
export const renderModGuideCard = () => guideCard('mod');
export const renderServerStatsGuideCard = () => guideCard('stats');
export const renderTrapGuideCard = () => guideCard('trap');

// ---------------------------------------------------------------- simpanan PNG

/** Simpanan PNG kartu panduan yang isinya tidak berubah. */
export const TEMPLATE_CACHE = new Map();
const IN_FLIGHT_PROMISES = new Map();

/** Ambil kartu dari simpanan, atau render sekali walau diminta bersamaan. */
export async function getCachedGuideCard(templateKey, renderFn, ...args) {
  if (TEMPLATE_CACHE.has(templateKey)) return TEMPLATE_CACHE.get(templateKey);
  if (IN_FLIGHT_PROMISES.has(templateKey)) return IN_FLIGHT_PROMISES.get(templateKey);

  const promise = (async () => {
    try {
      const buffer = await renderFn(...args);
      if (buffer) TEMPLATE_CACHE.set(templateKey, buffer);
      return buffer;
    } finally {
      IN_FLIGHT_PROMISES.delete(templateKey);
    }
  })();
  IN_FLIGHT_PROMISES.set(templateKey, promise);
  return promise;
}

export function clearGuideCardCache(templateKey = null) {
  if (templateKey) {
    TEMPLATE_CACHE.delete(templateKey);
    IN_FLIGHT_PROMISES.delete(templateKey);
  } else {
    TEMPLATE_CACHE.clear();
    IN_FLIGHT_PROMISES.clear();
  }
}
