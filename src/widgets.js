// -----------------------------------------------------------------------------
// Dashboard widgets, built from what the integration already knows (no
// packet sent while building):
//
//   - devices:       the devices created in Gladys, connected or away, with
//                    their battery; a button that rings the device of the
//                    setting `ring_device` (find my phone);
//   - notifications: the last notifications of the paired devices (the
//                    application only when "Share the content of
//                    notifications" is off).
//
// The content stays within the budget of the core (8 components, 1 focal, 1
// status, 4 buttons) and every text exists in the four languages
// (test/app.test.js runs validateWidgetContent on them).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { TYPES } from './protocol.js';
import { t } from './i18n.js';

const WIDGETS = { DEVICES: 'devices', NOTIFICATIONS: 'notifications' };
const WIDGET_ACTIONS = { RING: 'ring' };
const TTL = { DEVICES: 60, NOTIFICATIONS: 60 };
const MAX_ROWS = 10;
const MAX_CARDS = 8;

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @returns {object} The content.
 */
const messageContent = (text) => ({
  ttl_seconds: 60,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description What the row of a device says.
 * @param {object} peer - The device.
 * @param {string} language - The language.
 * @returns {string} The value.
 */
function rowValue(peer, language) {
  if (!peer.paired) return t('row_not_paired', language);
  if (!peer.connected) return t('row_away', language);
  const charge = peer.battery?.charge;
  if (Number.isFinite(charge) && charge >= 0) {
    return t(peer.battery.charging ? 'row_battery_charging' : 'row_battery', language, {
      charge: Math.round(charge),
    });
  }
  return t('row_connected', language);
}

/**
 * @description The devices widget.
 * @param {object} options - Options.
 * @param {object[]} options.peers - The devices created in Gladys.
 * @param {string|null} options.ringKey - The device of the Ring button.
 * @param {Function} options.keyOf - `(peer) => external id`.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildDevicesWidget({ peers, ringKey, keyOf, language }) {
  if (peers.length === 0) return messageContent(t('widgetNoDevice', language));
  const components = [
    {
      type: 'status',
      items: peers.slice(0, MAX_ROWS).map((peer) => ({
        label: peer.name.slice(0, 40),
        value: rowValue(peer, language).slice(0, 40),
        color: !peer.paired
          ? WIDGET_COLORS.WARNING
          : !peer.connected
            ? WIDGET_COLORS.NEUTRAL
            : peer.battery?.charge >= 0 && peer.battery.charge <= 15 && !peer.battery.charging
              ? WIDGET_COLORS.DANGER
              : WIDGET_COLORS.SUCCESS,
      })),
    },
  ];
  const ringing = peers.find((peer) => keyOf(peer) === ringKey);
  if (ringing?.paired && ringing.connected && ringing.incoming.includes(TYPES.FIND_MY_PHONE)) {
    components.push({
      type: 'button',
      label: t('buttonRing', language, { device: ringing.name }).slice(0, 24),
      icon: 'bell',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.RING, params: { device: keyOf(ringing) } },
    });
  } else if (ringing) {
    components.push({
      type: 'text',
      variant: 'caption',
      text: t('widgetCannotRing', language, { device: ringing.name }).slice(0, 80),
    });
  }
  return { ttl_seconds: TTL.DEVICES, components };
}

/**
 * @description The notifications widget.
 * @param {object} options - Options.
 * @param {object[]} options.notifications - The last ones, newest first.
 * @param {boolean} options.content - Titles and texts shared.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildNotificationsWidget({ notifications, content, language }) {
  if (notifications.length === 0) return messageContent(t('widgetNoNotification', language));
  return {
    ttl_seconds: TTL.NOTIFICATIONS,
    components: [
      {
        type: 'card-list',
        display: 'list',
        // The date takes the place of the subtitle in a card list, and the
        // description only opens on a tap: the title of the notification (or
        // its application) is the title, the application a badge, the
        // device and the text behind the tap.
        items: notifications.slice(0, MAX_CARDS).map((entry) => {
          const shown = content && entry.title;
          const description = [entry.device, content ? entry.text : '']
            .filter(Boolean)
            .join(' — ')
            .slice(0, 300);
          return {
            title: (shown ? entry.title : entry.app || '?').slice(0, 60),
            ...(shown && entry.app
              ? { badge: { text: entry.app.slice(0, 16), color: WIDGET_COLORS.INFO } }
              : {}),
            ...(description ? { description } : {}),
            date: new Date(entry.at).toISOString(),
          };
        }),
      },
    ],
  };
}

export { WIDGETS, WIDGET_ACTIONS, TTL, buildDevicesWidget, buildNotificationsWidget };
