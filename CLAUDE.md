# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **KDE Connect**: a Node.js
service (Node 22+, ESM, no build step) that runs in its own sandboxed Docker
container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. Gladys joins the KDE Connect network as one more
device (protocol 8): it opens TCP + TLS connections (port 1716) to the phones
and computers, pairs with them and exchanges JSON packets. The container
cannot be reached nor receive broadcasts: Gladys captures the announcements
(mDNS `_kdeconnect._udp`, UDP broadcasts on port 1716) with `scanNetwork`,
and the integration always opens the connection, as the TLS _server_.
Protocol facts from the protocol reference of the KDE Connect project
(kdeconnect-meta, protocol.md), the Android app and GSConnect (GPL: facts
only, never their code). The handshake was checked against a real GSConnect;
pairing never tested with a real phone. Transport: local.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

Without a phone: the made-up phone of the tests (`test/helpers/phone.js`)
speaks the real protocol on 127.0.0.1. A KDE Connect or GSConnect running on
the same computer answers on `127.0.0.1:1716` (a pairing request shows up on
its desktop: only with the consent of its owner).

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); targets
                        (typed, /data, devices, discovery), connections, pairing
                        both ways, packets → states and scene events, the
                        10 s clock (retries, liveness probes, pairing timeout,
                        rediscovery), scene actions, widgets, Show the devices
src/link.js             one connection: TCP, identity in clear, TLS as the
                        server, identities again, pinning, packets
src/protocol.js         packet types, capabilities, identity, line reader
src/x509.js             RSA key and self-signed certificate (hand-written DER),
                        fingerprints, the pairing verification key
src/device.js           one Gladys device per KDE Connect device; features from
                        its capabilities; states
src/events.js           scene trigger and action keys, event data
src/widgets.js          devices and notifications widgets
src/state.js            /data/state.json: our identity (key!), the devices met
src/config.js           configuration (name, discovery, addresses, commands,
                        notification contents, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/phone.js   a made-up phone speaking the protocol on 127.0.0.1
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **The identity is forever.** `/data/state.json` holds our device id, key and
  certificate: a new one breaks every pairing. Never regenerate it on an
  error; the file stays 0600 and is never logged.
- **Pairing needs the user.** Only a device created in Gladys may pair: adding
  it sends the request, a request from a device not created is answered
  `pair: false`. Unpaired devices only exchange pairing packets. A paired
  device must show the pinned certificate (SHA-256), else the connection is
  dropped.
- **Gladys opens every connection.** Nothing listens in the container: no
  `listen`, no UDP socket. Discovery goes through `scanNetwork`.
- **Privacy.** "Share the content of notifications" off → titles, texts,
  contacts and numbers never reach scenes, states or widgets.
- **External ids are forever**, and so is every key users store: the device
  `ext:<selector>:device:<KDE Connect device id lower-case>`, the feature keys
  (`connected`, `pairing`, `battery`, `charging`, `signal`, `network`, `call`,
  `notification`, `ring`), feature `category` / `type` / `unit` / `min` /
  `max` / `step`, the keys of `config_schema`, `actions`, the widgets and their
  setting (`ring_device`), the widget button (`ring`), the scene triggers
  (fields, options, variables) and scene actions (fields, outputs), the keys
  of the commands offered (`commandKey` of their name). `test/structure.test.js`
  compares them to `test/fixtures/discovery.baseline.json`: never update the
  baseline to make a test pass without a documented migration.
- **`should_poll` stays false**: the devices push their packets; liveness is a
  battery request every minute, three unanswered (once it answered one) drop
  the connection; retries every 30 s with backoff, discovery every 5 min while
  a created device is missing.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Show the devices" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget budget**: 8 components, 1 status, 1 button, 8 cards.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **No copied code.** The protocol facts come from protocol.md and the
  behavior of the Android app and GSConnect.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; the only permissions are
  `network_discovery` `mdns` `_kdeconnect._udp` and `udp-broadcast` port 1716.
  Transport: `["local"]`.
- **CI smoke test.** `ci.yml` creates the identity in the Docker image and
  counts the features (9) and states (3) of a phone: update it with the
  features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (the made-up phone stays on
  127.0.0.1).
