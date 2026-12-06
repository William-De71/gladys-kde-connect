// The devices Gladys receives: the rules of the core the fake Gladys does not
// check (min / max / read_only / has_feedback everywhere, known category /
// type / unit, poll), the features following the capabilities, the states.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDevice, buildStates, FEATURE_KEYS } from '../src/device.js';
import { PHONE_CAPABILITIES } from './helpers/phone.js';

const gladys = {
  externalIds: (type, id) => ({
    device: `ext:t:${type}:${id}`,
    feature: (key) => `ext:t:${type}:${id}:${key}`,
  }),
};
const phone = (extra = {}) => ({
  id: 'F00DFEEDCAFE4B1D9A3C5E7F00112233',
  name: 'Pixel 9',
  type: 'phone',
  host: '192.168.1.42',
  port: 1716,
  incoming: PHONE_CAPABILITIES.incoming,
  outgoing: PHONE_CAPABILITIES.outgoing,
  paired: true,
  connected: true,
  ...extra,
});

test('every feature: known category, type and unit, bounds and flags', () => {
  const device = buildDevice(gladys, phone(), 'fr');
  assert.equal(device.external_id, 'ext:t:device:f00dfeedcafe4b1d9a3c5e7f00112233', 'lower case');
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
  assert.equal(device.model, 'KDE Connect · téléphone');
  const categories = Object.values(DEVICE_FEATURE_CATEGORIES);
  const types = Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group));
  const units = Object.values(DEVICE_FEATURE_UNITS);
  assert.deepEqual(
    device.features.map((f) => f.external_id.split(':').at(-1)),
    FEATURE_KEYS,
  );
  for (const feature of device.features) {
    assert.ok(categories.includes(feature.category), feature.category);
    assert.ok(types.includes(feature.type), `${feature.category}/${feature.type}`);
    if (feature.unit) assert.ok(units.includes(feature.unit), feature.unit);
    for (const key of ['min', 'max', 'read_only', 'has_feedback'])
      assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
    assert.ok(feature.min <= feature.max, feature.external_id);
    assert.equal(feature.read_only, !feature.external_id.endsWith(':ring'));
    assert.ok(feature.name.startsWith('Pixel 9 – '), feature.name);
  }
});

test('features follow the capabilities: a computer without battery nor telephony', () => {
  const laptop = buildDevice(
    gladys,
    phone({
      type: 'laptop',
      incoming: ['kdeconnect.ping'],
      outgoing: ['kdeconnect.ping', 'kdeconnect.notification'],
    }),
    'en',
  );
  assert.deepEqual(
    laptop.features.map((f) => f.external_id.split(':').at(-1)),
    ['connected', 'pairing', 'notification'],
  );
  assert.equal(laptop.model, 'KDE Connect · laptop');
});

test('states: battery, signal, call, notification; the content can be hidden', () => {
  const peer = phone({
    battery: { charge: 82.4, charging: true },
    signal: { networkType: '4G', strength: 2, name: 'Free' },
    call: { state: 'ringing', contact: 'Alice', number: '0601' },
    lastNotification: { app: 'Signal', title: 'Alice', text: 'Hi' },
    pairing: { state: 'paired' },
  });
  const states = (options) =>
    Object.fromEntries(
      buildStates(gladys, peer, 'de', options).map((s) => [
        s.device_feature_external_id.split(':').at(-1),
        s.text ?? s.state,
      ]),
    );
  assert.deepEqual(states(), {
    connected: 1,
    pairing: 'Gekoppelt',
    battery: 82,
    charging: 1,
    signal: 2,
    network: '4G · Free',
    call: 'Klingelt: Alice',
    notification: 'Signal · Alice',
  });
  const hidden = states({ content: false });
  assert.equal(hidden.call, 'Klingelt');
  assert.equal(hidden.notification, 'Signal');
  const away = Object.fromEntries(
    buildStates(
      gladys,
      phone({ connected: false, paired: false, battery: { charge: -1 } }),
      'en',
    ).map((s) => [s.device_feature_external_id.split(':').at(-1), s.text ?? s.state]),
  );
  assert.deepEqual(away, {
    connected: 0,
    pairing: 'Not paired: add it in Gladys',
    call: 'No call',
  });
});
