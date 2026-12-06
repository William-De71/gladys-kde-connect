# KDE Connect

## Présentation

Cette intégration fait de Gladys un appareil de plus de votre réseau **KDE Connect** : l’application libre qui relie téléphones et ordinateurs sur votre réseau local (Android, iPhone, KDE Plasma, GNOME avec GSConnect, Windows, macOS). Chaque appareil associé devient un appareil Gladys : présence sur le réseau de la maison, batterie, signal mobile, appel en cours et dernière notification, et un bouton pour le faire sonner.

Usages typiques : savoir qui est à la maison grâce à son téléphone ; faire sonner un téléphone égaré depuis le tableau de bord ; réagir à un appel ou à une notification (mettre la musique en pause quand le téléphone sonne, faire clignoter une lampe pour un message) ; une commande « Tout éteindre » dans l’appli KDE Connect du téléphone ; partager un lien du téléphone vers Gladys ; envoyer un message à un ordinateur.

Tout reste sur votre réseau : Gladys dialogue directement avec les appareils, avec le protocole de KDE Connect (connexions chiffrées TLS). Ni compte, ni cloud.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- KDE Connect sur chaque appareil : [KDE Connect](https://kdeconnect.kde.org/) pour Android (Google Play ou F-Droid), iPhone, Windows, macOS et KDE Plasma, ou l’extension GSConnect sous GNOME.
- Les appareils sur le même réseau que Gladys (le Wi-Fi de la maison). Sous Android 17 et plus, KDE Connect doit être autorisé à utiliser le réseau local.

## Configuration

1. **Nom de Gladys sur les appareils** : le nom de Gladys dans KDE Connect (« Gladys » par défaut).
2. **Trouver les appareils sur le réseau** : activé par défaut. Gladys écoute les annonces de KDE Connect (mDNS et UDP port 1716) au démarrage, à chaque recherche et toutes les 5 minutes tant qu’un appareil manque.
3. **Adresses des appareils** : facultatif, si la découverte ne trouve pas un appareil (autre sous-réseau, réseau qui bloque le multicast) : son adresse IP, port 1716 par défaut.
4. **Commandes proposées aux appareils** : des noms séparés par des virgules, par exemple `Tout éteindre, Mode cinéma`. Elles apparaissent dans « Exécuter une commande » de l’appli KDE Connect des appareils associés ; en lancer une déclenche vos scènes.
5. **Partager le contenu des notifications** : activé par défaut. Désactivé, les scènes et le widget ne reçoivent que le nom de l’application (ni titre, ni texte, ni appelant).
6. Appuyez sur **Afficher les appareils** : la recherche est lancée, puis la connexion et l’association de chaque appareil s’affichent.

## Utilisation

### Appareils et association

Ouvrez KDE Connect sur l’appareil, puis **Découvrir** dans Gladys : l’appareil apparaît avec son nom. **Ajoutez-le** : Gladys lui demande l’association, et l’appareil affiche une demande « Gladys souhaite s’associer » : acceptez-la. La fonctionnalité **Association** affiche une clé de vérification, la même que sur l’appareil. Une demande envoyée depuis l’appareil n’est acceptée qu’une fois l’appareil ajouté dans Gladys. Supprimer l’appareil dans Gladys le dissocie.

| Fonctionnalité        | Signification                                                   |
| --------------------- | --------------------------------------------------------------- |
| Sur le réseau         | Présence : l’appareil est connecté à Gladys                     |
| Association           | Associé, en attente de votre réponse (avec la clé), non associé |
| Batterie, En charge   | %, et s’il charge (plugin batterie)                             |
| Signal                | Signal mobile, 0 à 4, et le réseau (« 5G · Orange »)            |
| Appel                 | Aucun appel, sonne, en communication, avec l’appelant           |
| Dernière notification | Application et titre de la dernière notification                |
| Faire sonner          | Fait sonner l’appareil fort, même en silencieux                 |

Les fonctionnalités suivent les plugins de l’appareil : un ordinateur n’a pas de signal ; activez un plugin dans l’appli KDE Connect s’il manque une fonctionnalité, puis mettez à jour l’appareil dans Découvrir.

Un téléphone qui quitte la maison est vu absent au bout de 3 minutes au plus (il ne répond plus) ; il revient dès qu’il se reconnecte.

### Widgets du tableau de bord

![Illustration générée des deux widgets : les appareils avec leur batterie et un bouton Faire sonner, et les dernières notifications — pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-kde-connect/main/docs/assets/widgets.fr.png)

- **Appareils KDE Connect** : chaque appareil ajouté, connecté ou absent, avec sa batterie ; un bouton **Faire sonner** pour l’appareil du réglage du widget.
- **Notifications du téléphone** : les dernières notifications reçues depuis le démarrage de Gladys.

### Scènes

Déclencheurs :

- **Notification reçue** : une nouvelle notification, filtrée par appareil et application.
- **Appel** : un appel sonne, est décroché, manqué ou se termine (contact et numéro).
- **Ping reçu** : « Envoyer un ping » à Gladys depuis l’appareil : un bouton dans votre poche.
- **Commande exécutée** : une commande de la configuration, lancée depuis l’appareil.
- **Partagé avec Gladys** : un lien ou un texte partagé avec Gladys (Partager → Gladys).
- **Appareil arrivé ou parti** : connecté ou déconnecté.

Actions : **Faire sonner un appareil**, **Envoyer un message** (une notification de KDE Connect sur l’appareil), **Ouvrir un lien**, **Partager un texte**, **Lancer une commande d’un ordinateur** (celles de ses réglages « Exécuter une commande »), **Couper la sonnerie**.

Exemples :

- Quand le téléphone sonne → mettre la musique du salon en pause.
- Quand la commande « Tout éteindre » est lancée depuis le téléphone → éteindre toutes les lumières.
- Quand le téléphone d’un enfant quitte le réseau après 22 h → envoyer un message.

### Transport

Local uniquement : Gladys ouvre une connexion chiffrée (TCP et TLS, port 1716) vers chaque appareil ; les appareils sont trouvés par leurs annonces mDNS et UDP, que Gladys capte sur le réseau pour l’intégration. Gladys garde son identité (une clé et un certificat) dans ses données : l’association survit aux redémarrages. Aucune donnée ne quitte votre réseau.

## Dépannage

- **Aucun appareil trouvé** : ouvrez KDE Connect sur l’appareil (il s’annonce à son démarrage), vérifiez qu’il est sur le même réseau, ou saisissez son adresse dans « Adresses des appareils ».
- **Pas de demande d’association sur l’appareil** : KDE Connect doit être ouvert et autorisé à utiliser le réseau local ; supprimez l’appareil dans Gladys puis rajoutez-le depuis Découvrir.
- **« a demandé l’association : ajoutez-le d’abord dans Découvrir »** : une association lancée depuis l’appareil est refusée tant que l’appareil n’est pas ajouté dans Gladys.
- **Une fonctionnalité manque** : activez le plugin dans l’appli KDE Connect (Batterie, Notifications, Téléphonie, Localiser mon téléphone…), puis mettez à jour l’appareil dans Découvrir.
- **Le certificat de l’appareil a changé** : KDE Connect y a été réinstallé : supprimez l’appareil dans Gladys et rajoutez-le.
- Pour signaler un problème : les versions de Gladys et de l’intégration, l’appareil et son appli KDE Connect, le résultat de « Afficher les appareils » et les journaux de l’intégration (Intégrations → KDE Connect).
