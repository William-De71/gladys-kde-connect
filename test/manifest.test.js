import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS, SCENE_ACTIONS, CONNECTION, CALL_EVENTS } from '../src/events.js';
import { ACTIONS, MDNS_SERVICE } from '../src/app.js';
import { WIDGETS, WIDGET_ACTIONS } from '../src/widgets.js';
import { AUTO_LANGUAGE } from '../src/config.js';
import { DEFAULT_PORT } from '../src/protocol.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-kde-connect';

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'KDE Connect');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-kde-connect:${pkg.version}`);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-kde-connect');
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('local transport; the only permissions are the mDNS browse and the UDP capture of KDE Connect', () => {
  assert.deepEqual(manifest.transports, ['local']);
  assert.deepEqual(manifest.network_discovery, [
    { type: 'mdns', service: MDNS_SERVICE },
    { type: 'udp-broadcast', ports: [DEFAULT_PORT] },
  ]);
  for (const key of ['location', 'network_wake', 'containers', 'webhooks'])
    assert.equal(manifest[key], undefined, key);
  const app = source('../src/app.js');
  assert.match(app, /scanNetwork\('mdns'/);
  assert.match(app, /scanNetwork\('udp-broadcast'/);
  assert.doesNotMatch(app, /publishTransports|GLADYS_PREFER_LOCAL|udp-active-broadcast/);
  // Only link.js opens connections; nothing listens.
  for (const file of [
    'app',
    'device',
    'events',
    'widgets',
    'protocol',
    'state',
    'config',
    'i18n',
    'x509',
  ]) {
    assert.doesNotMatch(
      source(`../src/${file}.js`),
      /node:net|node:tls|node:dgram|fetch\(|listen\(/,
      file,
    );
  }
  assert.doesNotMatch(source('../src/link.js'), /listen\(|createServer/);
});

test('Gladys 5.3.0, notifications and network shelves, keywords; no countries', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['notifications', 'network']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
  assert.equal(manifest.countries, undefined);
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.deepEqual(
    manifest.scene_actions.map((a) => a.key),
    Object.values(SCENE_ACTIONS),
  );
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.match(app, /onWidgetAction\(WIDGETS\.DEVICES/);
  assert.deepEqual(Object.values(WIDGET_ACTIONS), ['ring']);
  for (const key of Object.keys(SCENE_ACTIONS))
    assert.match(app, new RegExp(`SCENE_ACTIONS\\.${key}`), key);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    assert.deepEqual(variables.slice(0, 2), ['device', 'device_name'], trigger.key);
    for (const field of trigger.fields) {
      assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
      if (field.key === 'device') assert.equal(field.source, 'devices');
    }
  }
  const triggers = byKey(manifest.scene_triggers);
  const field = (trigger, key) => byKey(triggers.get(trigger).fields).get(key);
  assert.deepEqual(values(field('connection_changed', 'state')), Object.values(CONNECTION));
  assert.deepEqual(values(field('call_changed', 'event')), Object.values(CALL_EVENTS));
});

test('the scene actions, the widgets and the configuration mirror the code', () => {
  for (const action of manifest.scene_actions) {
    const [device] = action.fields;
    assert.deepEqual([device.key, device.source, device.required], ['device', 'devices', true]);
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  const actions = byKey(manifest.scene_actions);
  assert.deepEqual(
    actions.get('run_command').outputs.map((o) => o.key),
    ['command_name'],
  );
  for (const [key, action] of actions) {
    if (key !== 'run_command') assert.equal(action.outputs, undefined, key);
  }
  const config = byKey(manifest.config_schema);
  assert.deepEqual(
    [config.get('discovery').type, config.get('discovery').default],
    ['boolean', true],
  );
  assert.deepEqual(
    [config.get('notification_content').type, config.get('notification_content').default],
    ['boolean', true],
  );
  assert.equal(config.get('device_name').default, 'Gladys');
  for (const key of ['addresses', 'commands']) assert.equal(config.get(key).required, false, key);
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.ok(config.get('intro').links.every((link) => link.url.startsWith('https://')));
  const [ring] = byKey(manifest.widgets).get('devices').settings;
  assert.deepEqual([ring.key, ring.source, ring.required], ['ring_device', 'devices', false]);
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of [...manifest.scene_actions, ...manifest.actions]) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  for (const widget of manifest.widgets) assert.ok((widget.action_timeout_seconds ?? 0) <= 120);
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});
