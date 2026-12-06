# Gladys KDE Connect

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-kde-connect?sort=semver)](https://github.com/William-De71/gladys-kde-connect/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-kde-connect/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-kde-connect/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![KDE Connect pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) pour **KDE Connect** : Gladys devient un appareil de plus de votre réseau KDE Connect. Vos téléphones et ordinateurs (Android, iPhone, KDE, GNOME avec GSConnect, Windows, macOS) apportent leur présence, leur batterie, leurs appels et leurs notifications dans Gladys, et Gladys peut les faire sonner, leur envoyer des messages et leur proposer des commandes.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à KDE. Écrite d’après la référence du protocole du projet KDE Connect et le comportement de son appli Android (aucun code copié) ; la poignée de main a été vérifiée contre un vrai GSConnect (protocole 8), le reste contre de faux appareils parlant le protocole ; pas encore associée à un vrai téléphone.

## Fonctionnalités

- **Découverte** : Gladys capte les annonces de KDE Connect sur le réseau (mDNS `_kdeconnect._udp`, UDP port 1716) pour l’intégration ; ou saisissez l’adresse d’un appareil.
- **Association depuis Gladys** : ajouter un appareil dans Découvrir lui demande l’association ; acceptez sur l’appareil (même clé de vérification des deux côtés). Le supprimer le dissocie.
- **Un appareil Gladys par appareil KDE Connect** : présence sur le réseau, association, batterie et charge, signal et réseau mobile, appel, dernière notification, sonnerie.
- **Chiffré, local** : connexions TLS ouvertes par Gladys, certificat épinglé une fois associé, identité gardée dans `/data`.
- **6 déclencheurs**, **6 actions de scène** et **2 widgets** (ci-dessous), un bouton **Afficher les appareils**.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : Gladys capte les annonces, le conteneur de l’intégration ouvre des connexions TLS vers les appareils (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[conteneur gladys-kde-connect]
  I -- "appareils, états modifiés, événements de scène, widgets" --> G
  G -- "mDNS _kdeconnect._udp + UDP 1716 (scanNetwork)" --> P[Téléphones et ordinateurs]
  I -- "TCP 1716 + TLS : identité, association, paquets" --> P
  S[(/data/state.json)] -- "identité de Gladys, appareils associés" --> I
```

De l’association à une scène :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant P as Téléphone
  I->>G: scanNetwork mdns + udp-broadcast
  G-->>I: _kdeconnect._udp à 192.168.1.42:1716
  I->>P: TCP, identité, TLS (Gladys serveur), identités de nouveau
  I->>G: appareil découvert « Pixel 9 »
  U->>G: Découvrir, ajout du téléphone
  I->>P: kdeconnect.pair (clé ABCD1234)
  U->>P: accepte « Gladys souhaite s’associer »
  P-->>I: kdeconnect.pair true, puis batterie, notifications
  P-->>I: kdeconnect.telephony ringing
  I->>G: événement call_changed (ringing)
```

### Transport

Local uniquement : TCP et TLS sur le port 1716, ouverts par l’intégration (son conteneur n’est pas joignable depuis le réseau) ; découverte par Gladys, qui capte les annonces sur le réseau de l’hôte. Aucune donnée ne quitte votre réseau.

## Appareils et fonctionnalités

| Fonctionnalité        | Catégorie / type            | Quand l’appareil…                  |
| --------------------- | --------------------------- | ---------------------------------- |
| Sur le réseau         | `presence-sensor` / binaire | toujours                           |
| Association           | `text` / `text`             | toujours                           |
| Batterie              | `battery` / entier, %       | envoie sa batterie                 |
| En charge             | `battery` / charge          | envoie sa batterie                 |
| Signal                | `signal` / entier 0–4       | envoie sa connectivité             |
| Réseau mobile         | `text` / `text`             | envoie sa connectivité             |
| Appel                 | `text` / `text`             | envoie sa téléphonie               |
| Dernière notification | `text` / `text`             | envoie ses notifications           |
| Faire sonner          | `button` / push             | accepte « localiser le téléphone » |

## Déclencheurs, actions de scène et widgets

![Illustration générée des deux widgets : les appareils avec leur batterie et un bouton Faire sonner, et les dernières notifications — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                      | Usage                                                  |
| ----------- | ------------------------ | ------------------------------------------------------ |
| Déclencheur | `notification_received`  | Une nouvelle notification (appli, titre, texte)        |
| Déclencheur | `call_changed`           | Sonne, décroché, manqué, terminé (contact, numéro)     |
| Déclencheur | `ping_received`          | « Envoyer un ping » à Gladys : un bouton dans la poche |
| Déclencheur | `command_run`            | Une commande de Gladys lancée depuis l’appareil        |
| Déclencheur | `share_received`         | Un lien ou un texte partagé avec Gladys                |
| Déclencheur | `connection_changed`     | L’appareil arrive sur le réseau ou le quitte           |
| Action      | `ring_device`            | Localiser mon téléphone                                |
| Action      | `send_message`           | Une notification de KDE Connect sur l’appareil         |
| Action      | `open_url`, `share_text` | Ouvrir un lien, envoyer un texte                       |
| Action      | `run_command`            | Une commande d’un ordinateur                           |
| Action      | `mute_ringer`            | Couper la sonnerie de l’appel                          |
| Widget      | `devices`                | Présent ou absent, batterie, Faire sonner              |
| Widget      | `notifications`          | Les dernières notifications                            |

Exemples : quand le téléphone sonne → mettre la musique en pause ; quand la commande « Tout éteindre » est lancée depuis le téléphone → éteindre les lumières ; quand un téléphone quitte le réseau → armer l’alarme.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- KDE Connect (ou GSConnect) sur les appareils, sur le même réseau que Gladys.

## Installation

- **Depuis le store** : Intégrations → KDE Connect → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-kde-connect`.
- **Mode développeur** : lancez `npm start` avec les variables données par Gladys (voir Développement).

## Configuration

| Champ ou bouton                       | Défaut | Rôle                                                                 |
| ------------------------------------- | ------ | -------------------------------------------------------------------- |
| Nom de Gladys sur les appareils       | Gladys | Affiché dans KDE Connect (32 caractères au plus)                     |
| Trouver les appareils sur le réseau   | oui    | mDNS et UDP 1716, au démarrage, à chaque recherche, toutes les 5 min |
| Adresses des appareils (facultatif)   | —      | `192.168.1.42, 192.168.1.50:1716`                                    |
| Commandes proposées aux appareils     | —      | `Tout éteindre, Mode cinéma` : « Exécuter une commande »             |
| Partager le contenu des notifications | oui    | Titres, textes et appelants dans les scènes et widgets               |
| Langue des textes                     | auto   | Noms des fonctionnalités et états                                    |
| Afficher les appareils                | —      | Cherche les appareils, montre connexion et association               |

## Utilisation

1. Ouvrez KDE Connect sur le téléphone, puis **Découvrir** dans Gladys.
2. Ajoutez le téléphone, puis acceptez l’association sur celui-ci.
3. Ajoutez les widgets **Appareils KDE Connect** et **Notifications du téléphone** à un tableau de bord.
4. Écrivez vos scènes : présence, appels, notifications, vos propres commandes.

## Développement

```bash
npm install
npm test                       # node --test, de faux appareils sur 127.0.0.1 seulement
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (donnés par Gladys en mode développeur), et l’intégration lit `TZ` (première hypothèse de langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK. Un KDE Connect ou GSConnect lancé sur le même ordinateur répond sur `127.0.0.1:1716` : saisissez cette adresse pour le voir dans Découvrir.

Les tests couvrent le certificat autosigné, les outils du protocole et la clé de vérification, la vraie connexion contre un faux téléphone sur 127.0.0.1 (identités, TLS avec Gladys en serveur, épinglage, mauvais appareil, ancien protocole), les appareils (fonctionnalités selon les capacités, couples catégorie / type, états, contenus masqués), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK (découverte, association dans les deux sens, paquets, actions, présence, redémarrage). `test/structure.test.js` fige chaque clé stockée par les utilisateurs.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets exigent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le paquet `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys et de l’intégration, l’appareil et son appli KDE Connect, le résultat de « Afficher les appareils » et les journaux de l’intégration.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et ne changez aucun identifiant externe ni aucune clé stockée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les failles en privé. Les connexions sont chiffrées (TLS) et un appareil associé doit présenter le même certificat qu’à l’association. Seul un appareil ajouté dans Gladys peut s’associer ; ses notifications peuvent contenir des messages privés : désactivez « Partager le contenu des notifications » pour ne garder que le nom des applications. La clé privée de Gladys reste dans `/data/state.json` (mode 0600).

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (nom, commandes et « Afficher les appareils »), `discovery.png` (le téléphone trouvé), `pairing.png` (la demande d’association sur Android, 1080 × 2400), `device.png` (ses fonctionnalités), `scene.png` (mettre la musique en pause à un appel).

## Licence

[Apache License 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). KDE et KDE Connect sont des marques de KDE e.V., citées ici seulement pour dire avec quelle application l’intégration fonctionne. Merci à l’équipe de KDE Connect d’avoir documenté le protocole, et à la documentation et au SDK de Gladys.
