import {
  ADELANTAR_TRAS_MS,
  ESCALONAR_LARGO,
  type Escalonar,
  RUTAS_ARRANQUE_DESPUES,
  RUTAS_ARRANQUE_PRONTO,
  demoraDe,
  leerEscalonar,
  RUTA_ARRANQUE,
  consultaArranque,
  crearPrecarga,
} from './precarga';
import { avisarRed } from './sondeo';
import { avisarRegionNoDisponible, esRegionNoDisponible } from './geobloqueo';
import type { DatosEntrar, DatosRegistro, RespuestaSesion, Usuario } from './esquemas';
import type { HitoDesdeApp } from './rastro';
import type { LugarCuenta } from './lugarCuenta';
import type { CandidatoGerenteEnvio, InvitacionGerente } from './candidatoGerente';

/** C-BIENVENIDA-GRUPO-ZONA: lo que responde `GET /datos/cuentas/grupo-zona`. */
export type RespuestaGrupoZona = {
  /** C-GRUPOS-POR-PUBLICO: de quién es el grupo que llegó (lo decide el servidor por la app). */
  publico?: 'conductores' | 'clientes' | 'comercios' | null;
  zona: { id: string; ciudad: string } | null;
  grupoUrl: string | null;
  /** C-GRUPO-SOPORTE-ZONA: el nombre del grupo que cargó el equipo (null = «Grupo de tu zona»). */
  grupoNombre?: string | null;
  /** El mismo nombre en inglés (si no se cargó, el de español). */
  grupoNombreEn?: string | null;
  bienvenida: boolean;
};

/** C-REGISTRO-TODO-EL-PAIS: lo que responden GET y PUT /datos/cuentas/lugar. */
export type RespuestaLugarCuenta = {
  lugar: LugarCuenta | null;
  zona: { id: string; nombre: string } | null;
  enEspera: boolean;
  /** «Maracaibo, Zulia» (el servidor lo escribe; null sin lugar). */
  lugarEscrito?: string | null;
  /**
   * C-SIN-CIUDAD-NO-EXISTE: la cuenta no tiene ciudad (ni zona ni lugar): se le pide al entrar y no
   * se la deja pasar sin elegirla. Un servidor viejo no la manda: entonces cuenta `lugar === null`.
   */
  falta?: boolean;
  /**
   * C-CANDIDATO-GERENTE: su ciudad no tiene servicio o no tiene Gerente de Zona: se le dan las gracias
   * y se la invita a ser el Gerente de Zona. Un servidor viejo no la manda.
   */
  invitarGerente?: InvitacionGerente | null;
};

/** C-SIN-CIUDAD-NO-EXISTE: ¿a esta cuenta le falta su ciudad? (con la regla de un servidor viejo). */
export const faltaCiudad = (r: RespuestaLugarCuenta | null | undefined) =>
  Boolean(r) && (typeof r?.falta === 'boolean' ? r.falta : r?.lugar === null);

/** Error del servidor contado en palabras claras, con el campo que falló si lo hay. */
export class ErrorApi extends Error {
  constructor(
    message: string,
    public readonly estado: number,
    public readonly campo?: string,
    /** Lo demás que vino en la respuesta (p. ej. el nuevo total al cambiar la dirección). */
    public readonly datos?: Record<string, unknown>,
  ) {
    super(message);
  }
  get sinConexion() {
    return this.estado === 0;
  }
  /** C-BASE-OCUPADA-AMABLE: el servidor está con mucho movimiento (503 `base_ocupada`): pasa solo. */
  get baseOcupada() {
    return this.estado === 503 && this.datos?.codigo === CODIGO_BASE_OCUPADA;
  }
}

/**
 * C-BASE-OCUPADA-AMABLE: ¿es este error el aviso pasajero de «mucho movimiento»? Las pantallas lo
 * pintan en gris (no en rojo) y no lo cuentan como falla: el reintento lo resuelve solo.
 */
export function esErrorBaseOcupada(e: unknown): boolean {
  return e instanceof ErrorApi && e.baseOcupada;
}

export type OpcionesApi = {
  base: string;
  token?: () => string | null | undefined;
  idioma?: () => 'es' | 'en';
  /** Pase del escudo anti-robots (Turnstile). Viaja en una cabecera, no en el cuerpo. */
  pase?: () => string | null | undefined;
  /** Nombre y versión de la app («cliente/0.1.0»): el servidor puede pedir actualizar (426). */
  app?: () => string | null | undefined;
  /** C-CUPON-DIVOOX: el identificador del aparato (antifraude de los regalos); solo en las apps. */
  aparato?: () => string | null | undefined;
  fetch?: typeof fetch;
  /** Cuánto se espera una respuesta antes de darla por perdida (C-PEDIDO-CON-LIMITE). */
  tiempoMs?: number;
  /** C-FOTO-CARA-A-LA-VISTA: cuánto se espera la subida de una foto (con mala señal tarda más). */
  tiempoFotoMs?: number;
  /**
   * C-SESION-TERMINADA: el servidor respondió 401 a una petición CON sesión (venció o la cerraron
   * en otro lado). La app corta sus sondeos y lleva a entrar. Se llama en cada 401; quien la recibe
   * se encarga de actuar una sola vez.
   */
  alSesionTerminada?: (tokenUsado: string, motivo?: MotivoCierre) => void;
  /**
   * C-BASE-POR-PAIS fase 3: solo el panel. Decide la cabecera de celda de cada petición (las lecturas
   * del equipo piden todos los estados; un cambio va a la base de la fila que se está tocando) y
   * recuerda de qué estado vino cada fila de una lectura.
   */
  celdas?: {
    cabecera: (metodo: string, ruta: string, cuerpo: unknown) => string | null;
    recordar: (ruta: string, datos: unknown) => void;
  };
};

/**
 * C-SESION-OTRO-TELEFONO (16 dic 2026): por qué el servidor cerró la sesión sin que la persona saliera.
 * Hoy solo 'otro_telefono' (el conductor entró con su cuenta en otro teléfono).
 */
export type MotivoCierre = 'otro_telefono';
export function motivoCierre(datos: unknown): MotivoCierre | undefined {
  const m = (datos as { motivo?: unknown } | null)?.motivo;
  return m === 'otro_telefono' ? m : undefined;
}

/** Una respuesta que tarda más que esto se corta y se cuenta como «sin conexión». */
export const TIEMPO_PEDIDO_MS = 30_000;
/** Una lectura (GET) se corta antes y se repite una vez: una sola respuesta perdida no deja la pantalla en «…». */
export const TIEMPO_LECTURA_MS = 15_000;

/**
 * C-FOTO-CARA-A-LA-VISTA (23 nov 2026): una foto que no termina de subir en este tiempo se corta y se
 * dice «tardó demasiado» (antes, con mala señal, el botón se quedaba esperando para siempre).
 */
export const TIEMPO_FOTO_MS = 45_000;

/** C-BUSCADOR-SERIO: una petición cancelada a propósito (`senal`) termina con este estado. */
export const ESTADO_CANCELADA = -1;

/**
 * C-SESION-TERMINADA (revisor, 18 nov 2026): solo cierra la sesión un 401 marcado sin dudas por el
 * servidor (código `sesion_terminada` o cabecera `x-sesion: terminada`), o con el mensaje exacto de
 * sesión terminada (respuestas de un servidor anterior a la marca). Un 401 por otra cosa (una
 * contraseña mal escrita en un servidor viejo, una llave de API) nunca saca a la persona.
 */
const MENSAJES_SESION_TERMINADA = new Set([
  'Tu sesión terminó. Vuelve a entrar.',
  'Your session ended. Please sign in again.',
]);
export function esSesionTerminada(
  res: { status: number; headers?: { get(n: string): string | null } },
  datos: unknown,
): boolean {
  // El 429 del freno de llaves vencidas también lleva la marca (pero un 429 cualquiera, no).
  if (res.status !== 401 && res.status !== 429) return false;
  if (res.headers?.get('x-sesion') === 'terminada') return true;
  const d = (datos ?? {}) as { codigo?: unknown; error?: unknown };
  if (d.codigo === 'sesion_terminada') return true;
  return (
    res.status === 401 && typeof d.error === 'string' && MENSAJES_SESION_TERMINADA.has(d.error)
  );
}

/** C-BASE-OCUPADA: el código con que el servidor dice «la base está ocupada» (503). */
export const CODIGO_BASE_OCUPADA = 'base_ocupada';
export function esBaseOcupadaRespuesta(estado: number, datos: unknown): boolean {
  return estado === 503 && (datos as { codigo?: unknown } | null)?.codigo === CODIGO_BASE_OCUPADA;
}
/**
 * C-ESCUDO-BASE (plan V4): los escalones de espera con la base ocupada: 2, 4, 8 y 16 s. Cada espera es
 * al azar entre la mitad y el escalón entero (cada teléfono a su hora, nunca todos juntos) y el
 * Retry-After del servidor manda si pide más.
 */
export const ESCALONES_BASE_OCUPADA = [2000, 4000, 8000, 16000] as const;
export const esperaBaseOcupada = (vez = 1, azar = Math.random()) => {
  const escalon =
    ESCALONES_BASE_OCUPADA[Math.min(Math.max(vez, 1), ESCALONES_BASE_OCUPADA.length) - 1] ?? 16000;
  return escalon / 2 + Math.floor((azar * escalon) / 2);
};
/** La pausa más larga del teléfono con la base ocupada (el último escalón). */
export const PAUSA_MAXIMA_MS = 16_000;
/** C-BASE-CARGA / C-ESCUDO-BASE: el arranque se intenta como mucho cuatro veces y ahí se corta. */
export const RONDAS_ARRANQUE = 4;
/** Un Retry-After más largo que esto es «lo secundario espera» (C-ESCUDO-BASE): vale solo para esa ruta. */
export const RETRY_AFTER_DE_TELEFONO_MS = 8000;
/** Los segundos que pide el servidor (Retry-After), en milisegundos; 0 si no dice nada. */
export function retryAfterMs(res: { headers?: { get(n: string): string | null } }): number {
  const s = Number(res.headers?.get('retry-after'));
  return Number.isFinite(s) && s > 0 ? Math.min(s, 120) * 1000 : 0;
}

/** C-BASE-CARGA: las rutas del arranque que volvieron con la base ocupada (se piden una vez más). */
function rutasOcupadas(respuesta: unknown): string[] {
  const rutas = (respuesta as { rutas?: Record<string, { estado?: unknown; datos?: unknown }> })
    ?.rutas;
  if (!rutas || typeof rutas !== 'object') return [];
  return Object.entries(rutas)
    .filter(([, r]) => esBaseOcupadaRespuesta(Number(r?.estado), r?.datos))
    .map(([ruta]) => ruta);
}

/** Cliente del servidor de Divoox. Lo usan las tres apps y el panel. */
export function crearApi(op: OpcionesApi) {
  const hacer = op.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  // Las apps entran con su propio token y NO mandan la cookie del navegador: en la web, la app
  // (/app, /repartidor) y el panel comparten sitio, y la cookie del panel cambiaba de persona a
  // la app (el cliente veía «Ese pedido no existe»). El panel, sin token, sigue con la cookie.
  const credenciales: 'omit' | 'include' = op.token ? 'omit' : 'include';
  // C-BASE-CARGA: lo que trajo la llamada de arranque (Driver), unos segundos (precarga.ts).
  const precarga = crearPrecarga();
  // C-BASE-CARGA: mientras el arranque viaja, sus rutas lo esperan en vez de salir solas (si la
  // pantalla se monta antes, no se pide todo dos veces).
  const enVuelo = new Set<{
    rutas: Set<string>;
    promesa: Promise<unknown>;
    /** C-OLA-EN-FRIO: suelta ya un escalón que todavía espera su turno. */
    adelantar?: () => void;
  }>();
  // C-OLA-EN-FRIO: cuándo llegó lo esencial del último arranque (0: todavía no) y de qué arranque es.
  let esencialLlego = 0;
  let generacion = 0;
  const enVueloDe = (ruta: string) => [...enVuelo].find((v) => v.rutas.has(ruta));
  // C-BASE-CARGA: cuando la base dice «ocupada», TODO el teléfono espera la misma pausa al azar antes de
  // volver a leer (antes solo esperaba la lectura que chocó y las otras veinte salían igual).
  let pausaHasta = 0;
  // Cuántas veces seguidas dijo «ocupada»: cada vez la pausa se duplica (hasta 30 s) y vuelve a cero
  // con la primera respuesta buena. Espera creciente con azar: el estándar para no hundir más una base
  // saturada cuando cientos de teléfonos insisten a la vez.
  let ocupadasSeguidas = 0;
  // C-BASE-CARGA: las rutas que este teléfono pide por el arranque (solo Driver llama a `precargar`).
  let rutasDelArranque = new Set<string>();
  // Con la base ocupada, las pantallas que piden rutas del arranque no salen sueltas: se juntan hasta
  // que termina la pausa del teléfono y van en UN arranque (antes, veinte pedidos sueltos por teléfono
  // justo cuando la base estaba hundida).
  let juntas: Map<string, { ok: (d: unknown) => void; mal: (e: unknown) => void }[]> | null = null;
  const juntarEnArranque = (ruta: string) =>
    new Promise<unknown>((ok, mal) => {
      if (!juntas) {
        const estas = new Map<string, { ok: (d: unknown) => void; mal: (e: unknown) => void }[]>();
        juntas = estas;
        const espera = Math.max(50, pausaHasta - Date.now() + Math.floor(Math.random() * 1000));
        setTimeout(() => {
          if (juntas === estas) juntas = null;
          void salirJuntas(estas);
        }, espera);
      }
      const lista = juntas.get(ruta) ?? [];
      lista.push({ ok, mal });
      juntas.set(ruta, lista);
    });
  async function salirJuntas(
    estas: Map<string, { ok: (d: unknown) => void; mal: (e: unknown) => void }[]>,
  ) {
    let respuesta: unknown;
    try {
      respuesta = await pedir<unknown>('GET', consultaArranque([...estas.keys()]));
    } catch (e) {
      // Un servidor sin la ruta: cada pantalla vuelve a pedir lo suyo, como antes.
      if (e instanceof ErrorApi && e.estado === 404) {
        rutasDelArranque = new Set();
        for (const [ruta, l] of estas)
          for (const w of l) pedir<unknown>('GET', ruta).then(w.ok, w.mal);
      } else for (const l of estas.values()) for (const w of l) w.mal(e);
      return;
    }
    const rutas = new Map(
      Object.entries(
        (respuesta as { rutas?: Record<string, { estado?: unknown; datos?: unknown }> })?.rutas ??
          {},
      ),
    );
    for (const [ruta, l] of estas) {
      const r = rutas.get(ruta);
      const estado = Number(r?.estado);
      if (esBaseOcupadaRespuesta(estado, r?.datos)) pausar();
      for (const w of l) {
        if (estado >= 200 && estado < 300)
          w.ok(JSON.parse(JSON.stringify(r?.datos ?? null)) as unknown);
        else {
          const d = (r?.datos ?? {}) as { error?: string; campo?: string };
          w.mal(
            new ErrorApi(
              d.error ?? 'Error',
              estado || 0,
              d.campo,
              r?.datos as Record<string, unknown>,
            ),
          );
        }
      }
    }
  }
  // C-ESCUDO-BASE: las rutas a las que el servidor les dijo «vuelve en N segundos» (lo secundario con la
  // base saturada): hasta entonces no salen; el resto del teléfono sigue con su pausa corta.
  const rutaEsperaHasta = new Map<string, { hasta: number; datos: unknown }>();
  const pausar = (pideMs = 0, ruta?: string, datos?: unknown) => {
    ocupadasSeguidas++;
    if (pideMs > RETRY_AFTER_DE_TELEFONO_MS && ruta) {
      rutaEsperaHasta.set(ruta.split('?')[0] ?? ruta, { hasta: Date.now() + pideMs, datos });
      if (rutaEsperaHasta.size > 100) rutaEsperaHasta.clear();
    }
    const espera = Math.max(
      esperaBaseOcupada(ocupadasSeguidas),
      Math.min(pideMs, RETRY_AFTER_DE_TELEFONO_MS),
    );
    pausaHasta = Math.max(pausaHasta, Date.now() + Math.min(PAUSA_MAXIMA_MS, espera));
  };

  async function pedir<T>(
    metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    ruta: string,
    cuerpo?: unknown,
    /** Cabeceras extra (p. ej. `Idempotency-Key` en las rutas de Divoox Flex que crean cosas). */
    extra?: {
      cabeceras?: Record<string, string>;
      /** Cancela la petición (p. ej. el buscador, al escribir otra letra). No se reintenta. */
      senal?: AbortSignal;
    },
  ): Promise<T> {
    // C-BASE-CARGA: una lectura que ya trajo el arranque sale de aquí; un envío borra lo guardado.
    if (metodo === 'GET') {
      const guardada = precarga.tomar(ruta);
      if (guardada) return guardada.datos as T;
      const viaja = enVueloDe(ruta);
      if (viaja) {
        // C-OLA-EN-FRIO: una pantalla que el conductor abre cuando lo esencial ya está no espera el
        // escalón (hasta 90 s): lo adelanta. Las tarjetas que se montan con Inicio sí esperan su turno.
        if (viaja.adelantar && esencialLlego && Date.now() - esencialLlego > ADELANTAR_TRAS_MS)
          viaja.adelantar();
        await viaja.promesa.catch(() => undefined);
        const llego = precarga.tomar(ruta);
        if (llego) return llego.datos as T;
      }
      // C-ESCUDO-BASE: el servidor pidió que esta ruta espere: no sale (ni una llamada) hasta entonces.
      const sola = ruta.split('?')[0] ?? ruta;
      const espera = rutaEsperaHasta.get(sola);
      if (espera && espera.hasta > Date.now()) {
        // La misma respuesta que dio el servidor (su aviso, en su idioma), sin volver a preguntar.
        const d = (espera.datos ?? {}) as { error?: string };
        throw new ErrorApi(d.error ?? '', 503, undefined, {
          ...(espera.datos as Record<string, unknown>),
          codigo: CODIGO_BASE_OCUPADA,
        });
      }
      if (espera) rutaEsperaHasta.delete(sola);
      if (ocupadasSeguidas > 0 && rutasDelArranque.has(ruta) && !extra?.senal)
        return (await juntarEnArranque(ruta)) as T;
      const pausa = pausaHasta - Date.now();
      if (pausa > 0 && !extra?.senal?.aborted)
        await new Promise((r) => setTimeout(r, pausa + Math.floor(Math.random() * 1000)));
    } else precarga.olvidar();
    const headers: Record<string, string> = { accept: 'application/json', ...extra?.cabeceras };
    if (cuerpo !== undefined) headers['content-type'] = 'application/json';
    // El servidor contesta los avisos y errores en este idioma (el inglés es el principal).
    const idioma = op.idioma?.();
    if (idioma) headers['x-idioma'] = idioma;
    const token = op.token?.();
    if (token) headers.authorization = `Bearer ${token}`;
    const pase = op.pase?.();
    if (pase) headers['cf-turnstile-response'] = pase;
    const app = op.app?.();
    if (app) headers['x-tumbite-app'] = app;
    // C-CUENTA-UNICA: la app de clientes y Driver (desde esta versión) saben ofrecer el papel que
    // falta con la misma cuenta. Divoox Merchant no lo dice y el servidor la trata como siempre.
    if (app && /^(cliente|repartidor)\//.test(app)) headers['x-cuenta-unica'] = '1';
    const aparato = op.aparato?.();
    if (aparato) headers['x-aparato'] = aparato;
    const celda = op.celdas?.cabecera(metodo, ruta, cuerpo);
    if (celda && !headers['x-divoox-celda']) headers['x-divoox-celda'] = celda;
    // Sin límite, una petición sin respuesta dejaba la pantalla cargando para siempre.
    // C-LECTURA-REINTENTO: una lectura que no responde se repite una vez; un envío nunca se repite.
    const intento = async (ms: number) => {
      const corte = typeof AbortController === 'undefined' ? null : new AbortController();
      if (extra?.senal?.aborted) throw new Error('cancelada');
      const reloj = corte ? setTimeout(() => corte.abort(), ms) : null;
      extra?.senal?.addEventListener('abort', () => corte?.abort(), { once: true });
      try {
        const init = {
          method: metodo,
          headers,
          body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
          credentials: credenciales,
          signal: corte?.signal,
        } as Parameters<typeof fetch>[1];
        const r = await hacer(`${op.base}${ruta}`, init);
        return { r, reloj };
      } catch (e) {
        if (reloj) clearTimeout(reloj);
        throw e;
      }
    };
    let res: Response;
    let reloj: ReturnType<typeof setTimeout> | null;
    try {
      ({ r: res, reloj } =
        metodo === 'GET'
          ? await intento(op.tiempoMs ?? TIEMPO_LECTURA_MS).catch((e: unknown) => {
              if (extra?.senal?.aborted) throw e;
              return intento(op.tiempoMs ?? TIEMPO_PEDIDO_MS);
            })
          : await intento(op.tiempoMs ?? TIEMPO_PEDIDO_MS));
    } catch {
      if (extra?.senal?.aborted) throw new ErrorApi('', ESTADO_CANCELADA);
      avisarRed(false);
      throw new ErrorApi(
        op.idioma?.() === 'en'
          ? 'No connection. Your info is safe here; try again in a moment.'
          : 'Sin conexión. Lo que escribiste sigue aquí; intenta de nuevo en un momento.',
        0,
      );
    }
    let datos: unknown = await res.json().catch(() => null);
    if (reloj) clearTimeout(reloj);
    // C-BASE-OCUPADA: la base del servidor saturada es cosa de segundos. Una lectura se repite UNA vez,
    // con una espera al azar (cada teléfono a su hora: nunca todos juntos contra la misma base).
    const pide = retryAfterMs(res);
    if (esBaseOcupadaRespuesta(res.status, datos)) pausar(pide, ruta, datos);
    else if (res.ok) ocupadasSeguidas = 0;
    // El arranque tiene sus propias rondas (cuatro intentos en total): aquí no se repite. Tampoco lo que
    // el servidor mandó a esperar más de la cuenta (lo secundario con la base saturada).
    if (
      metodo === 'GET' &&
      esBaseOcupadaRespuesta(res.status, datos) &&
      !extra?.senal?.aborted &&
      !ruta.startsWith(RUTA_ARRANQUE) &&
      pide <= RETRY_AFTER_DE_TELEFONO_MS
    ) {
      await new Promise((r) => setTimeout(r, Math.max(1000, pausaHasta - Date.now())));
      try {
        ({ r: res, reloj } = await intento(op.tiempoMs ?? TIEMPO_LECTURA_MS));
        datos = await res.json().catch(() => null);
        if (reloj) clearTimeout(reloj);
        if (esBaseOcupadaRespuesta(res.status, datos)) pausar(retryAfterMs(res), ruta, datos);
        else if (res.ok) ocupadasSeguidas = 0;
      } catch {
        // Sin respuesta al repetir: queda el aviso de la base ocupada que ya llegó.
      }
    }
    // Hubo respuesta: si venía de un rato sin red, los sondeos que esperaban preguntan ya.
    avisarRed(true);
    if (!res.ok) {
      // C-GEOBLOQUEO-SANCIONES: el servidor dijo «Divoox no está disponible en tu región» (451): la
      // app y la web tapan todo con esa pantalla; ningún pedido ni pago sigue.
      if (esRegionNoDisponible(res.status, datos)) avisarRegionNoDisponible();
      if (token && esSesionTerminada(res, datos))
        op.alSesionTerminada?.(token, motivoCierre(datos));
      const d = (datos ?? {}) as { error?: string; campo?: string };
      throw new ErrorApi(
        d.error ??
          (op.idioma?.() === 'es'
            ? 'Algo salió mal. Intenta de nuevo.'
            : 'Something went wrong. Try again.'),
        res.status,
        d.campo,
        (datos ?? undefined) as Record<string, unknown> | undefined,
      );
    }
    if (metodo === 'GET') op.celdas?.recordar(ruta, datos);
    return datos as T;
  }

  /**
   * Sube un archivo tal cual (foto o firma de Divoox Flex) con cabeceras propias (Idempotency-Key)
   * y devuelve el JSON del servidor. Sin red: ErrorApi con estado 0, para la cola sin conexión.
   */
  async function subirArchivo<T>(
    archivo: Blob,
    ruta: string,
    cabeceras: Record<string, string> = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'content-type': archivo.type || 'application/octet-stream',
      ...cabeceras,
    };
    const idioma = op.idioma?.();
    if (idioma) headers['x-idioma'] = idioma;
    const token = op.token?.();
    if (token) headers.authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await hacer(`${op.base}${ruta}`, {
        method: 'POST',
        headers,
        body: archivo,
        credentials: credenciales,
      } as Parameters<typeof fetch>[1]);
    } catch {
      throw new ErrorApi(
        op.idioma?.() === 'en'
          ? 'No connection. It stays saved and will be sent when you have signal.'
          : 'Sin conexión. Queda guardado y se manda cuando haya señal.',
        0,
      );
    }
    const datos = (await res.json().catch(() => null)) as
      (T & { error?: string; campo?: string }) | null;
    if (token && esSesionTerminada(res, datos)) op.alSesionTerminada?.(token, motivoCierre(datos));
    if (esRegionNoDisponible(res.status, datos)) avisarRegionNoDisponible();
    if (!res.ok)
      throw new ErrorApi(
        datos?.error ??
          (op.idioma?.() === 'es'
            ? 'No se pudo subir el archivo.'
            : 'The file couldn’t be uploaded.'),
        res.status,
        datos?.campo,
      );
    return datos as T;
  }

  /** Sube una foto tal cual (sin JSON). El servidor revisa que de verdad sea una imagen. */
  async function subirFoto(
    foto: Blob,
    ruta = '/datos/mi-restaurante/fotos',
    /** Cabeceras de más (C-CAMILA-FALLOS: la ficha del chat de la web, x-camila-visita). */
    cabeceras: Record<string, string> = {},
  ): Promise<{ url: string; adjunto?: string }> {
    const datos = await enviarFoto(foto, ruta, cabeceras);
    // C-CAMILA-REPORTE-CONVERSADO: la captura del chat vuelve con su id («adjunto»), no con una dirección.
    return { url: datos?.url ?? '', ...(datos?.adjunto ? { adjunto: String(datos.adjunto) } : {}) };
  }

  /**
   * C-VERIFICACION-ASISTENTE: sube una foto y devuelve TODO lo que contestó el servidor (el
   * asistente de papeles necesita lo que vio la IA al momento: `ia.color` y `ia.aviso`).
   */
  async function subirFotoCon<T>(
    foto: Blob,
    ruta: string,
    /** Cabeceras de más (C-TRES-FOTOS: el GPS y la hora de la foto, x-foto-*). */
    cabeceras: Record<string, string> = {},
  ): Promise<T> {
    return (await enviarFoto(foto, ruta, cabeceras)) as T;
  }

  type RespuestaFoto = { url?: string; adjunto?: string; error?: string; campo?: string };
  async function enviarFoto(
    foto: Blob,
    ruta: string,
    cabeceras: Record<string, string>,
  ): Promise<RespuestaFoto | null> {
    const headers: Record<string, string> = {
      ...cabeceras,
      accept: 'application/json',
      // C-FOTO-ENTREGA-IPHONE: en el iPhone la foto de la cámara sale sin tipo; es una foto, y el
      // servidor igual revisa sus bytes.
      'content-type': foto.type || 'image/jpeg',
    };
    const idioma = op.idioma?.();
    if (idioma) headers['x-idioma'] = idioma;
    const token = op.token?.();
    if (token) headers.authorization = `Bearer ${token}`;
    let res: Response;
    // C-FOTO-CARA-A-LA-VISTA: con límite. Sin él, con mala señal, la subida esperaba para siempre.
    const corte = typeof AbortController === 'undefined' ? null : new AbortController();
    let tardo = false;
    const reloj = corte
      ? setTimeout(() => {
          tardo = true;
          corte.abort();
        }, op.tiempoFotoMs ?? TIEMPO_FOTO_MS)
      : null;
    const en = op.idioma?.() === 'en';
    try {
      res = await hacer(`${op.base}${ruta}`, {
        method: 'POST',
        headers,
        body: foto,
        credentials: credenciales,
        signal: corte?.signal,
      } as Parameters<typeof fetch>[1]);
    } catch {
      if (reloj) clearTimeout(reloj);
      avisarRed(false);
      throw tardo
        ? new ErrorApi(
            en
              ? 'The upload took too long. Check your signal and tap Retry: your photo is still here.'
              : 'La subida tardó demasiado. Revisa tu señal y toca Reintentar: tu foto sigue aquí.',
            0,
            undefined,
            { motivo: 'tiempo' },
          )
        : new ErrorApi(
            en
              ? 'No connection. Your photo is still here; tap Retry when you have signal.'
              : 'Sin conexión. Tu foto sigue aquí; toca Reintentar cuando tengas señal.',
            0,
            undefined,
            { motivo: 'sin_conexion' },
          );
    }
    const datos = (await res.json().catch(() => null)) as RespuestaFoto | null;
    if (reloj) clearTimeout(reloj);
    avisarRed(true);
    // C-FOTO-ENTREGA-IPHONE: si el servidor dijo que sí, la foto subió (algunas rutas no devuelven
    // su dirección); antes eso salía como «No se pudo subir la foto.» con la foto ya guardada.
    if (token && esSesionTerminada(res, datos)) op.alSesionTerminada?.(token, motivoCierre(datos));
    if (!res.ok)
      throw new ErrorApi(
        datos?.error ??
          (op.idioma?.() === 'es'
            ? 'No se pudo subir la foto.'
            : 'The photo couldn’t be uploaded.'),
        res.status,
        datos?.campo,
        { motivo: res.status >= 500 ? 'servidor' : 'rechazo' },
      );
    return datos;
  }

  /**
   * Una foto privada (con la sesión) lista para mostrar: la recogida o la entrega de un pedido.
   * Vuelve como «data:» para que sirva igual en el celular y en la web.
   */
  async function verFoto(
    ruta: string,
    /** Cabeceras de más (la ficha del chat de la web sin cuenta, x-camila-visita). */
    cabeceras: Record<string, string> = {},
  ): Promise<string> {
    const headers: Record<string, string> = { ...cabeceras };
    const token = op.token?.();
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await hacer(`${op.base}${ruta}`, {
      headers,
      credentials: credenciales,
    } as Parameters<typeof fetch>[1]);
    if (token && esSesionTerminada(res, null)) op.alSesionTerminada?.(token);
    if (!res.ok) throw new ErrorApi('', res.status);
    const blob = await res.blob();
    // FileReader existe en el celular y en el navegador (no en el servidor, que nunca lo usa).
    type Lector = {
      result: unknown;
      onload: (() => void) | null;
      onerror: (() => void) | null;
      readAsDataURL: (b: Blob) => void;
    };
    const ClaseLector = (globalThis as unknown as { FileReader: new () => Lector }).FileReader;
    return await new Promise<string>((ok, mal) => {
      const lector = new ClaseLector();
      lector.onload = () => ok(String(lector.result));
      lector.onerror = () => mal(new ErrorApi('', 0));
      lector.readAsDataURL(blob);
    });
  }

  /**
   * C-BASE-CARGA: pide todo lo del arranque en UNA petición y lo guarda para las pantallas. Nunca rompe:
   * con un servidor viejo o sin red, devuelve 0 y cada pantalla pide lo suyo como antes.
   */
  async function precargar(rutas: string[]): Promise<number> {
    rutasDelArranque = new Set(rutas);
    const esta = ++generacion;
    esencialLlego = 0;
    // C-OLA-EN-FRIO: cuándo sale cada escalón lo dice el servidor en su primera respuesta (corto en el
    // sitio de pruebas y en las pruebas de pantallas); si no dice nada, el de producción.
    let escalonar: Escalonar | null = null;
    const una = async (lista: string[]) => {
      const r = await pedir<unknown>('GET', consultaArranque(lista));
      escalonar ??= leerEscalonar((r as { escalonar?: unknown } | null)?.escalonar);
      return { guardadas: precarga.guardar(r), ocupadas: rutasOcupadas(r) };
    };
    // Lo que la base no alcanzó a leer (ocupada) se vuelve a pedir en UN solo arranque, tras la pausa
    // del teléfono (que crece cada vez), hasta cuatro intentos en total. Mientras tanto las pantallas lo
    // esperan. Antes cada pantalla salía a pedirlo suelto: veinte peticiones en vez de una.
    const cargar = async (lista: string[]) => {
      let guardadas = 0;
      let faltan = lista;
      for (let ronda = 0; ronda < RONDAS_ARRANQUE && faltan.length; ronda++) {
        if (ronda > 0) {
          const espera = Math.min(PAUSA_MAXIMA_MS, esperaBaseOcupada(ronda));
          pausaHasta = Math.max(pausaHasta, Date.now() + espera);
        }
        try {
          const r = await una(faltan);
          guardadas += r.guardadas;
          faltan = r.ocupadas;
        } catch (e) {
          // El arranque entero volvió ocupado: se repite todo en la ronda siguiente.
          if (!(e instanceof ErrorApi && esBaseOcupadaRespuesta(e.estado, e.datos))) {
            // Un servidor viejo (sin la ruta): nada se junta, cada pantalla pide lo suyo.
            if (e instanceof ErrorApi && e.estado === 404) rutasDelArranque = new Set();
            throw e;
          }
        }
      }
      return guardadas;
    };
    const viajar = (lista: string[], promesa: Promise<number>, adelantar?: () => void) => {
      const propio = { rutas: new Set(lista), promesa, adelantar };
      enVuelo.add(propio);
      return promesa
        .catch(() => 0)
        .finally(() => {
          enVuelo.delete(propio);
        });
    };
    const camino = (r: string) => r.split('?')[0] ?? r;
    const ahora = rutas.filter(
      (r) => !RUTAS_ARRANQUE_DESPUES.has(camino(r)) && !RUTAS_ARRANQUE_PRONTO.has(camino(r)),
    );
    const primero = cargar(ahora);
    // C-ESCUDO-BASE y C-OLA-EN-FRIO: lo esencial ya; la campana y los cobros en mano unos segundos
    // después (de 3 a 10 s); las tarjetas de abajo de 20 a 90 s después, cada escalón en su propio
    // arranque y al azar. Así trescientos teléfonos que abren a la vez no le piden todo a la base en el
    // mismo segundo. Las pantallas que lo piden antes lo esperan (enVuelo) y nunca pintan un cero.
    const escalon = (lista: string[], cual: (e: Escalonar) => readonly [number, number]) => {
      if (!lista.length) return;
      let soltar = () => undefined as void;
      const suelto = new Promise<void>((r) => {
        soltar = r;
      });
      void viajar(
        lista,
        (async () => {
          await primero.catch(() => undefined);
          // Un servidor sin la ruta: lo de después lo pide cada pantalla, como antes.
          if (!rutasDelArranque.size || esta !== generacion) return 0;
          const ms = demoraDe(cual(escalonar ?? ESCALONAR_LARGO));
          if (ms > 0) await Promise.race([new Promise((r) => setTimeout(r, ms)), suelto]);
          // Otra cuenta entró mientras tanto: su propio arranque ya lo pidió.
          if (esta !== generacion) return 0;
          return cargar(lista);
        })(),
        () => soltar(),
      );
    };
    escalon(
      rutas.filter((r) => RUTAS_ARRANQUE_PRONTO.has(camino(r))),
      (e) => e.prontoMs,
    );
    escalon(
      rutas.filter((r) => RUTAS_ARRANQUE_DESPUES.has(camino(r))),
      (e) => e.despuesMs,
    );
    void primero
      .catch(() => undefined)
      .finally(() => {
        if (esta === generacion) esencialLlego = Date.now();
      });
    return ahora.length ? viajar(ahora, primero) : 0;
  }

  return {
    pedir,
    precargar,
    subirFoto,
    subirFotoCon,
    subirArchivo,
    verFoto,
    registro: (d: DatosRegistro) => pedir<RespuestaSesion>('POST', '/datos/cuentas/registro', d),
    /**
     * C-FOTO-CARA-A-LA-VISTA: un hito del embudo del conductor (la tarjeta de la cara, la cámara, una
     * subida fallida). El servidor guarda UNA fila por hito y motivo, la primera vez. Nunca rompe la
     * pantalla: si falla, devuelve false.
     */
    hito: (hito: HitoDesdeApp, motivo = '') =>
      pedir<{ ok: boolean }>('POST', '/datos/rastro/hito', { hito, motivo })
        .then((r) => Boolean(r?.ok))
        .catch(() => false),
    /** C-RASTRO: un paso del registro de antes de crear la cuenta (el servidor solo suma a un contador). */
    pasoRegistro: (app: 'cliente' | 'repartidor', paso: 'abrio' | 'formulario' | 'revisar') =>
      pedir<{ ok: boolean }>('POST', '/datos/rastro/paso', { app, paso }),
    entrar: (d: DatosEntrar) => pedir<RespuestaSesion>('POST', '/datos/cuentas/entrar', d),
    salir: () => pedir<{ ok: true }>('POST', '/datos/cuentas/salir', {}),
    yo: () => pedir<{ usuario: Usuario }>('GET', '/datos/cuentas/yo'),
    /** C-ACTUALIZAR-OBLIGATORIO: ¿el conductor tiene un viaje, pedido o ruta en curso? */
    trabajoEnCurso: () => pedir<{ enCurso: boolean }>('GET', '/datos/conductor/trabajo-en-curso'),
    borrarCuenta: () => pedir<{ ok: true }>('DELETE', '/datos/cuentas/yo'),
    /** C-REGISTRO-TODO-EL-PAIS: dónde vive la cuenta, su zona (si la hay) y si espera que abramos. */
    lugarCuenta: () => pedir<RespuestaLugarCuenta>('GET', '/datos/cuentas/lugar'),
    /** C-REGISTRO-TODO-EL-PAIS: cambia dónde vive. Nunca responde «no disponible». */
    cambiarLugarCuenta: (lugar: LugarCuenta) =>
      pedir<RespuestaLugarCuenta>('PUT', '/datos/cuentas/lugar', { lugar }),
    /** C-CANDIDATO-GERENTE: el formulario corto «Sé el Gerente de Zona de {zona}». */
    candidatoGerente: (d: CandidatoGerenteEnvio) =>
      pedir<{ ok: true; id: string }>('POST', '/datos/cuentas/candidato-gerente', d),
    /** C-BIENVENIDA-GRUPO-ZONA: el grupo de WhatsApp de su zona y si toca la bienvenida (una vez). */
    grupoZona: () => pedir<RespuestaGrupoZona>('GET', '/datos/cuentas/grupo-zona'),
    /** C-BIENVENIDA-GRUPO-ZONA: ya vio la bienvenida; no vuelve a salir en ningún aparato. */
    grupoZonaVista: () => pedir<{ ok: boolean }>('POST', '/datos/cuentas/grupo-zona/vista', {}),
  };
}

export type Api = ReturnType<typeof crearApi>;
