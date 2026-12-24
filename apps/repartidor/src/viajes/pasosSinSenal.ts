import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  type LecturaPaso,
  type PasoDevuelto,
  type PasoGuardado,
  type ResultadoFilaSinSenal,
  enviarPasosGuardados,
  pruebaDePaso,
  seReintenta,
  textosSinSenal,
  tocaVaciarFilaDesdeFondo,
} from '@tumbite/compartido';
import { almacenTelefono } from '@tumbite/movil';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard) — todos los países; Moto, Carro, Envíos y
 * Camiones. La fila de pasos del viaje guardada en el teléfono: sobrevive a cerrar la app, se manda
 * sola cuando vuelve la señal y nunca se desordena. También guarda el último viaje que dio el
 * servidor, para que la pantalla del viaje siga ahí si la app se abre sin conexión.
 */
const LLAVE_FILA = 'divoox.driver.pasosSinSenal.v1';
const LLAVE_DEVUELTOS = 'divoox.driver.pasosDevueltos.v1';
const LLAVE_CUENTA = 'divoox.driver.pasosCuenta.v1';
const LLAVE_VIAJE = 'divoox.driver.viajeGuardado.v1';
/** Un viaje guardado de hace más de un día ya no se vuelve a pintar. */
const VIAJE_GUARDADO_VALE_MS = 24 * 3600 * 1000;

type ApiPasos = {
  pedir: (
    metodo: 'POST',
    ruta: string,
    cuerpo?: unknown,
    extra?: { cabeceras?: Record<string, string> },
  ) => Promise<unknown>;
  subirFoto: (foto: Blob, ruta: string) => Promise<unknown>;
};

/**
 * C-PASO-GUARDADO-ANTES (23 dic 2026, T6): cada eslabón tiene su tope. Antes, los puntos del GPS que
 * no terminaban de subir (un envío sin tope, con la señal cortada) dejaban colgada la fila, y el
 * guardado de «Llegué» esperaba detrás para siempre con el deslizador «ocupado».
 */
export const TOPE_GUARDAR_MS = 4_000;
export const TOPE_ANTES_DE_LOS_PASOS_MS = 10_000;
export const TOPE_FOTO_MS = 45_000;
export const TOPE_PASO_MS = 45_000;
/** Sin respuesta en este tiempo, la pantalla sigue y el envío continúa detrás. */
export const ESPERA_PASO_MS = 8_000;
/** Pasado esto, un envío que no contestó ya no reserva su paso: la fila lo manda con la misma clave. */
export const TOPE_EN_CAMINO_MS = 90_000;

/** `estado: 0` = como un corte de conexión: el paso se queda guardado y se reintenta. */
function conTope<T>(hacer: () => Promise<T>, ms: number, que: string): Promise<T> {
  return new Promise<T>((ok, mal) => {
    const reloj = setTimeout(
      () => mal(Object.assign(new Error(`sin señal: ${que} no respondió a tiempo`), { estado: 0 })),
      ms,
    );
    hacer()
      .then(ok, mal)
      .finally(() => clearTimeout(reloj));
  });
}

/** Un envío de la fila a la vez. Guardar un paso NO espera aquí: nunca queda detrás de la red. */
let turno: Promise<unknown> = Promise.resolve();
/** Cuándo empezó el envío en curso (0 = ninguno). */
let turnoDesde = 0;
/**
 * Con la app detrás Android detiene los relojes de JavaScript y los topes de abajo no corren: un envío
 * más viejo que esto ya no hace esperar al siguiente (la misma clave no se aplica dos veces).
 */
export const TOPE_TURNO_MS = 120_000;
function enTurno<T>(hacer: () => Promise<T>): Promise<T> {
  if (turnoDesde && Date.now() - turnoDesde > TOPE_TURNO_MS) turno = Promise.resolve();
  const mio = async () => {
    const desde = (turnoDesde = Date.now());
    try {
      return await hacer();
    } finally {
      if (turnoDesde === desde) turnoDesde = 0;
    }
  };
  const r = turno.then(mio, mio);
  turno = r.catch(() => undefined);
  return r;
}

/**
 * C-RECHAZO-NO-SE-PIERDE: de quién es la sesión abierta. Se copia al teléfono porque la tarea de fondo
 * puede arrancar sin pantalla. Lo guardado antes de este cambio no lleva cuenta: vale para la que esté.
 */
let cuenta: string | null = null;
export async function fijarCuenta(id: string) {
  if (cuenta === id) return;
  cuenta = id;
  await conTope(
    async () => almacenTelefono.guardar(LLAVE_CUENTA, id),
    TOPE_GUARDAR_MS,
    'la copia de la cuenta',
  ).catch((x: unknown) => console.warn('sin señal: la cuenta no se pudo copiar', x));
}
/** Si el teléfono no contesta, falla: sin saber de quién es la sesión no se manda ni se dice nada. */
async function cargarCuenta() {
  if (cuenta) return;
  const leida = await conTope(
    async () => almacenTelefono.leer(LLAVE_CUENTA),
    TOPE_GUARDAR_MS,
    'la lectura de la cuenta',
  );
  cuenta ??= leida;
}
const mios = <T extends { cuenta?: string }>(lista: readonly T[]) =>
  lista.filter((q) => !q.cuenta || q.cuenta === cuenta);

/**
 * La fila vive en memoria y se copia al teléfono en cada cambio. Los cambios son inmediatos y siempre
 * sobre lo último: un envío viejo que contesta tarde se lleva solo lo suyo, nunca lo que se guardó
 * después.
 */
let memoria: PasoGuardado[] | null = null;

async function cargar(): Promise<PasoGuardado[]> {
  if (memoria) return memoria;
  let fila: unknown = [];
  try {
    const crudo = await conTope(
      async () => almacenTelefono.leer(LLAVE_FILA),
      TOPE_GUARDAR_MS,
      'la lectura de la fila',
    );
    fila = crudo ? JSON.parse(crudo) : [];
  } catch (x) {
    // Si el teléfono no contestó, no se da por vacía: se vuelve a leer la próxima vez.
    console.warn('sin señal: la fila guardada no se pudo leer', x);
    if ((x as { estado?: unknown } | null)?.estado === 0) throw x;
  }
  // Lo que quedó sin revisar al cerrarse la app no se da por hecho: el viaje sigue como estaba y el
  // conductor lo vuelve a deslizar.
  memoria ??= Array.isArray(fila) ? (fila as PasoGuardado[]).filter((q) => !q.sinRevisar) : [];
  return memoria;
}

/** Las copias al teléfono salen en orden y cada una escribe lo ÚLTIMO, no lo de cuando se pidió. */
const escrituras = new Map<string, Promise<unknown>>();
function copiar(llave: string, loUltimo: () => readonly unknown[]): Promise<void> {
  const una = () =>
    conTope(
      async () => {
        const lista = loUltimo();
        if (lista.length) await almacenTelefono.guardar(llave, JSON.stringify(lista));
        else await almacenTelefono.borrar(llave);
      },
      TOPE_GUARDAR_MS,
      'la copia de la fila',
    );
  const r = (escrituras.get(llave) ?? Promise.resolve()).then(una, una);
  escrituras.set(
    llave,
    r.catch(() => undefined),
  );
  return r;
}

async function cambiar(f: (fila: PasoGuardado[]) => PasoGuardado[]): Promise<PasoGuardado[]> {
  await cargar();
  const nueva = f(memoria ?? []);
  memoria = nueva;
  // Ya está en la fila y va a salir: si el teléfono tarda en copiarla o no puede, no se dice «no se
  // guardó» de algo que sí se manda.
  await copiar(LLAVE_FILA, () => memoria ?? []).catch((x: unknown) =>
    console.warn('sin señal: la fila no se pudo copiar', x),
  );
  return mios(nueva);
}

/** Los pasos guardados de la cuenta abierta. */
export const leerFila = async () => {
  await cargarCuenta();
  return mios(await cargar());
};

/**
 * C-RECHAZO-NO-SE-PIERDE (23 dic 2026): lo que el servidor no aceptó y el conductor todavía no leyó.
 * Vive en el teléfono hasta que toca «Entendido»: el rechazo puede llegar con la app detrás, con otra
 * pantalla abierta o justo antes de que Android cierre la app.
 */
let devueltos: PasoDevuelto[] | null = null;
let oyenteDevueltos: ((lista: PasoDevuelto[]) => void) | null = null;

async function cargarDevueltos(): Promise<PasoDevuelto[]> {
  if (devueltos) return devueltos;
  let lista: unknown = [];
  try {
    const crudo = await conTope(
      async () => almacenTelefono.leer(LLAVE_DEVUELTOS),
      TOPE_GUARDAR_MS,
      'la lectura de los avisos',
    );
    lista = crudo ? JSON.parse(crudo) : [];
  } catch (x) {
    // Como la fila: si el teléfono no contestó, no se dan por borrados. El paso sigue en la fila y el
    // servidor vuelve a decir lo mismo en el siguiente intento.
    console.warn('sin señal: los avisos guardados no se pudieron leer', x);
    if ((x as { estado?: unknown } | null)?.estado === 0) throw x;
  }
  devueltos ??= Array.isArray(lista) ? (lista as PasoDevuelto[]) : [];
  return devueltos;
}

/** Los avisos sin leer de la cuenta abierta. */
export const leerDevueltos = async () => {
  await cargarCuenta();
  return mios(await cargarDevueltos());
};

async function cambiarDevueltos(f: (lista: PasoDevuelto[]) => PasoDevuelto[]) {
  await cargarCuenta();
  await cargarDevueltos();
  // Sobre lo último y sin esperas en medio: dos cambios a la vez no se pisan.
  const nueva = f(devueltos ?? []);
  devueltos = nueva;
  oyenteDevueltos?.(mios(nueva));
  await copiar(LLAVE_DEVUELTOS, () => devueltos ?? []).catch((x: unknown) =>
    console.warn('sin señal: el aviso no se pudo copiar', x),
  );
}

/** Anota lo que el servidor no aceptó (uno por viaje y paso) y se lo dice al inicio, si está abierto. */
export const anotarDevueltos = (nuevos: readonly PasoDevuelto[]) =>
  cambiarDevueltos((lista) => [
    // El mismo paso rechazado otra vez toma el lugar del anterior: es un aviso nuevo.
    ...lista.filter(
      (q) => !nuevos.some((d) => d.operacionId === q.operacionId && d.paso === q.paso),
    ),
    ...nuevos.map((d) => ({ ...d, ...(cuenta ? { cuenta } : {}) })),
  ]);

/** El conductor ya lo leyó. */
const quitarDevuelto = (leido: PasoDevuelto) =>
  cambiarDevueltos((lista) => lista.filter((q) => q !== leido));

export function oirDevueltos(f: (lista: PasoDevuelto[]) => void) {
  oyenteDevueltos = f;
  return () => {
    if (oyenteDevueltos === f) oyenteDevueltos = null;
  };
}

/** Guarda un paso (uno por viaje y paso: deslizar dos veces no lo duplica). */
export const guardarPaso = (p: PasoGuardado) =>
  cambiar((fila) => [
    ...fila.filter((q) => !(q.operacionId === p.operacionId && q.paso === p.paso)),
    { ...p, ...(cuenta ? { cuenta } : {}) },
  ]);

/** Saca un paso: el servidor ya contestó o la app lo frenó. */
export const quitarPaso = (clave: string) =>
  cambiar((fila) => fila.filter((q) => q.clave !== clave));

/** Le pone al paso guardado su lectura del GPS, si todavía está en la fila. */
export const completarLectura = (clave: string, lectura: LecturaPaso) =>
  cambiar((fila) => fila.map((q) => (q.clave === clave ? { ...q, lectura } : q)));

/** La primera lectura del paso y si con ella la pantalla lo dio por bueno (`ok`). */
export const revisarGuardado = (clave: string, lectura: LecturaPaso | null, ok: boolean) =>
  cambiar((fila) =>
    fila.map((q) => {
      if (q.clave !== clave) return q;
      return { ...q, lectura: q.lectura ?? lectura, sinRevisar: q.sinRevisar && !ok };
    }),
  );

/**
 * Pasos que van en camino al servidor ahora mismo (clave → hasta cuándo se le espera): la fila no los
 * manda a la vez. Vive solo en memoria: si la app se cierra a la fuerza, el paso guardado sale al abrir.
 */
const enCamino = new Map<string, number>();
const vaEnCamino = (clave: string) => (enCamino.get(clave) ?? 0) > Date.now();

export type FinPaso<R> = { tipo: 'respuesta'; r: R } | { tipo: 'error'; x: unknown };

/**
 * C-PASO-GUARDADO-ANTES: el paso se guarda en el teléfono, con su hora y su clave, ANTES de salir a la
 * red, y se borra cuando el servidor contesta. Si no hay respuesta en 8 segundos devuelve «demorado»:
 * la pantalla sigue y `sigue` avisa cuando el servidor conteste. «enFila»: hay un paso anterior del
 * mismo viaje sin mandar; este sale detrás, en su orden, y no se adelanta.
 */
export async function pasoConRespaldo<R>(
  p: PasoGuardado,
  mandar: () => Promise<R>,
): Promise<FinPaso<R> | { tipo: 'demorado'; sigue: Promise<FinPaso<R>> } | { tipo: 'enFila' }> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const demora = new Promise<'demorado'>((ok) => {
    reloj = setTimeout(() => ok('demorado'), ESPERA_PASO_MS);
  });
  enCamino.set(p.clave, Date.now() + TOPE_EN_CAMINO_MS);
  const avisar = (x: unknown) => {
    console.warn('sin señal: el paso no se pudo copiar', x);
    return null;
  };
  const mandado = async (): Promise<FinPaso<R> | { tipo: 'enFila' }> => {
    try {
      const fila = await guardarPaso(p).catch(avisar);
      if (fila?.some((q) => q.operacionId === p.operacionId && q.clave !== p.clave))
        return { tipo: 'enFila' };
      const r = await mandar();
      await quitarPaso(p.clave).catch(avisar);
      return { tipo: 'respuesta', r };
    } catch (x) {
      if (!seReintenta(x)) await quitarPaso(p.clave).catch(avisar);
      return { tipo: 'error', x };
    } finally {
      enCamino.delete(p.clave);
    }
  };
  const sigue = mandado() as Promise<FinPaso<R>>;
  const gano = await Promise.race([sigue, demora]);
  clearTimeout(reloj);
  return gano === 'demorado' ? { tipo: 'demorado', sigue } : gano;
}

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026): lo que tiene que salir ANTES que los pasos (los puntos del
 * GPS guardados sin internet, que fija la tarea de ubicación). Así el viaje recibe su camino antes de
 * que el «terminar» lo cierre. Si falla o no contesta a tiempo, los pasos salen igual.
 */
let antesDeLosPasos: (() => Promise<void>) | null = null;
export function fijarAntesDeLosPasos(f: (() => Promise<void>) | null) {
  antesDeLosPasos = f;
}

/** Manda la fila en orden; lo que no sale por falta de señal sigue guardado. */
export const sincronizarFila = (api: ApiPasos): Promise<ResultadoFilaSinSenal> =>
  enTurno(async () => {
    const todo = await leerFila();
    // Un paso que va en camino frena a los que siguen de SU viaje: nada se desordena ni sale dos veces a
    // la vez. Lo de un viaje anterior nunca detiene lo del viaje de ahora.
    const detenidos = new Set<string>();
    const fila = todo.filter((p) => {
      if (vaEnCamino(p.clave) || p.sinRevisar) detenidos.add(p.operacionId);
      return !detenidos.has(p.operacionId);
    });
    if (!fila.length) return { fila: todo, enviados: 0, devueltos: [] };
    const antes = antesDeLosPasos;
    if (antes)
      await conTope(antes, TOPE_ANTES_DE_LOS_PASOS_MS, 'la subida de los puntos').catch(
        (x: unknown) => console.warn('sin señal: los puntos guardados todavía no salen', x),
      );
    const r = await enviarPasosGuardados(fila, async (p) => {
      const { fotoUri } = p;
      if (fotoUri) {
        try {
          await conTope(
            async () => {
              const foto = await (await fetch(fotoUri)).blob();
              await api.subirFoto(
                foto,
                `/datos/conductor/operaciones/${p.operacionId}/foto-paquete`,
              );
            },
            TOPE_FOTO_MS,
            'la foto del paquete',
          );
        } catch (x) {
          // Sin señal todavía: se espera. Si la foto ya no está o el servidor no la quiso, el paso
          // sale igual (el servidor lo deja marcado para el equipo).
          if (seReintenta(x) && (x as { estado?: unknown } | null)?.estado !== undefined) throw x;
          console.warn('sin señal: la foto guardada del paquete no se pudo subir', x);
        }
      }
      await conTope(
        () =>
          api.pedir(
            'POST',
            `/datos/conductor/operaciones/${p.operacionId}/${p.paso}`,
            { ...p.cuerpo, sinSenal: pruebaDePaso(p, Date.now()) },
            { cabeceras: { 'idempotency-key': p.clave } },
          ),
        TOPE_PASO_MS,
        'el envío del paso',
      );
    });
    // Primero se anota el rechazo y después sale el paso: si la app se cierra en medio, no se pierde.
    if (r.devueltos.length) await anotarDevueltos(r.devueltos);
    // Sale solo lo que se mandó: lo que se guardó mientras tanto se queda.
    const quedan = new Set(r.fila.map((q) => q.clave));
    const salieron = new Set(fila.filter((q) => !quedan.has(q.clave)).map((q) => q.clave));
    const nueva = await cambiar((f) => f.filter((q) => !salieron.has(q.clave)));
    return { ...r, fila: nueva };
  });

/**
 * C-RED-NO-SE-CUELGA (22 dic 2026): la fila sale también con la app detrás, desde la tarea de
 * ubicación de fondo (con la app detrás Android detiene los relojes de JavaScript y el intento de cada
 * 7 s de la pantalla no corre). Un paso con foto se deja para cuando la app esté delante: la subida de
 * la foto necesita la pantalla. Devuelve cuántos pasos salieron; lo que el servidor no aceptó queda
 * anotado y lo dice el inicio (C-RECHAZO-NO-SE-PIERDE).
 */
let ultimoIntentoFondo: number | null = null;
export async function vaciarFilaDesdeFondo(
  api: Pick<ApiPasos, 'pedir'>,
  ahora = Date.now(),
): Promise<number> {
  if (!tocaVaciarFilaDesdeFondo(ultimoIntentoFondo, ahora)) return 0;
  ultimoIntentoFondo = ahora;
  const r = await sincronizarFila({
    pedir: api.pedir,
    // Error de «sin conexión»: el paso con foto y los siguientes esperan a la app delante.
    subirFoto: () =>
      Promise.reject(Object.assign(new Error('foto con la app delante'), { estado: 0 })),
  }).catch((x: unknown) => {
    console.warn('sin señal: la fila no salió desde el fondo', x);
    return null;
  });
  return r?.enviados ?? 0;
}

// Un fallo temporal al reabrir no confirma que el viaje terminó. Propagarlo evita
// que alViaje borre la copia del teléfono. Conservamos el manejo de denegaciones.
export function falloConsultaViaje(x: unknown) {
  const estado = (x as { estado?: unknown } | null)?.estado;
  if (
    typeof estado !== 'number' ||
    estado < 400 ||
    estado >= 500 ||
    estado === 408 ||
    estado === 429
  )
    throw x;
  return { operacion: null, perdido: null };
}

/** El último viaje que dio el servidor (null lo borra). */
export async function guardarViajeLocal(viaje: { id: string } | null) {
  try {
    if (!viaje) await almacenTelefono.borrar(LLAVE_VIAJE);
    else await almacenTelefono.guardar(LLAVE_VIAJE, JSON.stringify({ en: Date.now(), viaje }));
  } catch (x) {
    console.warn('sin señal: el viaje no se pudo guardar en el teléfono', x);
  }
}

export async function leerViajeLocal<V>(): Promise<V | null> {
  try {
    const crudo = await almacenTelefono.leer(LLAVE_VIAJE);
    if (!crudo) return null;
    const g = JSON.parse(crudo) as { en?: number; viaje?: V };
    if (!g.viaje || typeof g.en !== 'number' || Date.now() - g.en > VIAJE_GUARDADO_VALE_MS)
      return null;
    return g.viaje;
  } catch (x) {
    console.warn('sin señal: el viaje guardado no se pudo leer', x);
    return null;
  }
}

/** La lectura del GPS como la guarda la fila. */
export const lecturaDe = (p: {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
  mocked?: boolean;
}): LecturaPaso => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  precisionM: p.coords.accuracy ?? null,
  tomadaEn: p.timestamp,
  ...(p.mocked === true ? { simulada: true } : {}),
});

/** El último viaje que el conductor vio en pantalla, para no confundirlo con un paso viejo de otro. */
let enPantalla: { id: string; idioma: string } | null = null;
export function fijarViajeEnPantalla(id: string, idioma: string) {
  enPantalla = { id, idioma };
}

/** Lo que el servidor dijo de un paso viejo, dejando claro que no es del viaje que lleva ahora. */
export const avisoDevuelto = (d: PasoDevuelto) =>
  enPantalla && enPantalla.id !== d.operacionId
    ? { ...d, mensaje: `${textosSinSenal(enPantalla.idioma).deOtroViaje}\n\n${d.mensaje}` }
    : d;

const CADA_MS = 7000;

/**
 * La fila en la pantalla de inicio: se lee al abrir, se intenta mandar cada pocos segundos mientras
 * tenga algo y, cuando sale, avisa para releer el estado. `devuelto` es lo que dijo el servidor si
 * un paso no correspondía, con sus palabras; `cerrarAviso` lo da por leído y pasa al siguiente.
 */
export function useFilaSinSenal(api: ApiPasos, deQuien: string | undefined, alEnviar: () => void) {
  const [fila, setFila] = useState<PasoGuardado[]>([]);
  const [porLeer, setPorLeer] = useState<PasoDevuelto[]>([]);
  const [enviado, setEnviado] = useState(false);
  useEffect(() => {
    const dejar = oirDevueltos(setPorLeer);
    // Primero de quién es la sesión: solo se lee, se manda y se dice lo suyo.
    if (deQuien) void fijarCuenta(deQuien);
    void leerDevueltos()
      .then(setPorLeer)
      .catch((x: unknown) => console.warn('sin señal: los avisos no se pudieron leer al abrir', x));
    void leerFila()
      .then(setFila)
      .catch((x: unknown) => console.warn('sin señal: la fila no se pudo leer al abrir', x));
    return dejar;
  }, [deQuien]);
  // El mismo objeto mientras sea el primero: que llegue otro no le vuelve a abrir el que está leyendo.
  const primero = porLeer[0] ?? null;
  const devuelto = useMemo(() => (primero ? avisoDevuelto(primero) : null), [primero]);
  const avisar = useRef(alEnviar);
  useEffect(() => {
    avisar.current = alEnviar;
  }, [alEnviar]);
  const sincronizar = useCallback(async () => {
    const r = await sincronizarFila(api).catch((x: unknown) => {
      console.warn('sin señal: el envío de la fila falló', x);
      return null;
    });
    if (!r) return;
    setFila(r.fila);
    const rechazos = r.devueltos.length;
    if (r.enviados && !r.fila.length && !rechazos) setEnviado(true);
    if (r.enviados || rechazos) avisar.current();
  }, [api]);
  const pendientes = fila.length;
  useEffect(() => {
    if (!pendientes) return;
    const r = setInterval(() => void sincronizar(), CADA_MS);
    return () => clearInterval(r);
  }, [pendientes, sincronizar]);
  // C-RED-NO-SE-CUELGA: al volver la app al frente se manda en el momento (y se relee lo que la tarea
  // de fondo ya haya mandado), sin esperar al siguiente intento de 7 s.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void sincronizar();
    });
    return () => sub.remove();
  }, [sincronizar]);
  const vistas = useRef<ReadonlySet<string>>(new Set());
  const alGuardar = useCallback((nueva: PasoGuardado[]) => {
    setFila(nueva);
    // Un paso nuevo limpia el «enviado» de antes. Lo que el servidor no aceptó sigue hasta que lo lea.
    const hayNuevo = nueva.some((q) => !vistas.current.has(q.clave));
    vistas.current = new Set(nueva.map((q) => q.clave));
    if (hayNuevo) setEnviado(false);
  }, []);
  return {
    fila,
    /** Todos los que faltan por leer; `devuelto` es el que toca decir ahora. */
    porLeer,
    devuelto,
    enviado,
    alGuardar,
    sincronizar,
    cerrarAviso: useCallback(() => {
      if (primero)
        void quitarDevuelto(primero).catch((x: unknown) =>
          console.warn('sin señal: el aviso leído no se pudo quitar', x),
        );
      setEnviado(false);
    }, [primero]),
  };
}
