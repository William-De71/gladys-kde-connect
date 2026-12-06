# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-06

### Added

- KDE Connect on your local network: Gladys joins as one more device (Android, iPhone, KDE, GNOME with GSConnect, Windows, macOS), found by mDNS and UDP announcements captured by Gladys or by a typed address, over encrypted TLS connections (protocol 8); a "Show the devices" button.
- Pairing from Gladys: adding a device asks it to pair (verification key shown); a request from a device is accepted only once it is added; deleting it unpairs; the certificate is pinned and the identity of Gladys kept in /data.
- One Gladys device per KDE Connect device, with the features its plugins allow: on the network (presence), pairing, battery, charging, mobile signal and network, call, last notification, ring.
- Scene triggers: notification received, call (ringing, answered, missed, ended), ping received, a command of Gladys run from the device, a link or text shared to Gladys, device joins or leaves.
- Scene actions: ring a device, send a message, open a link, share a text, run a command of a computer, mute the ringer.
- Dashboard widgets: the devices (at home or away, battery, Ring button) and the last notifications; "Share the content of notifications" can keep only the application names.
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-kde-connect/releases/tag/v0.1.0
