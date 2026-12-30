import { MINIMO_CORTE_S, estadoConectado, revisarUbicacion } from '@tumbite/compartido';

/**
 * C-CONECTADO-DE-VERDAD (28 dic 2026) — todos los países · Driver. Cuándo se le dice al conductor que el
 * servidor no está recibiendo su ubicación, y qué hace el único botón que lo arregla. Sin React ni Expo.
 *
 * Manda la hora del último envío que el servidor ACEPTÓ, nunca el permiso. Tres minutos: el latido es
 * de dos (un hueco normal no llega) y a los tres el servidor deja de contarlo para darle viajes.
 */
export const SIN_UBICACION_MS = MINIMO_CORTE_S * 1000;
/** Al volver a la app la posición sale sola: se le da este rato antes de decir nada. */
export const GRACIA_AL_VOLVER_MS = 30_000;
/**
 * Donde `ubicacionFondo.ts` guarda esa hora (la prueba comprueba que las dos llaves sean la misma).
 */
export const LLAVE_ULTIMO_EXITO = 'divoox.rastreo-ultimo-exito';

export function sinUbicacion(p: {
  ahora: number;
  /** La hora del último envío aceptado; null = ninguno desde que se conectó. */
  ultimoExitoEn: number | null;
  /** Desde cuándo está conectado y esperando en esta pantalla. */
  esperandoDesde: number;
  /** Cuándo volvió la app a estar delante. */
  delanteDesde: number;
  /** Ya se le está diciendo: volver a la app no lo borra, solo un envío aceptado. */
  yaAvisado?: boolean;
}): boolean {
  if (!p.yaAvisado && p.ahora - p.delanteDesde < GRACIA_AL_VOLVER_MS) return false;
  // Una hora del futuro (le cambiaron el reloj al teléfono) no dice nada.
  const ultimo = p.ultimoExitoEn !== null && p.ultimoExitoEn <= p.ahora ? p.ultimoExitoEn : 0;
  // Desde la más reciente de las dos: un envío de antes de esta espera no la da por perdida al empezar.
  return p.ahora - Math.max(ultimo, p.esperandoDesde) >= SIN_UBICACION_MS;
}

/**
 * C-SERVICIO-REVIVE en la pantalla (28 dic 2026): cuánto se espera, desde que se vio que Android le quitó
 * el primer plano al servicio, antes de sacar la franja. Hasta ahí solo se dice «Reconectando».
 */
export const SIN_PRIMER_PLANO_AVISO_MS = 30_000;

/** Lo que la franja de estado dice del servicio: nada, que se está rearmando, o que no se repuso. */
export type EstadoServicio = 'bien' | 'reconectando' | 'sin';

/**
 * Desde cuándo falta el primer plano, para guardarlo entre una mirada y la siguiente. Se borra en cuanto
 * Android dice que volvió o que no se sabe (null: iPhone, web, compilación anterior). Un reloj que
 * retrocedió vuelve a empezar la cuenta.
 */
export const sinPrimerPlanoDesde = (p: {
  primerPlano: boolean | null;
  desde: number | null;
  ahora: number;
}): number | null =>
  p.primerPlano !== false ? null : p.desde !== null && p.desde <= p.ahora ? p.desde : p.ahora;

/**
 * Mientras se rearma (el margen de `estadoConectado`) no cambia nada; pasado el margen se dice
 * «Reconectando»; si a los treinta segundos no se repuso, sale la franja con su botón.
 */
export function estadoServicio(p: {
  primerPlano: boolean | null;
  desde: number | null;
  ahora: number;
}): EstadoServicio {
  const estado = estadoConectado({
    conectado: true,
    primerPlano: p.primerPlano,
    sinPrimerPlanoDesde: p.desde,
    ahora: p.ahora,
  });
  if (estado !== 'sin_primer_plano' || p.desde === null) return 'bien';
  return p.ahora - p.desde >= SIN_PRIMER_PLANO_AVISO_MS ? 'sin' : 'reconectando';
}

/** El siguiente paso, uno solo, cuando el botón no pudo arreglarlo. */
export type PasoUbicacion = CausaTelefono | 'cielo' | 'internet' | 'reiniciar';

/** Lo que se ve en el teléfono mismo: se dice enseguida, sin esperar los tres minutos. */
export type CausaTelefono = 'permiso' | 'gps' | 'precisa';
const CAUSAS: readonly unknown[] = ['permiso', 'gps', 'precisa'] satisfies CausaTelefono[];

/** Con la misma regla que la revisión del servicio (C-SERVICIO-REVIVE). Lo que no se pudo leer (null) no avisa. */
export function causaEnElTelefono(p: {
  gps: boolean | null;
  permiso: boolean | null;
  precisa: boolean | null;
}): CausaTelefono | null {
  const falla = revisarUbicacion({ ...p, fondo: null, servicioVivo: null });
  if (falla === 'gps_apagado') return 'gps';
  if (falla === 'sin_permiso') return 'permiso';
  return falla === 'aproximada' ? 'precisa' : null;
}

/** Los pasos que se arreglan en los ajustes del teléfono: el botón los abre. */
export const abreAjustes = (paso: PasoUbicacion | null) => CAUSAS.includes(paso);

/**
 * El paso que quedó del último toque solo vale si sigue siendo verdad: con otra causa a la vista, o con la
 * suya ya arreglada, la franja vuelve a empezar.
 */
export const pasoVigente = (paso: PasoUbicacion | null, causa: CausaTelefono | null) =>
  causa === null ? (abreAjustes(paso) ? null : paso) : paso === causa ? paso : null;

/** Lo más que el botón espera al servicio cuando Android dice que sigue sin primer plano. */
export const ESPERA_REARMADO_MS = 3_000;

// Una muestra nativa puede tardar 10 s. Si hay puntos pendientes del viaje, la consulta de
// propiedad añade hasta 4 s y el envío hasta 6 s. Se deja 1 s para el paso entre hilos.
export const ESPERA_ACUSE_NATIVO_MS = 21_000;
export const ESPERA_ACUSE_EXPO_MS = 2_000;
const INTERVALO_ACUSE_MS = 200;

/** Consulta al emisor del intento sin volver a pedir una lectura. Incluye la comprobación final. */
export async function esperarAcuseUbicacion(p: {
  desde: number;
  nativo: boolean;
  ultimoEnvio: () => Promise<number | null>;
  nativoActivo: () => boolean;
  montado: () => boolean;
}): Promise<boolean> {
  const vigente = () => p.montado() && p.nativoActivo() === p.nativo;
  const tope = p.nativo ? ESPERA_ACUSE_NATIVO_MS : ESPERA_ACUSE_EXPO_MS;
  const fin = Date.now() + tope;
  // Si el almacén de Expo no responde, tampoco se queda esperando el botón. Una consulta al
  // borde del plazo tiene un último intervalo para devolver el registro que ya se guardó.
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const vence = new Promise<'agotado'>((resolver) => {
    temporizador = setTimeout(() => resolver('agotado'), tope + INTERVALO_ACUSE_MS);
  });
  try {
    while (vigente()) {
      const ultimo = await Promise.race([p.ultimoEnvio(), vence]);
      if (ultimo === 'agotado') return false;
      const ahora = Date.now();
      if (ultimo !== null && ultimo >= p.desde && ultimo <= ahora && ultimo <= fin)
        return vigente();
      if (ahora >= fin) return false;
      await new Promise((resolver) =>
        setTimeout(resolver, Math.min(INTERVALO_ACUSE_MS, fin - ahora)),
      );
    }
    return false;
  } finally {
    clearTimeout(temporizador);
  }
}

/**
 * Lo que hace el botón: el permiso, la ubicación del teléfono, volver a armar el servicio y mandar la
 * posición ya. null = el servidor la aceptó. Solo eso cuenta como arreglado.
 */
export async function arreglarUbicacion(d: {
  permiso: () => Promise<boolean>;
  gps: () => Promise<boolean>;
  precisa: () => Promise<boolean>;
  rearmar: () => Promise<unknown>;
  /** Con el motor nativo vivo, rearmar ya solicita una lectura inmediata. */
  nativoActivo?: () => boolean;
  mandar: () => Promise<'mandada' | 'sin_lectura' | 'sin_red'>;
  llego: (nativo: boolean, desde: number) => Promise<boolean>;
  sinRed: () => boolean;
  /** ¿El servicio está en primer plano, según Android? Sin ella no se mira. */
  primerPlano?: () => boolean | null;
}): Promise<PasoUbicacion | null> {
  if (!(await d.permiso())) return 'permiso';
  if (!(await d.gps())) return 'gps';
  if (!(await d.precisa())) return 'precisa';
  // Con A+B la lectura la pide el servicio. Con Expo la pantalla la manda sin esperar el rearme.
  const nativo = d.nativoActivo?.() === true;
  const desde = Date.now();
  const rearmado = d
    .rearmar()
    .catch((e: unknown) => console.warn('ubicación: no se pudo rearmar', e));
  const envio = nativo ? 'solicitada' : await d.mandar();
  if (envio === 'sin_lectura') return 'cielo';
  if (
    envio !== 'sin_red' &&
    (await d.llego(nativo, desde)) &&
    (d.nativoActivo?.() === true) === nativo
  ) {
    // Llegó la de ahora, pero sin primer plano no saldrá con la pantalla apagada: no se da por arreglado.
    const enPrimerPlano = d.primerPlano;
    if (!enPrimerPlano || enPrimerPlano() !== false) return null;
    await Promise.race([rearmado, new Promise((listo) => setTimeout(listo, ESPERA_REARMADO_MS))]);
    return enPrimerPlano() === false || (d.nativoActivo?.() === true) !== nativo
      ? 'reiniciar'
      : null;
  }
  return envio === 'sin_red' || d.sinRed() ? 'internet' : 'reiniciar';
}

export const TEXTOS_SIN_UBICACION = {
  es: {
    titulo: 'Sin ubicación',
    detalle: 'No te están llegando viajes.',
    inicio: 'Driver no está recibiendo tu ubicación. Así no te llegan viajes.',
    arreglar: 'Arreglar',
    ajustes: 'Abrir los ajustes',
    otraVez: 'Intentar otra vez',
    aproximada: 'Ubicación aproximada',
    pueden: 'Te pueden faltar viajes.',
    reconectando: 'Reconectando tu ubicación…',
    servicio:
      'Driver no puede seguir tu ubicación con la pantalla apagada. Te pueden faltar viajes.',
    causas: {
      permiso: 'Driver no tiene permiso para ver tu ubicación. Así no te llegan viajes.',
      gps: 'La ubicación de tu teléfono está apagada. Así no te llegan viajes.',
      precisa: 'Driver solo recibe tu zona aproximada. Te pueden faltar viajes.',
    } satisfies Record<CausaTelefono, string>,
    pasos: {
      precisa:
        'Driver solo recibe tu zona aproximada. En los ajustes, activa la ubicación precisa.',
      permiso: 'Tu ubicación no llega: falta el permiso. En los ajustes, permite la ubicación.',
      gps: 'Tu ubicación no llega: está apagada en el teléfono. Enciéndela en los ajustes.',
      cielo:
        'Todavía no llega: el teléfono no te encuentra. Sal a un lugar abierto y toca otra vez.',
      internet:
        'Tu ubicación no llega: no hay internet. Revisa tus datos o el wifi y toca otra vez.',
      reiniciar: 'Todavía no llega tu ubicación. Cierra Driver y ábrelo de nuevo.',
    } satisfies Record<PasoUbicacion, string>,
  },
  en: {
    titulo: 'No location',
    detalle: 'You’re not receiving trips.',
    inicio: 'Driver isn’t receiving your location, so you’re not getting trips.',
    arreglar: 'Fix it',
    ajustes: 'Open settings',
    otraVez: 'Try again',
    aproximada: 'Approximate location',
    pueden: 'You may miss trips.',
    reconectando: 'Reconnecting your location…',
    servicio: 'Driver can’t follow your location with the screen off. You may miss trips.',
    causas: {
      permiso: 'Driver doesn’t have permission to see your location, so you’re not getting trips.',
      gps: 'Your phone’s location is off, so you’re not getting trips.',
      precisa: 'Driver only gets your approximate area. You may miss trips.',
    } satisfies Record<CausaTelefono, string>,
    pasos: {
      precisa: 'Driver only gets your approximate area. In settings, turn on precise location.',
      permiso: 'Your location isn’t coming through: permission is off. Allow location in settings.',
      gps: 'Your location isn’t coming through: it’s off on your phone. Turn it on in settings.',
      cielo:
        'Still not coming through: your phone can’t find you. Move to an open area and try again.',
      internet:
        'Your location isn’t coming through: no internet. Check your data or Wi-Fi and try again.',
      reiniciar: 'Your location still isn’t coming through. Close Driver and open it again.',
    } satisfies Record<PasoUbicacion, string>,
  },
};

/** El texto y el botón que tocan: siempre uno de cada uno. */
export function textoSinUbicacion(
  idioma: string,
  paso: PasoUbicacion | null,
  causa: CausaTelefono | null = null,
  /** Lo único que falla es el servicio sin primer plano: la de ahora sí llega, y no se dice que no. */
  soloServicio = false,
): { texto: string; boton: string } {
  const t = idioma === 'en' ? TEXTOS_SIN_UBICACION.en : TEXTOS_SIN_UBICACION.es;
  if (!paso) {
    const porque = causa && new Map<string, string>(Object.entries(t.causas)).get(causa);
    return { texto: porque || (soloServicio ? t.servicio : t.inicio), boton: t.arreglar };
  }
  const texto = new Map<string, string>(Object.entries(t.pasos)).get(paso) ?? t.inicio;
  return { texto, boton: abreAjustes(paso) ? t.ajustes : t.otraVez };
}

/** Lo que se lee en lugar de «Conectado». Con la ubicación aproximada sí le llegan: no se dice que no. */
export function tituloSinUbicacion(
  idioma: string,
  causa: CausaTelefono | null,
  soloServicio = false,
) {
  const t = idioma === 'en' ? TEXTOS_SIN_UBICACION.en : TEXTOS_SIN_UBICACION.es;
  return causa === 'precisa' || (soloServicio && !causa)
    ? { titulo: t.aproximada, detalle: t.pueden }
    : { titulo: t.titulo, detalle: t.detalle };
}

/** Mientras el servicio se rearma: corto y verdadero, sin franja ni botón. */
export function tituloReconectando(idioma: string) {
  const t = idioma === 'en' ? TEXTOS_SIN_UBICACION.en : TEXTOS_SIN_UBICACION.es;
  return { titulo: t.reconectando, detalle: '' };
}
