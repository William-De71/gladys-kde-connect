// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) and the real connection,
// wired to the fake Gladys of the SDK and two made-up devices of the tests
// (test/helpers/phone.js, served on 127.0.0.1), on a made-up evening: a
// paired phone with messages, a laptop on charge. Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { createIdentityCertificate } = await load('src/x509.js');
const { startPhone } = await load('test/helpers/phone.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['devices', 'notifications'];
const T0 = Date.parse('2026-12-06T18:30:00Z');
const ID = '0a1b2c3d4e5f40718293a4b5c6d7e8f9';
const IDENTITY = { deviceId: ID, ...createIdentityCertificate(ID) };
const LAPTOP = 'c0ffee00c0ffee00c0ffee00c0ffee00';

const until = async (condition) => {
  for (let i = 0; i < 300 && !condition(); i += 1) await new Promise((r) => setTimeout(r, 10));
};

/**
 * @description One language: the two widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const phone = await startPhone({ name: 'Pixel 9' });
  const laptop = await startPhone({
    id: LAPTOP,
    name: 'ThinkPad',
    type: 'laptop',
    certificate: createIdentityCertificate(LAPTOP),
  });
  laptop.battery = { currentCharge: 64, isCharging: true, thresholdEvent: 0 };
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: {
      addresses: `127.0.0.1:${phone.port}, 127.0.0.1:${laptop.port}`,
      discovery: false,
      language,
    },
  });
  const app = createApp(gladys, {
    now: () => clock.now,
    statePath: null,
    identity: IDENTITY,
    tickMs: 0,
  });
  await gladys.connect();
  await app.idle();
  for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
  await app.idle();
  await until(() => app.peers().every((peer) => peer.paired && peer.battery));
  const notes = [
    { appName: 'Signal', title: 'Alice', text: 'On my way, 10 minutes', time: T0 - 3 * 60000 },
    {
      appName: 'Gmail',
      title: 'Your parcel was delivered',
      text: 'Left at the front door',
      time: T0 - 26 * 60000,
    },
    { appName: 'Calendar', title: 'Dentist tomorrow 9:00', text: '', time: T0 - 95 * 60000 },
  ];
  for (const [i, note] of notes.reverse().entries()) {
    phone.send('kdeconnect.notification', { id: `n${i}`, ...note, time: String(note.time) });
  }
  await until(() => gladys.fake.sceneEvents.length >= 3);
  await app.idle();
  const ring = gladys.fake.discoveredDevices.find((d) => d.name === 'Pixel 9').external_id;
  const result = {};
  result.devices = (
    await gladys.fake.widgetGet('devices', { language, settings: { ring_device: ring } })
  ).data.content;
  result.notifications = (await gladys.fake.widgetGet('notifications', { language })).data.content;
  app.stop();
  await gladys.fake.shutdown();
  await phone.close();
  await laptop.close();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
