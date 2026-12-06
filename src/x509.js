// -----------------------------------------------------------------------------
// The TLS identity of Gladys on the KDE Connect network: an RSA 2048 key and a
// self-signed X.509 certificate whose Common Name is the device id, as every
// KDE Connect implementation makes it (O=KDE, OU=KDE Connect; valid from a
// year ago for ten years, like the Android app, so a clock a little behind
// still accepts it).
//
// Node can create keys and sign, but not build a certificate: the few DER
// structures of RFC 5280 needed here are written by hand (no dependency).
// -----------------------------------------------------------------------------

import { generateKeyPairSync, createPublicKey, sign, randomBytes, createHash } from 'node:crypto';

const OID = {
  SHA256_WITH_RSA: '1.2.840.113549.1.1.11',
  COMMON_NAME: '2.5.4.3',
  ORGANIZATION: '2.5.4.10',
  ORGANIZATIONAL_UNIT: '2.5.4.11',
};
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * @description A DER length.
 * @param {number} length - The length.
 * @returns {Buffer} Its encoding.
 */
function derLength(length) {
  if (length < 0x80) return Buffer.from([length]);
  const bytes = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) bytes.unshift(rest & 0xff);
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

/**
 * @description A DER element.
 * @param {number} tag - The tag.
 * @param {...Buffer} parts - The content.
 * @returns {Buffer} The element.
 */
const der = (tag, ...parts) => {
  const content = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
};
const sequence = (...parts) => der(0x30, ...parts);
const set = (...parts) => der(0x31, ...parts);
const nullValue = () => Buffer.from([0x05, 0x00]);
const utf8 = (text) => der(0x0c, Buffer.from(text, 'utf8'));

/**
 * @description A DER object identifier.
 * @param {string} oid - Dotted.
 * @returns {Buffer} The element.
 */
function objectId(oid) {
  const [first, second, ...rest] = oid.split('.').map(Number);
  const bytes = [first * 40 + second];
  for (const value of rest) {
    const chunk = [value & 0x7f];
    for (let v = Math.floor(value / 128); v > 0; v = Math.floor(v / 128)) {
      chunk.unshift((v & 0x7f) | 0x80);
    }
    bytes.push(...chunk);
  }
  return der(0x06, Buffer.from(bytes));
}

/**
 * @description A DER positive integer (big-endian bytes).
 * @param {Buffer} bytes - The magnitude.
 * @returns {Buffer} The element.
 */
function integer(bytes) {
  let value = bytes;
  while (value.length > 1 && value[0] === 0 && value[1] < 0x80) value = value.subarray(1);
  if (value[0] >= 0x80) value = Buffer.concat([Buffer.from([0]), value]);
  return der(0x02, value);
}

/**
 * @description A UTCTime (before 2050) or a GeneralizedTime.
 * @param {Date} date - The date.
 * @returns {Buffer} The element.
 */
function time(date) {
  const iso = date.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return date.getUTCFullYear() < 2050
    ? der(0x17, Buffer.from(`${iso.slice(2)}Z`))
    : der(0x18, Buffer.from(`${iso}Z`));
}

/**
 * @description The distinguished name of a KDE Connect device.
 * @param {string} deviceId - The device id.
 * @returns {Buffer} The Name.
 */
const nameOf = (deviceId) =>
  sequence(
    set(sequence(objectId(OID.ORGANIZATION), utf8('KDE'))),
    set(sequence(objectId(OID.ORGANIZATIONAL_UNIT), utf8('KDE Connect'))),
    set(sequence(objectId(OID.COMMON_NAME), utf8(deviceId))),
  );

/**
 * @description A new key and its self-signed certificate.
 * @param {string} deviceId - The device id (the Common Name).
 * @param {object} [options] - Options.
 * @param {number} [options.now] - Now, in ms (tests).
 * @returns {{key: string, cert: string}} PEM texts.
 */
function createIdentityCertificate(deviceId, { now = Date.now() } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const algorithm = sequence(objectId(OID.SHA256_WITH_RSA), nullValue());
  const name = nameOf(deviceId);
  const tbs = sequence(
    der(0xa0, integer(Buffer.from([2]))),
    integer(randomBytes(16)),
    algorithm,
    name,
    sequence(time(new Date(now - YEAR_MS)), time(new Date(now + 10 * YEAR_MS))),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
  );
  const signature = sign('sha256', tbs, privateKey);
  const certificate = sequence(tbs, algorithm, der(0x03, Buffer.from([0]), signature));
  const base64 = certificate.toString('base64').replace(/(.{64})/g, '$1\n');
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    cert: `-----BEGIN CERTIFICATE-----\n${base64.trim()}\n-----END CERTIFICATE-----\n`,
  };
}

/**
 * @description The SubjectPublicKeyInfo of a certificate.
 * @param {string|Buffer} certificate - PEM, or DER (raw of a peer certificate).
 * @returns {Buffer} DER.
 */
function publicKeyDer(certificate) {
  const pem = Buffer.isBuffer(certificate)
    ? `-----BEGIN CERTIFICATE-----\n${certificate.toString('base64')}\n-----END CERTIFICATE-----\n`
    : certificate;
  return createPublicKey(pem).export({ type: 'spki', format: 'der' });
}

/**
 * @description The SHA-256 of a DER certificate, hex.
 * @param {Buffer} raw - DER.
 * @returns {string} The fingerprint.
 */
const fingerprint = (raw) => createHash('sha256').update(raw).digest('hex');

/**
 * @description The DER of a PEM certificate.
 * @param {string} pem - PEM.
 * @returns {Buffer} DER.
 */
const pemToDer = (pem) =>
  Buffer.from(
    String(pem)
      .replace(/-----[^-]+-----/g, '')
      .replace(/\s+/g, ''),
    'base64',
  );

/**
 * @description The pairing verification key both devices show (protocol 8):
 *   the SHA-256 of the two public keys, the greater first, then the pairing
 *   timestamp; its first 8 hexadecimal characters, upper case.
 * @param {Buffer} ours - Our SubjectPublicKeyInfo.
 * @param {Buffer} theirs - Theirs.
 * @param {number} timestamp - The timestamp of the pairing request (s).
 * @returns {string} 8 characters.
 */
function verificationKey(ours, theirs, timestamp) {
  const [first, second] = Buffer.compare(ours, theirs) < 0 ? [theirs, ours] : [ours, theirs];
  return createHash('sha256')
    .update(first)
    .update(second)
    .update(String(timestamp))
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

export { createIdentityCertificate, publicKeyDer, fingerprint, pemToDer, verificationKey };
