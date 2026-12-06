// -----------------------------------------------------------------------------
// The KDE Connect integration: every handler, registered on a Gladys client.
//
//   - discovery: the devices announce themselves on the network (mDNS
//     `_kdeconnect._udp`, UDP broadcasts on port 1716): Gladys captures them
//     for the integration (the container cannot), which then opens a
//     connection to each (link.js); addresses can also be typed;
//   - pairing: adding a device in Gladys sends it a pairing request (accept
//     it on the device, the verification key is in the `pairing` feature);
//     a request from a device is accepted only when the device is created in
//     Gladys, refused otherwise. Deleting the device unpairs it;
//   - paired devices: battery, signal, notifications, calls, pings, shares and
//     the commands of Gladys run from the device → states and scene events;
//   - presence: a paired device that stops answering the battery requests
//     (every minute) is dropped, then looked for again (every 30 s at its
//     last address, by discovery every 5 minutes).
//
// Transport: local. index.js only creates the SDK client; the tests drive
// this module with the fake Gladys of the SDK and made-up devices speaking
// the real protocol on 127.0.0.1.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
  commandKey,
} from './config.js';
import { openLink as defaultOpenLink } from './link.js';
import { TYPES, DEFAULT_PORT, decode, parseIdentity } from './protocol.js';
import { fingerprint, publicKeyDer, verificationKey } from './x509.js';
import { idsOf, buildDevice, buildStates } from './device.js';
import {
  TRIGGERS,
  SCENE_ACTIONS,
  CALL_EVENTS,
  SHARE_KINDS,
  CONNECTION,
  clip,
  common,
} from './events.js';
import {
  WIDGETS,
  WIDGET_ACTIONS,
  buildDevicesWidget,
  buildNotificationsWidget,
} from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const MDNS_SERVICE = '_kdeconnect._udp';
const TICK_MS = 10 * 1000;
// A device not connected is tried again this often at its last address.
const RETRY_MS = 30 * 1000;
// While a created device is missing, discovery runs again this often.
const REDISCOVERY_MS = 5 * 60 * 1000;
const SCAN_SECONDS = { MDNS: 5, UDP: 10 };
// Liveness of a paired device: a battery request every minute; three
// unanswered in a row (once it has answered one) and the device is gone.
const PROBE_MS = 60 * 1000;
const PROBE_MISSES = 3;
// A pairing request waits this long for the answer of the device.
const PAIR_TIMEOUT_MS = 60 * 1000;
const MAX_NOTIFICATIONS = 20;
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
const HEARTBEAT_MS = 30 * 60 * 1000;

const addressKey = (address) => `${address.host}:${address.port}`;
const paramOf = (device, name) =>
  (device?.params ?? []).find((param) => param.name === name)?.value;

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {Function} [options.openLink] - link.js openLink (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {object} [options.identity] - Our identity (tests: no key generation).
 * @param {number} [options.tickMs] - Clock period, 0 for none (tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    openLink = defaultOpenLink,
    now = () => Date.now(),
    statePath = DEFAULT_PATH,
    identity = null,
    tickMs = TICK_MS,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, identity, logger });
  const ours = state.identity();
  const ourKey = publicKeyDer(ours.cert);
  let config = normalizeConfig({});
  let language = null;
  // device id -> peer
  const peers = new Map();
  // address key -> true while a connection is being opened
  const connecting = new Set();
  // address key -> { at, failures } of the last attempt
  const attempts = new Map();
  const notifications = [];
  let lastDiscovery = null;
  let lastStatus = null;
  let lastDiscoveryRunAt = -Infinity;
  let discovering = null;
  let pairingRefused = null;
  let timer = null;
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const keyOf = (peer) => idsOf(gladys, peer.id).device;
  const isCreated = (peer) => createdIds().has(keyOf(peer));
  const list = () => [...peers.values()];

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  /**
   * @description The peer of a device id, created from what is known.
   * @param {string} id - The device id.
   * @returns {object} The peer.
   */
  function peerOf(id) {
    let peer = peers.get(id);
    if (!peer) {
      const known = state.device(id) ?? {};
      peer = {
        id,
        name: known.name ?? id.slice(0, 8),
        type: known.type ?? 'phone',
        host: known.host ?? null,
        port: known.port ?? DEFAULT_PORT,
        incoming: known.incoming ?? [],
        outgoing: known.outgoing ?? [],
        paired: known.paired === true,
        certificate: known.certificate ?? null,
        link: null,
        connected: false,
        battery: null,
        signal: null,
        call: null,
        lastNotification: null,
        pairing: null,
        commands: [],
        probe: { sentAt: null, misses: 0, answers: false },
      };
      peers.set(id, peer);
    }
    return peer;
  }

  /**
   * @description Remember what is durable about a peer.
   * @param {object} peer - The peer.
   */
  function remember(peer) {
    state.updateDevice(peer.id, {
      name: peer.name,
      type: peer.type,
      host: peer.host,
      port: peer.port,
      paired: peer.paired,
      certificate: peer.certificate,
      incoming: peer.incoming,
      outgoing: peer.outgoing,
      seenAt: now(),
    });
    state.save();
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer every device met on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = list().map((peer) => buildDevice(gladys, peer, textLanguage()));
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the changed states of a created device.
   * @param {object} peer - The peer.
   */
  async function publishStates(peer) {
    if (!gladys.connected || !isCreated(peer)) return;
    const states = buildStates(gladys, peer, textLanguage(), {
      content: config.notificationContent,
    });
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    const paired = list().filter((peer) => peer.paired);
    const connected = paired.filter((peer) => peer.connected).length;
    let status;
    if (pairingRefused) {
      status = {
        connected: true,
        message: all('statusPairingRefused', { device: pairingRefused }),
      };
    } else if (peers.size === 0) {
      status = { connected: false, message: all('statusNoDevice') };
    } else if (paired.length === 0) {
      status = { connected: true, message: all('statusNotPaired', { devices: peers.size }) };
    } else {
      status = {
        connected: true,
        message: all('statusOk', { connected, paired: paired.length }),
      };
    }
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event for a created, paired device.
   * @param {object} peer - The peer.
   * @param {string} key - The trigger.
   * @param {object} data - Its data (device and its name added).
   */
  async function fire(peer, key, data = {}) {
    if (!gladys.connected || !peer.paired || !isCreated(peer)) return;
    try {
      await gladys.publishSceneEvent(key, { ...common(keyOf(peer), peer), ...data });
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- Sending --------------------------------------------------------------------

  /**
   * @description Send a packet to a connected, paired device.
   * @param {object} peer - The peer.
   * @param {string} type - The packet type.
   * @param {object} [body] - Its body.
   */
  function send(peer, type, body = {}) {
    if (!peer.link?.open) throw new Error(`${peer.name} is not connected`);
    if (!peer.paired && type !== TYPES.PAIR) throw new Error(`${peer.name} is not paired`);
    peer.link.send(type, body);
  }

  /** @description Our commands, as the run-command plugin lists them. */
  const commandList = () =>
    JSON.stringify(
      Object.fromEntries(
        config.commands.map((command) => [
          command.key,
          { name: command.name, command: `Gladys: ${command.name}` },
        ]),
      ),
    );

  /**
   * @description What a newly paired or reconnected device is sent.
   * @param {object} peer - The peer.
   */
  function greet(peer) {
    if (!peer.paired) return;
    try {
      if (peer.incoming.includes(TYPES.RUN_COMMAND)) {
        send(peer, TYPES.RUN_COMMAND, { commandList: commandList() });
      }
      if (peer.incoming.includes(TYPES.BATTERY_REQUEST)) {
        send(peer, TYPES.BATTERY_REQUEST, { request: true });
      }
      if (peer.incoming.includes(TYPES.CONNECTIVITY_REQUEST)) {
        send(peer, TYPES.CONNECTIVITY_REQUEST, {});
      }
      if (peer.incoming.includes(TYPES.RUN_COMMAND_REQUEST)) {
        send(peer, TYPES.RUN_COMMAND_REQUEST, { requestCommandList: true });
      }
    } catch (err) {
      logger.warn(`Greeting ${peer.name}: ${err.message}`);
    }
  }

  // --- Pairing ----------------------------------------------------------------------

  /**
   * @description Ask a connected device to pair.
   * @param {object} peer - The peer.
   */
  function requestPairing(peer) {
    if (peer.paired || !peer.link?.open) return;
    if (peer.pairing?.state === 'requested' && now() - peer.pairing.at < PAIR_TIMEOUT_MS) return;
    const timestamp = Math.floor(now() / 1000);
    peer.pairing = {
      state: 'requested',
      at: now(),
      timestamp,
      key: verificationKey(ourKey, publicKeyDer(peer.link.peerCertificate), timestamp),
    };
    logger.info(`Pairing request to ${peer.name} (key ${peer.pairing.key})`);
    send(peer, TYPES.PAIR, { pair: true, timestamp });
  }

  /**
   * @description The device is paired: pin its certificate.
   * @param {object} peer - The peer.
   */
  function paired(peer) {
    peer.paired = true;
    peer.certificate = fingerprint(peer.link.peerCertificate);
    peer.pairing = { state: 'paired', at: now() };
    if (pairingRefused === peer.name) pairingRefused = null;
    remember(peer);
    logger.info(`Paired with ${peer.name}`);
    greet(peer);
  }

  /**
   * @description Forget the pairing of a device.
   * @param {object} peer - The peer.
   * @param {string} state - none or rejected.
   */
  function unpaired(peer, state = 'none') {
    peer.paired = false;
    peer.certificate = null;
    peer.pairing = { state, at: now() };
    peer.battery = null;
    remember(peer);
  }

  /**
   * @description A pairing packet.
   * @param {object} peer - The peer.
   * @param {object} body - `{ pair, timestamp }`.
   */
  function onPair(peer, body) {
    if (body.pair === true) {
      if (peer.paired) {
        // Already paired (the device lost the pairing then asked again):
        // confirm.
        send(peer, TYPES.PAIR, { pair: true });
        return;
      }
      if (peer.pairing?.state === 'requested') {
        paired(peer);
      } else if (isCreated(peer)) {
        // The device asks, and the user added it in Gladys: accept.
        send(peer, TYPES.PAIR, { pair: true });
        paired(peer);
      } else {
        logger.warn(`Pairing request from ${peer.name} refused: add it in Gladys first`);
        send(peer, TYPES.PAIR, { pair: false });
        pairingRefused = peer.name;
      }
    } else if (peer.paired) {
      logger.info(`${peer.name} unpaired`);
      unpaired(peer);
    } else if (peer.pairing?.state === 'requested') {
      logger.info(`${peer.name} refused the pairing`);
      unpaired(peer, 'rejected');
    }
  }

  // --- Packets of a paired device ---------------------------------------------------

  /**
   * @description A notification.
   * @param {object} peer - The peer.
   * @param {object} body - The packet body.
   */
  async function onNotification(peer, body) {
    if (body.isCancel || body.silent === true) return;
    const entry = {
      device: peer.name,
      app: clip(body.appName, 80),
      title: clip(body.title, 200),
      text: clip(body.text, 500),
      at: Number(body.time) > 0 ? Number(body.time) : now(),
    };
    if (!entry.app && !entry.title) return;
    peer.lastNotification = entry;
    notifications.unshift(entry);
    notifications.length = Math.min(notifications.length, MAX_NOTIFICATIONS);
    const content = config.notificationContent;
    await fire(peer, TRIGGERS.NOTIFICATION_RECEIVED, {
      app: entry.app,
      title: content ? entry.title : '',
      text: content ? entry.text : '',
    });
    refreshWidgets();
  }

  /**
   * @description A telephony event.
   * @param {object} peer - The peer.
   * @param {object} body - The packet body.
   */
  async function onTelephony(peer, body) {
    const kinds = {
      ringing: CALL_EVENTS.RINGING,
      talking: CALL_EVENTS.TALKING,
      missedCall: CALL_EVENTS.MISSED,
    };
    let event = kinds[body.event];
    if (!event) return;
    if (body.isCancel === true) event = CALL_EVENTS.ENDED;
    const contact = clip(body.contactName, 100);
    const number = clip(body.phoneNumber, 40);
    peer.call = {
      state: event === CALL_EVENTS.RINGING || event === CALL_EVENTS.TALKING ? event : 'idle',
      contact,
      number,
    };
    const content = config.notificationContent;
    await fire(peer, TRIGGERS.CALL_CHANGED, {
      event,
      contact: content ? contact : '',
      number: content ? number : '',
    });
  }

  /**
   * @description A packet of a connected device.
   * @param {object} peer - The peer.
   * @param {{type: string, body: object}} packet - The packet.
   */
  async function onPacket(peer, { type, body }) {
    if (type === TYPES.PAIR) {
      onPair(peer, body);
      await publishStates(peer);
      await reportStatus();
      return;
    }
    // Unpaired devices only pair (rule of the protocol).
    if (!peer.paired) return;
    switch (type) {
      case TYPES.BATTERY: {
        const charge = Number(body.currentCharge);
        peer.battery = {
          charge,
          charging: body.isCharging === true,
          low: body.thresholdEvent === 1,
        };
        peer.probe = { sentAt: null, misses: 0, answers: true };
        break;
      }
      case TYPES.CONNECTIVITY: {
        const [first] = Object.values(body.signalStrengths ?? {});
        peer.signal = first
          ? {
              networkType: clip(first.networkType, 20),
              strength: Number(first.signalStrength),
              name: clip(first.name, 40),
            }
          : null;
        break;
      }
      case TYPES.NOTIFICATION:
        await onNotification(peer, body);
        break;
      case TYPES.TELEPHONY:
        await onTelephony(peer, body);
        break;
      case TYPES.PING:
        await fire(peer, TRIGGERS.PING_RECEIVED, { message: clip(body.message, 500) });
        break;
      case TYPES.RUN_COMMAND_REQUEST: {
        if (body.requestCommandList) {
          send(peer, TYPES.RUN_COMMAND, { commandList: commandList() });
          break;
        }
        const command = config.commands.find((c) => c.key === body.key);
        if (command) {
          logger.info(`Command "${command.name}" run from ${peer.name}`);
          await fire(peer, TRIGGERS.COMMAND_RUN, { command: command.name, key: command.key });
        }
        break;
      }
      case TYPES.RUN_COMMAND: {
        try {
          const parsed = JSON.parse(String(body.commandList ?? '{}'));
          peer.commands = Object.entries(parsed).map(([key, value]) => ({
            key,
            name: clip(value?.name, 80),
          }));
        } catch {
          peer.commands = [];
        }
        break;
      }
      case TYPES.SHARE: {
        const kind = body.url ? SHARE_KINDS.URL : body.text ? SHARE_KINDS.TEXT : SHARE_KINDS.FILE;
        const content = clip(body.url ?? body.text ?? body.filename, 1000);
        await fire(peer, TRIGGERS.SHARE_RECEIVED, { kind, content });
        break;
      }
      default:
        return;
    }
    await publishStates(peer);
  }

  // --- Connections ------------------------------------------------------------------

  /**
   * @description The connection of a peer is over.
   * @param {object} peer - The peer.
   * @param {string} reason - Why.
   */
  async function dropped(peer, reason) {
    if (!peer.connected) return;
    peer.connected = false;
    peer.link = null;
    if (peer.pairing?.state === 'requested') peer.pairing = null;
    logger.info(`${peer.name} disconnected (${reason})`);
    await fire(peer, TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.DISCONNECTED });
    await publishStates(peer);
    await reportStatus();
    refreshWidgets();
  }

  /**
   * @description Connect to an address (the device id when known).
   * @param {{host: string, port: number}} address - Where.
   * @param {string} [expectedId] - The device expected there.
   * @returns {Promise<object|null>} The peer, null when it failed.
   */
  async function connectTo(address, expectedId) {
    const key = addressKey(address);
    if (connecting.has(key)) return null;
    connecting.add(key);
    attempts.set(key, { at: now(), failures: attempts.get(key)?.failures ?? 0 });
    try {
      const known = expectedId ? state.device(expectedId) : null;
      const link = await openLink({
        host: address.host,
        port: address.port,
        identity: ours,
        name: config.deviceName,
        expectedId,
        pinned: known?.paired ? known.certificate : undefined,
      });
      attempts.set(key, { at: now(), failures: 0 });
      const peer = peerOf(link.remote.id);
      if (peer.link?.open) {
        // Already connected (another address): keep the first.
        link.close();
        return peer;
      }
      if (
        peer.paired &&
        peer.certificate &&
        fingerprint(link.peerCertificate) !== peer.certificate
      ) {
        link.close();
        logger.warn(`${peer.name}: its certificate changed since the pairing, connection refused`);
        return null;
      }
      Object.assign(peer, {
        name: link.remote.name,
        type: link.remote.type,
        incoming: link.remote.incoming,
        outgoing: link.remote.outgoing,
        host: address.host,
        port: address.port,
        link,
        connected: true,
        probe: { sentAt: null, misses: 0, answers: peer.probe?.answers ?? false },
      });
      remember(peer);
      link.on('packet', (packet) => track(onPacket(peer, packet), `Packet of ${peer.name}`));
      link.on('close', (reason) => {
        if (peer.link === link) track(dropped(peer, reason), 'Disconnection');
      });
      link.on('error', (err) => logger.warn(`${peer.name}: ${err.message}`));
      logger.info(`Connected to ${peer.name} (${key}${peer.paired ? ', paired' : ''})`);
      await fire(peer, TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.CONNECTED });
      if (peer.paired) greet(peer);
      else if (isCreated(peer)) requestPairing(peer);
      await publishDiscovery();
      await publishStates(peer);
      await reportStatus();
      refreshWidgets();
      return peer;
    } catch (err) {
      const previous = attempts.get(key) ?? { failures: 0 };
      attempts.set(key, { at: now(), failures: previous.failures + 1 });
      if (previous.failures === 0) logger.info(`No KDE Connect device at ${key}: ${err.message}`);
      if (err.code === 'certificate_changed' && expectedId) {
        logger.warn(`${expectedId}: its certificate changed since the pairing, connection refused`);
      }
      return null;
    } finally {
      connecting.delete(key);
    }
  }

  // --- Discovery ----------------------------------------------------------------------

  /**
   * @description What Gladys captured on the network: mDNS and UDP broadcasts.
   * @returns {Promise<Array<{host: string, port: number, id: string|null}>>} Found.
   */
  async function scan() {
    const found = [];
    try {
      const services = await gladys.scanNetwork('mdns', { timeoutSeconds: SCAN_SECONDS.MDNS });
      for (const service of services ?? []) {
        const addresses = (service.addresses ?? []).filter(Boolean);
        const host = addresses.find((a) => !a.includes(':')) ?? addresses[0] ?? service.host;
        const txt = Object.fromEntries(
          (service.txt ?? []).map((entry) => {
            const [k, ...v] = String(entry).split('=');
            return [k.toLowerCase(), v.join('=')];
          }),
        );
        const id = txt.id || String(service.name ?? '').split('.')[0];
        const port = Number(service.port);
        if (host) {
          found.push({
            host: String(host).toLowerCase(),
            port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : DEFAULT_PORT,
            id: /^[a-zA-Z0-9_-]{32,38}$/.test(id) ? id : null,
          });
        }
      }
    } catch (err) {
      logger.warn(`mDNS discovery failed: ${err.message}`);
    }
    try {
      const datagrams = await gladys.scanNetwork('udp-broadcast', {
        timeoutSeconds: SCAN_SECONDS.UDP,
      });
      for (const datagram of datagrams ?? []) {
        const packet = decode(
          Buffer.from(datagram.payload_base64 ?? '', 'base64').toString('utf8'),
        );
        if (packet?.type !== TYPES.IDENTITY) continue;
        const remote = parseIdentity(packet.body);
        if (!remote || remote.id === ours.deviceId) continue;
        found.push({ host: datagram.source_ip, port: remote.tcpPort, id: remote.id });
      }
    } catch (err) {
      logger.warn(`UDP discovery failed: ${err.message}`);
    }
    logger.info(`Discovery: ${found.length} announcement(s)`);
    return found;
  }

  /**
   * @description Where the devices may be: typed, known, created, found.
   * @param {Array<object>} found - Found by discovery.
   * @returns {Array<{host: string, port: number, id: string|null}>} Targets.
   */
  function targets(found = []) {
    const result = new Map();
    const add = (entry) => {
      if (!entry?.host || !entry.port) return;
      const key = addressKey(entry);
      if (!result.has(key) || entry.id)
        result.set(key, { host: entry.host, port: Number(entry.port), id: entry.id ?? null });
    };
    config.addresses.forEach(add);
    state
      .devices()
      .forEach((device) => add({ host: device.host, port: device.port, id: device.id }));
    for (const device of gladys.devices ?? []) {
      add({
        host: paramOf(device, 'KDECONNECT_HOST'),
        port: Number(paramOf(device, 'KDECONNECT_PORT')) || DEFAULT_PORT,
        id: paramOf(device, 'KDECONNECT_ID'),
      });
    }
    found.forEach(add);
    return [...result.values()];
  }

  /**
   * @description Connect to the targets not connected yet.
   * @param {Array<object>} list - Targets.
   * @param {boolean} force - Ignore the retry delay.
   * @returns {Promise<void>} Done.
   */
  async function connectAll(list, force) {
    const jobs = [];
    for (const target of list) {
      if (target.id && peers.get(target.id)?.link?.open) continue;
      if (
        !target.id &&
        list.some(
          (other) =>
            other.id &&
            peers.get(other.id)?.host === target.host &&
            peers.get(other.id)?.link?.open,
        )
      )
        continue;
      const attempt = attempts.get(addressKey(target));
      const wait = Math.min(RETRY_MS * 2 ** Math.min(attempt?.failures ?? 0, 4), 10 * RETRY_MS);
      if (!force && attempt && now() - attempt.at < wait) continue;
      jobs.push(connectTo(target, target.id ?? undefined));
    }
    await Promise.all(jobs);
  }

  /**
   * @description Discover (when on) and connect.
   * @param {object} [options] - Options.
   * @param {boolean} [options.scan] - Ask Gladys for the scans.
   * @returns {Promise<void>} Done.
   */
  function discover({ scan: withScan = false } = {}) {
    if (discovering) return discovering;
    discovering = (async () => {
      lastDiscoveryRunAt = now();
      const found = withScan && config.discovery ? await scan() : [];
      await connectAll(targets(found), withScan);
      await publishDiscovery();
      await reportStatus();
    })().finally(() => {
      discovering = null;
    });
    return discovering;
  }

  /** @description The clock: retries, liveness probes, pairing timeouts, rediscovery. */
  async function tick() {
    for (const peer of list()) {
      if (peer.pairing?.state === 'requested' && now() - peer.pairing.at >= PAIR_TIMEOUT_MS) {
        peer.pairing = { state: 'timeout', at: now() };
        await publishStates(peer);
      }
      if (!peer.paired || !peer.link?.open || !peer.incoming.includes(TYPES.BATTERY_REQUEST))
        continue;
      const { probe } = peer;
      if (probe.sentAt === null || now() - probe.sentAt >= PROBE_MS) {
        if (probe.sentAt !== null && probe.answers) probe.misses += 1;
        if (probe.misses >= PROBE_MISSES) {
          logger.info(`${peer.name} stopped answering`);
          const { link } = peer;
          await dropped(peer, 'no answer');
          link?.close();
          continue;
        }
        probe.sentAt = now();
        try {
          send(peer, TYPES.BATTERY_REQUEST, { request: true });
        } catch {
          // Closed meanwhile: the close event handles it.
        }
      }
    }
    await connectAll(targets(), false);
    const missing = (gladys.devices ?? []).some((device) => {
      const id = paramOf(device, 'KDECONNECT_ID');
      return id && !peers.get(id)?.link?.open;
    });
    if (config.discovery && missing && now() - lastDiscoveryRunAt >= REDISCOVERY_MS) {
      await discover({ scan: true });
    }
  }

  // --- Commands -----------------------------------------------------------------------

  /**
   * @description The connected, paired device of a scene action or widget.
   * @param {string} key - A Gladys external id.
   * @returns {object} The peer.
   */
  function peerOfDevice(key) {
    const peer = list().find(
      (p) => keyOf(p) === String(key ?? '').toLowerCase() || keyOf(p) === key,
    );
    if (!peer) throw new Error(`Unknown KDE Connect device: ${key}`);
    if (!peer.paired) throw new Error(`${peer.name} is not paired: accept the pairing on it`);
    if (!peer.link?.open) throw new Error(`${peer.name} is not connected`);
    return peer;
  }

  /**
   * @description Ring a device (find my phone).
   * @param {object} peer - The peer.
   */
  function ring(peer) {
    if (!peer.incoming.includes(TYPES.FIND_MY_PHONE)) {
      throw new Error(`${peer.name} cannot ring (its "Find my phone" plugin is off)`);
    }
    logger.info(`Ringing ${peer.name}`);
    send(peer, TYPES.FIND_MY_PHONE, {});
  }

  gladys.onSceneAction(SCENE_ACTIONS.RING, async (fields = {}) => {
    ring(peerOfDevice(fields.device));
  });
  gladys.onSceneAction(SCENE_ACTIONS.SEND_MESSAGE, async (fields = {}) => {
    const message = clip(fields.message, 1000).trim();
    if (!message) throw new Error('No message');
    send(peerOfDevice(fields.device), TYPES.PING, { message });
  });
  gladys.onSceneAction(SCENE_ACTIONS.OPEN_URL, async (fields = {}) => {
    const url = String(fields.url ?? '').trim();
    if (!/^(https?|geo|tel|mailto):/i.test(url)) throw new Error(`Not a link: ${url.slice(0, 80)}`);
    send(peerOfDevice(fields.device), TYPES.SHARE, { url: url.slice(0, 2000) });
  });
  gladys.onSceneAction(SCENE_ACTIONS.SHARE_TEXT, async (fields = {}) => {
    const text = clip(fields.text, 10000);
    if (!text.trim()) throw new Error('No text');
    send(peerOfDevice(fields.device), TYPES.SHARE, { text });
  });
  gladys.onSceneAction(SCENE_ACTIONS.RUN_COMMAND, async (fields = {}) => {
    const peer = peerOfDevice(fields.device);
    const wanted = String(fields.command ?? '').trim();
    const command =
      peer.commands.find((c) => c.key === wanted) ??
      peer.commands.find((c) => c.name.toLowerCase() === wanted.toLowerCase()) ??
      peer.commands.find((c) => commandKey(c.name) === commandKey(wanted));
    if (!command) {
      throw new Error(`No command "${wanted.slice(0, 60)}" on ${peer.name}`);
    }
    send(peer, TYPES.RUN_COMMAND_REQUEST, { key: command.key });
    return { command_name: command.name };
  });
  gladys.onSceneAction(SCENE_ACTIONS.MUTE_RINGER, async (fields = {}) => {
    send(peerOfDevice(fields.device), TYPES.TELEPHONY_MUTE, {});
  });

  // --- Configuration button -----------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    await discover({ scan: true });
    const lines = [
      (lang) => t('testIdentity', lang, { name: config.deviceName, id: ours.deviceId }),
    ];
    for (const peer of list()) {
      lines.push((lang) =>
        t('testDevice', lang, {
          device: peer.name,
          address: peer.host ? `${peer.host}:${peer.port}` : '?',
          connection: t(peer.connected ? 'connected' : 'disconnected', lang),
          pairing: buildStates(gladys, peer, lang).find((s) =>
            s.device_feature_external_id.endsWith(':pairing'),
          ).text,
        }),
      );
    }
    if (peers.size === 0) lines.push((lang) => t('statusNoDevice', lang));
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) {
      track(publishDiscovery(), 'Discovery');
      list().forEach((peer) => track(publishStates(peer), 'States'));
    }
  }

  gladys.onWidgetGet(WIDGETS.DEVICES, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    const created = createdIds();
    return buildDevicesWidget({
      peers: list().filter((peer) => created.has(keyOf(peer))),
      ringKey: settings?.ring_device ?? null,
      keyOf,
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  gladys.onWidgetGet(WIDGETS.NOTIFICATIONS, async ({ language: lang } = {}) => {
    rememberLanguage(lang);
    return buildNotificationsWidget({
      notifications,
      content: config.notificationContent,
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  gladys.onWidgetAction(WIDGETS.DEVICES, async (actionKey, params = {}) => {
    if (actionKey !== WIDGET_ACTIONS.RING) throw new Error(`Unknown button ${actionKey}`);
    try {
      const peer = peerOfDevice(params.device);
      ring(peer);
      return all('toastRing', { device: peer.name });
    } catch (err) {
      logger.warn(`Ring failed: ${err.message}`);
      return all((lang) => t('toastFailed', lang, { error: err.message.slice(0, 120) }));
    }
  });

  // --- Devices and configuration --------------------------------------------------

  gladys.onSetValue(async (device, feature) => {
    const id = String(feature?.external_id ?? '');
    if (id.endsWith(':ring')) {
      ring(peerOfDevice(device.external_id));
      return;
    }
    throw new Error(`Read-only feature: ${id}`);
  });

  gladys.onScanRequest(async () => {
    await discover({ scan: true });
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async (device) => {
    const id = paramOf(device, 'KDECONNECT_ID');
    const peer = id ? peers.get(id) : null;
    if (!peer) return;
    // Adding a device in Gladys asks it to pair.
    if (!peer.paired) {
      if (!peer.link?.open) await connectTo({ host: peer.host, port: peer.port }, peer.id);
      try {
        requestPairing(peer);
      } catch (err) {
        logger.warn(`Pairing ${peer.name}: ${err.message}`);
      }
    }
    await publishStates(peer);
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async (device) => {
    const peer = peers.get(paramOf(device, 'KDECONNECT_ID'));
    if (peer) await publishStates(peer);
  });

  gladys.onDeviceDeleted(async (device) => {
    const peer = peers.get(paramOf(device, 'KDECONNECT_ID'));
    if (!peer?.paired) return;
    // Deleting the device in Gladys unpairs it.
    try {
      if (peer.link?.open) peer.link.send(TYPES.PAIR, { pair: false });
    } catch {
      // Not connected: the device keeps a pairing that no longer works.
    }
    unpaired(peer);
    await reportStatus();
  });

  /**
   * @description Apply a configuration (start-up and changes).
   * @param {object} raw - The raw configuration.
   * @param {boolean} startup - At start-up.
   */
  async function applyConfig(raw, startup) {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    if (startup || JSON.stringify(previous.commands) !== JSON.stringify(config.commands)) {
      for (const peer of list()) {
        if (peer.paired && peer.link?.open && peer.incoming.includes(TYPES.RUN_COMMAND)) {
          try {
            send(peer, TYPES.RUN_COMMAND, { commandList: commandList() });
          } catch {
            // Closed meanwhile.
          }
        }
      }
    }
    if (startup) {
      for (const device of state.devices()) peerOf(device.id);
    }
    await publishDiscovery({ force: startup || textLanguage() !== previous.language });
    if (
      startup ||
      JSON.stringify(previous.addresses) !== JSON.stringify(config.addresses) ||
      previous.discovery !== config.discovery ||
      previous.deviceName !== config.deviceName
    ) {
      track(discover({ scan: config.discovery }), 'Discovery');
    }
    if (
      textLanguage() !== previous.language ||
      previous.notificationContent !== config.notificationContent
    ) {
      list().forEach((peer) => track(publishStates(peer), 'States'));
    }
    await reportStatus();
  }

  gladys.onConfigUpdated(async (raw) => {
    await applyConfig(raw, false);
  });

  gladys.on('connected', async () => {
    lastStatus = null;
    lastDiscovery = null;
    await applyConfig(gladys.config ?? {}, true);
    if (tickMs > 0 && timer === null) {
      timer = setInterval(() => track(tick(), 'Tick'), tickMs);
      timer.unref?.();
    }
  });

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    for (const peer of list()) peer.link?.close();
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stop();
    state.save();
  });

  return {
    tick,
    stop,
    state,
    discover,
    peers: () => list(),
    peer: (id) => peers.get(id) ?? null,
    idle: async () => {
      while (pending.size > 0 || discovering || connecting.size > 0) {
        await Promise.all([...pending, discovering]);
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
  };
}

export {
  ACTIONS,
  MDNS_SERVICE,
  TICK_MS,
  RETRY_MS,
  REDISCOVERY_MS,
  PROBE_MS,
  PROBE_MISSES,
  PAIR_TIMEOUT_MS,
  TRIGGERS,
  createApp,
};
