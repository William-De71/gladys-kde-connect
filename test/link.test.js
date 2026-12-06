// The real connection (link.js) against a made-up phone speaking the real
// protocol on 127.0.0.1: identities, TLS with Gladys as the server, pinning,
// a device answering for another id, an old protocol, an address with nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { openLink } from '../src/link.js';
import {
  createIdentityCertificate,
  fingerprint,
  publicKeyDer,
  verificationKey,
} from '../src/x509.js';
import { decode, parseIdentity, cleanName, lineReader, identityPacket } from '../src/protocol.js';
import { startPhone, PHONE_ID } from './helpers/phone.js';

const GLADYS_ID = '9a8b7c6d5e4f40312a1b2c3d4e5f6071';
const identity = { deviceId: GLADYS_ID, ...createIdentityCertificate(GLADYS_ID) };

test('our certificate: self-signed, KDE Connect names, valid now', () => {
  const cert = new X509Certificate(identity.cert);
  assert.match(cert.subject, /CN=9a8b7c6d5e4f40312a1b2c3d4e5f6071/);
  assert.match(cert.subject, /OU=KDE Connect/);
  assert.equal(cert.verify(cert.publicKey), true);
  assert.ok(Date.parse(cert.validFrom) < Date.now() && Date.parse(cert.validTo) > Date.now());
});

test('the handshake: identity in clear, TLS (Gladys server), identities again, packets', async (t) => {
  const phone = await startPhone();
  t.after(() => phone.close());
  const link = await openLink({
    host: '127.0.0.1',
    port: phone.port,
    identity,
    name: 'Gladys',
    expectedId: PHONE_ID,
  });
  assert.equal(link.remote.id, PHONE_ID);
  assert.equal(link.remote.name, 'Pixel 9');
  assert.equal(phone.clearIdentity.body.targetDeviceId, PHONE_ID);
  assert.equal(phone.clearIdentity.body.targetProtocolVersion, 8);
  assert.equal(phone.clearIdentity.body.deviceType, 'desktop');
  await new Promise((resolve) =>
    phone.gladysIdentity ? resolve() : phone.once('connected', resolve),
  );
  assert.equal(phone.gladysIdentity.deviceId, GLADYS_ID);
  assert.equal(phone.gladysIdentity.targetDeviceId, undefined, 'not inside TLS');
  assert.equal(
    fingerprint(phone.peerCertificate),
    fingerprint(new X509Certificate(identity.cert).raw),
  );
  const received = new Promise((resolve) => link.once('packet', resolve));
  phone.send('kdeconnect.ping', { message: 'hello' });
  assert.deepEqual(await received, { type: 'kdeconnect.ping', body: { message: 'hello' } });
  const got = new Promise((resolve) => phone.once('packet', resolve));
  link.send('kdeconnect.findmyphone.request', {});
  assert.equal((await got).type, 'kdeconnect.findmyphone.request');
  const closed = new Promise((resolve) => link.once('close', resolve));
  phone.drop();
  await closed;
  assert.throws(() => link.send('kdeconnect.ping', {}), /not connected/);
});

test('pinning, another device, an old protocol, nothing there', async (t) => {
  const phone = await startPhone();
  t.after(() => phone.close());
  const pinned = fingerprint(new X509Certificate(phone.certificate.cert).raw);
  const ok = await openLink({ host: '127.0.0.1', port: phone.port, identity, name: 'G', pinned });
  ok.close();
  await assert.rejects(
    openLink({ host: '127.0.0.1', port: phone.port, identity, name: 'G', pinned: 'ab'.repeat(32) }),
    (err) => err.code === 'certificate_changed',
  );
  await assert.rejects(
    openLink({
      host: '127.0.0.1',
      port: phone.port,
      identity,
      name: 'G',
      expectedId: 'b'.repeat(32),
    }),
    (err) => err.code === 'wrong_device',
  );
  const old = await startPhone({ protocol: 7 });
  t.after(() => old.close());
  await assert.rejects(
    openLink({ host: '127.0.0.1', port: old.port, identity, name: 'G', timeoutMs: 1500 }),
    (err) => ['timeout', 'old_protocol'].includes(err.code),
  );
  await phone.close();
  await assert.rejects(
    openLink({ host: '127.0.0.1', port: phone.port, identity, name: 'G' }),
    (err) => err.code === 'unreachable',
  );
});

test('protocol helpers: names, identities, lines, verification key', () => {
  assert.equal(cleanName('Gladys (maison)!'), 'Gladys maison');
  assert.equal(cleanName('...'), 'Gladys');
  assert.equal(cleanName('x'.repeat(40)).length, 32);
  assert.equal(parseIdentity({ deviceId: 'short' }), null);
  assert.equal(parseIdentity({ deviceId: PHONE_ID, tcpPort: 0 }).tcpPort, 1716);
  assert.equal(parseIdentity({ deviceId: PHONE_ID, tcpPort: 1739 }).tcpPort, 1739);
  assert.equal(decode('not json'), null);
  assert.equal(decode('{"type":"other.thing","body":{}}'), null);
  const lines = [];
  const read = lineReader((line) => lines.push(line));
  read(Buffer.from('{"a":1}\n{"b"'));
  read(Buffer.from(':2}\n\n'));
  assert.deepEqual(lines, ['{"a":1}', '{"b":2}']);
  assert.throws(() => read(Buffer.alloc(1024 * 1024 + 10, 'x')), /too long/);
  const packet = JSON.parse(identityPacket({ deviceId: GLADYS_ID, deviceName: 'G' }));
  assert.equal(packet.body.protocolVersion, 8);
  const a = publicKeyDer(identity.cert);
  const b = publicKeyDer(createIdentityCertificate(PHONE_ID).cert);
  const key = verificationKey(a, b, 1764950400);
  assert.match(key, /^[0-9A-F]{8}$/);
  assert.equal(verificationKey(b, a, 1764950400), key, 'the same on both sides');
  assert.notEqual(verificationKey(a, b, 1764950401), key);
});
