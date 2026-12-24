import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { ChannelType, Collection, MessageFlags, PermissionFlagsBits as P } from 'discord.js';
import { MockDatabase } from './mocks/index.js';
import { db } from '../src/utils/database.js';
import { getGuildConfig, patchGuildConfig } from '../src/services/config/guildConfig.js';

// Semua penyimpanan memakai memori. Tidak ada koneksi ke Discord atau PostgreSQL.
db.db = new MockDatabase();
db.initialized = true;

const FOUNDER = '900000000000000001';
const ADMIN = '900000000000000002';
const HELPER = '900000000000000003';
const OWNER = '100000000000000001';
let seq = 0;
const nextId = () => String(200000000000000000n + BigInt(++seq));

/** Server tiruan sebatas yang dipakai fitur Fase 1. Tiap server punya ID sendiri supaya datanya tidak bercampur. */
function makeServer() {
  const id = nextId();
  const client = { db: db.db, user: { id: '1', tag: 'Pajri#0' } };
  const allow = { has: () => true };
  const guild = {
    id, name: 'Panda.in Uji', ownerId: OWNER, client, iconURL: () => null,
    roles: { cache: new Collection([[id, { id }], [FOUNDER, { id: FOUNDER }], [ADMIN, { id: ADMIN }]]), everyone: { id } },
    channels: { cache: new Collection() },
    members: { cache: new Collection(), bans: [] },
    bans: {},
    fetchOnboarding: async () => ({ enabled: true, defaultChannels: new Collection() }),
  };
  guild.members.me = { id: '1', permissions: allow, roles: { highest: { position: 50, name: 'Pajri' } } };
  guild.members.fetch = async (userId) => guild.members.cache.get(userId) ?? Promise.reject(new Error('Unknown Member'));
  guild.members.ban = async (userId, options) => { guild.members.bans.push({ userId, ...options }); };
  guild.channels.fetch = async (channelId) => guild.channels.cache.get(channelId) ?? Promise.reject(Object.assign(new Error('Unknown Channel'), { code: 10003 }));
  guild.channels.create = async (options) => addChannel(options);
  client.guilds = { cache: new Collection([[id, guild]]) };
  client.users = { fetch: async (userId) => guild.members.cache.get(userId)?.user ?? { id: userId, tag: `u${userId}`, send: async () => {} } };

  function addChannel({ name = 'kanal', type = ChannelType.GuildText, ...options } = {}) {
    const channel = {
      id: nextId(), name, type, options, guild, client, sent: [], deleted: false, access: allow,
      permissionsFor: (who) => (who === guild.roles.everyone ? { has: () => false } : channel.access),
      isThread: () => false,
      isSendable: () => true,
      toString: () => `<#${channel.id}>`,
      send: async (payload) => {
        const message = { id: nextId(), payload, pin: async () => {}, edit: async (next) => Object.assign(message, { payload: next }) };
        channel.sent.push(message);
        return message;
      },
      messages: { fetch: async (query) => (typeof query === 'string' ? channel.sent.find((m) => m.id === query) : new Collection()) },
      permissionOverwrites: { edit: async (...args) => { channel.lastOverwrite = args; } },
      bulkDelete: async (count) => ({ size: count }),
      delete: async () => { channel.deleted = true; guild.channels.cache.delete(channel.id); },
    };
    guild.channels.cache.set(channel.id, channel);
    return channel;
  }

  function addMember({ id: userId = nextId(), roles = [], administrator = false, bot = false } = {}) {
    const member = {
      id: userId, guild, dms: [], timeouts: [], bannable: true, kickable: true, moderatable: true,
      permissions: { has: () => administrator },
      roles: { cache: new Collection(roles.map((r) => [r, { id: r }])), highest: { position: 1, name: 'Pelajar' } },
      timeout: async (ms) => { member.timeouts.push(ms); },
    };
    member.user = { id: userId, tag: `orang${userId}`, username: 'orang', bot, toString: () => `<@${userId}>`, send: async (m) => { member.dms.push(m); } };
    guild.members.cache.set(userId, member);
    return member;
  }
  return { guild, client, addChannel, addMember };
}

const text = (value) => JSON.stringify(value);

// ---------------------------------------------------------------- panel dan kartu

test('buildPandaPanel: Components V2 tanpa content dan embeds, teks dipotong, mention mati', async () => {
  const { buildPandaPanel, pandaButtons } = await import('../src/ui/panda.js');
  const panel = buildPandaPanel({
    title: 'Judul', description: 'x'.repeat(5000), fields: [{ name: 'A', value: 'B' }], note: 'catatan',
    card: { name: 'k.png', buffer: Buffer.from('x') }, rows: pandaButtons([{ id: 'a', label: 'Tekan' }]),
  });
  assert.equal(panel.flags, MessageFlags.IsComponentsV2);
  assert.equal('content' in panel || 'embeds' in panel, false);
  assert.deepEqual(panel.allowedMentions, { parse: [] });
  const parts = panel.components[0].toJSON().components;
  assert.ok(parts.filter((c) => c.type === 10).reduce((sum, c) => sum + c.content.length, 0) <= 4000);
  assert.ok(parts.some((c) => c.type === 1), 'tombol tetap ada walau teksnya terlalu panjang');
  assert.equal(panel.files.length, 1);
});

test('semua panel publik lolos validasi discord.js dan tidak memakai embed', async () => {
  const panels = await import('../src/ui/publicPanels.js');
  const { buildTrapPanel } = await import('../src/services/trapService.js');
  const { buildCategoryTicketPanel } = await import('../src/services/ticket/ticketCategoryPanels.js');
  const { buildCustomRolePanel } = await import('../src/services/customRoleService.js');
  const builders = [...Object.entries(panels).filter(([name]) => name.startsWith('build')).map(([, fn]) => fn), buildTrapPanel, buildCustomRolePanel,
    () => buildCategoryTicketPanel('bantuan')];
  for (const build of builders) {
    const panel = await build();
    assert.equal(panel.flags, MessageFlags.IsComponentsV2);
    assert.equal(panel.embeds, undefined);
    assert.ok(panel.components[0].toJSON().components.length > 0);
  }
});

test('kartu: nama panjang mengecil lalu dipotong, tidak pernah melewati batas lebar', async () => {
  const { cardText, fitLine } = await import('../src/utils/imageGenerator.js');
  const ctx = createCanvas(10, 10).getContext('2d');
  const options = { size: 80, maxWidth: 500 };
  const short = fitLine(ctx, 'Budi', options);
  assert.deepEqual(short, { size: 80, text: 'Budi' });
  for (const name of ['Muhammad Rizky Ramadhan Al Fatih Pratama', 'W'.repeat(32)]) {
    const fitted = fitLine(ctx, name, options);
    assert.ok(fitted.size < 80);
    assert.ok(ctx.measureText(fitted.text).width <= 500, name);
  }
  assert.equal(cardText('🔥🔥', 'Teman baru'), 'Teman baru');
});

// ---------------------------------------------------------------- tim inti

test('tim inti: role kosong tidak pernah membuat orang jadi tim, pemilik selalu Founder', async () => {
  const { isFounder, isTeamMember, getTeamRoleIds } = await import('../src/services/teamRoles.js');
  const { guild, addMember } = makeServer();
  const config = { founderRoleId: FOUNDER, adminRoleId: ADMIN };
  const [founder, admin, plain, owner] = [addMember({ roles: [FOUNDER] }), addMember({ roles: [ADMIN] }), addMember({ roles: [HELPER] }), addMember({ id: OWNER })];
  assert.deepEqual([founder, admin, plain, owner].map((m) => isFounder(m, config)), [true, false, false, true]);
  assert.deepEqual([founder, admin, plain, owner].map((m) => isTeamMember(m, config)), [true, true, false, true]);
  assert.equal(isTeamMember(plain, {}), false);
  assert.deepEqual(getTeamRoleIds(guild, { founderRoleId: FOUNDER, adminRoleId: 'hilang' }), [FOUNDER]);
});

test('panel tim inti: hanya pemilik atau Founder yang bisa mengubah, @everyone ditolak', async () => {
  const { handleTeamSelect } = await import('../src/services/teamConfigActions.js');
  const { guild, client, addMember } = makeServer();
  const run = async (member, value) => {
    const out = {};
    await handleTeamSelect({ guild, member, values: [value], reply: async (m) => { out.reply = m; }, update: async (m) => { out.update = m; } }, client, ['founder']);
    return out;
  };
  assert.match((await run(addMember({ administrator: true }), FOUNDER)).reply.content, /Hanya pemilik server/);
  assert.equal((await getGuildConfig(client, guild.id)).founderRoleId ?? null, null);
  const owner = addMember({ id: OWNER });
  assert.match(text((await run(owner, guild.id)).update), /@everyone tidak bisa/);
  assert.equal((await getGuildConfig(client, guild.id)).founderRoleId ?? null, null);
  await run(owner, FOUNDER);
  assert.equal((await getGuildConfig(client, guild.id)).founderRoleId, FOUNDER);
});

// ---------------------------------------------------------------- tiket

test('tiket: satu per jenis, channel hanya untuk pembuat dan tim, transkrip gagal membatalkan hapus', async () => {
  const { createTicket, closeTicket, deleteTicket } = await import('../src/services/ticket.js');
  const { guild, client, addChannel, addMember } = makeServer();
  await patchGuildConfig(client, guild.id, { founderRoleId: FOUNDER, adminRoleId: ADMIN });
  const member = addMember();
  const admin = addMember({ roles: [ADMIN] });

  const { channel } = await createTicket(guild, member, { type: 'bantuan', reason: 'Butuh bantuan' });
  const overwrites = channel.options.permissionOverwrites;
  assert.deepEqual(new Set(overwrites.map((o) => o.id)), new Set([guild.id, '1', member.id, FOUNDER, ADMIN]));
  assert.deepEqual(overwrites.find((o) => o.id === guild.id).deny, [P.ViewChannel]);

  await assert.rejects(createTicket(guild, member, { type: 'bantuan', reason: 'Lagi' }), (e) => /Masih ada tiket/.test(e.userMessage));
  await createTicket(guild, member, { type: 'report', reason: 'Jenis lain boleh' });

  await assert.rejects(deleteTicket(channel, admin.user, { delayMs: 0 }), (e) => /Tutup tiket/.test(e.userMessage));
  await closeTicket(channel, admin.user, 'Selesai');
  assert.equal(channel.lastOverwrite[1].ViewChannel, false);

  await assert.rejects(deleteTicket(channel, admin.user, { delayMs: 0 }), (e) => /ticket-logs/.test(e.userMessage));
  const logs = addChannel({ name: 'ticket-logs' });
  await patchGuildConfig(client, guild.id, { ticketLogsChannelId: logs.id, ticketTranscriptChannelId: logs.id });
  const send = logs.send;
  logs.send = async () => { throw new Error('Discord mati'); };
  await assert.rejects(deleteTicket(channel, admin.user, { delayMs: 0 }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(channel.deleted, false, 'channel tetap ada kalau transkrip gagal');

  logs.send = send;
  await deleteTicket(channel, admin.user, { delayMs: 0 });
  assert.equal(logs.sent[0].payload.files.length, 1, 'transkrip terkirim lebih dulu');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(channel.deleted, true);
});

test('transkrip meloloskan isi pesan sebagai teks, bukan HTML', async () => {
  const { buildTranscriptHtml } = await import('../src/services/ticket.js');
  const html = buildTranscriptHtml({ number: 7, type: 'bantuan' }, 'bantuan-7', [
    { createdTimestamp: 0, author: { id: '1', username: '<b>x</b>' }, content: '<script>alert(1)</script>', embeds: [], attachments: new Map() },
  ]);
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
});

// ---------------------------------------------------------------- moderasi

test('eskalasi: ke-3 satu jam, ke-5 satu hari, dan angkanya divalidasi', async () => {
  const { escalationProblem, formatMinutes, MODERATION_DEFAULTS, warnPenalty } = await import('../src/services/moderation/moderationPolicy.js');
  const esc = MODERATION_DEFAULTS.escalation;
  assert.deepEqual([1, 2, 3, 4, 5, 9].map((n) => warnPenalty(esc, n)?.minutes ?? null), [null, null, 60, 60, 1440, 1440]);
  assert.equal(warnPenalty({ ...esc, enabled: false }, 5), null);
  assert.deepEqual(warnPenalty({ ...esc, kickAt: 7 }, 7), { type: 'kick' });
  assert.deepEqual([30, 60, 90, 1440].map(formatMinutes), ['30 menit', '1 jam', '90 menit', '1 hari']);
  assert.equal(escalationProblem(esc), null);
  assert.equal(escalationProblem({ ...esc, timeoutAt: 0 }), null);
  assert.match(escalationProblem({ ...esc, timeout2At: 3 }), /berurutan/);
  assert.match(escalationProblem({ ...esc, kickAt: 4 }), /berurutan/);
  assert.match(escalationProblem({ ...esc, timeoutMinutes: NaN }), /Lama timeout/);
  assert.match(escalationProblem({ ...esc, timeoutAt: 21 }), /0 sampai 20/);
});

async function setupModLogs(server) {
  const logs = server.addChannel({ name: 'mod-logs' });
  const { setLogChannel } = await import('../src/services/loggingService.js');
  await setLogChannel(server.client, server.guild.id, 'audit', logs.id);
  return logs;
}

test('/mod warn: DM alasan, nomor kasus di mod-logs, dan eskalasi benar-benar jalan', async () => {
  const mod = (await import('../src/commands/Moderation/mod.js')).default;
  const server = makeServer();
  const { guild, client, addMember } = server;
  const logs = await setupModLogs(server);
  const target = addMember();
  const moderator = addMember({ id: OWNER });
  const run = async (sub) => {
    let reply;
    const save = async (payload) => { reply = payload; };
    const interaction = {
      id: nextId(), guild, guildId: guild.id, client, member: moderator, user: moderator.user, channel: logs, memberPermissions: { has: () => true },
      createdTimestamp: Date.now(), deferred: false, replied: false, isRepliable: () => true,
      options: { getSubcommand: () => sub, getUser: () => target.user, getString: () => 'Spam', getInteger: () => null },
      deferReply: async () => { interaction.deferred = true; }, editReply: save, reply: save, followUp: save,
    };
    await mod.execute(interaction, {}, client);
    return text(reply);
  };

  await run('warn');
  assert.match(text(target.dms[0]), /Spam/);
  assert.match(text(logs.sent[0].payload), /Kasus #1: Peringatan/);
  await run('warn');
  assert.deepEqual(target.timeouts, []);
  assert.match(await run('warn'), /timeout 1 jam/);
  assert.deepEqual(target.timeouts, [3_600_000]);

  target.communicationDisabledUntilTimestamp = Date.now() + 10 * 3_600_000;
  assert.match(await run('warn'), /timeout yang lebih lama/);
  assert.equal(target.timeouts.length, 1, 'timeout panjang tidak dipersingkat');
  await run('warn');
  assert.deepEqual(target.timeouts, [3_600_000, 86_400_000]);

  assert.match(await run('cases'), /Kasus #7: Timeout/);
});

test('nomor kasus tidak kembar walau dua tindakan bersamaan, dan daftar abaikan log tidak menyembunyikannya', async () => {
  const { getModerationCases, logModerationAction } = await import('../src/utils/moderation.js');
  const server = makeServer();
  const logs = await setupModLogs(server);
  const { guild, client } = server;
  const { logging } = await getGuildConfig(client, guild.id);
  await patchGuildConfig(client, guild.id, { logging: { ...logging, ignore: { users: ['5'], channels: [] } } });
  const ids = await Promise.all([1, 2, 3, 4].map(() => logModerationAction({ client, guild, event: {
    action: 'Member Banned', target: 'a (5)', executor: 'b (6)', reason: 'x', metadata: { userId: '5', moderatorId: '6' },
  } })));
  assert.deepEqual([...ids].sort(), [1, 2, 3, 4]);
  assert.equal((await getModerationCases(guild.id, { userId: '5' })).length, 4);
  assert.equal(logs.sent.length, 4);
});

// ---------------------------------------------------------------- channel jebakan

async function makeTrap(overrides = {}) {
  const server = makeServer();
  const logs = await setupModLogs(server);
  const trap = server.addChannel({ name: 'jangan-kirim' });
  await patchGuildConfig(server.client, server.guild.id, {
    founderRoleId: FOUNDER, adminRoleId: ADMIN,
    trap: { enabled: true, channelId: trap.id, messageId: '1', appeal: 'Kirim email ke admin.', ...overrides },
  });
  const { handleTrapMessage } = await import('../src/services/trapService.js');
  const post = (member, extra = {}) => handleTrapMessage({
    guild: server.guild, channel: trap, channelId: trap.id, author: member.user, member, webhookId: null, system: false, ...extra,
  }, server.client);
  return { ...server, logs, trap, post };
}

test('jebakan: anggota biasa diban, pesannya satu jam terakhir dihapus, DM dikirim lebih dulu', async () => {
  const { guild, logs, addMember, post } = await makeTrap();
  const spammer = addMember({ roles: [HELPER] });
  spammer.user.send = async (m) => { assert.equal(guild.members.bans.length, 0, 'DM sebelum ban'); spammer.dms.push(m); };
  assert.equal(await post(spammer), true);
  assert.equal(guild.members.bans.length, 1);
  assert.equal(guild.members.bans[0].userId, spammer.id);
  assert.equal(guild.members.bans[0].deleteMessageSeconds, 3600);
  assert.match(text(spammer.dms[0]), /channel jebakan/);
  assert.match(text(spammer.dms[0]), /Kirim email ke admin/);
  assert.match(text(logs.sent[0].payload), /Kasus #1: Ban/);
  assert.match(text(logs.sent[0].payload), new RegExp(`trapUnban:${spammer.id}`));

  await Promise.all([post(spammer), post(spammer)]);
  assert.equal(guild.members.bans.length, 1, 'pesan beruntun hanya diproses sekali');
});

test('jebakan: yang kebal tidak pernah kena', async () => {
  const { guild, logs, addMember, post } = await makeTrap();
  const plain = addMember();
  const cases = {
    'pemilik server': [addMember({ id: OWNER })],
    Founder: [addMember({ roles: [FOUNDER] })],
    Admin: [addMember({ roles: [ADMIN] })],
    'izin Administrator': [addMember({ administrator: true })],
    bot: [addMember({ bot: true })],
    webhook: [plain, { webhookId: '77', member: null }],
    'pesan sistem': [plain, { system: true }],
  };
  for (const [name, [member, extra]] of Object.entries(cases)) {
    assert.equal(await post(member, extra), true, name);
    assert.equal(guild.members.bans.length, 0, `${name} tidak boleh diban`);
    assert.equal(member.dms.length, 0, name);
  }
  guild.members.cache.delete(plain.id);
  await post(plain, { member: null });
  assert.equal(guild.members.bans.length, 0, 'data anggota tidak terbaca: tidak diban');
  assert.equal(logs.sent.length, 0);
});

test('jebakan: diam kalau mati, di channel lain, atau syaratnya tidak lengkap lagi', async () => {
  const off = await makeTrap({ enabled: false });
  assert.equal(await off.post(off.addMember()), false);
  const on = await makeTrap();
  const other = on.addChannel();
  assert.equal(await on.post(on.addMember(), { channel: other, channelId: other.id }), false);
  const thread = { isThread: () => true, parentId: on.trap.id };
  await patchGuildConfig(on.client, on.guild.id, { adminRoleId: null });
  assert.equal(await on.post(on.addMember()), true);
  assert.equal(on.guild.members.bans.length + off.guild.members.bans.length, 0);
  await patchGuildConfig(on.client, on.guild.id, { adminRoleId: ADMIN });
  await on.post(on.addMember(), { channel: thread, channelId: 'thread' });
  assert.equal(on.guild.members.bans.length, 1, 'thread di dalam channel jebakan ikut dihitung');
});

test('jebakan: DM tertutup tidak menggagalkan ban, ban gagal dicatat tanpa tombol', async () => {
  const { guild, logs, addMember, post } = await makeTrap();
  const closed = addMember();
  closed.user.send = async () => { throw new Error('Cannot send messages to this user'); };
  await post(closed);
  assert.equal(guild.members.bans.length, 1);
  assert.match(text(logs.sent[0].payload), /Tidak terkirim/);

  const strong = addMember();
  strong.bannable = false;
  await post(strong);
  guild.members.ban = async () => { throw new Error('Missing Permissions'); };
  await post(addMember());
  assert.equal(strong.dms.length, 0, 'tidak ada DM ban kalau ban pasti gagal');
  for (const { payload } of logs.sent.slice(1)) {
    assert.match(text(payload), /gagal/);
    assert.equal(payload.components, undefined);
  }
  assert.equal(logs.sent.length, 3);
});

test('jebakan: bawaan mati, hanya Founder yang menyalakan, dan onboarding dicek', async () => {
  const { handleTrapConfigAction } = await import('../src/services/trapConfigActions.js');
  const fresh = makeServer();
  assert.equal(Boolean((await getGuildConfig(fresh.client, fresh.guild.id)).trap?.enabled), false);

  const { guild, client, trap, addMember } = await makeTrap({ enabled: false });
  const enabled = async () => (await getGuildConfig(client, guild.id)).trap.enabled;
  const press = async (member, action = 'toggle', values) => {
    const out = {};
    const interaction = {
      guild, member, values, deferred: false, isModalSubmit: () => false, deferUpdate: async () => { interaction.deferred = true; },
      reply: async (m) => { out.last = m; }, update: async (m) => { out.last = m; }, editReply: async (m) => { out.last = m; },
    };
    await handleTrapConfigAction(interaction, client, [action]);
    return text(out.last);
  };
  const founder = addMember({ roles: [FOUNDER] });
  const admin = addMember({ roles: [ADMIN], administrator: true });

  assert.match(await press(admin), /Hanya Founder/);
  assert.equal(await enabled(), false);
  guild.fetchOnboarding = async () => ({ enabled: true, defaultChannels: new Collection([[trap.id, trap]]) });
  assert.match(await press(founder), /bawaan onboarding/);
  assert.equal(await enabled(), false);
  guild.fetchOnboarding = async () => ({ enabled: true, defaultChannels: new Collection() });
  await press(founder);
  assert.equal(await enabled(), true);
  await press(admin);
  assert.equal(await enabled(), false, 'Admin boleh mematikan');

  await press(founder);
  await press(founder, 'channel', [trap.id]);
  assert.equal(await enabled(), false, 'ganti channel mematikan jebakan');
  assert.match(await press(founder), /Pesan peringatan belum dipasang/);
  await press(founder, 'post');
  await press(founder);
  assert.equal(await enabled(), true);
});

test('tombol Batalkan ban khusus Founder dan Admin', async () => {
  const button = (await import('../src/components/buttons/moderation/trapUnban.js')).default;
  const { guild, client, addMember } = await makeTrap();
  const target = addMember();
  const unbanned = [];
  let banned = true;
  guild.bans.fetch = async (id) => { if (!banned) throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); return { user: { id } }; };
  guild.members.unban = async (id) => { unbanned.push(id); banned = false; };
  const press = async (member) => {
    let reply;
    const save = async (m) => { reply = m; };
    await button.execute({ guild, member, message: { edit: async () => {} }, reply: save, deferReply: async () => {}, editReply: save }, client, [target.id]);
    return reply.content;
  };
  assert.match(await press(addMember({ roles: [HELPER], administrator: true })), /Hanya Founder dan Admin/);
  assert.deepEqual(unbanned, []);
  assert.match(await press(addMember({ roles: [ADMIN] })), /dibatalkan/);
  assert.deepEqual(unbanned, [target.id]);
  assert.match(await press(addMember({ roles: [FOUNDER] })), /tidak sedang diban/);
});
