# KDE Connect

## Overview

This integration makes Gladys one more device of your **KDE Connect** network: the free app that links phones and computers on your local network (Android, iPhone, KDE Plasma, GNOME with GSConnect, Windows, macOS). Each paired device becomes a Gladys device: whether it is on the home network, its battery, its mobile signal, the call in progress and its last notification, and a button to ring it.

Typical uses: know who is home from their phone; ring a lost phone from the dashboard; react to a call or a notification (pause the music when the phone rings, flash a light for a message); a "Lights off" command in the KDE Connect app of your phone; share a link from your phone to Gladys; send a message to a computer.

Everything stays on your network: Gladys talks to the devices directly, with the protocol of KDE Connect (encrypted TLS connections). No account, no cloud.

## Prerequisites

- Gladys Assistant 5.3.0 or later.
- KDE Connect on each device: [KDE Connect](https://kdeconnect.kde.org/) for Android (Google Play or F-Droid), iPhone, Windows, macOS and KDE Plasma, or the GSConnect extension on GNOME.
- The devices on the same network as Gladys (Wi-Fi of the house). On Android 17 and later, KDE Connect must be allowed to use the local network.

## Configuration

1. **Name of Gladys on the devices**: how Gladys appears in KDE Connect ("Gladys" by default).
2. **Find the devices on the network**: on by default. Gladys listens to the announcements of KDE Connect (mDNS and UDP port 1716) at start-up, at each scan and every 5 minutes while a device is missing.
3. **Device addresses**: optional, when discovery does not find a device (another subnet, a network that blocks multicast): its IP address, port 1716 by default.
4. **Commands offered to the devices**: names separated by commas, for example `Lights off, Movie mode`. They appear in "Run command" in the KDE Connect app of the paired devices; running one triggers your scenes.
5. **Share the content of notifications**: on by default. Off, the scenes and the widget only get the name of the application (not the title, text or caller).
6. Press **Show the devices**: it looks for the devices and shows their connection and pairing.

## Usage

### Devices and pairing

Open KDE Connect on the device, then **Discover** in Gladys: the device appears with its name. **Add it**: Gladys asks it to pair, and the device shows a request "Gladys wants to pair": accept it. The **Pairing** feature shows a verification key, the same as on the device. A request sent from the device is accepted only once the device is added in Gladys. Deleting the device in Gladys unpairs it.

| Feature           | Meaning                                                    |
| ----------------- | ---------------------------------------------------------- |
| On the network    | Present: the device is connected to Gladys                 |
| Pairing           | Paired, waiting for your answer (with the key), not paired |
| Battery, Charging | %, and whether it charges (battery plugin)                 |
| Signal            | Mobile signal, 0 to 4, and the network ("5G · Orange")     |
| Call              | No call, ringing, in a call, with the caller               |
| Last notification | Application and title of the last notification             |
| Ring              | Rings the device loudly, even on silent (find my phone)    |

The features follow the plugins of the device: a computer has no signal; turn a plugin on in the KDE Connect app if a feature is missing, then update the device in Discover.

A phone that leaves the house is seen as away after up to 3 minutes (it stops answering); it is back as soon as it reconnects.

### Dashboard widgets

![Generated illustration of the two widgets: the devices with their battery and a Ring button, and the last notifications — not a screenshot](https://raw.githubusercontent.com/William-De71/gladys-kde-connect/main/docs/assets/widgets.en.png)

- **KDE Connect devices**: each device added, connected or away, with its battery; a **Ring** button for the device of the widget setting.
- **Phone notifications**: the last notifications received since Gladys started.

### Scenes

Triggers:

- **Notification received**: a new notification, filtered by device and application.
- **Call**: a call rings, is answered, missed or ends (contact and number).
- **Ping received**: "Send ping" to Gladys from the device: a button in your pocket.
- **Command run**: a command of the configuration, run from the device.
- **Shared to Gladys**: a link or a text shared to Gladys (Share → Gladys).
- **Device joins or leaves**: connected or disconnected.

Actions: **Ring a device**, **Send a message** (a notification of KDE Connect on the device), **Open a link**, **Share a text**, **Run a command of a computer** (those of its "Run command" settings), **Mute the ringer**.

Examples:

- When the phone rings → pause the music in the living room.
- When the command "Lights off" is run from the phone → turn off every light.
- When the phone of a child leaves the network after 10 pm → send a message.

### Transport

Local only: Gladys opens an encrypted connection (TCP and TLS, port 1716) to each device; the devices are found by their mDNS and UDP announcements, which Gladys captures on the network for the integration. Gladys keeps its identity (a key and a certificate) in its data: the pairing survives restarts. No data leaves your network.

## Troubleshooting

- **No device found**: open KDE Connect on the device (it announces itself when it starts), check that it is on the same network, or type its address in "Device addresses".
- **No pairing request on the device**: KDE Connect must be open and allowed to use the local network; delete the device in Gladys, then add it again from Discover.
- **"asked to pair: add it in Discover first"**: a pairing started from the device is refused until the device is added in Gladys.
- **A feature is missing**: turn the plugin on in the KDE Connect app (Battery, Notifications, Telephony, Find my phone…), then update the device in Discover.
- **The certificate of the device changed**: KDE Connect was reinstalled on it: delete the device in Gladys and add it again.
- To report a problem: the versions of Gladys and of the integration, the device and its KDE Connect app, the result of "Show the devices" and the logs of the integration (Integrations → KDE Connect).
