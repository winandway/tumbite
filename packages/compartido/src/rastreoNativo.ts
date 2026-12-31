import { CODIGO_VIAJE_NO_ES_TUYO } from './colaPuntosGps';
import { LATIDO_UBICACION_MS, LECTURA_VIEJA_MS, MOVIDO_LATIDO_M } from './latidoUbicacion';
import {
  MAXIMO_CORTE_S,
  MINIMO_CORTE_S,
  MOVIDO_LIBRE_M,
  tocaMandarSegunModo,
  type ModoRastreo,
} from './rastreoConductor';
import { PRECISION_MAX_M, ubicacionAdmisible } from './servicioUbicacion';

/**
 * C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android. Las reglas del servicio nativo de
 * rastreo (`packages/rastreo-nativo`). Esta es la FUENTE: Kotlin las repite en `Reglas.kt` y la lista de
 * casos `packages/rastreo-nativo/casos/reglas.json` corre contra los dos. Si uno cambia y el otro no, rojo.
 *
 * Lo que ya existía no se copia: «¿toca mandar?» es `tocaMandarSegunModo` y «¿se admite el punto?» es
 * `ubicacionAdmisible`. Aquí viven solo las reglas que el motor viejo no tenía.
 */
export const tocaMandarNativo = tocaMandarSegunModo;
export const puntoAdmisibleNativo = ubicacionAdmisible;

/** La cola del teléfono: tantos puntos o tanto tiempo, lo que llegue primero (plano, sección 5). */
export const COLA_MAX_PUNTOS = 500;
export const COLA_MAX_EDAD_MS = 30 * 60_000;
/** El viaje en curso: tope alto, no infinito. Al pasarlo se adelgaza lo más viejo, nunca lo reciente. */
export const COLA_MAX_VIAJE = 2_000;
export const COLA_ADELGAZA_CADA_MS = 30_000;
export const COLA_INTACTO_MS = 5 * 60_000;
/** Cuánto puede retroceder el reloj del teléfono sin que se dude de la edad de un punto guardado. */
export const RELOJ_TOLERANCIA_MS = 5_000;
/** La edad que viaja cuando el reloj retrocedió: un milisegundo más que el tope de «lectura vieja». */
export const EDAD_RELOJ_DUDOSO_MS = 90_001;
/** Cuántos puntos caben en un envío (el tope del servidor, `MAX_PUNTOS_LOTE`). */
export const LOTE_MAX_PUNTOS = 300;
/**
 * El reintento del envío: de cinco segundos a medio minuto. C-ENVIO-NO-ESPERA (30 dic 2026): libre
 * esperaba hasta dos minutos y podía perder el rato en que el teléfono le devolvía la red a Driver.
 */
export const REINTENTO_BASE_MS = 5_000;
export const REINTENTO_TOPE_MS = 30_000;
export const REINTENTO_TOPE_ACTIVO_MS = 30_000;
/** Los dos relojes del servicio (plano, sección 4). */
export const RELOJ_ENVIO_MS = 30_000;
export const RELOJ_VIDA_MS = 60_000;
export const TOPE_LECTURA_FRESCA_MS = 10_000;
/** Volver a pedir las lecturas cuando la fuente falla o calla: de cinco segundos a un minuto. */
export const FUENTE_REINTENTO_BASE_MS = 5_000;
export const FUENTE_REINTENTO_TOPE_MS = 60_000;
/**
 * El candado de energía: corto y con tope. Cada toma vence sola a los treinta segundos, y si se
 * encadenan tomas sin soltar, a los dos minutos se suelta a la fuerza. Nunca se retiene el turno entero,
 * con UNA excepción: el experimento C-MODO-DESPIERTO, apagado de fábrica, que lleva su propio candado.
 */
export const CANDADO_TOPE_MS = 30_000;
export const CANDADO_TOPE_SEGUIDO_MS = 120_000;
/**
 * C-MODO-DESPIERTO (apagado de fábrica): cada toma vence sola en noventa segundos y se renueva con el
 * reloj de envío. Sin una respuesta del servidor que lo siga pidiendo, a los quince minutos se suelta.
 */
export const DESPIERTO_TOPE_MS = 90_000;
export const DESPIERTO_VIGENCIA_MS = 900_000;
/**
 * «200» no es «guardado». El servidor contesta 200 pero no reescribe la posición de un conductor quieto
 * antes de su piso (`REFRESCO_LIBRE_S` y `REFRESCO_POSICION_S` de la ruta de ubicación). La respuesta
 * lo dice («guardado» y lo que falta); la de un servidor de antes, no. El motor se acomoda al piso:
 * sin saberlo repite cada 30 s; guardado, el conductor libre manda justo al piso (`proximoQuieto`).
 */
export const PISO_GUARDADO_LIBRE_MS = 90_000;
export const PISO_GUARDADO_ACTIVO_MS = 60_000;
export const REPETIR_SIN_CONFIRMAR_MS = 30_000;
/** Si la respuesta tardó, el piso se cuenta desde el envío más esto (el servidor guardó al llegarle). */
export const HOLGURA_RESPUESTA_MS = 3_000;
/** Servidor de antes: margen sobre el piso, que se cuenta desde la respuesta. */
export const MARGEN_SUPUESTO_MS = 3_000;
/**
 * C-RESCATE-GPS (30 dic 2026). Google no da una posición fresca: se pide UNA al GPS del sistema, con
 * tope. Si tampoco llega, el rescate siguiente espera dos minutos y el doble cada vez, hasta diez.
 */
export const RESCATE_GPS_TOPE_MS = 15_000;
export const RESCATE_GPS_ESPERA_BASE_MS = 120_000;
export const RESCATE_GPS_ESPERA_TOPE_MS = 600_000;
/** La suscripción que dio una posición buena hace menos de esto está sana: no se toca. */
export const FUENTE_SANA_MS = 120_000;
/** La que no da posiciones buenas se cambia a los dos minutos de pedida y, si sigue igual, al doble. */
export const FUENTE_REPONER_BASE_MS = 120_000;
export const FUENTE_REPONER_TOPE_MS = 900_000;
/** Con un viaje en curso el pasajero está mirando el mapa: nunca se espera más de dos minutos. */
export const FUENTE_REPONER_TOPE_ACTIVO_MS = 120_000;
/**
 * El contacto: «hablo, pero mi posición es vieja». Pasa del piso del servidor (`PISO_CONTACTO_S`) y cabe
 * dos veces en `MINUTOS_CONTACTO_VIVO`. Seis horas de edad como mucho, las del
 * servidor (`MINUTOS_POSICION_CON_CONTACTO`). Con más de un día el servidor la tomaría por fresca (`EDAD_ABSURDA_MS`).
 */
export const CONTACTO_CADA_MS = 100_000;
export const CONTACTO_EDAD_MAX_MS = 21_600_000;
/** Envíos seguidos sin ninguna respuesta para decirle a Android que revise la red, y cada cuánto. */
export const RED_AVISO_FALLOS = 3;
export const RED_AVISO_CADA_MS = 300_000;

/** Los números que Kotlin tiene que repetir igual, con el mismo nombre que en `Reglas.kt`. */
export const CONSTANTES_RASTREO_NATIVO = {
  LATIDO_MS: LATIDO_UBICACION_MS,
  MOVIDO_ACTIVO_M: MOVIDO_LATIDO_M,
  MOVIDO_LIBRE_M,
  PRECISION_MAX_M,
  LECTURA_VIEJA_MS,
  MINIMO_CORTE_S,
  MAXIMO_CORTE_S,
  COLA_MAX_PUNTOS,
  COLA_MAX_EDAD_MS,
  COLA_MAX_VIAJE,
  COLA_ADELGAZA_CADA_MS,
  COLA_INTACTO_MS,
  LOTE_MAX_PUNTOS,
  RELOJ_TOLERANCIA_MS,
  EDAD_RELOJ_DUDOSO_MS,
  REINTENTO_BASE_MS,
  REINTENTO_TOPE_MS,
  REINTENTO_TOPE_ACTIVO_MS,
  RELOJ_ENVIO_MS,
  RELOJ_VIDA_MS,
  TOPE_LECTURA_FRESCA_MS,
  FUENTE_REINTENTO_BASE_MS,
  FUENTE_REINTENTO_TOPE_MS,
  CANDADO_TOPE_MS,
  CANDADO_TOPE_SEGUIDO_MS,
  DESPIERTO_TOPE_MS,
  DESPIERTO_VIGENCIA_MS,
  PISO_GUARDADO_LIBRE_MS,
  PISO_GUARDADO_ACTIVO_MS,
  REPETIR_SIN_CONFIRMAR_MS,
  HOLGURA_RESPUESTA_MS,
  MARGEN_SUPUESTO_MS,
  RESCATE_GPS_TOPE_MS,
  RESCATE_GPS_ESPERA_BASE_MS,
  RESCATE_GPS_ESPERA_TOPE_MS,
  FUENTE_SANA_MS,
  FUENTE_REPONER_BASE_MS,
  FUENTE_REPONER_TOPE_MS,
  FUENTE_REPONER_TOPE_ACTIVO_MS,
  CONTACTO_CADA_MS,
  CONTACTO_EDAD_MAX_MS,
  RED_AVISO_FALLOS,
  RED_AVISO_CADA_MS,
} as const;

/** Por qué se cortó, de lo que más manda a lo que menos (plano, sección 6). */
export const CAUSAS_CORTE_NATIVO = [
  'sesion_terminada',
  'permiso_quitado',
  'gps_apagado',
  'proceso_muerto',
  'servicio_detenido',
  'envio_fallo',
  'sin_lecturas',
] as const;
export type CausaCorteNativo = (typeof CAUSAS_CORTE_NATIVO)[number];

/** Lo que el servicio sabe del rato entre el último envío que el servidor recibió y ahora. */
export type HechosDelHueco = {
  ultimoEnvioEn: number | null;
  ahora: number;
  sesionTerminada: boolean;
  /** El permiso de ubicación sigue dado. */
  permiso: boolean;
  gpsEncendido: boolean;
  /** El proceso de Driver nació dentro del hueco (Android o la marca lo habían cerrado). */
  procesoMurio: boolean;
  /** El proceso siguió vivo pero el servicio se detuvo. */
  servicioDetenido: boolean;
  /** Lecturas del GPS que llegaron dentro del hueco. */
  lecturas: number;
};

/**
 * ¿Fue un corte, y de qué? Corte = más de tres minutos y menos de un día sin que el servidor recibiera
 * nada (lo mismo que `corteDeUbicacion`). La causa es la primera que se cumple, en el orden de
 * `CAUSAS_CORTE_NATIVO`: si llegaron lecturas y nada salió, falló el envío; si no llegó ninguna, el GPS.
 */
export function corteNativo(h: HechosDelHueco): { s: number; causa: CausaCorteNativo } | null {
  if (!h.ultimoEnvioEn) return null;
  const s = Math.round((h.ahora - h.ultimoEnvioEn) / 1000);
  if (s < MINIMO_CORTE_S || s > MAXIMO_CORTE_S) return null;
  const causa: CausaCorteNativo = h.sesionTerminada
    ? 'sesion_terminada'
    : !h.permiso
      ? 'permiso_quitado'
      : !h.gpsEncendido
        ? 'gps_apagado'
        : h.procesoMurio
          ? 'proceso_muerto'
          : h.servicioDetenido
            ? 'servicio_detenido'
            : h.lecturas > 0
              ? 'envio_fallo'
              : 'sin_lecturas';
  return { s, causa };
}

/** Los topes de la cola. En las pruebas se pasan otros, pequeños, para ver cada regla. */
export type TopesDeCola = {
  maxPuntos: number;
  maxEdadMs: number;
  maxViaje: number;
  adelgazaCadaMs: number;
  intactoMs: number;
};
export const TOPES_DE_COLA: TopesDeCola = {
  maxPuntos: COLA_MAX_PUNTOS,
  maxEdadMs: COLA_MAX_EDAD_MS,
  maxViaje: COLA_MAX_VIAJE,
  adelgazaCadaMs: COLA_ADELGAZA_CADA_MS,
  intactoMs: COLA_INTACTO_MS,
};

/**
 * Qué puntos de la cola se quedan (sus posiciones en la lista, que va del más viejo al más nuevo).
 *
 *  - Los que NO son del viaje en curso: fuera los de más de `maxEdadMs`, y si aun así hay más de
 *    `maxPuntos`, fuera los más viejos hasta caber.
 *  - Los del viaje en curso no se sueltan por viejos ni por los otros. Tienen su propio tope, alto
 *    (`maxViaje`, Gerencia, 28 dic 2026): al pasarlo se ADELGAZA lo más viejo a un punto cada
 *    `adelgazaCadaMs`, del más viejo hacia adelante y solo hasta caber. Nunca se borra el tramo entero
 *    (el primero siempre queda) ni se toca nada de los últimos `intactoMs`. Si ni adelgazado cabe, se
 *    queda como está: el viaje no pierde su camino.
 */
export function recorteDeCola(
  puntos: readonly { leidaEn: number; viajeId: string | null }[],
  ahora: number,
  viajeEnCurso: string | null,
  topes: TopesDeCola = TOPES_DE_COLA,
): number[] {
  const todos = puntos.map((p, i) => ({
    i,
    leidaEn: p.leidaEn,
    delViaje: viajeEnCurso !== null && p.viajeId === viajeEnCurso,
  }));
  const fuera = new Set<number>();
  const libres = todos.filter((p) => !p.delViaje);
  const vigentes = libres.filter((p) => ahora - p.leidaEn <= topes.maxEdadMs);
  for (const p of libres) if (!vigentes.includes(p)) fuera.add(p.i);
  for (const p of vigentes.slice(0, Math.max(0, vigentes.length - topes.maxPuntos))) fuera.add(p.i);

  const delViaje = todos.filter((p) => p.delViaje);
  let sobran = delViaje.length - topes.maxViaje;
  let guardado: number | null = null;
  for (const p of delViaje) {
    if (sobran <= 0 || ahora - p.leidaEn <= topes.intactoMs) break;
    if (guardado === null || p.leidaEn - guardado >= topes.adelgazaCadaMs) {
      guardado = p.leidaEn;
    } else {
      fuera.add(p.i);
      sobran -= 1;
    }
  }
  return todos.filter((p) => !fuera.has(p.i)).map((p) => p.i);
}

/**
 * La edad VERDADERA de un punto al mandarlo: la que ya traía la lectura al llegar más lo que esperó en
 * el teléfono (en memoria o en la cola del disco, también tras un reinicio). Si el reloj del teléfono
 * retrocedió más que la tolerancia, no se puede saber cuánto esperó: se manda como vieja, nunca como
 * nueva. El servidor no refresca la señal con una lectura vieja.
 */
export function edadVerdaderaNativa(
  edadAlRecibirMs: number,
  recibidaEn: number,
  ahora: number,
): number {
  const espera = ahora - recibidaEn;
  if (espera < -RELOJ_TOLERANCIA_MS) return Math.max(edadAlRecibirMs, EDAD_RELOJ_DUDOSO_MS);
  return edadAlRecibirMs + Math.max(0, espera);
}

/** ¿Toca pedir una lectura fresca? (el reloj de vida): sí si la última tiene un minuto o no hay ninguna. */
export function tocaPedirFresca(ultimaLecturaEn: number | null, ahora: number): boolean {
  return ultimaLecturaEn === null || ahora - ultimaLecturaEn >= RELOJ_VIDA_MS;
}

/**
 * Cuánto espera el envío antes de reintentar, según los fallos seguidos: cinco segundos y el doble cada
 * vez, hasta medio minuto, con o sin trabajo en curso (C-ENVIO-NO-ESPERA). Sin fallos no se espera.
 */
export function esperaReintento(fallosSeguidos: number, modo: ModoRastreo): number {
  if (fallosSeguidos <= 0) return 0;
  const tope = modo === 'activo' ? REINTENTO_TOPE_ACTIVO_MS : REINTENTO_TOPE_MS;
  return Math.min(tope, REINTENTO_BASE_MS * 2 ** (Math.min(fallosSeguidos, 20) - 1));
}

/**
 * ¿Se puede pedir el servicio? Pedirlo sin poder ponerlo en primer plano hace que Android cierre la
 * app. Desde la app al frente basta el permiso de ubicación; desde atrás hace falta «todo el tiempo».
 */
export function puedeArrancar(
  desdeLaApp: boolean,
  enLinea: boolean,
  ubicacion: boolean,
  todoElTiempo: boolean,
): 'si' | 'sin_sesion' | 'sin_permiso' {
  if (!enLinea) return 'sin_sesion';
  if (!ubicacion) return 'sin_permiso';
  if (!desdeLaApp && !todoElTiempo) return 'sin_permiso';
  return 'si';
}

/** ¿Sirve mandar el latido? El servidor no guarda una posición más vieja que su tope. */
export function latidoSirve(edadMs: number): boolean {
  return edadMs >= 0 && edadMs <= LECTURA_VIEJA_MS;
}

/**
 * ¿El servidor dijo que el conductor ya NO está conectado? Solo cuenta esperando viajes: con trabajo
 * en curso el servidor sigue necesitando la posición. Sin el campo (servidor de antes), se sigue.
 */
export function desconectoElServidor(
  modo: ModoRastreo,
  conectado: boolean | null | undefined,
): boolean {
  return modo === 'libre' && conectado === false;
}

/** Al elegir motor, ¿hay que parar el nativo? Solo si lo usaba y deja de usarlo: el que corre no se toca. */
export function paraAlElegir(antes: boolean, despues: boolean): boolean {
  return antes && !despues;
}

/** ¿Se publica el aviso? Si el mismo texto ya está a la vista, no: sale una sola vez. */
export function publicaAviso(puesto: string | null, texto: string): boolean {
  return puesto !== texto;
}

/** Cada cuánto sale un envío aunque no se haya movido. */
export function cadaCuanto(modo: ModoRastreo, confirmado: boolean): number {
  if (!confirmado) return REPETIR_SIN_CONFIRMAR_MS;
  return modo === 'activo' ? LATIDO_UBICACION_MS : PISO_GUARDADO_LIBRE_MS;
}

/**
 * Servidor de antes, que no dice si guardó: ¿ya se puede SUPONER guardado? Solo cuando este envío sale
 * un piso entero, más el margen, después de la primera RESPUESTA (no del primer envío).
 */
export function guardadoSupuesto(
  modo: ModoRastreo,
  enviadoEn: number,
  primeraRespuestaEn: number | null,
): boolean {
  const piso = modo === 'activo' ? PISO_GUARDADO_ACTIVO_MS : PISO_GUARDADO_LIBRE_MS;
  return primeraRespuestaEn != null && enviadoEn - primeraRespuestaEn >= piso + MARGEN_SUPUESTO_MS;
}

/**
 * Cuándo toca el próximo envío de alguien quieto, según lo que contestó el servidor. «guardado» es la
 * verdad: el piso se cuenta desde la respuesta (si tardó, desde el envío más una holgura). Si no
 * guardó, cuando se cumpla lo que falta o a los 30 s. Si no lo dice (servidor de antes), cada 30 s
 * hasta poder suponerlo y después piso más margen contados desde la respuesta.
 */
export function proximoQuieto(
  modo: ModoRastreo,
  guardado: boolean | null,
  faltaS: number | null,
  enviadoEn: number,
  respondidoEn: number,
  primeraRespuestaEn: number | null,
): number {
  if (guardado === true)
    return Math.min(respondidoEn, enviadoEn + HOLGURA_RESPUESTA_MS) + cadaCuanto(modo, true);
  if (guardado === false) {
    const falta = faltaS != null && faltaS > 0 ? faltaS * 1000 : REPETIR_SIN_CONFIRMAR_MS;
    return respondidoEn + Math.min(falta, REPETIR_SIN_CONFIRMAR_MS);
  }
  return guardadoSupuesto(modo, enviadoEn, primeraRespuestaEn)
    ? respondidoEn + cadaCuanto(modo, true) + MARGEN_SUPUESTO_MS
    : enviadoEn + REPETIR_SIN_CONFIRMAR_MS;
}

/**
 * ¿Toca pedirle UNA posición al GPS del sistema? Google no dio una fresca. Si el rescate anterior
 * sirvió, enseguida; si no, dos minutos y el doble cada vez, hasta diez.
 */
export function tocaRescate(fallos: number, desdeUltimoMs: number | null): boolean {
  if (fallos <= 0 || desdeUltimoMs === null) return true;
  const espera = RESCATE_GPS_ESPERA_BASE_MS * 2 ** (Math.min(fallos, 20) - 1);
  return desdeUltimoMs >= Math.min(RESCATE_GPS_ESPERA_TOPE_MS, espera);
}

/**
 * ¿Hay que quitar la suscripción y ponerla de nuevo? Quitarla en cada fallo no deja que el GPS llegue a
 * fijar. Sin suscripción (`null`), sí. Si dio una posición buena hace poco, no. Si calla, a los dos
 * minutos de pedida y el doble cada vez, hasta quince. Con un viaje en curso, nunca más de dos.
 */
export function tocaReponerFuente(
  desdePedidaMs: number | null,
  desdeBuenaMs: number | null,
  intentos: number,
  modo: ModoRastreo,
): boolean {
  if (desdePedidaMs === null) return true;
  if (desdeBuenaMs !== null && desdeBuenaMs < FUENTE_SANA_MS) return false;
  const espera = FUENTE_REPONER_BASE_MS * 2 ** Math.min(Math.max(intentos, 0), 20);
  const tope = modo === 'activo' ? FUENTE_REPONER_TOPE_ACTIVO_MS : FUENTE_REPONER_TOPE_MS;
  return desdePedidaMs >= Math.min(tope, espera);
}

/**
 * ¿Toca mandar el contacto? El teléfono habla, pero su posición ya es vieja para el servidor. Con más
 * de seis horas no sirve para ofrecer, y con más de un día el servidor la tomaría por FRESCA: nunca sale.
 * `desdeUltimoMs` negativo = el reloj del teléfono se atrasó.
 */
export function tocaContacto(edadMs: number, desdeUltimoMs: number | null): boolean {
  if (edadMs <= LECTURA_VIEJA_MS || edadMs > CONTACTO_EDAD_MAX_MS) return false;
  return desdeUltimoMs === null || desdeUltimoMs < 0 || desdeUltimoMs >= CONTACTO_CADA_MS;
}

/** ¿Se le dice a Android que revise la red? Varios envíos seguidos sin ninguna respuesta. */
export function tocaAvisarRed(seguidos: number, desdeUltimoMs: number | null): boolean {
  if (seguidos < RED_AVISO_FALLOS) return false;
  return desdeUltimoMs === null || desdeUltimoMs < 0 || desdeUltimoMs >= RED_AVISO_CADA_MS;
}

/**
 * Cuánto se espera antes de volver a pedir las lecturas a Android cuando la fuente no arrancó, dio error
 * o calló: cinco segundos y el doble cada vez, hasta un minuto. La primera lectura buena lo pone en cero.
 */
export function esperaFuente(intentos: number): number {
  if (intentos <= 0) return 0;
  return Math.min(
    FUENTE_REINTENTO_TOPE_MS,
    FUENTE_REINTENTO_BASE_MS * 2 ** (Math.min(intentos, 20) - 1),
  );
}

/** Qué hace el envío con lo que contestó el servidor. */
export const RESPUESTAS_ENVIO = [
  'recibido',
  'sesion_terminada',
  'viaje_no_es_tuyo',
  'descartar',
  'reintentar',
] as const;
export type RespuestaEnvio = (typeof RESPUESTAS_ENVIO)[number];

/**
 * Qué hace el envío nativo con la respuesta del servidor (Gerencia, 28 dic 2026).
 *  - SOLO un 401 con la marca del servidor (cabecera `x-sesion: terminada` o código `sesion_terminada`)
 *    es «sesión terminada»: borra el token, para y avisa. Ningún otro 401 ni error borra nada.
 *  - 409 con `viaje_no_es_tuyo`: el viaje ya no es suyo; la posición sigue saliendo sin ese viaje.
 *  - 400, 413 y 422: el servidor no quiere ESE envío y repetirlo no cambia nada; se suelta ese punto.
 *  - Todo lo demás (401 sin marca, 403, 429, 5xx, sin respuesta): se reintenta con su espaciado.
 */
export function respuestaDelEnvio(
  estado: number,
  marcaSesion: string | null,
  codigo: string | null,
): RespuestaEnvio {
  if (estado >= 200 && estado <= 299) return 'recibido';
  if (estado === 401 && (marcaSesion === 'terminada' || codigo === 'sesion_terminada'))
    return 'sesion_terminada';
  if (estado === 409 && codigo === CODIGO_VIAJE_NO_ES_TUYO) return 'viaje_no_es_tuyo';
  if (estado === 400 || estado === 413 || estado === 422) return 'descartar';
  return 'reintentar';
}
