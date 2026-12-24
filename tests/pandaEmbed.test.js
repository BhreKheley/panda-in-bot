import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildPandaEmbed, pandaFooter, pandaNotice, PANDA_FOOTER, PANDA_COLORS } from '../src/ui/panda.js';
import { createEmbed } from '../src/utils/embeds.js';

// Kompatibel dengan discord.js asli (huruf kecil) maupun harness tiruan (huruf kapital).
const field = (json, key) => json[key] ?? json[key[0].toUpperCase() + key.slice(1)];

test('footer dan warna dasar berasal dari konfigurasi Panda', () => {
  assert.equal(PANDA_FOOTER, 'Panda.in');
  assert.equal(PANDA_COLORS.ink, 0x101239);
  assert.equal(PANDA_COLORS.accent, 0x6763e2);
  const json = buildPandaEmbed({ title: 'Halo' }).toJSON();
  assert.equal(field(json, 'footer').text, PANDA_FOOTER);
  assert.equal(field(json, 'color'), PANDA_COLORS.ink);
});

test('createEmbed dan pandaNotice memakai footer yang sama', () => {
  assert.equal(field(createEmbed({ title: 'x' }).toJSON(), 'footer').text, PANDA_FOOTER);
  assert.equal(field(pandaNotice({ tone: 'success', title: 'ok' }).toJSON(), 'footer').text, PANDA_FOOTER);
});

test('teks dibersihkan dan dipotong sesuai batas Discord', () => {
  const json = buildPandaEmbed({ title: 'T', description: `a\n\n\n\nb${'x'.repeat(5000)}`, fields: [{ name: 'n', value: 'v'.repeat(2000) }, { name: '', value: 'abaikan' }] }).toJSON();
  const description = field(json, 'description');
  assert.ok(description.length <= 4096);
  assert.ok(!description.includes('\n\n\n'));
  const fields = field(json, 'fields');
  assert.equal(fields.length, 1);
  assert.equal(fields[0].value.length, 1024);
});

test('tidak ada new EmbedBuilder mentah di luar builder pusat', () => {
  const allow = new Set(['src/ui/panda.js', 'src/commands/Tools/embedbuilder.js']);
  const offenders = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      const normalized = path.replaceAll('\\', '/');
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.js') && !allow.has(normalized) && /new EmbedBuilder\(/.test(readFileSync(path, 'utf8'))) offenders.push(normalized);
    }
  })('src');
  assert.deepEqual(offenders, []);
});

function scan(pattern, allow) {
  const hits = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      const normalized = path.replaceAll('\\', '/');
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.js') && !allow.has(normalized)) {
        readFileSync(path, 'utf8').split('\n').forEach((line, i) => { if (pattern.test(line)) hits.push(`${normalized}:${i + 1}`); });
      }
    }
  })('src');
  return hits;
}

test('warna selalu dari token pusat, tidak ada hex/angka literal di setColor', () => {
  const allow = new Set(['src/ui/panda.js', 'src/commands/Tools/embedbuilder.js']);
  assert.deepEqual(scan(/\.setColor\(\s*['"#0-9]/, allow), []);
});

test('footer selalu lewat pandaFooter, tidak ada teks literal', () => {
  const allow = new Set(['src/ui/panda.js', 'src/commands/Tools/embedbuilder.js', 'src/utils/logging/logEmbeds.js']);
  assert.deepEqual(scan(/\.setFooter\(\{\s*text:\s*['"`]/, allow), []);
});

test('pandaFooter membuang awalan ganda dan menambah petunjuk', () => {
  assert.equal(pandaFooter(), PANDA_FOOTER);
  assert.equal(pandaFooter('Panda.in • #ab12'), `${PANDA_FOOTER} • #ab12`);
  assert.equal(pandaFooter('Halaman 1/3'), `${PANDA_FOOTER} • Halaman 1/3`);
  assert.equal(pandaFooter(PANDA_FOOTER), PANDA_FOOTER);
});

test('footer string dan objek di buildPandaEmbed ikut dinormalkan', () => {
  assert.equal(field(buildPandaEmbed({ title: 'x', footer: 'Panda.in • Booster Perks' }).toJSON(), 'footer').text, `${PANDA_FOOTER} • Booster Perks`);
  assert.equal(field(buildPandaEmbed({ title: 'x', footer: { text: 'Ticket ID: 7' } }).toJSON(), 'footer').text, `${PANDA_FOOTER} • Ticket ID: 7`);
});

test('tone status memberi penanda ikon pada judul (tidak hanya warna)', () => {
  assert.match(String(field(buildPandaEmbed({ title: 'Gagal', tone: 'error' }).toJSON(), 'title')), /^❌ {2}Gagal$/);
  assert.equal(field(buildPandaEmbed({ title: '✅ Siap', tone: 'success' }).toJSON(), 'title'), '✅ Siap');
  assert.equal(field(buildPandaEmbed({ title: 'Info', tone: 'panel' }).toJSON(), 'title'), 'Info');
});

test('identitas lama tidak muncul lagi di src', () => {
  assert.deepEqual(scan(/pacil|fasilkom|makara|titanbot|\bsso\b/i, new Set()), []);
});
