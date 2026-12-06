# Gladys KDE Connect

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-kde-connect?sort=semver)](https://github.com/William-De71/gladys-kde-connect/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-kde-connect/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-kde-connect/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![KDE Connect para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para **KDE Connect**: Gladys se convierte en un dispositivo más de su red KDE Connect. Sus teléfonos y ordenadores (Android, iPhone, KDE, GNOME con GSConnect, Windows, macOS) llevan a Gladys su presencia, batería, llamadas y notificaciones, y Gladys puede hacerlos sonar, enviarles mensajes y ofrecerles órdenes.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin afiliación con KDE. Escrita según la referencia del protocolo del proyecto KDE Connect y el comportamiento de su app Android (sin copiar código); el apretón de manos se comprobó contra un GSConnect real (protocolo 8), el resto contra dispositivos inventados que hablan el protocolo; todavía no vinculada con un teléfono real.

## Funciones

- **Búsqueda**: Gladys capta los anuncios de KDE Connect en la red (mDNS `_kdeconnect._udp`, UDP puerto 1716) para la integración; o escriba la dirección de un dispositivo.
- **Vinculación desde Gladys**: añadir un dispositivo en Descubrir le pide la vinculación; acéptela en el dispositivo (la misma clave de verificación en ambos). Eliminarlo lo desvincula.
- **Un dispositivo de Gladys por dispositivo KDE Connect**: en la red (presencia), vinculación, batería y carga, señal y red móvil, llamada, última notificación, timbre.
- **Cifrado, local**: conexiones TLS abiertas por Gladys, certificado fijado tras la vinculación, identidad guardada en `/data`.
- **6 disparadores**, **6 acciones de escena** y **2 widgets** (abajo), un botón **Mostrar los dispositivos**.
- Cuatro idiomas en todo: inglés, francés, alemán, español.

## Funcionamiento

![Arquitectura: Gladys capta los anuncios, el contenedor de la integración abre conexiones TLS con los dispositivos (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[contenedor gladys-kde-connect]
  I -- "dispositivos, estados cambiados, eventos de escena, widgets" --> G
  G -- "mDNS _kdeconnect._udp + UDP 1716 (scanNetwork)" --> P[Teléfonos y ordenadores]
  I -- "TCP 1716 + TLS: identidad, vinculación, paquetes" --> P
  S[(/data/state.json)] -- "identidad de Gladys, dispositivos vinculados" --> I
```

De la vinculación a una escena:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant P as Teléfono
  I->>G: scanNetwork mdns + udp-broadcast
  G-->>I: _kdeconnect._udp en 192.168.1.42:1716
  I->>P: TCP, identidad, TLS (Gladys servidor), identidades de nuevo
  I->>G: dispositivo descubierto «Pixel 9»
  U->>G: Descubrir, añadir el teléfono
  I->>P: kdeconnect.pair (clave ABCD1234)
  U->>P: acepta «Gladys quiere vincularse»
  P-->>I: kdeconnect.pair true, luego batería, notificaciones
  P-->>I: kdeconnect.telephony ringing
  I->>G: evento call_changed (ringing)
```

### Transporte

Solo local: TCP y TLS en el puerto 1716, abiertos por la integración (su contenedor no es accesible desde la red); búsqueda a través de Gladys, que capta los anuncios en la red del anfitrión. Ningún dato sale de su red.

## Dispositivos y funciones

| Función             | Categoría / tipo            | Cuando el dispositivo…         |
| ------------------- | --------------------------- | ------------------------------ |
| En la red           | `presence-sensor` / binario | siempre                        |
| Vinculación         | `text` / `text`             | siempre                        |
| Batería             | `battery` / entero, %       | envía su batería               |
| Cargando            | `battery` / carga           | envía su batería               |
| Señal               | `signal` / entero 0–4       | envía su conectividad          |
| Red móvil           | `text` / `text`             | envía su conectividad          |
| Llamada             | `text` / `text`             | envía su telefonía             |
| Última notificación | `text` / `text`             | envía sus notificaciones       |
| Hacer sonar         | `button` / push             | acepta «encontrar mi teléfono» |

## Disparadores, acciones de escena y widgets

![Ilustración generada de los dos widgets: los dispositivos con su batería y un botón Hacer sonar, y las últimas notificaciones — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                    | Uso                                                        |
| ---------- | ------------------------ | ---------------------------------------------------------- |
| Disparador | `notification_received`  | Una nueva notificación (app, título, texto)                |
| Disparador | `call_changed`           | Sonando, contestada, perdida, terminada (contacto, número) |
| Disparador | `ping_received`          | «Enviar ping» a Gladys: un botón en el bolsillo            |
| Disparador | `command_run`            | Una orden de Gladys ejecutada desde el dispositivo         |
| Disparador | `share_received`         | Un enlace o un texto compartido con Gladys                 |
| Disparador | `connection_changed`     | El dispositivo entra en la red o sale de ella              |
| Acción     | `ring_device`            | Encontrar mi teléfono                                      |
| Acción     | `send_message`           | Una notificación de KDE Connect en el dispositivo          |
| Acción     | `open_url`, `share_text` | Abrir un enlace, enviar un texto                           |
| Acción     | `run_command`            | Una orden de un ordenador                                  |
| Acción     | `mute_ringer`            | Silenciar el timbre de la llamada                          |
| Widget     | `devices`                | En casa o fuera, batería, Hacer sonar                      |
| Widget     | `notifications`          | Las últimas notificaciones                                 |

Ejemplos: cuando suena el teléfono → pausar la música; cuando se ejecuta la orden «Apagar todo» desde el teléfono → apagar las luces; cuando un teléfono sale de la red → activar la alarma.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- KDE Connect (o GSConnect) en los dispositivos, en la misma red que Gladys.

## Instalación

- **Desde la tienda**: Integraciones → KDE Connect → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-kde-connect`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (ver Desarrollo).

## Configuración

| Campo o botón                                | Por defecto | Función                                                        |
| -------------------------------------------- | ----------- | -------------------------------------------------------------- |
| Nombre de Gladys en los dispositivos         | Gladys      | Mostrado en KDE Connect (32 caracteres como máximo)            |
| Buscar los dispositivos en la red            | sí          | mDNS y UDP 1716, al arrancar, en cada búsqueda, cada 5 min     |
| Direcciones de los dispositivos (opcional)   | —           | `192.168.1.42, 192.168.1.50:1716`                              |
| Órdenes ofrecidas a los dispositivos         | —           | `Apagar todo, Modo cine`: «Ejecutar orden» en los dispositivos |
| Compartir el contenido de las notificaciones | sí          | Títulos, textos y llamantes en escenas y widgets               |
| Idioma de los textos                         | auto        | Nombres de las funciones y estados                             |
| Mostrar los dispositivos                     | —           | Busca los dispositivos, muestra conexión y vinculación         |

## Uso

1. Abra KDE Connect en el teléfono, luego **Descubrir** en Gladys.
2. Añada el teléfono y acepte la vinculación en él.
3. Añada los widgets **Dispositivos KDE Connect** y **Notificaciones del móvil** a un panel.
4. Escriba sus escenas: presencia, llamadas, notificaciones, sus propias órdenes.

## Desarrollo

```bash
npm install
npm test                       # node --test, solo dispositivos inventados en 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (dados por Gladys en modo desarrollador), y la integración lee `TZ` (primera suposición del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK. Un KDE Connect o GSConnect en el mismo ordenador responde en `127.0.0.1:1716`: escriba esa dirección para verlo en Descubrir.

Las pruebas cubren el certificado autofirmado, las utilidades del protocolo y la clave de verificación, la conexión real contra un teléfono inventado en 127.0.0.1 (identidades, TLS con Gladys como servidor, fijación del certificado, dispositivo equivocado, protocolo antiguo), los dispositivos (funciones según las capacidades, pares categoría / tipo, estados, contenidos ocultos), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de publicación y toda la integración contra el Gladys falso del SDK (búsqueda, vinculación en ambos sentidos, paquetes, acciones, presencia, reinicio). `test/structure.test.js` congela cada clave que guardan los usuarios.

## Proceso de publicación

![Cadena de publicación (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y calcula la versión según los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor antes de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de publicación, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera publicación, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Ver [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, el dispositivo y su app KDE Connect, el resultado de «Mostrar los dispositivos» y los registros de la integración.

## Contribuir

Issues y pull requests son bienvenidos. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y no cambie ningún identificador externo ni clave guardada (ver [CLAUDE.md](CLAUDE.md)).

## Seguridad

Ver [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. Las conexiones están cifradas (TLS) y un dispositivo vinculado debe presentar el mismo certificado que en la vinculación. Solo un dispositivo añadido en Gladys puede vincularse; sus notificaciones pueden contener mensajes privados: desactive «Compartir el contenido de las notificaciones» para quedarse solo con los nombres de las apps. La clave privada de Gladys se queda en `/data/state.json` (modo 0600).

## Capturas por venir

Las imágenes de arriba son ilustraciones, no capturas. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (nombre, órdenes y «Mostrar los dispositivos»), `discovery.png` (el teléfono encontrado), `pairing.png` (la solicitud de vinculación en Android, 1080 × 2400), `device.png` (sus funciones), `scene.png` (pausar la música en una llamada).

## Licencia

[Apache License 2.0](LICENSE) — ver también [NOTICE](NOTICE). KDE y KDE Connect son marcas de KDE e.V., citadas aquí solo para indicar con qué app funciona la integración. Gracias al equipo de KDE Connect por documentar el protocolo, y a la documentación y al SDK de Gladys.
