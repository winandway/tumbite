import { SOLO_VIAJES } from '@tumbite/compartido';

/**
 * C-AVISOS-PARA-TODOS (6 dic 2026, orden de Richard vía Gerencia: «una app sin avisos es inservible»)
 * — todos los países. Las reglas puras (sin React Native) del permiso de avisos al celular: cómo se lee
 * el permiso, cuándo se vuelve a registrar el token, cuándo se pregunta y cuándo se muestra el aviso
 * «Activa los avisos». Las usa `useAvisosCelular` (avisos.ts) y las piezas de las tres apps.
 *
 * Medido en producción el 6 dic: 47 de 98 conductores de Venezuela, 78 de 207 clientes y 7 de 12
 * comercios sin token de avisos. El registro corría UNA vez al abrir, cualquier error se callaba y
 * nadie volvía a intentarlo; quien negó el permiso no veía ningún aviso ni camino a los ajustes.
 */

/** Lo que el teléfono dice del permiso (forma de `getPermissionsAsync` de expo-notifications). */
export type PermisoLeido = {
  granted?: boolean;
  status?: string;
  canAskAgain?: boolean;
  /** iPhone: 3 = provisional (llega a la bandeja sin sonar), 4 = efímera; cuentan como concedido. */
  ios?: { status?: number | null } | null;
};

export type EstadoPermisoAvisos = 'concedido' | 'negado' | 'sin_preguntar';

export type PermisoAvisos = {
  estado: EstadoPermisoAvisos;
  /** El sistema todavía deja mostrar su ventana (si no, solo queda ir a los ajustes del celular). */
  puedePreguntar: boolean;
};

/** iPhone: `IosAuthorizationStatus.PROVISIONAL` y `EPHEMERAL`. */
const IOS_PROVISIONAL = 3;
const IOS_EFIMERA = 4;

export function leerPermiso(p: PermisoLeido | null | undefined): PermisoAvisos {
  if (!p) return { estado: 'sin_preguntar', puedePreguntar: true };
  const iosDado = p.ios?.status === IOS_PROVISIONAL || p.ios?.status === IOS_EFIMERA;
  if (p.granted || p.status === 'granted' || iosDado)
    return { estado: 'concedido', puedePreguntar: false };
  const puedePreguntar = p.canAskAgain !== false;
  if (p.status === 'denied') return { estado: 'negado', puedePreguntar };
  return { estado: 'sin_preguntar', puedePreguntar };
}

/** Cada cuánto, como mucho, se vuelve a registrar el token si nada cambió (escrituras: C-ESCRITURAS-GPS). */
export const FRENO_REGISTRO_MIN = 30;

/** Lo último que se registró bien en el servidor desde este teléfono. */
export type UltimoRegistro = {
  /** Hora (ms) del último registro que salió bien; null = nunca en esta sesión de la app. */
  exitoEn: number | null;
  /** Firma de lo registrado (idioma y capacidades): si cambia, se registra ya. */
  firma: string | null;
  /** El último intento falló: se reintenta en la siguiente vuelta a primer plano, sin freno. */
  fallo: boolean;
};

export const SIN_REGISTRO: UltimoRegistro = { exitoEn: null, firma: null, fallo: false };

/**
 * ¿Se registra el token ahora? Siempre si nunca salió bien, si el último intento falló o si cambió lo
 * que se manda (otro idioma, otras capacidades). Si nada cambió, como mucho cada FRENO_REGISTRO_MIN
 * minutos (así un token renovado llega a más tardar en ese plazo; el servidor no reescribe un token
 * sin cambios).
 */
export function debeRegistrar(u: UltimoRegistro, firma: string, ahora: number): boolean {
  if (u.exitoEn == null || u.fallo) return true;
  if (u.firma !== firma) return true;
  return ahora - u.exitoEn >= FRENO_REGISTRO_MIN * 60_000;
}

/**
 * ¿Se muestra sola la ventana del sistema? Solo si la persona nunca respondió y la app ya explicó para
 * qué son (o no tiene pantalla previa). Con el permiso negado la ventana NO sale sola en cada vuelta: la
 * pide la persona con el botón del aviso (o va a los ajustes).
 */
export function debePreguntarSolo(p: PermisoAvisos, preguntar: boolean): boolean {
  return preguntar && p.estado === 'sin_preguntar' && p.puedePreguntar;
}

/** Qué hace el botón del aviso: mostrar la ventana del sistema o abrir los ajustes del celular. */
export function accionActivar(p: PermisoAvisos | null): 'preguntar' | 'ajustes' | null {
  if (!p || p.estado === 'concedido') return null;
  return p.puedePreguntar ? 'preguntar' : 'ajustes';
}

/** Tras «Ahora no», el aviso vuelve con calma: a las DESCANSO_AVISO_H horas. */
export const DESCANSO_AVISO_H = 24;

export function avisoActivarVisible(
  p: PermisoAvisos | null,
  cerradoEn: number | null,
  ahora: number,
): boolean {
  if (!p || p.estado === 'concedido') return false;
  if (cerradoEn == null) return true;
  return ahora - cerradoEn >= DESCANSO_AVISO_H * 3_600_000;
}

/** Lo que se guarda en el servidor: solo cuando cambia respecto de lo último que se le dijo. */
export function firmaPermiso(p: PermisoAvisos): string {
  return `${p.estado}:${p.puedePreguntar ? 1 : 0}`;
}

export function debeContarPermiso(ultimaContada: string | null, p: PermisoAvisos): boolean {
  return ultimaContada !== firmaPermiso(p);
}

export type AppAvisos = 'cliente' | 'repartidor' | 'restaurante';

type TextosActivar = {
  titulo: string;
  para: Record<AppAvisos, string>;
  activar: string;
  ajustes: string;
  comoAjustes: string;
  ahoraNo: string;
  alConectarTitulo: string;
  alConectar: string;
  alConectarSub: string;
  entendido: string;
};

/** Textos del aviso «Activa los avisos», por app e idioma (español neutro con «tú»). */
export const TEXTOS_ACTIVAR_AVISOS: Record<'es' | 'en', TextosActivar> = {
  es: {
    titulo: 'Activa los avisos',
    para: {
      repartidor: SOLO_VIAJES ? '' : 'Activa los avisos para recibir carreras y pedidos.',
      cliente: 'Activa los avisos para enterarte de cada paso.',
      restaurante: SOLO_VIAJES ? '' : 'Activa los avisos para recibir pedidos nuevos.',
    },
    activar: 'Activar avisos',
    ajustes: 'Abrir ajustes',
    comoAjustes: 'En los ajustes, toca «Notificaciones» y actívalas para Divoox.',
    ahoraNo: 'Ahora no',
    alConectarTitulo: 'Tus avisos están apagados',
    alConectar: 'Sin avisos no te llegan carreras con la app cerrada.',
    alConectarSub: 'Ya estás conectado. Activa los avisos para no perder ninguna carrera.',
    entendido: 'Entendido',
  },
  en: {
    titulo: 'Turn on notifications',
    para: {
      repartidor: SOLO_VIAJES ? '' : 'Turn on notifications to receive rides and orders.',
      cliente: 'Turn on notifications to get every update.',
      restaurante: SOLO_VIAJES ? '' : 'Turn on notifications to receive new orders.',
    },
    activar: 'Turn on notifications',
    ajustes: 'Open settings',
    comoAjustes: 'In settings, tap “Notifications” and turn them on for Divoox.',
    ahoraNo: 'Not now',
    alConectarTitulo: 'Your notifications are off',
    alConectar: 'Without notifications, rides won’t reach you when the app is closed.',
    alConectarSub: 'You’re online. Turn on notifications so you don’t miss any ride.',
    entendido: 'Got it',
  },
};

/** Lo que explica la pantalla previa (C-PERMISOS-EXPLICADOS) en la app de clientes y en Merchant. */
export const PERMISOS_EXPLICADOS: Record<
  'cliente' | 'restaurante',
  Record<'es' | 'en', { titulo: string; porque: string }[]>
> = {
  cliente: {
    es: [
      {
        titulo: 'Notificaciones',
        porque: 'Para avisarte de cada paso, cuando llega tu conductor y cuando te escriben.',
      },
    ],
    en: [
      {
        titulo: 'Notifications',
        porque:
          'To let you know about every step, when your driver arrives, and when you get a message.',
      },
    ],
  },
  restaurante: SOLO_VIAJES
    ? { es: [], en: [] }
    : {
        es: [
          {
            titulo: 'Notificaciones',
            porque:
              'Para que cada pedido nuevo suene en tu teléfono, aunque la app esté cerrada, y no se te pase ninguno.',
          },
        ],
        en: [
          {
            titulo: 'Notifications',
            porque:
              'So every new order rings on your phone, even with the app closed, and you never miss one.',
          },
        ],
      },
};

/**
 * Driver al conectarse: con el permiso leído y sin conceder, se le dice que sin avisos no le llegan
 * carreras con la app cerrada. Sin leer todavía (o en la web, que tiene su tarjeta propia), nada.
 */
export function avisarAlConectar(p: PermisoAvisos | null): boolean {
  return p !== null && p.estado !== 'concedido';
}

/**
 * Revisor (6 dic 2026): lo registrado vale solo para la cuenta con sesión. Al salir (usuario null) se
 * olvida: `salir()` da de baja el token en el servidor, y si la MISMA cuenta vuelve a entrar el freno
 * de 30 minutos no puede impedir que se registre otra vez (quedaba sin avisos hasta media hora).
 */
export function registroDeCuenta(
  previo: UltimoRegistro & { usuarioId: string | null },
  usuarioId: string | null,
): UltimoRegistro & { usuarioId: string | null } {
  if (usuarioId && previo.usuarioId === usuarioId) return previo;
  return { ...SIN_REGISTRO, usuarioId };
}

/** La hoja «Tus avisos están apagados» de Driver, como mucho una vez cada estas horas. */
export const DESCANSO_HOJA_AL_CONECTAR_H = 4;

/**
 * ¿Sale la hoja al conectarse? Solo con el permiso leído y sin conceder, sin una oferta abierta (la
 * oferta va primero y la hoja no vuelve después) y si no salió en las últimas horas.
 */
export function hojaAlConectar(
  p: PermisoAvisos | null,
  ultimaVez: number | null,
  ahora: number,
  hayOferta: boolean,
): boolean {
  if (!avisarAlConectar(p) || hayOferta) return false;
  return ultimaVez == null || ahora - ultimaVez >= DESCANSO_HOJA_AL_CONECTAR_H * 3_600_000;
}
