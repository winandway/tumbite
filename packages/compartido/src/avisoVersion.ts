import { SOLO_VIAJES } from './variante';
import type { Idioma } from './idiomas';
import { GOOGLE_PLAY } from './enlacesTiendas';
import { type MinimaPuesta, minimaVigente } from './madrugada';
import type { MejoraDeApp } from './novedadesApp';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026, orden de Richard por Gerencia, tras el caso de Heriberto del 1 dic:
 * estaba en la web y la app de Play era vieja). Las tres apps preguntan al servidor cuál es la última
 * versión aprobada en la tienda y cuál es la mínima que sigue sirviendo:
 *  - por debajo de la mínima, un aviso que NO se cierra, con «Actualizar»;
 *  - por debajo de la última, un aviso que se cierra, una vez por versión;
 *  - instalada sin la tienda (el instalador directo del piloto), pasarse a Google Play.
 * Aquí vive la decisión, sin pantalla (se prueba sola). La pantalla está en packages/movil.
 */
export type AppConVersion = 'cliente' | 'repartidor' | 'restaurante';
export const APPS_CON_VERSION: readonly AppConVersion[] = ['cliente', 'repartidor', 'restaurante'];

/** El nombre público de cada app, el que dicen el aviso y la tienda. */
export function nombreApp(app: AppConVersion): string {
  if (app === 'repartidor') return 'Divoox Driver';
  if (app === 'restaurante') return 'Divoox Merchant';
  return 'Divoox';
}

/** La ficha de cada app en Google Play (una sola lista: enlacesTiendas.ts). */
export function playDeApp(app: AppConVersion): string {
  if (app === 'repartidor') return GOOGLE_PLAY.driver;
  if (app === 'restaurante') return GOOGLE_PLAY.restaurantes;
  return GOOGLE_PLAY.cliente;
}

/** Lo que contesta el servidor en /datos/version-app/<app>. */
export type VersionesTienda = {
  ultima: string | null;
  minima: string | null;
  /** C-MINIMA-CON-AVISO: la versión que será obligatoria y desde cuándo (hora UTC del servidor). */
  pendiente?: { version: string; desde: string } | null;
  /** C-ACTUALIZAR-COMO-LOS-GRANDES: por debajo de esta, Driver no recibe nada nuevo ni conectado. */
  critica?: string | null;
  /**
   * C-LO-NUEVO-EN-TU-APP: solo Driver en Android. Cada mínima y desde cuándo está puesta: la de rutina
   * empieza a obligar de madrugada (`madrugada.ts`). Sin la lista, `minima` obliga al ponerse.
   */
  minimas?: MinimaPuesta[];
  /** C-LO-NUEVO-EN-TU-APP: lo que mejora cada versión de Driver, para la tarjeta de actualizar. */
  mejoras?: MejoraDeApp[];
  tienda: { android: string; ios: string | null };
};

export type AvisoVersion =
  | { tipo: 'obligatorio'; version: string }
  | { tipo: 'nueva'; version: string }
  | { tipo: 'pasarse-a-play' }
  | null;

/** «0.1.47» → [0, 1, 47]; cualquier otra cosa → null. */
export function partesVersion(v: string | null | undefined): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec((v ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** ¿a es más vieja que b? Si alguna no se entiende, no (nunca se avisa por un número dañado). */
export function versionMenor(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = partesVersion(a);
  const y = partesVersion(b);
  if (!x || !y) return false;
  const [x0, x1, x2] = x;
  const [y0, y1, y2] = y;
  if (x0 !== y0) return x0 < y0;
  if (x1 !== y1) return x1 < y1;
  return x2 < y2;
}

/** La más nueva de dos versiones (la que se entienda, si solo una se entiende). */
export function versionMayor(a: string | null | undefined, b: string | null | undefined) {
  if (!partesVersion(a)) return partesVersion(b) ? (b ?? null) : null;
  if (!partesVersion(b)) return a ?? null;
  return versionMenor(a, b) ? (b ?? null) : (a ?? null);
}

/**
 * Qué aviso le toca a esta instalación. `cerrada` es la última versión cuyo aviso la persona ya
 * cerró; `canal` es «apk» en el instalador directo (EXPO_PUBLIC_CANAL); `plataforma` de React Native.
 */
export function decidirAviso(p: {
  instalada: string;
  versiones: VersionesTienda | null;
  cerrada?: string | null;
  canal?: string | null;
  plataforma: string;
  /** Lo que hay que sumarle a la hora UTC para la del teléfono, en minutos (C-LO-NUEVO-EN-TU-APP). */
  desfaseMin?: number;
  ahora?: number;
}): AvisoVersion {
  if (p.plataforma === 'web') return null;
  const v = p.versiones;
  // Sin ficha en la tienda de este teléfono no hay a dónde mandarlo: no se avisa.
  if (v && !enlaceTienda(v, p.plataforma)) return null;
  const ahora = p.ahora ?? Date.now();
  const minima = v
    ? minimaVigente(v, p.desfaseMin ?? -new Date(ahora).getTimezoneOffset(), ahora)
    : null;
  if (v && minima && versionMenor(p.instalada, minima))
    return {
      tipo: 'obligatorio',
      version: v.ultima && !versionMenor(v.ultima, minima) ? v.ultima : minima,
    };
  if (p.plataforma === 'android' && p.canal === 'apk') return { tipo: 'pasarse-a-play' };
  if (v?.ultima && versionMenor(p.instalada, v.ultima) && p.cerrada !== v.ultima)
    return { tipo: 'nueva', version: v.ultima };
  return null;
}

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): la pantalla que no se cierra nunca corta un viaje, un
 * pedido o una ruta en curso. Con trabajo en curso, o mientras no se sabe (sin red), se avisa
 * arriba que actualice al terminar; el servidor igual no le da nada nuevo ni lo deja conectarse.
 */
export function modoObligatorio(
  estado: boolean | null | SituacionApp,
  critica = false,
): 'bloquear' | 'al-terminar' | 'tarjeta' {
  if (estado === null || typeof estado === 'boolean')
    return estado === false ? 'bloquear' : 'al-terminar';
  if (estado.trabajando || estado.recienTermino) return 'al-terminar';
  return (estado.conectado || estado.enTurno) && !critica ? 'tarjeta' : 'bloquear';
}

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): cómo está un conductor. `trabajando` incluye una oferta
 * que le está sonando. Conectado y esperando, una mínima de rutina es solo la tarjeta: la pantalla que
 * no se cierra es de quien no está trabajando (o de la crítica, cuando ya no lleva nada).
 * `recienTermino`: terminó hace minutos y puede estar cobrando. `enTurno`: se desconectó hace un rato (o lo
 * desconectó el sistema) y volver no es la puerta.
 */
export type SituacionApp = {
  trabajando: boolean;
  conectado: boolean;
  recienTermino?: boolean;
  enTurno?: boolean;
};

/**
 * La hora del teléfono desde la que la versión será necesaria («3:05 p. m.»); null si el plazo ya pasó o
 * la fecha no se entiende. `desde` viene del servidor en UTC. Sin Intl: en Android viejo no es confiable.
 */
export function horaDelCorte(
  desde: string,
  idioma: Idioma,
  ahora: number = Date.now(),
): string | null {
  const iso = desde.includes('T') ? desde : `${desde.replace(' ', 'T')}Z`;
  const f = new Date(iso);
  if (Number.isNaN(f.getTime()) || f.getTime() <= ahora) return null;
  const tarde = f.getHours() >= 12;
  const hora = `${f.getHours() % 12 || 12}:${String(f.getMinutes()).padStart(2, '0')}`;
  if (idioma === 'en') return `${hora} ${tarde ? 'PM' : 'AM'}`;
  return `${hora} ${tarde ? 'p. m.' : 'a. m.'}`;
}

const DIAS = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
} as const;
/** El día de la semana de ese instante en el teléfono. Sin Intl, por lo mismo que `horaDelCorte`. */
export const diaDelCorte = (ms: number, idioma: Idioma): string =>
  DIAS[idioma === 'en' ? 'en' : 'es'][new Date(ms).getDay()] ?? '';

/**
 * C-VERSION-SOLA (22 dic 2026): ¿tiene trabajo en curso según su sesión? Mientras la sesión carga no
 * se sabe (falla, y la pantalla que no se cierra espera en «al terminar»); sin sesión, nada en curso;
 * con sesión, lo que diga el servidor.
 */
export async function trabajoEnCursoSegunSesion(
  sesion: { cargando: boolean; conUsuario: boolean },
  preguntar: () => Promise<{ enCurso: boolean }>,
): Promise<boolean> {
  if (sesion.cargando) throw new Error('sesión cargando');
  if (!sesion.conUsuario) return false;
  return (await preguntar()).enCurso;
}

/** Lo mismo para Driver, con su conexión (C-ACTUALIZAR-COMO-LOS-GRANDES). */
export async function situacionSegunSesion(
  sesion: { cargando: boolean; conUsuario: boolean },
  preguntar: () => Promise<SituacionApp>,
): Promise<SituacionApp> {
  if (sesion.cargando) throw new Error('sesión cargando');
  if (!sesion.conUsuario) return { trabajando: false, conectado: false };
  const { trabajando, conectado, recienTermino, enTurno } = await preguntar();
  return { trabajando, conectado, recienTermino, enTurno };
}

/** A dónde lleva «Actualizar» en este teléfono (Google Play en Android, el App Store en iPhone). */
export function enlaceTienda(v: VersionesTienda, plataforma: string): string | null {
  if (plataforma === 'android') return v.tienda.android;
  if (plataforma === 'ios') return v.tienda.ios;
  return null;
}

/** La llave del celular donde queda la última versión cuyo aviso se cerró. */
export const LLAVE_AVISO_CERRADO = 'divoox:aviso-version-cerrado';

export const TEXTOS_AVISO_VERSION = {
  es: {
    tituloNueva: (app: string) => `Hay una versión nueva de ${app}`,
    cuerpoNueva: 'Actualiza para recibir lo último.',
    tituloObligatorio: (app: string) => `Actualiza ${app} para seguir`,
    cuerpoObligatorio:
      'Esta versión ya no funciona. Toca «Actualizar», instala la nueva desde la tienda y vuelve a abrir la app. Tu cuenta y tu saldo se quedan igual.',
    tituloAlTerminar: (app: string) => `Actualiza ${app} al terminar`,
    cuerpoAlTerminar:
      'Termina lo que llevas en curso. Después tendrás que actualizar para recibir viajes y pedidos nuevos.',
    // C-VERSION-SOLA (22 dic 2026): Divoox y Merchant también esperan lo que está en curso.
    tituloAlTerminarSinViaje: (app: string) => `Actualiza ${app} al terminar`,
    cuerpoAlTerminarCliente:
      'Termina lo que llevas en curso. Después tendrás que actualizar para pedir de nuevo.',
    cuerpoAlTerminarComercio: SOLO_VIAJES
      ? ''
      : 'Atiende los pedidos que tienes abiertos. Después tendrás que actualizar para recibir pedidos nuevos.',
    tituloPlay: 'Pásate a la app de Google Play',
    cuerpoPlay:
      'Esta app se instaló sin la tienda y no recibe las actualizaciones. Desinstálala y bájala de Google Play: ahí se actualiza sola. Tu cuenta y tu saldo se quedan igual.',
    actualizar: 'Actualizar',
    abrirPlay: 'Abrir Google Play',
    ahoraNo: 'Ahora no',
    // C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): la tarjeta de Driver.
    tarjetaSinApuro: 'Sigue trabajando. Actualiza cuando no tengas viajes.',
    tarjetaConHora: (hora: string) =>
      `Desde las ${hora} la necesitarás para conectarte. Si ya estás conectado, sigues recibiendo.`,
    // C-LO-NUEVO-EN-TU-APP: en Driver la de rutina empieza de madrugada.
    tarjetaConMadrugada: (dia: string) =>
      `Desde la madrugada del ${dia} la necesitarás para conectarte. Si ya estás conectado, sigues recibiendo.`,
    tarjetaNecesaria:
      'La necesitarás la próxima vez que te conectes. Mientras sigas conectado, sigues recibiendo.',
    descargando: (p: number | null) =>
      p === null ? 'Descargando la versión nueva' : `Descargando la versión nueva: ${p} %`,
    descargandoDetalle: 'Sigue trabajando; te avisamos aquí cuando esté lista.',
    lista: 'La versión nueva está lista',
    listaDetalle: 'La app se reinicia en unos segundos. Hazlo cuando no tengas viajes.',
    instalar: 'Reiniciar e instalar',
    ocupado: 'Tienes un viaje, un pedido o una oferta. Instálala al terminar.',
    sinSaber: 'No pudimos comprobar si llevas un viaje. Revisa tu conexión y vuelve a tocar.',
    aviso: (app: string) => `Hay una versión nueva de ${app}. Actualiza para recibir lo último.`,
    avisoConPlazo: (app: string, horas: number) =>
      `Hay una versión nueva de ${app}. Actualízala cuanto antes: en ${horas === 1 ? 'una hora' : `unas ${horas} horas`} será necesaria para seguir usando la app.`,
    avisoConMadrugada: (app: string) =>
      `Hay una versión nueva de ${app}. Actualízala cuando tengas wifi: desde la madrugada será necesaria para conectarte.`,
  },
  en: {
    tituloNueva: (app: string) => `A new version of ${app} is available`,
    cuerpoNueva: 'Update to get the latest.',
    tituloObligatorio: (app: string) => `Update ${app} to continue`,
    cuerpoObligatorio:
      'This version no longer works. Tap “Update”, install the new one from the store and open the app again. Your account and balance stay the same.',
    tituloAlTerminar: (app: string) => `Update ${app} after this trip`,
    cuerpoAlTerminar:
      'Finish what you have in progress. Then you’ll need to update to get new trips and orders.',
    tituloAlTerminarSinViaje: (app: string) => `Update ${app} when you’re done`,
    cuerpoAlTerminarCliente:
      'Finish what you have in progress. Then you’ll need to update to order again.',
    cuerpoAlTerminarComercio: SOLO_VIAJES
      ? ''
      : 'Handle the orders you have open. Then you’ll need to update to get new orders.',
    tituloPlay: 'Switch to the Google Play app',
    cuerpoPlay:
      'This app was installed outside the store and doesn’t get updates. Uninstall it and get it from Google Play, where it updates on its own. Your account and balance stay the same.',
    actualizar: 'Update',
    abrirPlay: 'Open Google Play',
    ahoraNo: 'Not now',
    tarjetaSinApuro: 'Keep working. Update when you have no trips.',
    tarjetaConHora: (hora: string) =>
      `From ${hora} you’ll need it to go online. If you’re already online, you keep getting offers.`,
    tarjetaConMadrugada: (dia: string) =>
      `From early ${dia} morning you’ll need it to go online. If you’re already online, you keep getting offers.`,
    tarjetaNecesaria:
      'You’ll need it the next time you go online. While you stay online, you keep getting offers.',
    descargando: (p: number | null) =>
      p === null ? 'Downloading the new version' : `Downloading the new version: ${p}%`,
    descargandoDetalle: 'Keep working; we’ll tell you here when it’s ready.',
    lista: 'The new version is ready',
    listaDetalle: 'The app restarts in a few seconds. Do it when you have no trips.',
    instalar: 'Restart and install',
    ocupado: 'You have a trip, an order or an offer. Install it when you’re done.',
    sinSaber: 'We couldn’t check whether you have a trip. Check your connection and tap again.',
    aviso: (app: string) => `There’s a new version of ${app}. Update to get the latest.`,
    avisoConPlazo: (app: string, horas: number) =>
      `There’s a new version of ${app}. Update as soon as you can: in about ${horas === 1 ? 'an hour' : `${horas} hours`} it will be required to keep using the app.`,
    avisoConMadrugada: (app: string) =>
      `There’s a new version of ${app}. Update when you have Wi-Fi: from early morning you’ll need it to go online.`,
  },
} as const;

export const textosAvisoVersion = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_AVISO_VERSION.en : TEXTOS_AVISO_VERSION.es;
