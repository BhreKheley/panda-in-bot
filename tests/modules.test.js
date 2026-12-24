import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Collection } from 'discord.js';
import { TOGGLE_MODULES, isModuleEnabled, moduleForCommand, moduleForComponent } from '../src/config/modules.js';
import { isCommandEnabledInConfig } from '../src/services/commandAccessService.js';
import { getSystemStatusSummary, isCommandAvailable } from '../src/services/commandStatusService.js';
import { getGuildConfig, patchGuildConfig } from '../src/services/config/guildConfig.js';
import { routeComponent } from '../src/handlers/componentRouter.js';
import { checkBirthdays } from '../src/services/birthdayService.js';
import { verifyUser } from '../src/services/verificationService.js';
import { renderVerificationSubPanel } from '../src/ui/panels/verificationSubPanel.js';
import { validateGuildConfigOrThrow } from '../src/utils/schemas.js';
import { loadCommands } from '../src/handlers/loaders/commandLoader.js';
import setupButtons from '../src/components/buttons/setup/setup.js';
import setupMenus from '../src/components/selectMenus/setup/setupMenu.js';

function memClient(extra = {}) {
  const store = new Map();
  return {
    db: {
      get: async (key, fallback = null) => (store.has(key) ? structuredClone(store.get(key)) : fallback),
      set: async (key, value) => { store.set(key, structuredClone(value)); return true; },
    },
    guilds: { cache: new Map() },
    ...extra,
  };
}

function adminInteraction(guild, values = []) {
  const updates = [];
  return {
    updates,
    guild,
    guildId: guild.id,
    user: { id: 'admin' },
    memberPermissions: { has: () => true },
    values,
    update: async (payload) => { updates.push(payload); },
  };
}

const guildStub = (id) => ({ id, name: 'Uji', channels: { cache: new Collection() }, roles: { cache: new Collection() } });

test('modul mati bila belum diatur dan nyala hanya dengan nilai true', () => {
  for (const key of Object.keys(TOGGLE_MODULES)) {
    assert.equal(isModuleEnabled({}, key), false);
    assert.equal(isModuleEnabled(undefined, key), false);
    assert.equal(isModuleEnabled({ modules: { [key]: true } }, key), true);
    assert.equal(isModuleEnabled({ modules: { [key]: false } }, key), false);
  }
});

test('command dipetakan ke modul berdasarkan awalan kata utuh', () => {
  assert.equal(moduleForCommand('circle request'), 'circle');
  assert.equal(moduleForCommand('kelola menfess panel'), 'confession');
  assert.equal(moduleForCommand('verify'), 'verification');
  assert.equal(moduleForCommand('kelola'), null);
  assert.equal(moduleForCommand('mod menfess'), null);
  assert.equal(moduleForCommand('level rank'), null);
});

test('semua command dan komponen di daftar modul benar-benar ada', async () => {
  const client = { commands: new Collection() };
  await loadCommands(client);
  const names = new Set();
  for (const command of client.commands.values()) {
    const json = command.data.toJSON();
    names.add(json.name);
    for (const option of json.options ?? []) names.add(`${json.name} ${option.name}`);
  }
  for (const module of Object.values(TOGGLE_MODULES)) {
    for (const command of module.commands) assert.ok(names.has(command), command);
  }
  const files = ['buttons/circle/requestCircle', 'buttons/circle/circleReview', 'modals/circle/createCircleModal', 'buttons/confessions/confession', 'modals/confessions/confession', 'modals/confessions/confessionReply', 'buttons/verification/verification'];
  const loaded = new Set();
  for (const file of files) {
    const { default: handlers } = await import(`../src/components/${file}.js`);
    for (const handler of [handlers].flat()) loaded.add(handler.name);
  }
  const listed = Object.values(TOGGLE_MODULES).flatMap((module) => module.components);
  assert.deepEqual([...loaded].sort(), [...listed].sort());
});

test('command modul mengikuti saklar, command lain tidak terpengaruh', async () => {
  assert.equal(isCommandEnabledInConfig({}, 'circle request', 'Community'), false);
  assert.equal(isCommandEnabledInConfig({ modules: { circle: true } }, 'circle request', 'Community'), true);
  assert.equal(isCommandEnabledInConfig({ modules: { circle: true }, disabledCommands: { circle: true } }, 'circle request', 'Community'), false);
  assert.equal(isCommandEnabledInConfig({}, 'pengaturan', 'Admin'), true);
  assert.equal(isCommandEnabledInConfig({}, 'level rank', 'Leveling'), true);

  const client = memClient({ commands: new Collection() });
  const denied = await isCommandAvailable(client, 'ultah set', 'g-cmd', 'Birthday');
  assert.equal(denied.allowed, false);
  assert.match(denied.reason, /Ulang tahun belum dinyalakan/);
  await patchGuildConfig(client, 'g-cmd', { modules: { birthday: true } });
  assert.equal((await isCommandAvailable(client, 'ultah set', 'g-cmd', 'Birthday')).allowed, true);
});

test('modul yang mati tidak dilaporkan sebagai gangguan di ringkasan status', async () => {
  const client = memClient({ commands: new Collection() });
  await loadCommands(client);
  const summary = await getSystemStatusSummary(client, 'g-status');
  assert.equal(summary.overallHealth, 'healthy');
  assert.equal(summary.closedCount, 0);
});

test('tombol modul yang mati dijawab dan handler tidak jalan', async () => {
  const ran = [];
  const client = memClient({ buttons: new Map([['circleRequest', { execute: async () => { ran.push('circle'); } }]]) });
  const replies = [];
  const interaction = {
    customId: 'circleRequest',
    guildId: 'g-btn',
    user: { id: 'u' },
    isButton: () => true,
    isAnySelectMenu: () => false,
    isModalSubmit: () => false,
    reply: async (payload) => { replies.push(payload); },
  };
  assert.equal(moduleForComponent('circleRequest'), 'circle');
  assert.equal(await routeComponent(interaction, client), true);
  assert.deepEqual(ran, []);
  assert.match(replies[0].content, /Circle belum dinyalakan/);

  await patchGuildConfig(client, 'g-btn', { modules: { circle: true } });
  await routeComponent(interaction, client);
  assert.deepEqual(ran, ['circle']);
});

test('tombol di /pengaturan menyimpan saklar tanpa mengubah modul lain', async () => {
  const client = memClient();
  const guild = guildStub('g-set');
  const { execute } = setupButtons.find((entry) => entry.name === 'setup');
  const interaction = adminInteraction(guild);
  await execute(interaction, client, ['module', 'circle', 'on']);
  await execute(interaction, client, ['module', 'birthday', 'on']);
  await execute(interaction, client, ['module', 'circle', 'off']);
  await execute(interaction, client, ['module', '__proto__', 'on']);
  assert.deepEqual((await getGuildConfig(client, 'g-set')).modules, { circle: false, birthday: true });
  assert.equal(interaction.updates.length, 3);
});

test('panel pengaturan modul tetap terbuka saat modulnya mati', async () => {
  const client = memClient();
  const { execute } = setupMenus.find((entry) => entry.name === 'setup');
  const interaction = adminInteraction(guildStub('g-panel'), ['birthday']);
  await execute(interaction, client, ['menu']);
  assert.match(interaction.updates[0].content, /belum dinyalakan/);
  assert.equal(interaction.updates[0].embeds.length, 1);
  await patchGuildConfig(client, 'g-panel', { modules: { birthday: true } });
  await execute(interaction, client, ['menu']);
  assert.equal(interaction.updates[1].content, '');
});

test('jadwal ulang tahun berhenti saat modul mati, role lama tetap dilepas', async () => {
  const client = memClient();
  const removed = [];
  const sent = [];
  const today = new Date();
  const member = {
    id: 'u1',
    user: { id: 'u1', username: 'uji', tag: 'uji' },
    toString: () => '<@u1>',
    roles: { cache: new Map([['r-bday', {}]]), remove: async (id) => { removed.push(id); }, add: async () => {} },
  };
  const guild = {
    id: 'g-bday',
    name: 'Uji',
    channels: { fetch: async () => ({ send: async (payload) => { sent.push(payload); } }) },
    members: { fetch: async () => member },
  };
  client.guilds.cache.set(guild.id, guild);
  await client.db.set('guild:g-bday:birthdays', { u1: { month: today.getUTCMonth() + 1, day: today.getUTCDate() } });
  await client.db.set('guild:g-bday:birthdays:tracking', { u1: true });
  await patchGuildConfig(client, 'g-bday', { birthdayChannelId: 'c1', birthdayRoleId: 'r-bday' });

  await checkBirthdays(client);
  assert.deepEqual(removed, ['r-bday']);
  assert.equal(sent.length, 0);

  await patchGuildConfig(client, 'g-bday', { modules: { birthday: true } });
  await checkBirthdays(client);
  assert.equal(sent.length, 1);
});

test('pengaturan verifikasi dari panel tidak dibuang saat disimpan', () => {
  const saved = validateGuildConfigOrThrow({ verification: { enabled: true, unverifiedRoleId: 'r1' } });
  assert.equal(saved.verification.enabled, true);
  assert.equal(saved.verification.unverifiedRoleId, 'r1');
});

test('panel verifikasi muat dalam lima baris', async () => {
  const panel = await renderVerificationSubPanel(memClient(), guildStub('g-verif'));
  assert.equal(panel.embeds.length, 1);
  assert.ok(panel.components.length <= 5);
});

test('verifikasi memberi role terverifikasi dan melepas role tamu', async () => {
  const client = memClient();
  const roles = new Collection([
    ['r-ok', { id: 'r-ok', name: 'Anggota', position: 1, managed: false }],
    ['r-tamu', { id: 'r-tamu', name: 'Tamu', position: 1, managed: false }],
  ]);
  const held = new Map([['r-tamu', {}]]);
  const member = { id: 'u1', roles: { cache: held, add: async (id) => { held.set(id, {}); }, remove: async (id) => { held.delete(id); } } };
  const channel = { id: 'c1', permissionsFor: () => ({ has: () => true }) };
  const guild = {
    id: 'g-v',
    roles: { cache: roles },
    channels: { cache: new Collection([['c1', channel]]) },
    members: { fetch: async () => member, me: { permissions: { has: () => true }, roles: { highest: { position: 9 } } } },
  };
  client.guilds.cache.set(guild.id, guild);
  await patchGuildConfig(client, guild.id, { verification: { enabled: true, roleId: 'r-ok', channelId: 'c1', unverifiedRoleId: 'r-tamu' } });
  const result = await verifyUser(client, guild.id, 'u1');
  assert.equal(result.status, 'verified');
  assert.deepEqual([...held.keys()], ['r-ok']);
});
