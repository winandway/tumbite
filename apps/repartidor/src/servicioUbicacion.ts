import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OfertaBloqueo } from '@tumbite/oferta-bloqueo';
import { URL_SERVIDOR, versionApp } from '@tumbite/movil';
import {
  avisoDelServicio,
  conCorte,
  respuestaDelServicio,
  textoNegativa,
  tocaContarNegativa,
  tocaIntentarServicio,
  type ConstanciaServicio,
  type EstadoServicioUbicacion,
  type FallaUbicacion,
} from '@tumbite/compartido';

/**
 * C-SERVICIO-NO-TUMBA (28 dic 2026) — todos los países · Android. Qué dijo Android del servicio de
 * ubicación, cuántas veces seguidas dijo que no y qué ve el conductor. La regla está en
 * `packages/compartido/src/servicioUbicacion.ts`; quien arma el servicio es `ubicacionFondo.ts`.
 */
let negativas = 0;
let ultimaEn: number | null = null;
let permisoEntonces: boolean | null = null;
let motivo: string | null = null;
/** La última negativa fue con la app detrás: con la app delante Android sí deja, y no hay que esperar. */
let negadaDetras = false;
/** C-SERVICIO-REVIVE: lo que falta ahora, y lo último que faltó con su hora (para la causa del corte). */
let falla: FallaUbicacion | null = null;
let ultimaFalla: { cual: FallaUbicacion; en: number } | null = null;
let negadoEn: number | null = null;
const oyentes = new Set<() => void>();
const avisar = () => {
  for (const f of oyentes) f();
};

/** null = no se sabe (iPhone, web, una compilación anterior o nunca arrancó). */
export function estadoDelServicio(): EstadoServicioUbicacion | null {
  if (Platform.OS !== 'android') return null;
  try {
    const estado = OfertaBloqueo?.servicioUbicacion?.() ?? null;
    // Vive, pero Android negó repetirle el primer plano (lo que antes cerraba la app): también se cuenta.
    if (estado?.vivo && estado.detalle) void contarNegativa('repetido', estado.detalle);
    return estado;
  } catch {
    return null;
  }
}

/**
 * C-SERVICIO-REVIVE: ¿el servicio está en primer plano ahora mismo, según Android? null = no se sabe. La
 * pantalla lo pasa por `estadoConectado` (compartido) para no decir «Conectado» sin estarlo.
 */
export function servicioEnPrimerPlano(): boolean | null {
  if (Platform.OS !== 'android') return null;
  try {
    return OfertaBloqueo?.servicioEnPrimerPlano?.() ?? null;
  } catch {
    return null;
  }
}

/** C-SERVICIO-REVIVE: la batería de Driver está en «Restringida». null = no se sabe. */
export function bateriaRestringida(): boolean | null {
  if (Platform.OS !== 'android') return null;
  try {
    return OfertaBloqueo?.bateriaRestringida?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * C-SERVICIO-REVIVE: lo que dejó dicho el pulso con la app dormida («quitado», «bateria_restringida»…) se
 * le cuenta al equipo en la primera ocasión, con el mismo tope de siempre.
 */
export function contarLoPendiente(estado: EstadoServicioUbicacion | null) {
  // Sin «Permitir todo el tiempo» el pulso ni lo intenta: falta un permiso, no es un servicio caído.
  if (estado?.motivo === 'mientras_se_usa') return;
  if (estado && !estado.vivo && estado.motivo) void contarNegativa(estado.motivo, estado.detalle);
}

export const tocaIntentar = (permisoFondo: boolean) =>
  (negadaDetras && AppState.currentState === 'active') ||
  tocaIntentarServicio({
    negativas,
    ultimaEn,
    ahora: Date.now(),
    permisoCambio: permisoEntonces !== null && permisoEntonces !== permisoFondo,
  });
export const negativasSeguidas = () => negativas;

/** Volvió a vivir, o el conductor se desconectó: la cuenta empieza de cero y el aviso se quita. */
export function olvidarNegativas() {
  if (negativas === 0 && !motivo) return;
  negativas = 0;
  ultimaEn = null;
  permisoEntonces = null;
  motivo = null;
  avisar();
}

/**
 * C-SERVICIO-REVIVE: el conductor quitó la restricción por su cuenta, sin tocar el botón. El aviso se va en
 * el acto y la pausa también, para armar el servicio ya. Si no se sabe (null), se queda lo anotado.
 */
export function olvidarBateriaLibre() {
  if (bateriaRestringida() !== false) return;
  if (falla === 'bateria_restringida') {
    falla = null;
    avisar();
  }
  if (motivo === 'bateria_restringida') olvidarNegativas();
}

function anotarNegativa(m: string, permisoFondo: boolean) {
  negativas += 1;
  ultimaEn = Date.now();
  permisoEntonces = permisoFondo;
  motivo = m;
  negadoEn = ultimaEn;
  negadaDetras = AppState.currentState !== 'active';
  avisar();
}

/**
 * Un arranque que falló queda dicho: lo lee el aviso del conductor y viaja en la causa del corte. No se
 * cuenta al equipo: la constancia (una por teléfono y día) es para lo que contesta el servicio.
 */
export function anotarArranqueFallido(m: string, permisoFondo: boolean) {
  if (Platform.OS !== 'android') return;
  anotarNegativa(m, permisoFondo);
}

/** El resultado de la revisión al abrir y al volver a pantalla. */
export function anotarRevision(f: FallaUbicacion | null) {
  if (f) ultimaFalla = { cual: f, en: Date.now() };
  if (f === falla) return;
  falla = f;
  avisar();
}
export const loQuePaso = () => ({ falla: ultimaFalla, negadoEn });

/**
 * C-SERVICIO-REVIVE: levanta el servicio si está muerto (uno vivo no se toca). null = compilación
 * anterior o no se pudo preguntar. Nunca lanza.
 */
export function levantarServicio(causa: 'aviso'): string | null {
  if (Platform.OS !== 'android') return null;
  try {
    return OfertaBloqueo?.levantarServicioUbicacion?.(causa) ?? null;
  } catch {
    return null;
  }
}

/**
 * Lo que contestó el servicio hasta ahora, sin esperar: con la app detrás los relojes de JavaScript
 * pueden estar parados y una espera dejaría la tarea colgada.
 */
export function mirarRespuesta(intentoEn: number, permisoFondo: boolean) {
  const estado = estadoDelServicio();
  const respuesta = respuestaDelServicio(estado, intentoEn);
  if (respuesta === 'vivo') olvidarNegativas();
  if (respuesta === 'negado') {
    anotarNegativa(estado!.motivo!, permisoFondo);
    void contarNegativa(estado!.motivo!, estado!.detalle);
  }
  return respuesta;
}

const TOPE_RESPUESTA_MS = 3_000;
const CADA_MS = 150;

/**
 * Espera a que el servicio conteste a ESTE intento. true solo si está en primer plano de verdad. Sin el
 * módulo (compilación anterior), true como siempre. Si no contesta, tampoco se da por armado.
 */
export async function confirmarServicio(intentoEn: number, permisoFondo: boolean) {
  if (Platform.OS !== 'android' || !OfertaBloqueo?.servicioUbicacion) return true;
  for (let pasado = 0; ; pasado += CADA_MS) {
    const estado = estadoDelServicio();
    const respuesta = respuestaDelServicio(estado, intentoEn);
    if (respuesta === 'vivo') {
      olvidarNegativas();
      return true;
    }
    if (respuesta === 'negado' || pasado >= TOPE_RESPUESTA_MS) {
      const m = respuesta === 'negado' ? estado!.motivo! : 'detras';
      anotarNegativa(m, permisoFondo);
      if (respuesta === 'negado') void contarNegativa(m, estado!.detalle);
      return false;
    }
    await new Promise((listo) => setTimeout(listo, CADA_MS));
  }
}

const LLAVE_CONSTANCIA = 'divoox.servicio-negado';
let contando = false;

/**
 * Le cuenta al equipo por qué lo negó Android, por el registro de errores de siempre. Sin ubicación, sin
 * cuenta y sin sesión. Nunca frena ni lanza; se anota ANTES de salir, así un fallo no insiste el mismo día.
 */
async function contarNegativa(m: string, detalle: string | null) {
  if (contando) return;
  contando = true;
  try {
    const version = versionApp();
    const dia = new Date().toISOString().slice(0, 10);
    const guardada = await AsyncStorage.getItem(LLAVE_CONSTANCIA);
    const antes = guardada ? (JSON.parse(guardada) as ConstanciaServicio) : null;
    if (!tocaContarNegativa(antes, version, dia)) return;
    const anotar = (llego: boolean) =>
      AsyncStorage.setItem(LLAVE_CONSTANCIA, JSON.stringify({ version, dia, llego }));
    await anotar(false);
    const { Model, Manufacturer } = Platform.constants as {
      Model?: string;
      Manufacturer?: string;
    };
    const mensaje = textoNegativa({
      motivo: m,
      android: String(Platform.Version),
      modelo: `${Manufacturer ?? ''} ${Model ?? ''}`.trim() || '?',
      detalle,
    });
    const r = await conCorte(
      (signal) =>
        fetch(`${URL_SERVIDOR}/datos/app/error`, {
          method: 'POST',
          signal,
          headers: { 'content-type': 'application/json' },
          // La pantalla no dice «ubicación»: la página pública de estado cuenta por esa palabra.
          body: JSON.stringify({ app: 'repartidor', pantalla: 'segundo-plano', mensaje, version }),
        }),
      9_000,
    );
    if (r.ok) await anotar(true);
  } catch (e) {
    console.warn('servicio de ubicación: no se pudo contar la negativa', e);
  } finally {
    contando = false;
  }
}

export const avisoAhora = () => avisoDelServicio(motivo, negativas, falla);

/** Lo que ve el conductor: le falta el permiso, revisar los ajustes, o nada. */
export function useAvisoServicio() {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => {
        oyentes.delete(f);
      };
    },
    avisoAhora,
    () => null,
  );
}
