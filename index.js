// -----------------------------------------------------------------------------
// Entry point of the KDE Connect external integration.
//
// Brings the phones, tablets and computers running KDE Connect (Android, iOS,
// KDE Plasma, GSConnect on GNOME, Windows, macOS) into Gladys, on the local
// network:
//   - devices: one per paired device (on the network, battery, charging,
//     signal, call, last notification, ring);
//   - scene triggers: a notification, a call, a ping, a command of Gladys run
//     from the device, a link shared to Gladys, the device joins or leaves;
//   - scene actions: ring, send a message, open a link, share a text, run a
//     command of a computer, mute the ringer;
//   - dashboard widgets: the devices, the last notifications.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const gladys = new GladysIntegration();
createApp(gladys);

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the KDE Connect integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
