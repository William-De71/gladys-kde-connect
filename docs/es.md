# KDE Connect

## Presentación

Esta integración convierte Gladys en un dispositivo más de su red **KDE Connect**: la app libre que une teléfonos y ordenadores en su red local (Android, iPhone, KDE Plasma, GNOME con GSConnect, Windows, macOS). Cada dispositivo vinculado se convierte en un dispositivo de Gladys: si está en la red de casa, su batería, su señal móvil, la llamada en curso y su última notificación, y un botón para hacerlo sonar.

Usos típicos: saber quién está en casa por su teléfono; hacer sonar un teléfono perdido desde el panel; reaccionar a una llamada o a una notificación (pausar la música cuando suena el teléfono, hacer parpadear una luz con un mensaje); una orden «Apagar todo» en la app KDE Connect del teléfono; compartir un enlace del teléfono a Gladys; enviar un mensaje a un ordenador.

Todo se queda en su red: Gladys se comunica directamente con los dispositivos, con el protocolo de KDE Connect (conexiones cifradas TLS). Sin cuenta ni nube.

## Requisitos previos

- Gladys Assistant 5.3.0 o posterior.
- KDE Connect en cada dispositivo: [KDE Connect](https://kdeconnect.kde.org/) para Android (Google Play o F-Droid), iPhone, Windows, macOS y KDE Plasma, o la extensión GSConnect en GNOME.
- Los dispositivos en la misma red que Gladys (el Wi-Fi de casa). En Android 17 y posteriores, KDE Connect debe tener permiso para usar la red local.

## Configuración

1. **Nombre de Gladys en los dispositivos**: cómo aparece Gladys en KDE Connect («Gladys» por defecto).
2. **Buscar los dispositivos en la red**: activado por defecto. Gladys escucha los anuncios de KDE Connect (mDNS y UDP puerto 1716) al arrancar, en cada búsqueda y cada 5 minutos mientras falte un dispositivo.
3. **Direcciones de los dispositivos**: opcional, si la búsqueda no encuentra un dispositivo (otra subred, una red que bloquea el multicast): su dirección IP, puerto 1716 por defecto.
4. **Órdenes ofrecidas a los dispositivos**: nombres separados por comas, por ejemplo `Apagar todo, Modo cine`. Aparecen en «Ejecutar orden» en la app KDE Connect de los dispositivos vinculados; ejecutar una dispara sus escenas.
5. **Compartir el contenido de las notificaciones**: activado por defecto. Desactivado, las escenas y el widget solo reciben el nombre de la aplicación (sin título, texto ni llamante).
6. Pulse **Mostrar los dispositivos**: busca los dispositivos y muestra su conexión y vinculación.

## Uso

### Dispositivos y vinculación

Abra KDE Connect en el dispositivo, luego **Descubrir** en Gladys: el dispositivo aparece con su nombre. **Añádalo**: Gladys le pide la vinculación, y el dispositivo muestra una solicitud «Gladys quiere vincularse»: acéptela. La función **Vinculación** muestra una clave de verificación, la misma que en el dispositivo. Una solicitud enviada desde el dispositivo solo se acepta cuando el dispositivo está añadido en Gladys. Eliminar el dispositivo en Gladys lo desvincula.

| Función             | Significado                                                    |
| ------------------- | -------------------------------------------------------------- |
| En la red           | Presencia: el dispositivo está conectado a Gladys              |
| Vinculación         | Vinculado, esperando su respuesta (con la clave), no vinculado |
| Batería, Cargando   | %, y si está cargando (plugin de batería)                      |
| Señal               | Señal móvil, de 0 a 4, y la red («5G · Movistar»)              |
| Llamada             | Sin llamada, sonando, en llamada, con el llamante              |
| Última notificación | Aplicación y título de la última notificación                  |
| Hacer sonar         | Hace sonar el dispositivo fuerte, incluso en silencio          |

Las funciones siguen los plugins del dispositivo: un ordenador no tiene señal; active un plugin en la app KDE Connect si falta una función, después actualice el dispositivo en Descubrir.

Un teléfono que sale de casa se ve ausente al cabo de 3 minutos como máximo (deja de responder); vuelve en cuanto se reconecta.

### Widgets del panel

![Ilustración generada de los dos widgets: los dispositivos con su batería y un botón Hacer sonar, y las últimas notificaciones — no es una captura de pantalla](https://raw.githubusercontent.com/William-De71/gladys-kde-connect/main/docs/assets/widgets.es.png)

- **Dispositivos KDE Connect**: cada dispositivo añadido, conectado o ausente, con su batería; un botón **Sonar** para el dispositivo del ajuste del widget.
- **Notificaciones del móvil**: las últimas notificaciones recibidas desde que arrancó Gladys.

### Escenas

Disparadores:

- **Notificación recibida**: una nueva notificación, filtrada por dispositivo y aplicación.
- **Llamada**: una llamada suena, se contesta, se pierde o termina (contacto y número).
- **Ping recibido**: «Enviar ping» a Gladys desde el dispositivo: un botón en el bolsillo.
- **Orden ejecutada**: una orden de la configuración, ejecutada desde el dispositivo.
- **Compartido con Gladys**: un enlace o un texto compartido con Gladys (Compartir → Gladys).
- **Dispositivo llega o se va**: conectado o desconectado.

Acciones: **Hacer sonar un dispositivo**, **Enviar un mensaje** (una notificación de KDE Connect en el dispositivo), **Abrir un enlace**, **Compartir un texto**, **Ejecutar una orden de un ordenador** (las de sus ajustes «Ejecutar orden»), **Silenciar el timbre**.

Ejemplos:

- Cuando suena el teléfono → pausar la música del salón.
- Cuando se ejecuta la orden «Apagar todo» desde el teléfono → apagar todas las luces.
- Cuando el teléfono de un niño sale de la red después de las 22 h → enviar un mensaje.

### Transporte

Solo local: Gladys abre una conexión cifrada (TCP y TLS, puerto 1716) con cada dispositivo; los dispositivos se encuentran por sus anuncios mDNS y UDP, que Gladys capta en la red para la integración. Gladys guarda su identidad (una clave y un certificado) en sus datos: la vinculación sobrevive a los reinicios. Ningún dato sale de su red.

## Solución de problemas

- **Ningún dispositivo encontrado**: abra KDE Connect en el dispositivo (se anuncia al arrancar), compruebe que está en la misma red, o escriba su dirección en «Direcciones de los dispositivos».
- **Ninguna solicitud de vinculación en el dispositivo**: KDE Connect debe estar abierto y con permiso para usar la red local; elimine el dispositivo en Gladys y añádalo de nuevo desde Descubrir.
- **«pidió vincularse: añádalo primero en Descubrir»**: una vinculación iniciada desde el dispositivo se rechaza mientras el dispositivo no esté añadido en Gladys.
- **Falta una función**: active el plugin en la app KDE Connect (Batería, Notificaciones, Telefonía, Encontrar mi teléfono…), después actualice el dispositivo en Descubrir.
- **El certificado del dispositivo cambió**: KDE Connect se reinstaló en él: elimine el dispositivo en Gladys y añádalo de nuevo.
- Para informar de un problema: las versiones de Gladys y de la integración, el dispositivo y su app KDE Connect, el resultado de «Mostrar los dispositivos» y los registros de la integración (Integraciones → KDE Connect).
