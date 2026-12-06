// A made-up KDE Connect phone for the tests: it speaks the real protocol on
// 127.0.0.1, as the Android app does when another device connects to it
// (read the identity in clear, TLS *client* with its own certificate, both
// identities again, then packets). No network beyond 127.0.0.1.

import { createServer } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { EventEmitter } from 'node:events';
import { createIdentityCertificate } from '../../src/x509.js';

const PHONE_ID = 'f00dfeedcafe4b1d9a3c5e7f00112233';
const PHONE_CAPABILITIES = {
  incoming: [
    'kdeconnect.battery.request',
    'kdeconnect.connectivity_report.request',
    'kdeconnect.findmyphone.request',
    'kdeconnect.notification.request',
    'kdeconnect.ping',
    'kdeconnect.runcommand',
    'kdeconnect.share.request',
    'kdeconnect.telephony.request_mute',
  ],
  outgoing: [
    'kdeconnect.battery',
    'kdeconnect.connectivity_report',
    'kdeconnect.notification',
    'kdeconnect.ping',
    'kdeconnect.runcommand.request',
    'kdeconnect.share.request',
    'kdeconnect.telephony',
  ],
};
let certificateCache = null;

/**
 * @description Start a made-up phone.
 * @param {object} [options] - Options.
 * @param {string} [options.id] - Its device id.
 * @param {string} [options.name] - Its name.
 * @param {string} [options.type] - phone, desktop…
 * @param {boolean} [options.acceptPairing] - Answer pair:true to a request.
 * @param {boolean} [options.answerBattery] - Answer the battery requests.
 * @param {number} [options.protocol] - The protocol version it speaks.
 * @param {object} [options.capabilities] - `{ incoming, outgoing }`.
 * @param {object} [options.certificate] - `{ key, cert }` (a new one: false).
 * @returns {Promise<object>} The phone.
 */
async function startPhone({
  id = PHONE_ID,
  name = 'Pixel 9',
  type = 'phone',
  acceptPairing = true,
  answerBattery = true,
  protocol = 8,
  capabilities = PHONE_CAPABILITIES,
  certificate = null,
} = {}) {
  certificateCache ??= createIdentityCertificate(PHONE_ID);
  const own = certificate ?? certificateCache;
  const phone = new EventEmitter();
  phone.received = [];
  phone.gladysIdentity = null;
  phone.connections = 0;
  phone.acceptPairing = acceptPairing;
  phone.answerBattery = answerBattery;
  phone.battery = { currentCharge: 82, isCharging: false, thresholdEvent: 0 };
  let secure = null;
  const sockets = new Set();

  const identity = (extra = {}) =>
    `${JSON.stringify({
      id: Date.now(),
      type: 'kdeconnect.identity',
      body: {
        deviceId: id,
        deviceName: name,
        deviceType: type,
        protocolVersion: protocol,
        tcpPort: 1716,
        incomingCapabilities: capabilities.incoming,
        outgoingCapabilities: capabilities.outgoing,
        ...extra,
      },
    })}\n`;

  phone.send = (packetType, body = {}) => {
    secure.write(`${JSON.stringify({ id: Date.now(), type: packetType, body })}\n`);
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    phone.connections += 1;
    let clear = '';
    const onClear = (chunk) => {
      clear += chunk.toString('utf8');
      const index = clear.indexOf('\n');
      if (index < 0) return;
      socket.off('data', onClear);
      socket.pause();
      phone.clearIdentity = JSON.parse(clear.slice(0, index));
      const tls = tlsConnect({
        socket,
        key: own.key,
        cert: own.cert,
        rejectUnauthorized: false,
        maxVersion: 'TLSv1.2',
      });
      sockets.add(tls);
      tls.on('error', () => {});
      tls.once('secureConnect', () => {
        phone.peerCertificate = tls.getPeerCertificate(true).raw;
        if (protocol >= 8) tls.write(identity());
        secure = tls;
        let buffer = '';
        tls.on('data', (data) => {
          buffer += data.toString('utf8');
          let i = buffer.indexOf('\n');
          while (i >= 0) {
            const packet = JSON.parse(buffer.slice(0, i));
            buffer = buffer.slice(i + 1);
            i = buffer.indexOf('\n');
            if (packet.type === 'kdeconnect.identity' && !phone.gladysIdentity) {
              phone.gladysIdentity = packet.body;
              phone.emit('connected');
              continue;
            }
            phone.received.push(packet);
            phone.emit('packet', packet);
            if (packet.type === 'kdeconnect.pair' && packet.body.pair === true) {
              phone.pairTimestamp = packet.body.timestamp;
              if (phone.acceptPairing) phone.send('kdeconnect.pair', { pair: true });
            }
            if (packet.type === 'kdeconnect.battery.request' && phone.answerBattery) {
              phone.send('kdeconnect.battery', phone.battery);
            }
          }
        });
      });
    };
    socket.on('data', onClear);
    socket.on('error', () => {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  phone.port = server.address().port;
  phone.id = id;
  phone.certificate = own;
  phone.packets = (packetType) => phone.received.filter((p) => p.type === packetType);
  phone.drop = () => {
    for (const socket of sockets) socket.destroy();
    sockets.clear();
    secure = null;
  };
  phone.close = async () => {
    phone.drop();
    await new Promise((resolve) => server.close(resolve));
  };
  return phone;
}

export { PHONE_ID, PHONE_CAPABILITIES, startPhone };
