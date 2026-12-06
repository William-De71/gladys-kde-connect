// -----------------------------------------------------------------------------
// Scene triggers and actions of the KDE Connect integration.
//
// Triggers (one event per packet or transition, only for paired devices that
// are created in Gladys; never in answer to something Gladys sent):
//   - notification_received  a new notification on the device (not those
//                            already there when it connects);
//   - call_changed           a call rings, is answered, missed or ends;
//   - ping_received          "Send ping" on the device, aimed at Gladys;
//   - command_run            a command Gladys offers (configuration) is run
//                            from the device;
//   - share_received         a link or a text is shared to Gladys;
//   - connection_changed     the device joins or leaves the network.
//
// Actions: ring the device, send it a message, open a link on it, share a
// text with it, run a command of a computer, mute the ringer. The keys,
// fields, options, variables and outputs are forever.
// -----------------------------------------------------------------------------

const TRIGGERS = {
  NOTIFICATION_RECEIVED: 'notification_received',
  CALL_CHANGED: 'call_changed',
  PING_RECEIVED: 'ping_received',
  COMMAND_RUN: 'command_run',
  SHARE_RECEIVED: 'share_received',
  CONNECTION_CHANGED: 'connection_changed',
};
const SCENE_ACTIONS = {
  RING: 'ring_device',
  SEND_MESSAGE: 'send_message',
  OPEN_URL: 'open_url',
  SHARE_TEXT: 'share_text',
  RUN_COMMAND: 'run_command',
  MUTE_RINGER: 'mute_ringer',
};
const CALL_EVENTS = { RINGING: 'ringing', TALKING: 'talking', MISSED: 'missed', ENDED: 'ended' };
const SHARE_KINDS = { URL: 'url', TEXT: 'text', FILE: 'file' };
const CONNECTION = { CONNECTED: 'connected', DISCONNECTED: 'disconnected' };

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * @description The data common to the events of a device.
 * @param {string} deviceKey - The Gladys external id.
 * @param {object} peer - The device.
 * @returns {object} Flat scalar data.
 */
const common = (deviceKey, peer) => ({ device: deviceKey, device_name: clip(peer.name, 100) });

export { TRIGGERS, SCENE_ACTIONS, CALL_EVENTS, SHARE_KINDS, CONNECTION, clip, common };
