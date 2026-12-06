// -----------------------------------------------------------------------------
// One Gladys device per KDE Connect device (phone, tablet, computer), and its
// states. Its features follow what the device announced (capabilities of
// its identity packet), so a computer gets no signal and a phone no battery
// when its battery plugin is off:
//
//   connected     presence-sensor / binary   reachable on the network (always)
//   pairing       text / text                paired, waiting (with the
//                                            verification key), not paired
//   battery       battery / integer, %       when it sends kdeconnect.battery
//   charging      battery / charging
//   signal        signal / integer 0-4       when it sends connectivity
//   network       text / text                "4G · Orange"
//   call          text / text                idle, ringing, in a call
//                                            (telephony)
//   notification  text / text                the last notification
//   ring          button / push              when it accepts find-my-phone
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { TYPES as PACKETS } from './protocol.js';
import { t } from './i18n.js';

const DEVICE_TYPE = 'device';
const readOnly = { read_only: true, has_feedback: false };
const text = { category: CATEGORIES.TEXT, type: TYPES.TEXT.TEXT, min: 0, max: 0, ...readOnly };
const sends = (peer, type) => (peer.outgoing ?? []).includes(type);
const accepts = (peer, type) => (peer.incoming ?? []).includes(type);
const hasBattery = (peer) => sends(peer, PACKETS.BATTERY);
const hasSignal = (peer) => sends(peer, PACKETS.CONNECTIVITY);

// key → fields, when the device has it, and the value read from the peer.
const FEATURES = [
  {
    key: 'connected',
    category: CATEGORIES.PRESENCE_SENSOR,
    type: TYPES.SENSOR.BINARY,
    min: 0,
    max: 1,
    ...readOnly,
    when: () => true,
    value: (p) => (p.connected ? 1 : 0),
  },
  {
    key: 'pairing',
    ...text,
    when: () => true,
    value: (p, lang) =>
      p.pairing?.state === 'requested' && p.pairing.key
        ? t('pairing_requested_key', lang, { key: p.pairing.key })
        : t(`pairing_${p.paired ? 'paired' : (p.pairing?.state ?? 'none')}`, lang),
  },
  {
    key: 'battery',
    category: CATEGORIES.BATTERY,
    type: TYPES.BATTERY.INTEGER,
    unit: UNITS.PERCENT,
    min: 0,
    max: 100,
    ...readOnly,
    when: hasBattery,
    value: (p) =>
      Number.isFinite(p.battery?.charge) && p.battery.charge >= 0
        ? Math.min(100, Math.round(p.battery.charge))
        : null,
  },
  {
    key: 'charging',
    category: CATEGORIES.BATTERY,
    type: TYPES.BATTERY.CHARGING,
    min: 0,
    max: 1,
    ...readOnly,
    when: hasBattery,
    value: (p) => (typeof p.battery?.charging === 'boolean' ? (p.battery.charging ? 1 : 0) : null),
  },
  {
    key: 'signal',
    category: CATEGORIES.SIGNAL,
    type: TYPES.SIGNAL.QUALITY,
    min: 0,
    max: 4,
    ...readOnly,
    when: hasSignal,
    value: (p) => (Number.isFinite(p.signal?.strength) ? p.signal.strength : null),
  },
  {
    key: 'network',
    ...text,
    when: hasSignal,
    value: (p) =>
      p.signal?.networkType
        ? [p.signal.networkType, p.signal.name].filter(Boolean).join(' · ')
        : null,
  },
  {
    key: 'call',
    ...text,
    when: (p) => sends(p, PACKETS.TELEPHONY),
    value: (p, lang, options) => {
      const state = p.call?.state ?? 'idle';
      const who = options?.content === false ? '' : p.call?.contact || p.call?.number || '';
      return who && state !== 'idle'
        ? t(`call_${state}_who`, lang, { who })
        : t(`call_${state}`, lang);
    },
  },
  {
    key: 'notification',
    ...text,
    when: (p) => sends(p, PACKETS.NOTIFICATION),
    value: (p, lang, options) => {
      const last = p.lastNotification;
      if (!last) return null;
      if (options?.content === false) return last.app;
      return [last.app, last.title].filter(Boolean).join(' · ');
    },
  },
  {
    key: 'ring',
    category: CATEGORIES.BUTTON,
    type: TYPES.BUTTON.PUSH,
    min: 0,
    max: 1,
    read_only: false,
    has_feedback: false,
    when: (p) => accepts(p, PACKETS.FIND_MY_PHONE),
    value: () => null,
  },
];
const FEATURE_KEYS = FEATURES.map((feature) => feature.key);

/**
 * @description The external ids of a device.
 * @param {object} gladys - The SDK client (externalIds).
 * @param {string} id - Its KDE Connect device id.
 * @returns {{device: string, feature: Function}} The ids.
 */
const idsOf = (gladys, id) => gladys.externalIds(DEVICE_TYPE, String(id).toLowerCase());

/**
 * @description The device offered on the Discovery screen.
 * @param {object} gladys - The SDK client.
 * @param {object} peer - The device (app.js).
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildDevice(gladys, peer, language = 'en') {
  const ids = idsOf(gladys, peer.id);
  const name = String(peer.name || peer.id).slice(0, 60);
  return {
    name,
    external_id: ids.device,
    model: `KDE Connect · ${t(`type_${peer.type ?? 'phone'}`, language)}`,
    should_poll: false,
    params: [
      { name: 'KDECONNECT_ID', value: peer.id },
      { name: 'KDECONNECT_HOST', value: peer.host ?? '' },
      { name: 'KDECONNECT_PORT', value: String(peer.port ?? '') },
    ],
    features: FEATURES.filter((feature) => feature.when(peer)).map((feature) => {
      // eslint-disable-next-line no-unused-vars
      const { key, when, value, ...fields } = feature;
      return {
        ...fields,
        name: `${name} – ${t(`feature_${key}`, language)}`.slice(0, 100),
        external_id: ids.feature(key),
      };
    }),
  };
}

/**
 * @description The states of a device (null values left out).
 * @param {object} gladys - The SDK client.
 * @param {object} peer - The device.
 * @param {string} [language] - The language of the texts.
 * @param {object} [options] - `{ content }`: notification contents shared.
 * @returns {Array<object>} The states.
 */
function buildStates(gladys, peer, language = 'en', options = {}) {
  const ids = idsOf(gladys, peer.id);
  const states = [];
  for (const feature of FEATURES) {
    if (!feature.when(peer)) continue;
    const value = feature.value(peer, language, options);
    if (value === null || value === undefined) continue;
    const id = ids.feature(feature.key);
    states.push(
      feature.category === CATEGORIES.TEXT
        ? { device_feature_external_id: id, text: String(value).slice(0, 200) }
        : { device_feature_external_id: id, state: value },
    );
  }
  return states;
}

export { DEVICE_TYPE, FEATURES, FEATURE_KEYS, idsOf, buildDevice, buildStates };
