// The whole integration against the fake Gladys of the SDK and made-up phones
// speaking the real protocol on 127.0.0.1 (test/helpers/phone.js): discovery,
// pairing both ways, states, the triggers, the actions, presence, a restart,
// the widgets and the Configuration screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createApp, RETRY_MS, PROBE_MS, PROBE_MISSES } from '../src/app.js';
import { createIdentityCertificate } from '../src/x509.js';
import { LANGUAGES } from '../src/i18n.js';
import { startPhone, PHONE_ID } from './helpers/phone.js';

const GLADYS_ID = '0a1b2c3d4e5f40718293a4b5c6d7e8f9';
const IDENTITY = { deviceId: GLADYS_ID, ...createIdentityCertificate(GLADYS_ID) };
const EXT = `ext:test-integration:device:${PHONE_ID}`;

/**
 * @description Wait until a condition holds (network on 127.0.0.1).
 * @param {Function} condition - `() => boolean`.
 * @param {string} what - For the error.
 * @returns {Promise<void>} Done.
 */
async function until(condition, what) {
  for (let i = 0; i < 200; i += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function start(
  t,
  { config = {}, phoneOptions = {}, created = true, statePath = null, scan = {} } = {},
) {
  const phone = await startPhone(phoneOptions);
  t.after(() => phone.close());
  const clock = { now: Date.parse('2026-12-06T18:00:00Z') };
  const gladys = createFakeGladys({
    config: { addresses: `127.0.0.1:${phone.port}`, discovery: false, language: 'en', ...config },
    scanResults: { mdns: [], 'udp-broadcast': [], ...scan },
  });
  const app = createApp(gladys, {
    now: () => clock.now,
    statePath,
    identity: IDENTITY,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  t.after(() => app.stop());
  await gladys.connect();
  await app.idle();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
    await until(() => app.peer(PHONE_ID)?.paired, 'the pairing');
    await until(() => gladys.fake.lastState(`${EXT}:battery`) === 82, 'the battery');
  }
  const state = (key) => gladys.fake.lastState(`${EXT}:${key}`);
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  const advance = async (ms) => {
    clock.now += ms;
    await app.tick();
    await app.idle();
  };
  return { gladys, app, phone, clock, state, events, advance };
}

test('a device found at a typed address is offered, with the features it announced', async (t) => {
  const { gladys, phone, app } = await start(t, { created: false });
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, EXT);
  assert.equal(device.name, 'Pixel 9');
  assert.equal(device.model, 'KDE Connect · phone');
  assert.deepEqual(
    device.features.map((f) => f.external_id.split(':').at(-1)),
    [
      'connected',
      'pairing',
      'battery',
      'charging',
      'signal',
      'network',
      'call',
      'notification',
      'ring',
    ],
  );
  assert.equal(phone.packets('kdeconnect.pair').length, 0, 'no pairing before it is added');
  assert.match(gladys.fake.connectionStatus.message.en, /1 device\(s\) found, none paired/);
  assert.equal(app.peer(PHONE_ID).connected, true);
});

test('adding the device asks it to pair; once paired, it gets the commands of Gladys', async (t) => {
  const { gladys, phone, state } = await start(t, {
    config: { commands: 'Lights off, Mode cinéma' },
  });
  const [request] = phone.packets('kdeconnect.pair');
  assert.equal(request.body.pair, true);
  assert.ok(Math.abs(request.body.timestamp - Date.now() / 1000) < 86400 * 365);
  assert.equal(state('pairing'), 'Paired');
  assert.equal(state('connected'), 1);
  assert.equal(state('charging'), 0);
  const [list] = phone.packets('kdeconnect.runcommand');
  assert.deepEqual(JSON.parse(list.body.commandList), {
    'lights-off': { name: 'Lights off', command: 'Gladys: Lights off' },
    'mode-cinema': { name: 'Mode cinéma', command: 'Gladys: Mode cinéma' },
  });
  assert.match(gladys.fake.connectionStatus.message.en, /1 of 1 paired device\(s\) connected/);
});

test('packets of the paired phone: notifications, calls, pings, commands, shares, signal', async (t) => {
  const { app, phone, state, events } = await start(t, { config: { commands: 'Lights off' } });
  phone.send('kdeconnect.notification', {
    id: 'old',
    appName: 'Mail',
    title: 'Old',
    text: '',
    silent: true,
  });
  phone.send('kdeconnect.notification', {
    id: 'n1',
    appName: 'Signal',
    title: 'Alice',
    text: 'On my way',
    ticker: 'Alice: On my way',
    isClearable: true,
    time: '1796580000000',
  });
  phone.send('kdeconnect.notification', { id: 'n1', isCancel: true });
  phone.send('kdeconnect.telephony', {
    event: 'ringing',
    contactName: 'Bob',
    phoneNumber: '0601020304',
  });
  phone.send('kdeconnect.ping', { message: 'Coming home' });
  phone.send('kdeconnect.runcommand.request', { key: 'lights-off' });
  phone.send('kdeconnect.runcommand.request', { key: 'unknown' });
  phone.send('kdeconnect.share.request', { url: 'https://example.org/recipe' });
  phone.send('kdeconnect.connectivity_report', {
    signalStrengths: { 6: { networkType: '5G', signalStrength: 3, name: 'Orange', slot: 1 } },
  });
  phone.send('kdeconnect.telephony', { event: 'ringing', contactName: 'Bob', isCancel: true });
  await until(() => events('call_changed').length === 2 && state('signal') === 3, 'the packets');
  await app.idle();
  assert.deepEqual(events('notification_received'), [
    {
      device: EXT,
      device_name: 'Pixel 9',
      app: 'Signal',
      title: 'Alice',
      text: 'On my way',
    },
  ]);
  assert.deepEqual(
    events('call_changed').map((e) => [e.event, e.contact]),
    [
      ['ringing', 'Bob'],
      ['ended', 'Bob'],
    ],
  );
  assert.deepEqual(events('ping_received')[0].message, 'Coming home');
  assert.deepEqual(events('command_run'), [
    { device: EXT, device_name: 'Pixel 9', command: 'Lights off', key: 'lights-off' },
  ]);
  assert.deepEqual(
    [events('share_received')[0].kind, events('share_received')[0].content],
    ['url', 'https://example.org/recipe'],
  );
  assert.equal(state('network'), '5G · Orange');
  assert.equal(state('notification'), 'Signal · Alice');
  assert.equal(state('call'), 'No call');
});

test('"Share the content of notifications" off: the application only', async (t) => {
  const { phone, state, events } = await start(t, { config: { notification_content: false } });
  phone.send('kdeconnect.notification', {
    id: 'n',
    appName: 'Bank',
    title: 'Code 1234',
    text: 'secret',
  });
  phone.send('kdeconnect.telephony', { event: 'ringing', contactName: 'Bob' });
  await until(() => events('call_changed').length === 1, 'the call');
  assert.deepEqual(
    [events('notification_received')[0].title, events('notification_received')[0].text],
    ['', ''],
  );
  assert.equal(events('call_changed')[0].contact, '');
  await until(() => state('notification') === 'Bank', 'the state');
  assert.equal(state('call'), 'Ringing');
});

test('actions: ring, message, link, text, mute, a command of a computer, the ring feature', async (t) => {
  const { gladys, phone } = await start(t);
  const ok = async (key, fields) => {
    const ack = await gladys.fake.sceneAction(key, { device: EXT, ...fields });
    assert.equal(ack.success, true, `${key}: ${ack.error}`);
    return ack;
  };
  await ok('ring_device');
  await ok('send_message', { message: 'Dinner is ready' });
  await ok('open_url', { url: 'https://gladysassistant.com' });
  await ok('share_text', { text: 'Wi-Fi: hello' });
  await ok('mute_ringer');
  phone.send('kdeconnect.runcommand', {
    commandList: JSON.stringify({ abc: { name: 'Lock screen', command: 'loginctl lock-session' } }),
  });
  await until(() => gladys.fake.sceneEvents !== null, 'x');
  await new Promise((resolve) => setTimeout(resolve, 50));
  const run = await ok('run_command', { command: 'lock screen' });
  assert.deepEqual(run.data.outputs ?? run.data, { command_name: 'Lock screen' });
  const [device] = gladys.fake.discoveredDevices;
  const ring = device.features.find((f) => f.external_id.endsWith(':ring'));
  assert.equal((await gladys.fake.setValue(device, ring, 1)).success, true);
  await until(() => phone.packets('kdeconnect.findmyphone.request').length === 2, 'the rings');
  assert.equal(phone.packets('kdeconnect.ping')[0].body.message, 'Dinner is ready');
  assert.equal(
    phone.packets('kdeconnect.share.request')[0].body.url,
    'https://gladysassistant.com',
  );
  assert.equal(phone.packets('kdeconnect.share.request')[1].body.text, 'Wi-Fi: hello');
  assert.equal(phone.packets('kdeconnect.telephony.request_mute').length, 1);
  assert.deepEqual(phone.packets('kdeconnect.runcommand.request').at(-1).body, { key: 'abc' });
  const bad = await gladys.fake.sceneAction('open_url', {
    device: EXT,
    url: 'javascript:alert(1)',
  });
  assert.equal(bad.success, false);
  const unknown = await gladys.fake.sceneAction('ring_device', { device: 'ext:x:device:nope' });
  assert.equal(unknown.success, false);
  const toast = await gladys.fake.widgetAction('devices', 'ring', { device: EXT });
  assert.match(toast.data.message.fr, /Pixel 9 sonne/);
});

test('a pairing asked by the device: refused until it is added, accepted after', async (t) => {
  const { gladys, phone, app } = await start(t, { created: false });
  phone.send('kdeconnect.pair', { pair: true, timestamp: 1796580000 });
  await until(() => phone.packets('kdeconnect.pair').length === 1, 'the refusal');
  assert.equal(phone.packets('kdeconnect.pair')[0].body.pair, false);
  await until(
    () => /asked to pair/.test(gladys.fake.connectionStatus?.message?.en ?? ''),
    'the status',
  );
  phone.acceptPairing = false;
  await gladys.fake.deviceCreated(gladys.fake.discoveredDevices[0]);
  await app.idle();
  await until(() => phone.packets('kdeconnect.pair').length === 2, 'our request');
  assert.match(
    gladys.fake.lastState(`${EXT}:pairing`),
    /Accept the pairing on the device \(key [0-9A-F]{8}\)/,
  );
  phone.send('kdeconnect.pair', { pair: false });
  await until(
    () => gladys.fake.lastState(`${EXT}:pairing`) === 'Pairing refused on the device',
    'refused',
  );
  phone.send('kdeconnect.pair', { pair: true, timestamp: 1796580100 });
  await until(() => app.peer(PHONE_ID).paired, 'accepted');
  assert.equal(phone.packets('kdeconnect.pair').at(-1).body.pair, true);
});

test('unpaired from the phone, deleted in Gladys', async (t) => {
  const { gladys, phone, app, state } = await start(t);
  phone.send('kdeconnect.pair', { pair: false });
  await until(() => !app.peer(PHONE_ID).paired, 'unpaired');
  await until(() => state('pairing') === 'Not paired: add it in Gladys', 'state');
  const ack = await gladys.fake.sceneAction('ring_device', { device: EXT });
  assert.match(ack.error, /not paired/);
  const second = await start(t);
  await second.gladys.fake.deviceDeleted(second.gladys.fake.discoveredDevices[0]);
  await until(() => second.phone.packets('kdeconnect.pair').at(-1).body.pair === false, 'unpair');
  assert.equal(second.app.peer(PHONE_ID).paired, false);
});

test('presence: dropped, back by the clock; silent for three probes: away', async (t) => {
  const { phone, app, state, events, advance } = await start(t);
  phone.drop();
  await until(() => state('connected') === 0, 'away');
  await advance(RETRY_MS + 1);
  await until(() => state('connected') === 1, 'back');
  assert.deepEqual(
    events('connection_changed').map((e) => e.state),
    ['connected', 'disconnected', 'connected'].slice(
      events('connection_changed').length === 3 ? 0 : 1,
    ),
  );
  // A phone that stops answering is dropped after three missed probes (a
  // reachable one is connected again by the next tick).
  phone.answerBattery = false;
  const drops = () => events('connection_changed').filter((e) => e.state === 'disconnected').length;
  const before = drops();
  for (let i = 0; i < PROBE_MISSES + 1 && drops() === before; i += 1) await advance(PROBE_MS);
  assert.equal(drops(), before + 1);
  assert.equal(app.peer(PHONE_ID).probe.misses, 0);
});

test('a restart: the pairing and the pinned certificate are kept, no new request', async (t) => {
  const statePath = join(mkdtempSync(join(tmpdir(), 'kdeconnect-')), 'state.json');
  const first = await start(t, { statePath });
  first.app.stop();
  const port = first.phone.port;
  const gladys = createFakeGladys({
    config: { addresses: `127.0.0.1:${port}`, discovery: false, language: 'en' },
  });
  gladys.fake.devices.push(...first.gladys.fake.discoveredDevices);
  const app = createApp(gladys, { statePath, identity: null, tickMs: 0 });
  t.after(() => app.stop());
  await gladys.connect();
  await app.idle();
  await until(() => app.peer(PHONE_ID)?.connected, 'reconnected');
  assert.equal(app.peer(PHONE_ID).paired, true);
  assert.equal(app.state.identity().deviceId, GLADYS_ID, 'same identity from /data');
  assert.equal(first.phone.packets('kdeconnect.pair').length, 1);
});

test('discovery: mDNS and UDP broadcasts captured by Gladys', async (t) => {
  const phone = await startPhone();
  t.after(() => phone.close());
  const announcement = Buffer.from(
    JSON.stringify({
      id: 0,
      type: 'kdeconnect.identity',
      body: {
        deviceId: 'abcdef0123456789abcdef0123456789',
        deviceName: 'Laptop',
        protocolVersion: 8,
        tcpPort: 1,
      },
    }),
  ).toString('base64');
  const gladys = createFakeGladys({
    config: { language: 'en' },
    scanResults: {
      mdns: [
        {
          name: `${PHONE_ID}._kdeconnect._udp.local`,
          host: 'pixel.local',
          addresses: ['127.0.0.1'],
          port: phone.port,
          txt: [`id=${PHONE_ID}`, 'protocol=8'],
        },
      ],
      'udp-broadcast': [
        { source_ip: '127.0.0.2', source_port: 1716, payload_base64: announcement },
      ],
    },
  });
  const app = createApp(gladys, { statePath: null, identity: IDENTITY, tickMs: 0 });
  t.after(() => app.stop());
  await gladys.connect();
  await app.idle();
  assert.deepEqual(
    gladys.fake.scans.map((s) => s.type),
    ['mdns', 'udp-broadcast'],
  );
  await until(() => gladys.fake.discoveredDevices.length === 1, 'the phone');
  assert.equal(gladys.fake.discoveredDevices[0].name, 'Pixel 9');
});

test('widgets: valid in every language; Test the connection', async (t) => {
  const { gladys, phone } = await start(t);
  phone.send('kdeconnect.notification', { id: 'n', appName: 'Signal', title: 'Alice', text: 'Hi' });
  await until(() => gladys.fake.sceneEvents.length > 0, 'a notification');
  for (const language of LANGUAGES) {
    for (const [key, settings] of [
      ['devices', {}],
      ['devices', { ring_device: EXT }],
      ['notifications', {}],
    ]) {
      const ack = await gladys.fake.widgetGet(key, { language, settings });
      assert.equal(ack.success, true, ack.error);
      assert.deepEqual(validateWidgetContent(ack.data.content), [], `${key} ${language}`);
    }
  }
  const devices = (await gladys.fake.widgetGet('devices', { settings: { ring_device: EXT } })).data
    .content;
  assert.deepEqual(devices.components[0].items[0], {
    label: 'Pixel 9',
    value: '82 %',
    color: 'success',
  });
  assert.equal(devices.components[1].label, 'Ring Pixel 9');
  const list = (await gladys.fake.widgetGet('notifications')).data.content.components[0].items;
  assert.deepEqual(
    [list[0].title, list[0].badge.text, list[0].description],
    ['Alice', 'Signal', 'Pixel 9 — Hi'],
  );
  const test1 = await gladys.fake.action('test_connection');
  const lines = test1.data.message.en.split('\n');
  assert.equal(lines[0], `Gladys appears as "Gladys" (id ${GLADYS_ID}).`);
  assert.match(lines[1], /^Pixel 9 \(127\.0\.0\.1:\d+\): connected, Paired\.$/);
  const empty = createFakeGladys({ config: {} });
  const app = createApp(empty, { statePath: null, identity: IDENTITY, tickMs: 0 });
  await empty.connect();
  await app.idle();
  const content = (await empty.fake.widgetGet('devices')).data.content;
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(empty.fake.connectionStatus.message.en, /No KDE Connect device found/);
  app.stop();
});
