# KDE Connect

## Überblick

Diese Integration macht Gladys zu einem weiteren Gerät deines **KDE-Connect**-Netzes: der freien App, die Telefone und Computer im lokalen Netzwerk verbindet (Android, iPhone, KDE Plasma, GNOME mit GSConnect, Windows, macOS). Jedes gekoppelte Gerät wird zu einem Gladys-Gerät: ob es im Heimnetz ist, sein Akku, sein Mobilfunksignal, der laufende Anruf und seine letzte Benachrichtigung, und eine Taste, um es klingeln zu lassen.

Typische Anwendungen: anhand des Telefons wissen, wer zu Hause ist; ein verlegtes Telefon vom Dashboard aus klingeln lassen; auf einen Anruf oder eine Benachrichtigung reagieren (Musik pausieren, wenn das Telefon klingelt, eine Lampe bei einer Nachricht blinken lassen); ein Befehl „Alles aus“ in der KDE-Connect-App des Telefons; einen Link vom Telefon an Gladys teilen; einem Computer eine Nachricht senden.

Alles bleibt in deinem Netzwerk: Gladys spricht direkt mit den Geräten, mit dem Protokoll von KDE Connect (verschlüsselte TLS-Verbindungen). Kein Konto, keine Cloud.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- KDE Connect auf jedem Gerät: [KDE Connect](https://kdeconnect.kde.org/) für Android (Google Play oder F-Droid), iPhone, Windows, macOS und KDE Plasma, oder die Erweiterung GSConnect unter GNOME.
- Die Geräte im selben Netzwerk wie Gladys (das WLAN des Hauses). Ab Android 17 muss KDE Connect das lokale Netzwerk nutzen dürfen.

## Konfiguration

1. **Name von Gladys auf den Geräten**: wie Gladys in KDE Connect erscheint (standardmäßig „Gladys“).
2. **Geräte im Netzwerk finden**: standardmäßig an. Gladys hört auf die Ankündigungen von KDE Connect (mDNS und UDP-Port 1716) beim Start, bei jeder Suche und alle 5 Minuten, solange ein Gerät fehlt.
3. **Geräteadressen**: optional, wenn die Suche ein Gerät nicht findet (anderes Subnetz, ein Netz, das Multicast blockiert): seine IP-Adresse, standardmäßig Port 1716.
4. **Befehle für die Geräte**: Namen durch Kommas getrennt, zum Beispiel `Alles aus, Kinomodus`. Sie erscheinen unter „Befehl ausführen“ in der KDE-Connect-App der gekoppelten Geräte; einen auszuführen löst deine Szenen aus.
5. **Inhalt der Benachrichtigungen teilen**: standardmäßig an. Ist es aus, erhalten Szenen und Widget nur den Namen der App (weder Titel noch Text noch Anrufer).
6. Drücke **Geräte anzeigen**: Die Integration sucht die Geräte und zeigt Verbindung und Kopplung jedes Geräts.

## Verwendung

### Geräte und Kopplung

Öffne KDE Connect auf dem Gerät, dann **Entdecken** in Gladys: Das Gerät erscheint mit seinem Namen. **Füge es hinzu**: Gladys bittet um Kopplung, und das Gerät zeigt eine Anfrage „Gladys möchte koppeln“: nimm sie an. Die Funktion **Kopplung** zeigt einen Prüfschlüssel, denselben wie auf dem Gerät. Eine vom Gerät gesendete Anfrage wird erst angenommen, wenn das Gerät in Gladys hinzugefügt ist. Das Gerät in Gladys zu löschen, hebt die Kopplung auf.

| Funktion                | Bedeutung                                                            |
| ----------------------- | -------------------------------------------------------------------- |
| Im Netzwerk             | Anwesend: Das Gerät ist mit Gladys verbunden                         |
| Kopplung                | Gekoppelt, wartet auf deine Antwort (mit Schlüssel), nicht gekoppelt |
| Akku, Lädt              | %, und ob es lädt (Akku-Plugin)                                      |
| Signal                  | Mobilfunksignal, 0 bis 4, und das Netz („5G · Telekom“)              |
| Anruf                   | Kein Anruf, klingelt, im Gespräch, mit Anrufer                       |
| Letzte Benachrichtigung | App und Titel der letzten Benachrichtigung                           |
| Klingeln lassen         | Lässt das Gerät laut klingeln, auch stumm geschaltet                 |

Die Funktionen folgen den Plugins des Geräts: Ein Computer hat kein Signal; aktiviere ein Plugin in der KDE-Connect-App, wenn eine Funktion fehlt, und aktualisiere dann das Gerät unter Entdecken.

Ein Telefon, das das Haus verlässt, gilt nach höchstens 3 Minuten als abwesend (es antwortet nicht mehr); es ist zurück, sobald es sich wieder verbindet.

### Dashboard-Widgets

![Generierte Illustration der zwei Widgets: die Geräte mit ihrem Akku und einer Klingeltaste, und die letzten Benachrichtigungen — kein Screenshot](https://raw.githubusercontent.com/William-De71/gladys-kde-connect/main/docs/assets/widgets.de.png)

- **KDE-Connect-Geräte**: jedes hinzugefügte Gerät, verbunden oder abwesend, mit seinem Akku; eine Taste **Klingeln** für das Gerät der Widget-Einstellung.
- **Handy-Benachrichtigungen**: die letzten seit dem Start von Gladys erhaltenen Benachrichtigungen.

### Szenen

Auslöser:

- **Benachrichtigung erhalten**: eine neue Benachrichtigung, gefiltert nach Gerät und App.
- **Anruf**: Ein Anruf klingelt, wird angenommen, verpasst oder endet (Kontakt und Nummer).
- **Ping erhalten**: „Ping senden“ an Gladys vom Gerät: eine Taste in der Tasche.
- **Befehl ausgeführt**: ein Befehl der Konfiguration, auf dem Gerät ausgeführt.
- **Mit Gladys geteilt**: ein Link oder Text, mit Gladys geteilt (Teilen → Gladys).
- **Gerät kommt oder geht**: verbunden oder getrennt.

Aktionen: **Gerät klingeln lassen**, **Nachricht senden** (eine KDE-Connect-Benachrichtigung auf dem Gerät), **Link öffnen**, **Text teilen**, **Befehl eines Computers ausführen** (die seiner Einstellungen „Befehl ausführen“), **Klingelton stumm**.

Beispiele:

- Wenn das Telefon klingelt → die Musik im Wohnzimmer pausieren.
- Wenn der Befehl „Alles aus“ auf dem Telefon ausgeführt wird → alle Lichter ausschalten.
- Wenn das Telefon eines Kindes nach 22 Uhr das Netz verlässt → eine Nachricht senden.

### Transport

Nur lokal: Gladys öffnet zu jedem Gerät eine verschlüsselte Verbindung (TCP und TLS, Port 1716); die Geräte werden über ihre mDNS- und UDP-Ankündigungen gefunden, die Gladys für die Integration im Netzwerk mitliest. Gladys behält seine Identität (einen Schlüssel und ein Zertifikat) in seinen Daten: Die Kopplung übersteht Neustarts. Keine Daten verlassen dein Netzwerk.

## Fehlerbehebung

- **Kein Gerät gefunden**: Öffne KDE Connect auf dem Gerät (es kündigt sich beim Start an), prüfe, dass es im selben Netzwerk ist, oder gib seine Adresse unter „Geräteadressen“ ein.
- **Keine Kopplungsanfrage auf dem Gerät**: KDE Connect muss geöffnet sein und das lokale Netzwerk nutzen dürfen; lösche das Gerät in Gladys und füge es unter Entdecken erneut hinzu.
- **„wollte koppeln: Füge es zuerst unter Entdecken hinzu“**: Eine vom Gerät begonnene Kopplung wird abgelehnt, solange das Gerät nicht in Gladys hinzugefügt ist.
- **Eine Funktion fehlt**: Aktiviere das Plugin in der KDE-Connect-App (Akku, Benachrichtigungen, Telefonie, Mein Telefon finden…) und aktualisiere dann das Gerät unter Entdecken.
- **Das Zertifikat des Geräts hat sich geändert**: KDE Connect wurde darauf neu installiert: Lösche das Gerät in Gladys und füge es erneut hinzu.
- Um ein Problem zu melden: die Versionen von Gladys und der Integration, das Gerät und seine KDE-Connect-App, das Ergebnis von „Geräte anzeigen“ und die Logs der Integration (Integrationen → KDE Connect).
