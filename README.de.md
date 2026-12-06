# Gladys KDE Connect

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-kde-connect?sort=semver)](https://github.com/William-De71/gladys-kde-connect/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-kde-connect/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-kde-connect/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![KDE Connect für Gladys Assistant](cover.jpg)

Externe Integration von [Gladys Assistant](https://gladysassistant.com) für **KDE Connect**: Gladys wird ein weiteres Gerät deines KDE-Connect-Netzes. Deine Telefone und Computer (Android, iPhone, KDE, GNOME mit GSConnect, Windows, macOS) bringen ihre Anwesenheit, ihren Akku, ihre Anrufe und Benachrichtigungen in Gladys, und Gladys kann sie klingeln lassen, ihnen Nachrichten senden und ihnen Befehle anbieten.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit KDE verbunden. Geschrieben nach der Protokollreferenz des KDE-Connect-Projekts und dem Verhalten seiner Android-App (kein Code kopiert); der Handshake wurde gegen ein echtes GSConnect (Protokoll 8) geprüft, der Rest gegen erfundene Geräte, die das Protokoll sprechen; noch nicht mit einem echten Telefon gekoppelt.

## Funktionen

- **Suche**: Gladys liest die Ankündigungen von KDE Connect im Netzwerk mit (mDNS `_kdeconnect._udp`, UDP-Port 1716); oder gib die Adresse eines Geräts ein.
- **Kopplung aus Gladys**: Ein Gerät unter Entdecken hinzuzufügen, bittet es um Kopplung; nimm auf dem Gerät an (derselbe Prüfschlüssel auf beiden Seiten). Löschen hebt sie auf.
- **Ein Gladys-Gerät pro KDE-Connect-Gerät**: im Netzwerk (Anwesenheit), Kopplung, Akku und Laden, Mobilfunksignal und Netz, Anruf, letzte Benachrichtigung, Klingeln.
- **Verschlüsselt, lokal**: TLS-Verbindungen, von Gladys geöffnet, Zertifikat nach der Kopplung festgehalten, Identität in `/data`.
- **6 Szenenauslöser**, **6 Szenenaktionen** und **2 Dashboard-Widgets** (unten), eine Taste **Geräte anzeigen**.
- Vier Sprachen überall: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: Gladys liest die Ankündigungen mit, der Container der Integration öffnet TLS-Verbindungen zu den Geräten (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[Container gladys-kde-connect]
  I -- "Geräte, geänderte Zustände, Szenenereignisse, Widgets" --> G
  G -- "mDNS _kdeconnect._udp + UDP 1716 (scanNetwork)" --> P[Telefone und Computer]
  I -- "TCP 1716 + TLS: Identität, Kopplung, Pakete" --> P
  S[(/data/state.json)] -- "Identität von Gladys, gekoppelte Geräte" --> I
```

Von der Kopplung zu einer Szene:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant P as Telefon
  I->>G: scanNetwork mdns + udp-broadcast
  G-->>I: _kdeconnect._udp unter 192.168.1.42:1716
  I->>P: TCP, Identität, TLS (Gladys Server), Identitäten erneut
  I->>G: entdecktes Gerät „Pixel 9“
  U->>G: Entdecken, Telefon hinzufügen
  I->>P: kdeconnect.pair (Schlüssel ABCD1234)
  U->>P: nimmt „Gladys möchte koppeln“ an
  P-->>I: kdeconnect.pair true, dann Akku, Benachrichtigungen
  P-->>I: kdeconnect.telephony ringing
  I->>G: Ereignis call_changed (ringing)
```

### Transport

Nur lokal: TCP und TLS auf Port 1716, von der Integration geöffnet (ihr Container ist aus dem Netzwerk nicht erreichbar); Suche über Gladys, das die Ankündigungen im Netzwerk des Hosts mitliest. Keine Daten verlassen dein Netzwerk.

## Geräte und Funktionen

| Funktion                | Kategorie / Typ           | Wenn das Gerät…                 |
| ----------------------- | ------------------------- | ------------------------------- |
| Im Netzwerk             | `presence-sensor` / binär | immer                           |
| Kopplung                | `text` / `text`           | immer                           |
| Akku                    | `battery` / Ganzzahl, %   | seinen Akku sendet              |
| Lädt                    | `battery` / Laden         | seinen Akku sendet              |
| Signal                  | `signal` / Ganzzahl 0–4   | seine Konnektivität sendet      |
| Mobilfunknetz           | `text` / `text`           | seine Konnektivität sendet      |
| Anruf                   | `text` / `text`           | seine Telefonie sendet          |
| Letzte Benachrichtigung | `text` / `text`           | seine Benachrichtigungen sendet |
| Klingeln lassen         | `button` / push           | „Mein Telefon finden“ annimmt   |

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration der zwei Widgets: die Geräte mit ihrem Akku und einer Klingeltaste, und die letzten Benachrichtigungen — kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel                | Verwendung                                                |
| -------- | ------------------------ | --------------------------------------------------------- |
| Auslöser | `notification_received`  | Eine neue Benachrichtigung (App, Titel, Text)             |
| Auslöser | `call_changed`           | Klingelt, angenommen, verpasst, beendet (Kontakt, Nummer) |
| Auslöser | `ping_received`          | „Ping senden“ an Gladys: eine Taste in der Tasche         |
| Auslöser | `command_run`            | Ein Befehl von Gladys, auf dem Gerät ausgeführt           |
| Auslöser | `share_received`         | Ein Link oder Text, mit Gladys geteilt                    |
| Auslöser | `connection_changed`     | Das Gerät betritt oder verlässt das Netzwerk              |
| Aktion   | `ring_device`            | Mein Telefon finden                                       |
| Aktion   | `send_message`           | Eine KDE-Connect-Benachrichtigung auf dem Gerät           |
| Aktion   | `open_url`, `share_text` | Link öffnen, Text senden                                  |
| Aktion   | `run_command`            | Ein Befehl eines Computers                                |
| Aktion   | `mute_ringer`            | Klingeln des Anrufs stumm schalten                        |
| Widget   | `devices`                | Da oder weg, Akku, Klingeln                               |
| Widget   | `notifications`          | Die letzten Benachrichtigungen                            |

Beispiele: Wenn das Telefon klingelt → die Musik pausieren; wenn der Befehl „Alles aus“ auf dem Telefon ausgeführt wird → das Licht ausschalten; wenn ein Telefon das Netz verlässt → die Alarmanlage scharf schalten.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- KDE Connect (oder GSConnect) auf den Geräten, im selben Netzwerk wie Gladys.

## Installation

- **Aus dem Store**: Integrationen → KDE Connect → Installieren.
- **Über die Repository-URL**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-kde-connect`.
- **Entwicklermodus**: `npm start` mit den Variablen von Gladys starten (siehe Entwicklung).

## Konfiguration

| Feld oder Taste                      | Standard | Bedeutung                                                   |
| ------------------------------------ | -------- | ----------------------------------------------------------- |
| Name von Gladys auf den Geräten      | Gladys   | In KDE Connect angezeigt (höchstens 32 Zeichen)             |
| Geräte im Netzwerk finden            | ja       | mDNS und UDP 1716, beim Start, bei jeder Suche, alle 5 Min. |
| Geräteadressen (optional)            | —        | `192.168.1.42, 192.168.1.50:1716`                           |
| Befehle für die Geräte               | —        | `Alles aus, Kinomodus`: „Befehl ausführen“ auf den Geräten  |
| Inhalt der Benachrichtigungen teilen | ja       | Titel, Texte und Anrufer in Szenen und Widgets              |
| Sprache der Texte                    | auto     | Namen der Funktionen und Zustände                           |
| Geräte anzeigen                      | —        | Sucht die Geräte, zeigt Verbindung und Kopplung             |

## Verwendung

1. Öffne KDE Connect auf dem Telefon, dann **Entdecken** in Gladys.
2. Füge das Telefon hinzu und nimm die Kopplung darauf an.
3. Die Widgets **KDE-Connect-Geräte** und **Handy-Benachrichtigungen** zu einem Dashboard hinzufügen.
4. Szenen schreiben: Anwesenheit, Anrufe, Benachrichtigungen, eigene Befehle.

## Entwicklung

```bash
npm install
npm test                       # node --test, nur erfundene Geräte auf 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Vermutung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die SDK-Logs. Ein KDE Connect oder GSConnect auf demselben Computer antwortet auf `127.0.0.1:1716`: Gib diese Adresse ein, um es unter Entdecken zu sehen.

Die Tests decken das selbstsignierte Zertifikat, die Protokollhilfen und den Prüfschlüssel ab, die echte Verbindung gegen ein erfundenes Telefon auf 127.0.0.1 (Identitäten, TLS mit Gladys als Server, Zertifikatsbindung, falsches Gerät, altes Protokoll), die Geräte (Funktionen nach Fähigkeiten, Kategorie/Typ-Paare, Zustände, verborgene Inhalte), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK (Suche, Kopplung in beide Richtungen, Pakete, Aktionen, Anwesenheit, Neustart). `test/structure.test.js` friert jeden von Nutzern gespeicherten Schlüssel ein.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor vor 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird generiert, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Nutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die `v*`-Tags; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das `ghcr.io`-Paket öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, dem Gerät und seiner KDE-Connect-App, dem Ergebnis von „Geräte anzeigen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass jede externe ID und jeden gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Die Verbindungen sind verschlüsselt (TLS), und ein gekoppeltes Gerät muss dasselbe Zertifikat wie bei der Kopplung zeigen. Nur ein in Gladys hinzugefügtes Gerät kann koppeln; seine Benachrichtigungen können private Nachrichten enthalten: Schalte „Inhalt der Benachrichtigungen teilen“ aus, um nur die App-Namen zu behalten. Der private Schlüssel von Gladys bleibt in `/data/state.json` (Modus 0600).

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (Name, Befehle und „Geräte anzeigen“), `discovery.png` (das gefundene Telefon), `pairing.png` (die Kopplungsanfrage auf Android, 1080 × 2400), `device.png` (seine Funktionen), `scene.png` (Musik bei einem Anruf pausieren).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). KDE und KDE Connect sind Marken von KDE e.V., hier nur genannt, um zu sagen, mit welcher App die Integration funktioniert. Danke an das KDE-Connect-Team für die Dokumentation des Protokolls und an die Dokumentation und das SDK von Gladys.
