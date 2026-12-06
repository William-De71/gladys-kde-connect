// -----------------------------------------------------------------------------
// The packets of the KDE Connect protocol (version 8), after the protocol
// reference of the KDE Connect project (kdeconnect-meta, protocol.md) and the
// behavior of the Android app: JSON objects `{ id, type, body }`, one per line.
//
// Gladys introduces itself as a `desktop` named as configured. It consumes
// (incomingCapabilities) the battery, connectivity, notifications, telephony,
// pings, shares and run-command packets of the devices, and sends
// (outgoingCapabilities) pings, find-my-phone, requests, its own list of
// commands, run requests for a computer's commands, shares and ringer mutes.
// A plugin of the remote device only works when its packet type is in the
// capabilities of both sides.
// -----------------------------------------------------------------------------

const PROTOCOL_VERSION = 8;
const DEFAULT_PORT = 1716;
const PORT_RANGE = { MIN: 1716, MAX: 1764 };
const MAX_LINE = 1024 * 1024;
const DEVICE_ID = /^[a-zA-Z0-9_-]{32,38}$/;

const TYPES = {
  IDENTITY: 'kdeconnect.identity',
  PAIR: 'kdeconnect.pair',
  BATTERY: 'kdeconnect.battery',
  BATTERY_REQUEST: 'kdeconnect.battery.request',
  CONNECTIVITY: 'kdeconnect.connectivity_report',
  CONNECTIVITY_REQUEST: 'kdeconnect.connectivity_report.request',
  NOTIFICATION: 'kdeconnect.notification',
  NOTIFICATION_REQUEST: 'kdeconnect.notification.request',
  TELEPHONY: 'kdeconnect.telephony',
  TELEPHONY_MUTE: 'kdeconnect.telephony.request_mute',
  PING: 'kdeconnect.ping',
  FIND_MY_PHONE: 'kdeconnect.findmyphone.request',
  SHARE: 'kdeconnect.share.request',
  RUN_COMMAND: 'kdeconnect.runcommand',
  RUN_COMMAND_REQUEST: 'kdeconnect.runcommand.request',
};

const INCOMING = [
  TYPES.BATTERY,
  TYPES.CONNECTIVITY,
  TYPES.NOTIFICATION,
  TYPES.TELEPHONY,
  TYPES.PING,
  TYPES.SHARE,
  TYPES.RUN_COMMAND,
  TYPES.RUN_COMMAND_REQUEST,
];
const OUTGOING = [
  TYPES.BATTERY_REQUEST,
  TYPES.CONNECTIVITY_REQUEST,
  TYPES.NOTIFICATION_REQUEST,
  TYPES.TELEPHONY_MUTE,
  TYPES.PING,
  TYPES.FIND_MY_PHONE,
  TYPES.SHARE,
  TYPES.RUN_COMMAND,
  TYPES.RUN_COMMAND_REQUEST,
];

/**
 * @description A packet, as one line.
 * @param {string} type - The packet type.
 * @param {object} [body] - Its body.
 * @returns {string} JSON and a newline.
 */
const encode = (type, body = {}) => `${JSON.stringify({ id: Date.now(), type, body })}\n`;

/**
 * @description A line as a packet.
 * @param {string} line - The line.
 * @returns {{type: string, body: object}|null} The packet, null when invalid.
 */
function decode(line) {
  let packet;
  try {
    packet = JSON.parse(line);
  } catch {
    return null;
  }
  if (!packet || typeof packet.type !== 'string' || !/^kdeconnect(\.[a-z_]+)+$/.test(packet.type)) {
    return null;
  }
  const body = packet.body && typeof packet.body === 'object' ? packet.body : {};
  return { type: packet.type, body };
}

/**
 * @description A device name as the protocol allows it (1-32 characters,
 *   none of "',;:.!?()[]<>).
 * @param {unknown} name - The name.
 * @param {string} [fallback] - When nothing is left.
 * @returns {string} The name.
 */
function cleanName(name, fallback = 'Gladys') {
  const clean = String(name ?? '')
    .replace(/["',;:.!?()[\]<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32)
    .trim();
  return clean || fallback;
}

/**
 * @description Our identity packet.
 * @param {object} options - Options.
 * @param {string} options.deviceId - Our device id.
 * @param {string} options.deviceName - Our name.
 * @param {string} [options.targetDeviceId] - The device we connect to.
 * @returns {string} The line.
 */
function identityPacket({ deviceId, deviceName, targetDeviceId }) {
  return encode(TYPES.IDENTITY, {
    deviceId,
    deviceName: cleanName(deviceName),
    deviceType: 'desktop',
    protocolVersion: PROTOCOL_VERSION,
    // We never listen (the container cannot be reached): the value is only
    // there because older devices expect it.
    tcpPort: DEFAULT_PORT,
    incomingCapabilities: INCOMING,
    outgoingCapabilities: OUTGOING,
    ...(targetDeviceId ? { targetDeviceId, targetProtocolVersion: PROTOCOL_VERSION } : {}),
  });
}

/**
 * @description The facts of an identity packet of another device.
 * @param {object} body - Its body.
 * @returns {object|null} `{ id, name, type, protocol, tcpPort, incoming,
 *   outgoing }`, null when invalid.
 */
function parseIdentity(body) {
  if (!body || !DEVICE_ID.test(String(body.deviceId ?? ''))) return null;
  const tcpPort = Number(body.tcpPort);
  return {
    id: String(body.deviceId),
    name: cleanName(body.deviceName, String(body.deviceId).slice(0, 8)),
    type: ['desktop', 'laptop', 'phone', 'tablet', 'tv'].includes(body.deviceType)
      ? body.deviceType
      : 'phone',
    protocol: Number(body.protocolVersion) || 0,
    // 1716-1764 in practice; any valid port is kept (a device may move it).
    tcpPort: Number.isInteger(tcpPort) && tcpPort >= 1 && tcpPort <= 65535 ? tcpPort : DEFAULT_PORT,
    incoming: Array.isArray(body.incomingCapabilities) ? body.incomingCapabilities.map(String) : [],
    outgoing: Array.isArray(body.outgoingCapabilities) ? body.outgoingCapabilities.map(String) : [],
  };
}

/**
 * @description Split a stream into lines (one packet per line).
 * @param {Function} onLine - `(line) => void`.
 * @returns {Function} `(chunk) => void`; throws past MAX_LINE without newline.
 */
function lineReader(onLine) {
  let buffer = '';
  return (chunk) => {
    buffer += chunk.toString('utf8');
    let index = buffer.indexOf('\n');
    while (index >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) onLine(line);
      index = buffer.indexOf('\n');
    }
    if (buffer.length > MAX_LINE) throw new Error('A packet is too long');
  };
}

/**
 * @description A new device id (a UUID v4 without hyphens).
 * @param {Function} randomUUID - crypto.randomUUID.
 * @returns {string} 32 hexadecimal characters.
 */
const newDeviceId = (randomUUID) => randomUUID().replace(/-/g, '');

export {
  PROTOCOL_VERSION,
  DEFAULT_PORT,
  PORT_RANGE,
  DEVICE_ID,
  TYPES,
  INCOMING,
  OUTGOING,
  encode,
  decode,
  cleanName,
  identityPacket,
  parseIdentity,
  lineReader,
  newDeviceId,
};
