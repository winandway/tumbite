import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  anotarEnvioBueno,
  anotarFallo,
  anotarLectura,
  asegurarSesion,
  cerrarSesion,
  conCorte,
  hayPendientes,
  libretaDe,
  quitarEnviados,
  tocaGuardarLibreta,
  tocaLeerTelefono,
  type CausaBitacora,
  type ClaseDeFallo,
  type FichaDelTelefono,
  type Libreta,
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
 */
export const LLAVE_LIBRETA = 'divoox.bitacora-cortes';
/** El envío de la bitácora cabe en lo que queda del trabajo de la tarea de fondo. */
const TOPE_BITACORA_MS = 4_000;
const ROL_APP = 'repartidor';

let libreta: Libreta | null = null;
let fila: Promise<unknown> = Promise.resolve();

const ficha = (): FichaDelTelefono => ({
  ...aparatoNativo(),
  android: String(Platform.Version),
  version: versionApp(),
});
const motor = () => (motorNativoEncendido() ? 'nuevo' : 'viejo');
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
export const bitacoraConectado = () =>
  cambiar((l, ahora) =>
    asegurarSesion(l, { ahora, id: idNuevo(), motor: motor(), ficha: ficha() }),
  );

/** Se desconectó (o la sesión terminó): la conexión se cierra con su hora y queda por mandar. */
export const bitacoraDesconectado = () =>
  cambiar((l, ahora) => cerrarSesion(l, { ahora, cierre: 'desconectado', ficha: ficha() }));

/** La tarea de fondo recibió un lote de lecturas del GPS. */
export const bitacoraLecturas = (n: number) =>
  cambiar((l, ahora) =>
    anotarLectura(
      l.sesion ? l : asegurarSesion(l, { ahora, id: idNuevo(), motor: motor(), ficha: ficha() }),
      ahora,
      n,
    ),
  );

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
      telefono: tocaLeerTelefono(l, ahora, Boolean(p.corte)) ? leerTelefonoNativo() : null,
      muerte: p.corte ? ultimaMuerteNativa() : null,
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
    if (!hayPendientes(l)) return;
    const { token } = await leerTokenConEstado();
    if (!token) return;
    const cortes = l.pendientes.cortes.slice(0, 10);
    const sesiones = l.pendientes.sesiones.slice(0, 5);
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
  libreta = null;
  fila = Promise.resolve();
}
