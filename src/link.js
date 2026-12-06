// -----------------------------------------------------------------------------
// One connection to a KDE Connect device, opened by Gladys.
//
// The container of the integration cannot be reached from the network, so
// Gladys always opens the connection, as a device that heard the other one's
// broadcast does:
//   1. TCP to the device (port 1716 by default, as found by discovery or
//      typed), then our identity packet in clear (with `targetDeviceId` when
//      the device is known);
//   2. TLS on the same socket: the device that opened the TCP connection is
//      the TLS *server* (rule of the protocol), so Gladys serves its
//      self-signed certificate and asks for the device's;
//   3. both identities again, inside TLS (protocol 8): the device id must
//      match the one expected, else the connection is dropped;
//   4. packets, one JSON per line, both ways.
// A device already paired must show the same certificate as when it was
// paired (pinning, as SSH does); an unknown one is trusted on first use, only
// to be offered for pairing.
// -----------------------------------------------------------------------------

import { EventEmitter } from 'node:events';
import { connect as tcpConnect } from 'node:net';
import { TLSSocket } from 'node:tls';
import {
  TYPES,
  PROTOCOL_VERSION,
  encode,
  decode,
  identityPacket,
  parseIdentity,
  lineReader,
} from './protocol.js';
import { fingerprint } from './x509.js';

const HANDSHAKE_TIMEOUT_MS = 15000;
const KEEPALIVE_MS = 10000;

/**
 * @description An error of the handshake, with a code the app understands.
 */
class LinkError extends Error {
  /**
   * @param {string} message - The message.
   * @param {string} code - unreachable, timeout, tls, identity, wrong_device,
   *   old_protocol, certificate_changed, closed.
   */
  constructor(message, code) {
    super(message);
    this.name = 'LinkError';
    this.code = code;
  }
}

/**
 * @description Open a connection to a device.
 * @param {object} options - Options.
 * @param {string} options.host - Its address.
 * @param {number} options.port - Its TCP port.
 * @param {{deviceId: string, key: string, cert: string}} options.identity - Ours.
 * @param {string} options.name - Our name.
 * @param {string} [options.expectedId] - The device id expected.
 * @param {string} [options.pinned] - The SHA-256 of its certificate (paired).
 * @param {number} [options.timeoutMs] - Handshake timeout.
 * @returns {Promise<object>} The link: an EventEmitter (`packet`, `close`)
 *   with `remote`, `peerCertificate` (DER), `send(type, body)`, `close()`.
 */
function openLink({
  host,
  port,
  identity,
  name,
  expectedId,
  pinned,
  timeoutMs = HANDSHAKE_TIMEOUT_MS,
}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let tlsSocket = null;
    const socket = tcpConnect({ host, port });
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      (tlsSocket ?? socket).destroy();
      socket.destroy();
      reject(error);
    };
    const timer = setTimeout(
      () => fail(new LinkError(`No answer from ${host}:${port}`, 'timeout')),
      timeoutMs,
    );
    socket.once('error', (err) =>
      fail(
        new LinkError(`${host}:${port} unreachable (${err.code ?? err.message})`, 'unreachable'),
      ),
    );
    socket.once('connect', () => {
      socket.setKeepAlive(true, KEEPALIVE_MS);
      socket.setNoDelay(true);
      socket.write(
        identityPacket({
          deviceId: identity.deviceId,
          deviceName: name,
          targetDeviceId: expectedId,
        }),
      );
      tlsSocket = new TLSSocket(socket, {
        isServer: true,
        key: identity.key,
        cert: identity.cert,
        requestCert: true,
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2',
      });
      tlsSocket.once('error', (err) => fail(new LinkError(`TLS: ${err.message}`, 'tls')));
      tlsSocket.once('close', () =>
        fail(new LinkError('The device closed the connection', 'closed')),
      );
      tlsSocket.once('secure', () => {
        const peer = tlsSocket.getPeerCertificate(true);
        if (!peer?.raw) {
          fail(new LinkError('The device sent no certificate', 'tls'));
          return;
        }
        if (pinned && fingerprint(peer.raw) !== pinned) {
          fail(
            new LinkError(
              'The certificate of the device changed since the pairing',
              'certificate_changed',
            ),
          );
          return;
        }
        tlsSocket.write(identityPacket({ deviceId: identity.deviceId, deviceName: name }));
        let remote = null;
        const link = new EventEmitter();
        const read = lineReader((line) => {
          const packet = decode(line);
          if (!packet) return;
          if (!remote) {
            if (packet.type !== TYPES.IDENTITY) {
              fail(
                new LinkError(
                  'The device sent no identity (protocol older than 8?)',
                  'old_protocol',
                ),
              );
              return;
            }
            remote = parseIdentity(packet.body);
            if (!remote) {
              fail(new LinkError('The identity of the device is not valid', 'identity'));
            } else if (remote.protocol < PROTOCOL_VERSION) {
              fail(
                new LinkError(
                  `Protocol ${remote.protocol}: KDE Connect is too old`,
                  'old_protocol',
                ),
              );
            } else if (expectedId && remote.id !== expectedId) {
              fail(new LinkError(`Another device answered (${remote.id})`, 'wrong_device'));
            } else {
              settled = true;
              clearTimeout(timer);
              tlsSocket.removeAllListeners('close');
              tlsSocket.on('close', () => link.emit('close', 'closed'));
              Object.assign(link, {
                remote,
                host,
                port,
                peerCertificate: peer.raw,
                send(type, body) {
                  if (tlsSocket.destroyed || !tlsSocket.writable) {
                    throw new LinkError('The device is not connected', 'closed');
                  }
                  tlsSocket.write(encode(type, body));
                },
                close() {
                  tlsSocket.destroy();
                },
                get open() {
                  return !tlsSocket.destroyed;
                },
              });
              resolve(link);
            }
            return;
          }
          link.emit('packet', packet);
        });
        tlsSocket.on('data', (chunk) => {
          try {
            read(chunk);
          } catch (err) {
            link.emit('error', err);
            tlsSocket.destroy();
          }
        });
        tlsSocket.on('error', () => {});
      });
    });
  });
}

export { LinkError, HANDSHAKE_TIMEOUT_MS, openLink };
