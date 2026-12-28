import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  abreSesionNueva,
  anotarEnvioBueno,
  anotarFallo,
  anotarLectura,
  asegurarSesion,
  cerrarSesion,
  conCorte,
  conDueno,
  huellaDeSesion,
  libretaDe,
  muerteLimpia,
  paraMandar,
  quitarEnviados,
  tocaGuardarLibreta,
  tocaLeerTelefono,
  telefonoLimpio,
  type CausaBitacora,
  type ClaseDeFallo,
  type EstadoTelefonoCorte,
  type FichaDelTelefono,
  type Libreta,
  type MotorRastreo,
  type MuerteDelProceso,
  type OrigenCorte,
} from '@tumbite/compartido';
import { URL_SERVIDOR, leerTokenConEstado, versionApp } from '@tumbite/movil';
import {
  aparatoNativo,
  leerTelefonoNativo,
  motorNativoEncendido,
  ultimaMuerteNativa,
} from './motorNativo';

/**
 * C-BITACORA-CORTES (28 dic 2026, Gerencia por orden de Richard) — todos los países · Driver Android.
 *
 * La bitácora de cortes con causa del motor de rastreo de siempre. Lleva la cuenta de lo que pasa entre
 * dos envíos buenos (lecturas que llegaron, envíos que fallaron y por qué), arma una fila por cada
 * corte de tres minutos o más y una por conexión, y las manda al servidor al volver.
 *
 * Con la app detrás, el motor de JavaScript se destruye a los pocos segundos de cada lote de lecturas:
 * por eso la cuenta vive en el DISCO. Para cuidar la batería no se escribe en cada lectura si todo va
 * bien (`tocaGuardarLibreta`). La cuenta en sí está en `packages/compartido/src/bitacoraCortes.ts`.
 *
 * Nunca lanza y nunca frena el rastreo: si algo falla aquí, se anota en consola y el envío sigue.
 *
 * Lo pendiente tiene DUEÑO (`bitacoraDueno`): en un teléfono que usan dos conductores, los cortes de uno
 * no salen con la sesión del otro. Y la lectura nativa del teléfono es opcional: si el módulo no está
 * o falla, la fila sale con «sin dato».
 */
export const LLAVE_LIBRETA = 'divoox.bitacora-cortes';
/** El envío de la bitácora cabe en lo que queda del trabajo de la tarea de fondo. */
export const TOPE_BITACORA_MS = 4_000;
const ROL_APP = 'repartidor';

let libreta: Libreta | null = null;
let fila: Promise<unknown> = Promise.resolve();

/**
 * Toda llamada al puente nativo pasa por aquí: si el módulo no existe, le falta la función o lanza, es
 * «sin dato» y la bitácora sigue.
 */
function nativo<T>(leer: () => T, sinDato: T): T {
  try {
    return leer() ?? sinDato;
  } catch (e) {
    console.warn('bitácora de cortes: el teléfono no dio el dato', e);
    return sinDato;
  }
}
const texto = (x: unknown) => (typeof x === 'string' ? x : '');
const ficha = (): FichaDelTelefono => {
  const aparato = nativo(aparatoNativo, { marca: '', modelo: '' });
  return {
    marca: texto(aparato.marca),
    modelo: texto(aparato.modelo),
    android: nativo(() => String(Platform.Version ?? ''), ''),
    version: nativo(versionApp, ''),
  };
};
/**
 * El motor nativo está elegido pero no arrancó en esta conexión: corre el de siempre (lo dice
 * `ubicacionFondo.ts`). Vive lo que el motor de JavaScript, igual que su marca de allá.
 */
let nativoCaido = false;
/** El motor que de verdad corre, no el que está elegido. */
const motor = (): MotorRastreo =>
  !nativoCaido && nativo(motorNativoEncendido, false) ? 'nuevo' : 'viejo';
/** El teléfono ahora, con solo los datos que la bitácora conoce. null = sin dato. */
const telefono = (): EstadoTelefonoCorte | null =>
  nativo(() => telefonoLimpio(leerTelefonoNativo()), null);
/** La última muerte del proceso: razón de lista cerrada, importancia y hora. Nada de texto libre. */
const muerte = (): MuerteDelProceso | null =>
  nativo(() => muerteLimpia(ultimaMuerteNativa()), null);
const idNuevo = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

async function leer(): Promise<Libreta> {
  libreta ??= libretaDe(await AsyncStorage.getItem(LLAVE_LIBRETA).catch(() => null));
  return libreta;
}

/**
 * Un cambio a la libreta, en fila (dos a la vez se pisarían) y guardado en disco solo si toca. Devuelve
 * la libreta que quedó, o null si algo falló.
 */
function cambiar(
  hacer: (l: Libreta, ahora: number) => Libreta | Promise<Libreta>,
): Promise<Libreta | null> {
  const paso = fila.then(async () => {
    const antes = await leer();
    const ahora = Date.now();
    const despues = await hacer(antes, ahora);
    if (tocaGuardarLibreta(antes, despues, ahora)) {
      libreta = { ...despues, guardadaEn: ahora };
      await AsyncStorage.setItem(LLAVE_LIBRETA, JSON.stringify(libreta));
    } else libreta = despues;
    return libreta;
  });
  const seguro = paso.catch((e: unknown) => {
    console.warn('bitácora de cortes: no se pudo anotar', e);
    return null;
  });
  fila = seguro;
  return seguro;
}

/** Se conectó (o ya estaba conectado y la app o el proceso volvieron): hay una sesión abierta. */
export const bitacoraConectado = () => cambiar((l, ahora) => abrirSesion(l, ahora));

/**
 * El nativo no arrancó y manda el motor de siempre (true), o hay conexión nueva y se vuelve a intentar
 * (false). Si había una conexión abierta anotada con el otro motor, se cierra y sigue en una nueva con el
 * que corre: los cortes de aquí en adelante no se le cargan al motor que no está.
 */
export function bitacoraMotorCaido(caido: boolean): Promise<Libreta | null> {
  nativoCaido = caido;
  return cambiar((l, ahora) => (l.sesion ? abrirSesion(l, ahora) : l));
}

/**
 * La conexión nueva guarda cómo está el teléfono al conectarse (la exención de batería y la batería
 * «Restringida»): con el de cada corte se ve si las perdió DESPUÉS. Si la conexión sigue, no se lee nada.
 */
function abrirSesion(l: Libreta, ahora: number): Libreta {
  const m = motor();
  if (!abreSesionNueva(l, { ahora, motor: m })) return l;
  return asegurarSesion(l, {
    ahora,
    id: idNuevo(),
    motor: m,
    ficha: ficha(),
    telefono: telefono(),
  });
}

/** Se desconectó (o la sesión terminó): la conexión se cierra con su hora y queda por mandar. */
export const bitacoraDesconectado = () =>
  cambiar((l, ahora) =>
    cerrarSesion(l, {
      ahora,
      cierre: 'desconectado',
      ficha: ficha(),
      // Sin conexión abierta no hay fila que llenar: no se lee el teléfono.
      telefono: l.sesion ? telefono() : null,
    }),
  );

/**
 * Quién está dentro (null = cerró sesión). Lo llama la entrada de Driver cada vez que cambia la cuenta.
 * Lo pendiente de otra cuenta se descarta al entrar esta, y nada sale con una sesión que no sea la suya.
 */
export async function bitacoraDueno(id: string | null): Promise<void> {
  try {
    const token = id ? (await leerTokenConEstado()).token : null;
    await cambiar((l, ahora) =>
      conDueno(l, {
        dueno: id,
        huella: token ? huellaDeSesion(token) : null,
        ahora,
        ficha: ficha(),
      }),
    );
  } catch (e) {
    console.warn('bitácora de cortes: no se pudo anotar de quién es', e);
  }
}

/** La tarea de fondo recibió un lote de lecturas del GPS. */
export const bitacoraLecturas = (n: number) =>
  cambiar((l, ahora) => anotarLectura(l.sesion ? l : abrirSesion(l, ahora), ahora, n));

/** Un envío no salió. */
export const bitacoraFallo = (clase: ClaseDeFallo | null) =>
  clase ? cambiar((l) => anotarFallo(l, clase)) : Promise.resolve(null);

/**
 * El servidor recibió un envío. `corte` es el hueco que cerró, si lo hubo. Lee el teléfono (siempre al
 * cerrar un corte; si no, como mucho cada dos minutos) y deja la fila armada.
 */
export const bitacoraEnvioBueno = (p: {
  corte: { inicio: number; s: number; origen: OrigenCorte; causa: CausaBitacora | null } | null;
  conViaje: boolean;
}) =>
  cambiar((l, ahora) =>
    anotarEnvioBueno(l, {
      ahora,
      corte: p.corte && { id: idNuevo(), ...p.corte },
      conViaje: p.conViaje,
      telefono: tocaLeerTelefono(l, ahora, Boolean(p.corte)) ? telefono() : null,
      muerte: p.corte ? muerte() : null,
      ficha: ficha(),
    }),
  );

/**
 * Manda al servidor lo que haya pendiente. Lo que el servidor recibió (o rechazó por formato: no va a
 * servir nunca) sale de la libreta; sin red o con el servidor caído, se queda para la próxima.
 */
export async function mandarBitacora(): Promise<void> {
  try {
    const l = await leer();
    if (!l.dueno || l.pendientes.cortes.length + l.pendientes.sesiones.length === 0) return;
    const { token } = await leerTokenConEstado();
    if (!token) return;
    // Solo lo de quien está dentro, y solo con su sesión: lo de otra cuenta nunca viaja con esta.
    const { cortes, sesiones } = paraMandar(l, huellaDeSesion(token));
    if (cortes.length + sesiones.length === 0) return;
    const r = await conCorte(
      (signal) =>
        fetch(`${URL_SERVIDOR}/datos/repartidor/bitacora-cortes`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
            'x-tumbite-app': `${ROL_APP}/${versionApp()} ${Platform.OS}`,
          },
          body: JSON.stringify({ cortes, sesiones }),
          signal,
        }),
      TOPE_BITACORA_MS,
    );
    const descartado = r.status === 400 || r.status === 413 || r.status === 422;
    if (!r.ok && !descartado) return;
    const ids = [...cortes.map((c) => c.id), ...sesiones.map((s) => s.id)];
    await cambiar((x) => quitarEnviados(x, ids));
  } catch (e) {
    console.warn('bitácora de cortes: no se pudo mandar', e);
  }
}

/** Solo para las pruebas: olvida lo que hay en memoria, como cuando Android destruye el motor. */
export function olvidarBitacoraEnMemoria() {
  nativoCaido = false;
  libreta = null;
  fila = Promise.resolve();
}
