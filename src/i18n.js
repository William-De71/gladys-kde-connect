// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names and states, widget contents, toasts, messages of the
// Configuration screen. Vocabulary of the Gladys interface (appareil / Gerät /
// dispositivo) and of KDE Connect as translated by the KDE project (associer /
// Kopplung / vincular, Faire sonner / Klingeln lassen / Hacer sonar).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Device models and feature names.
  type_phone: { en: 'phone', fr: 'téléphone', de: 'Telefon', es: 'teléfono' },
  type_tablet: { en: 'tablet', fr: 'tablette', de: 'Tablet', es: 'tableta' },
  type_desktop: { en: 'computer', fr: 'ordinateur', de: 'Computer', es: 'ordenador' },
  type_laptop: { en: 'laptop', fr: 'portable', de: 'Laptop', es: 'portátil' },
  type_tv: { en: 'TV', fr: 'TV', de: 'TV', es: 'TV' },
  feature_connected: {
    en: 'On the network',
    fr: 'Sur le réseau',
    de: 'Im Netzwerk',
    es: 'En la red',
  },
  feature_pairing: { en: 'Pairing', fr: 'Association', de: 'Kopplung', es: 'Vinculación' },
  feature_battery: { en: 'Battery', fr: 'Batterie', de: 'Akku', es: 'Batería' },
  feature_charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  feature_signal: { en: 'Signal', fr: 'Signal', de: 'Signal', es: 'Señal' },
  feature_network: {
    en: 'Mobile network',
    fr: 'Réseau mobile',
    de: 'Mobilfunknetz',
    es: 'Red móvil',
  },
  feature_call: { en: 'Call', fr: 'Appel', de: 'Anruf', es: 'Llamada' },
  feature_notification: {
    en: 'Last notification',
    fr: 'Dernière notification',
    de: 'Letzte Benachrichtigung',
    es: 'Última notificación',
  },
  feature_ring: { en: 'Ring', fr: 'Faire sonner', de: 'Klingeln lassen', es: 'Hacer sonar' },

  // Pairing and call states.
  pairing_paired: { en: 'Paired', fr: 'Associé', de: 'Gekoppelt', es: 'Vinculado' },
  pairing_none: {
    en: 'Not paired: add it in Gladys',
    fr: 'Non associé : ajoutez-le dans Gladys',
    de: 'Nicht gekoppelt: in Gladys hinzufügen',
    es: 'No vinculado: añádalo en Gladys',
  },
  pairing_requested: {
    en: 'Accept the pairing on the device',
    fr: 'Acceptez l’association sur l’appareil',
    de: 'Kopplung auf dem Gerät annehmen',
    es: 'Acepte la vinculación en el dispositivo',
  },
  pairing_requested_key: {
    en: 'Accept the pairing on the device (key {key})',
    fr: 'Acceptez l’association sur l’appareil (clé {key})',
    de: 'Kopplung auf dem Gerät annehmen (Schlüssel {key})',
    es: 'Acepte la vinculación en el dispositivo (clave {key})',
  },
  pairing_rejected: {
    en: 'Pairing refused on the device',
    fr: 'Association refusée sur l’appareil',
    de: 'Kopplung auf dem Gerät abgelehnt',
    es: 'Vinculación rechazada en el dispositivo',
  },
  pairing_timeout: {
    en: 'No answer to the pairing: add it again',
    fr: 'Pas de réponse à l’association : rajoutez-le',
    de: 'Keine Antwort auf die Kopplung: erneut hinzufügen',
    es: 'Sin respuesta a la vinculación: añádalo de nuevo',
  },
  call_idle: { en: 'No call', fr: 'Aucun appel', de: 'Kein Anruf', es: 'Sin llamada' },
  call_ringing: { en: 'Ringing', fr: 'Sonne', de: 'Klingelt', es: 'Sonando' },
  call_talking: { en: 'In a call', fr: 'En communication', de: 'Im Gespräch', es: 'En llamada' },
  call_ringing_who: {
    en: 'Ringing: {who}',
    fr: 'Sonne : {who}',
    de: 'Klingelt: {who}',
    es: 'Sonando: {who}',
  },
  call_talking_who: {
    en: 'In a call: {who}',
    fr: 'En communication : {who}',
    de: 'Im Gespräch: {who}',
    es: 'En llamada: {who}',
  },

  // Widgets.
  widgetNoDevice: {
    en: 'No KDE Connect device added yet. Open Discover, add your phone, then accept the pairing on it.',
    fr: 'Aucun appareil KDE Connect ajouté pour l’instant. Ouvrez Découvrir, ajoutez votre téléphone, puis acceptez l’association sur celui-ci.',
    de: 'Noch kein KDE-Connect-Gerät hinzugefügt. Öffne Entdecken, füge dein Telefon hinzu und nimm die Kopplung darauf an.',
    es: 'Todavía no se ha añadido ningún dispositivo KDE Connect. Abra Descubrir, añada su teléfono y acepte la vinculación en él.',
  },
  widgetNoNotification: {
    en: 'No notification received since Gladys started.',
    fr: 'Aucune notification reçue depuis le démarrage de Gladys.',
    de: 'Seit dem Start von Gladys keine Benachrichtigung erhalten.',
    es: 'Ninguna notificación recibida desde que arrancó Gladys.',
  },
  widgetCannotRing: {
    en: '{device} cannot ring right now.',
    fr: '{device} ne peut pas sonner pour l’instant.',
    de: '{device} kann gerade nicht klingeln.',
    es: '{device} no puede sonar ahora.',
  },
  row_not_paired: {
    en: 'Not paired',
    fr: 'Non associé',
    de: 'Nicht gekoppelt',
    es: 'No vinculado',
  },
  row_away: { en: 'Away', fr: 'Absent', de: 'Abwesend', es: 'Ausente' },
  row_connected: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
  row_battery: { en: '{charge} %', fr: '{charge} %', de: '{charge} %', es: '{charge} %' },
  row_battery_charging: {
    en: '{charge} % · charging',
    fr: '{charge} % · en charge',
    de: '{charge} % · lädt',
    es: '{charge} % · cargando',
  },
  buttonRing: {
    en: 'Ring {device}',
    fr: 'Sonner {device}',
    de: '{device} klingeln',
    es: 'Sonar {device}',
  },

  // Toasts.
  toastRing: {
    en: '{device} is ringing.',
    fr: '{device} sonne.',
    de: '{device} klingelt.',
    es: '{device} está sonando.',
  },
  toastFailed: {
    en: 'Not done: {error}',
    fr: 'Pas fait : {error}',
    de: 'Nicht erledigt: {error}',
    es: 'No hecho: {error}',
  },

  // Configuration screen.
  statusNoDevice: {
    en: 'No KDE Connect device found. Open KDE Connect on the device, on the same network, or type its address.',
    fr: 'Aucun appareil KDE Connect trouvé. Ouvrez KDE Connect sur l’appareil, sur le même réseau, ou saisissez son adresse.',
    de: 'Kein KDE-Connect-Gerät gefunden. Öffne KDE Connect auf dem Gerät im selben Netzwerk oder gib seine Adresse ein.',
    es: 'No se encontró ningún dispositivo KDE Connect. Abra KDE Connect en el dispositivo, en la misma red, o escriba su dirección.',
  },
  statusNotPaired: {
    en: '{devices} device(s) found, none paired: add one in Discover, then accept the pairing on it.',
    fr: '{devices} appareil(s) trouvé(s), aucun associé : ajoutez-en un dans Découvrir, puis acceptez l’association sur celui-ci.',
    de: '{devices} Gerät(e) gefunden, keins gekoppelt: eins unter Entdecken hinzufügen, dann die Kopplung darauf annehmen.',
    es: '{devices} dispositivo(s) encontrado(s), ninguno vinculado: añada uno en Descubrir y acepte la vinculación en él.',
  },
  statusOk: {
    en: '{connected} of {paired} paired device(s) connected.',
    fr: '{connected} appareil(s) associé(s) sur {paired} connecté(s).',
    de: '{connected} von {paired} gekoppelten Geräten verbunden.',
    es: '{connected} de {paired} dispositivo(s) vinculado(s) conectado(s).',
  },
  statusPairingRefused: {
    en: '{device} asked to pair: add it in Discover first, then pair again.',
    fr: '{device} a demandé l’association : ajoutez-le d’abord dans Découvrir, puis recommencez.',
    de: '{device} wollte koppeln: Füge es zuerst unter Entdecken hinzu und kopple dann erneut.',
    es: '{device} pidió vincularse: añádalo primero en Descubrir y vuelva a vincular.',
  },
  testIdentity: {
    en: 'Gladys appears as "{name}" (id {id}).',
    fr: 'Gladys apparaît sous le nom « {name} » (id {id}).',
    de: 'Gladys erscheint als „{name}“ (ID {id}).',
    es: 'Gladys aparece como «{name}» (id {id}).',
  },
  testDevice: {
    en: '{device} ({address}): {connection}, {pairing}.',
    fr: '{device} ({address}) : {connection}, {pairing}.',
    de: '{device} ({address}): {connection}, {pairing}.',
    es: '{device} ({address}): {connection}, {pairing}.',
  },
  connected: { en: 'connected', fr: 'connecté', de: 'verbunden', es: 'conectado' },
  disconnected: {
    en: 'not connected',
    fr: 'non connecté',
    de: 'nicht verbunden',
    es: 'no conectado',
  },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

export { LANGUAGES, TEXTS, isLanguage, t, all };
