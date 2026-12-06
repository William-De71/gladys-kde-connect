// -----------------------------------------------------------------------------
// Configuration of the KDE Connect integration.
//
// Fields of the config_schema:
//   - `device_name`           the name of Gladys on the devices ("Gladys");
//   - `discovery`             look for KDE Connect devices on the network
//                             (mDNS `_kdeconnect._udp` and the UDP broadcasts
//                             on port 1716, captured by Gladys);
//   - `addresses`             devices to reach without discovery
//                             ("192.168.1.42, laptop.lan:1716");
//   - `commands`              the commands Gladys offers to the paired devices
//                             ("Lights off, Movie mode"): run from the
//                             device, they trigger the scenes;
//   - `notification_content`  pass the title and the text of the
//                             notifications to scenes and the widget (else
//                             the application only);
//   - `language`              language of the texts Gladys does not ask for in
//                             a language (feature names, states): `auto`
//                             follows the last widget request, guessed from
//                             the timezone first.
//
// Internal key, outside the config_schema (stored with setConfig):
//   - `last_language`         language of the last widget request.
// -----------------------------------------------------------------------------

import { isLanguage } from './i18n.js';
import { cleanName, DEFAULT_PORT } from './protocol.js';

const AUTO_LANGUAGE = 'auto';
const INTERNAL_KEYS = { language: 'last_language' };
const MAX_COMMANDS = 20;
const MAX_ADDRESSES = 20;

/**
 * @description The addresses typed: "host" or "host:port", comma separated.
 * @param {unknown} value - The raw value.
 * @returns {Array<{host: string, port: number}>} The addresses.
 */
function parseAddresses(value) {
  const seen = new Set();
  const result = [];
  for (const raw of String(value ?? '').split(/[,;\s]+/)) {
    let entry = raw
      .trim()
      .replace(/^[a-z]+:\/\//i, '')
      .replace(/\/.*$/, '')
      .toLowerCase();
    if (!entry) continue;
    let port = DEFAULT_PORT;
    const bracket = /^\[([^\]]+)\](?::(\d+))?$/.exec(entry);
    const hostPort = /^([^:]+):(\d+)$/.exec(entry);
    if (bracket) {
      entry = bracket[1];
      if (bracket[2]) port = Number(bracket[2]);
    } else if (hostPort) {
      entry = hostPort[1];
      port = Number(hostPort[2]);
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    const key = `${entry}:${port}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ host: entry, port });
    if (result.length >= MAX_ADDRESSES) break;
  }
  return result;
}

/**
 * @description A command key from its name: lower case, [a-z0-9-].
 * @param {string} name - The name.
 * @returns {string} The key.
 * @example
 * commandKey('Mode cinéma'); // -> 'mode-cinema'
 */
const commandKey = (name) =>
  String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

/**
 * @description The commands typed: names separated by commas or new lines.
 * @param {unknown} value - The raw value.
 * @returns {Array<{key: string, name: string}>} The commands.
 */
function parseCommands(value) {
  const seen = new Set();
  const result = [];
  for (const raw of String(value ?? '').split(/[,\n]+/)) {
    const name = raw.trim().slice(0, 60);
    const key = commandKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({ key, name });
    if (result.length >= MAX_COMMANDS) break;
  }
  return result;
}

/**
 * @description Normalize the raw config object from the host API.
 * @param {object} [rawConfig] - The raw config values.
 * @returns {object} The config.
 */
function normalizeConfig(rawConfig = {}) {
  const config = rawConfig ?? {};
  return {
    deviceName: cleanName(config.device_name, 'Gladys'),
    discovery: config.discovery !== false,
    addresses: parseAddresses(config.addresses),
    commands: parseCommands(config.commands),
    notificationContent: config.notification_content !== false,
    language: isLanguage(config.language) ? config.language : AUTO_LANGUAGE,
  };
}

// Timezones of the countries speaking one of the languages of the
// integration; any other one is English. A guess for the first devices only:
// the first widget shown gives the real language.
const TIMEZONE_LANGUAGES = {
  fr: [
    'Europe/Paris',
    'Europe/Monaco',
    'Europe/Brussels',
    'Europe/Luxembourg',
    'Indian/Reunion',
    'Indian/Mayotte',
    'America/Guadeloupe',
    'America/Martinique',
    'America/Cayenne',
    'America/Miquelon',
    'Pacific/Noumea',
    'Pacific/Tahiti',
    'America/Montreal',
    'Africa/Abidjan',
    'Africa/Dakar',
    'Africa/Casablanca',
    'Africa/Algiers',
    'Africa/Tunis',
  ],
  de: ['Europe/Berlin', 'Europe/Busingen', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Vaduz'],
  es: [
    'Europe/Madrid',
    'Atlantic/Canary',
    'Africa/Ceuta',
    'America/Mexico_City',
    'America/Bogota',
    'America/Lima',
    'America/Santiago',
    'America/Caracas',
    'America/Montevideo',
    'America/Asuncion',
    'America/La_Paz',
    'America/Guayaquil',
    'America/Havana',
    'America/Panama',
    'America/Costa_Rica',
    'America/Guatemala',
    'America/Santo_Domingo',
    'America/Puerto_Rico',
  ],
};

/**
 * @description The language guessed from a timezone, before any widget.
 * @param {string} timezone - IANA timezone of Gladys.
 * @returns {string} en, fr, de or es.
 * @example
 * guessLanguage('Europe/Paris'); // -> 'fr'
 */
function guessLanguage(timezone) {
  const zone = String(timezone ?? '');
  if (zone.startsWith('America/Argentina/')) return 'es';
  const found = Object.entries(TIMEZONE_LANGUAGES).find(([, zones]) => zones.includes(zone));
  return found ? found[0] : 'en';
}

/**
 * @description The stored language of the last widget request.
 * @param {object} [rawConfig] - The raw config values.
 * @param {string|null} fallback - The language when nothing valid is stored.
 * @returns {string|null} The language.
 */
function readLanguage(rawConfig, fallback) {
  const language = (rawConfig ?? {})[INTERNAL_KEYS.language];
  return isLanguage(language) ? language : fallback;
}

/**
 * @description The timezone of Gladys (TZ, set by the supervisor).
 * @returns {string} IANA timezone.
 */
function resolveTimezone() {
  return process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export {
  AUTO_LANGUAGE,
  MAX_COMMANDS,
  parseAddresses,
  parseCommands,
  commandKey,
  INTERNAL_KEYS,
  normalizeConfig,
  guessLanguage,
  readLanguage,
  resolveTimezone,
};
