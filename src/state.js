// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container):
//   - `identity`: our device id, private key and certificate (PEM). Created
//     once: a new one would break every pairing;
//   - `devices`: the devices met, by device id: `{ name, type, host, port,
//     paired, certificate (SHA-256 of the one seen at pairing), incoming,
//     outgoing, seenAt }`.
// A missing or unreadable file is an empty state (and a new identity).
// -----------------------------------------------------------------------------

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createIdentityCertificate } from './x509.js';
import { DEVICE_ID, newDeviceId } from './protocol.js';

const DEFAULT_PATH = '/data/state.json';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * @description Create the store.
 * @param {object} [options] - Options.
 * @param {string|null} [options.path] - The file (null: memory only, tests).
 * @param {object} [options.identity] - An identity to use (tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} The store.
 */
function createState({ path = DEFAULT_PATH, identity = null, logger = null } = {}) {
  let data = { identity: null, devices: {} };
  let dirty = false;

  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      data = {
        identity: isObject(parsed?.identity) ? parsed.identity : null,
        devices: isObject(parsed?.devices) ? parsed.devices : {},
      };
    } catch (err) {
      if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    }
  }
  if (identity) data.identity = identity;
  const valid = (value) =>
    isObject(value) &&
    DEVICE_ID.test(String(value.deviceId)) &&
    String(value.key).includes('PRIVATE KEY') &&
    String(value.cert).includes('CERTIFICATE');
  if (!valid(data.identity)) {
    const deviceId = newDeviceId(randomUUID);
    data.identity = { deviceId, ...createIdentityCertificate(deviceId) };
    dirty = true;
    logger?.info(`New KDE Connect identity ${deviceId}`);
  }

  return {
    /** @returns {{deviceId: string, key: string, cert: string}} Ours. */
    identity: () => data.identity,
    /** @returns {Array<object>} The devices met, with their id. */
    devices: () => Object.entries(data.devices).map(([id, device]) => ({ id, ...device })),
    /**
     * @param {string} id - A device id.
     * @returns {object|null} What is known of it.
     */
    device: (id) => (data.devices[id] ? { id, ...data.devices[id] } : null),
    /**
     * @description Merge facts about a device.
     * @param {string} id - Its device id.
     * @param {object} facts - The facts.
     */
    updateDevice(id, facts) {
      const next = { ...(data.devices[id] ?? {}), ...facts };
      if (JSON.stringify(next) === JSON.stringify(data.devices[id])) return;
      data.devices = { ...data.devices, [id]: next };
      dirty = true;
    },
    /** @description Write the file when something changed (atomically). */
    save() {
      if (!dirty || !path) return;
      try {
        mkdirSync(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
        renameSync(temporary, path);
        dirty = false;
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },
  };
}

export { DEFAULT_PATH, createState };
