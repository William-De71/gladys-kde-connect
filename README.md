# Gladys KDE Connect

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-kde-connect?sort=semver)](https://github.com/William-De71/gladys-kde-connect/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-kde-connect/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-kde-connect/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![KDE Connect for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for **KDE Connect**: Gladys becomes one more device of your KDE Connect network, so your phones and computers (Android, iPhone, KDE, GNOME with GSConnect, Windows, macOS) bring their presence, battery, calls and notifications into Gladys, and Gladys can ring them, send them messages and offer them commands.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with KDE. Written from the protocol reference of the KDE Connect project and the behavior of its Android app (no code copied); the handshake was checked against a real GSConnect (protocol 8), the rest against made-up devices speaking the protocol; not yet paired with a real phone.

## Features

- **Discovery**: Gladys captures the announcements of KDE Connect on the network (mDNS `_kdeconnect._udp`, UDP port 1716) for the integration; or type the address of a device.
- **Pairing from Gladys**: adding a device in Discover asks it to pair; accept on the device (same verification key on both). Deleting it unpairs.
- **One Gladys device per KDE Connect device**: on the network (presence), pairing, battery and charging, mobile signal and network, call, last notification, ring.
- **Encrypted, local**: TLS connections opened by Gladys, certificate pinned once paired, identity kept in `/data`.
- **6 scene triggers**, **6 scene actions** and **2 dashboard widgets** (below), a **Show the devices** button.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: Gladys captures the announcements, the integration container opens TLS connections to the devices (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-kde-connect container]
  I -- "devices, changed states, scene events, widgets" --> G
  G -- "mDNS _kdeconnect._udp + UDP 1716 (scanNetwork)" --> P[Phones and computers]
  I -- "TCP 1716 + TLS: identity, pairing, packets" --> P
  S[(/data/state.json)] -- "identity of Gladys, devices paired" --> I
```

From the pairing to a scene:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant P as Phone
  I->>G: scanNetwork mdns + udp-broadcast
  G-->>I: _kdeconnect._udp at 192.168.1.42:1716
  I->>P: TCP, identity, TLS (Gladys server), identities again
  I->>G: discovered device "Pixel 9"
  U->>G: Discover, add the phone
  I->>P: kdeconnect.pair (key ABCD1234)
  U->>P: accept "Gladys wants to pair"
  P-->>I: kdeconnect.pair true, then battery, notifications
  P-->>I: kdeconnect.telephony ringing
  I->>G: event call_changed (ringing)
```

### Transport

Local only: TCP and TLS on port 1716, opened by the integration (its container cannot be reached from the network); discovery through Gladys, which captures the announcements on the host network. No data leaves your network.

## Devices and features

| Feature           | Category / type            | When the device…        |
| ----------------- | -------------------------- | ----------------------- |
| On the network    | `presence-sensor` / binary | always                  |
| Pairing           | `text` / `text`            | always                  |
| Battery           | `battery` / integer, %     | sends its battery       |
| Charging          | `battery` / charging       | sends its battery       |
| Signal            | `signal` / integer 0–4     | sends its connectivity  |
| Mobile network    | `text` / `text`            | sends its connectivity  |
| Call              | `text` / `text`            | sends its telephony     |
| Last notification | `text` / `text`            | sends its notifications |
| Ring              | `button` / push            | accepts find-my-phone   |

## Scene triggers, actions and widgets

![Generated illustration of the two widgets: the devices with their battery and a Ring button, and the last notifications — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                      | Use                                                |
| ------- | ------------------------ | -------------------------------------------------- |
| Trigger | `notification_received`  | A new notification (app, title, text)              |
| Trigger | `call_changed`           | Ringing, answered, missed, ended (contact, number) |
| Trigger | `ping_received`          | "Send ping" to Gladys: a button in your pocket     |
| Trigger | `command_run`            | A command of Gladys run from the device            |
| Trigger | `share_received`         | A link or a text shared to Gladys                  |
| Trigger | `connection_changed`     | The device joins or leaves the network             |
| Action  | `ring_device`            | Find my phone                                      |
| Action  | `send_message`           | A notification of KDE Connect on the device        |
| Action  | `open_url`, `share_text` | Open a link, send a text                           |
| Action  | `run_command`            | A command of a computer                            |
| Action  | `mute_ringer`            | Silence the call ringing                           |
| Widget  | `devices`                | At home or away, battery, Ring                     |
| Widget  | `notifications`          | The last notifications                             |

Examples: when the phone rings → pause the music; when the command "Lights off" is run from the phone → turn the lights off; when a phone leaves the network → arm the alarm.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- KDE Connect (or GSConnect) on the devices, on the same network as Gladys.

## Installation

- **From the store**: Integrations → KDE Connect → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-kde-connect`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button                    | Default | Meaning                                                |
| ---------------------------------- | ------- | ------------------------------------------------------ |
| Name of Gladys on the devices      | Gladys  | Shown in KDE Connect (32 characters at most)           |
| Find the devices on the network    | yes     | mDNS and UDP 1716, at start-up, each scan, every 5 min |
| Device addresses (optional)        | —       | `192.168.1.42, 192.168.1.50:1716`                      |
| Commands offered to the devices    | —       | `Lights off, Movie mode`: "Run command" on the devices |
| Share the content of notifications | yes     | Titles, texts and callers in scenes and widgets        |
| Language of the texts              | auto    | Feature names and states                               |
| Show the devices                   | —       | Looks for the devices, shows connection and pairing    |

## Usage

1. Open KDE Connect on the phone, then **Discover** in Gladys.
2. Add the phone, then accept the pairing on it.
3. Add the **KDE Connect devices** and **Phone notifications** widgets to a dashboard.
4. Write your scenes: presence, calls, notifications, your own commands.

## Development

```bash
npm install
npm test                       # node --test, made-up devices on 127.0.0.1 only
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs. A KDE Connect or GSConnect running on the same computer answers on `127.0.0.1:1716`: type that address to see it in Discover.

The tests cover the self-signed certificate, the protocol helpers and the verification key, the real connection against a made-up phone on 127.0.0.1 (identities, TLS with Gladys as the server, pinning, a wrong device, an old protocol), the devices (features following the capabilities, category / type pairs, states, hidden contents), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK (discovery, pairing both ways, packets, actions, presence, a restart). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the device and its KDE Connect app, the result of "Show the devices" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The connections are encrypted (TLS) and a paired device must show the same certificate as at pairing. Only a device added in Gladys can pair; its notifications can carry private messages: turn "Share the content of notifications" off to keep only the application names. The private key of Gladys stays in `/data/state.json` (mode 0600).

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (name, commands and "Show the devices"), `discovery.png` (the phone found), `pairing.png` (the pairing request on Android, 1080 × 2400), `device.png` (its features), `scene.png` (pause the music on a call).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). KDE and KDE Connect are trademarks of KDE e.V., named here only to say which app the integration works with. Thanks to the KDE Connect team for documenting the protocol, and to the Gladys documentation and SDK.
