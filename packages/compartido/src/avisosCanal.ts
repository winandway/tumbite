/**
 * El canal «pedidos» de Android: los avisos del servidor llegan por él (channelId 'pedidos').
 * Cada app declara `extra.sonidoAvisos` y su sonido suena aunque la app esté cerrada: la alarma
 * del restaurante, la del conductor (oferta.wav) y la campanita del cliente (aviso.wav)
 * (C-AVISOS-CANAL, C-AVISO-PAQUETE). Android fija el sonido al crear el canal: en un teléfono que
 * ya tenía la app, el sonido nuevo sale al reinstalarla.
 */
export const CANAL_AVISOS = 'pedidos';

/**
 * C-OFERTA-SUENA-EN-BUCLE (18 nov 2026; todos los países): las ofertas al conductor van por un canal
 * PROPIO de Android, con importancia máxima y el tono largo (29 s). Android no deja cambiar el sonido
 * de un canal ya creado, por eso es un id nuevo. Solo lo crea la app que trae ese tono
 * (`extra.sonidoOfertas`, Driver) y se lo dice al servidor con la capacidad `ofertas-bucle`.
 */
export const CANAL_OFERTAS = 'ofertas';
export const SONIDO_OFERTAS = 'oferta_larga.wav';
export const CAPACIDAD_OFERTAS_BUCLE = 'ofertas-bucle';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026): la app Driver que trae la tarjeta «Vamos a probar que te lleguen
 * los viajes» se lo dice al servidor con esta capacidad. Así el aviso de «tu cuenta está lista» solo
 * habla de la prueba a quien tiene una app que la sabe hacer.
 */
export const CAPACIDAD_TIMBRE_BIENVENIDA = 'timbre-bienvenida';

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi): la app Driver que puede abrir la oferta a
 * pantalla completa ENCIMA del bloqueo (trae el módulo y Android le deja) se lo dice al servidor con
 * esta capacidad. A ese teléfono la oferta le llega como aviso de datos (sin texto que muestre
 * Android) con `tipo: TIPO_OFERTA_PANTALLA`, y la app la pinta como una llamada que entra.
 */
export const CAPACIDAD_OFERTA_PANTALLA_COMPLETA = 'oferta-pantalla-completa';
export const TIPO_OFERTA_PANTALLA = 'oferta_pantalla';

/** Lo que trae el aviso de datos de una oferta sobre el bloqueo (todo en texto, como lo manda FCM). */
export type OfertaPantalla = {
  id: string;
  titulo: string;
  cuerpo: string;
  segundos: number;
  datos: Record<string, string>;
};

/** Lee el aviso de datos de una oferta sobre el bloqueo (en la tarea de fondo llega como texto). */
export function leerOfertaPantalla(payload: unknown): OfertaPantalla | null {
  const crudo = (payload as { data?: Record<string, unknown> } | null)?.data;
  if (!crudo || typeof crudo !== 'object') return null;
  const candidatos: unknown[] = [crudo];
  for (const texto of [crudo.dataString, crudo.body])
    if (typeof texto === 'string')
      try {
        candidatos.push(JSON.parse(texto));
      } catch {
        // no era JSON
      }
  for (const c of candidatos) {
    const d = c as Record<string, unknown> | null;
    if (!d || d.tipo !== TIPO_OFERTA_PANTALLA) continue;
    const titulo = typeof d.titulo === 'string' ? d.titulo : '';
    const cuerpo = typeof d.cuerpo === 'string' ? d.cuerpo : '';
    const segundos = Number(d.segundos);
    const datos: Record<string, string> = Object.fromEntries([
      ...Object.entries(d).filter((e): e is [string, string] => typeof e[1] === 'string'),
      ['tipo', typeof d.tipoOferta === 'string' ? d.tipoOferta : 'oferta_operacion'],
    ]);
    const id =
      (typeof d.operacionId === 'string' && d.operacionId) ||
      (typeof d.pedidoOferta === 'string' && d.pedidoOferta) ||
      '';
    if (!id || !titulo) return null;
    return {
      id,
      titulo,
      cuerpo,
      segundos: Number.isFinite(segundos) && segundos > 0 ? Math.round(segundos) : 35,
      datos,
    };
  }
  return null;
}

export function canalOfertas(
  extra: Record<string, unknown> | null | undefined,
  importanciaMax: number,
) {
  if (typeof extra?.sonidoOfertas !== 'string') return null;
  return {
    name: 'Ofertas',
    importance: importanciaMax,
    sound: extra.sonidoOfertas,
    vibrationPattern: [0, 500, 250, 500, 250, 500],
    enableVibrate: true,
  };
}

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países, Driver. «No has iniciado el viaje» con
 * la app detrás sale por su propio canal: suena Y vibra. «pedidos» nació sin vibración y Android no deja
 * cambiar un canal ya creado; por eso es un id nuevo (y si algún día cambia, tendrá que ser otro). Con el
 * nombre en el idioma de la app, porque se ve en los ajustes del teléfono.
 */
export const CANAL_SIN_INICIAR = 'viaje_sin_iniciar';
export const VIBRACION_SIN_INICIAR = [0, 600, 200, 600, 200, 600];
export function canalSinIniciar(nombre: string, importanciaMax: number) {
  return {
    name: nombre,
    importance: importanciaMax,
    sound: 'oferta.wav',
    vibrationPattern: VIBRACION_SIN_INICIAR,
    enableVibrate: true,
  };
}

export function canalPedidos(
  extra: Record<string, unknown> | null | undefined,
  importanciaMax: number,
) {
  const sonido = typeof extra?.sonidoAvisos === 'string' ? extra.sonidoAvisos : 'default';
  return { name: 'Pedidos', importance: importanciaMax, sound: sonido };
}

/**
 * C-CANALES-AVISOS (24 nov 2026) — todos los países. Canales propios de Android, cada uno con su
 * sonido ORIGINAL (generado por síntesis, ver `docs/SONIDOS-ORIGEN.md`), para que cada aviso se
 * reconozca de oído y lo común no suene como una alarma:
 *
 * - `pedido_nuevo` (Restaurants): el pedido nuevo y sus recordatorios, con un tono largo de alarma.
 * - `panico` (todas): el pánico al responsable de zona y al equipo, fuerte y distinto de todo.
 * - `dinero` (todas): recargas, cobros y saldo.
 * - `llego` (clientes): «llegó tu conductor».
 * - `avisos` (Restaurants): lo común («ya recibes pedidos otra vez») con el tono normal del teléfono.
 *   En Restaurants el canal `pedidos` ya existe con la alarma y Android no deja cambiarle el sonido,
 *   por eso lo común va por este id nuevo.
 *
 * Cada app declara en `extra.canalesAvisos` los canales que trae (id → archivo de sonido o
 * `default`); la app los crea y se lo dice al servidor con la capacidad `canal-<id>`. El servidor
 * solo manda por un canal (y con su sonido) al teléfono que lo declaró: las apps ya publicadas
 * siguen recibiendo por `pedidos` con el sonido de siempre, sin romperse.
 *
 * C-LLAMADA-SUENA (27 dic 2026), Divoox y Driver:
 * - `llamada`: la llamada por la app que entra, con timbre de teléfono que dura casi todo el tono.
 * - `llamada_perdida`: callado (`ninguno`); reemplaza al que suena cuando quien llamaba cuelga.
 */
export const CANALES_EXTRA = [
  'pedido_nuevo',
  'panico',
  'dinero',
  'llego',
  'avisos',
  'llamada',
  'llamada_perdida',
] as const;
export type CanalExtra = (typeof CANALES_EXTRA)[number];
/** Los canales que un aviso puede pedir (`avisos` es el de lo común: no se pide, se cae en él). */
export type CanalAviso = Exclude<CanalExtra, 'avisos'>;

/**
 * El sonido que va en el aviso (lo usa iPhone; en Android manda el del canal, que la app declara). Es el
 * mismo archivo en los dos salvo la llamada: iPhone cambia por el tono normal lo que pase de 30 s.
 * null: callado.
 */
export const SONIDO_CANAL: Record<CanalAviso, string | null> = {
  pedido_nuevo: 'pedido_nuevo_largo.wav',
  panico: 'panico.wav',
  dinero: 'dinero.wav',
  llego: 'llego.wav',
  llamada: 'llamada.wav',
  llamada_perdida: null,
};

/** C-LLAMADA-SUENA: lo que dura el timbre en Android, un poco menos que lo que espera quien llama (45 s). */
export const SEGUNDOS_SONIDO_LLAMADA = 42;
/** El mismo nombre en los dos avisos de una llamada: el segundo reemplaza al primero y lo calla. */
export const etiquetaLlamada = (id: string) => `llamada-${id}`;

export const capacidadCanal = (canal: CanalExtra) => `canal-${canal.replace('_', '-')}`;

/** Todas las capacidades que el servidor entiende (lo demás que mande una app se ignora). */
export const CAPACIDADES_AVISOS: readonly string[] = [
  CAPACIDAD_OFERTAS_BUCLE,
  CAPACIDAD_TIMBRE_BIENVENIDA,
  CAPACIDAD_OFERTA_PANTALLA_COMPLETA,
  ...CANALES_EXTRA.map(capacidadCanal),
];

const NOMBRE_CANAL: Record<CanalExtra, string> = {
  pedido_nuevo: 'Pedido nuevo',
  panico: 'Pánico',
  dinero: 'Dinero',
  llego: 'Llegó tu conductor',
  avisos: 'Avisos',
  llamada: 'Llamadas',
  llamada_perdida: 'Llamadas perdidas',
};

/** La vibración: el pánico insiste más que nadie; el pedido nuevo, como la oferta. */
const VIBRACION_CANAL: Partial<Record<CanalExtra, number[]>> = {
  pedido_nuevo: [0, 500, 250, 500, 250, 500],
  panico: [0, 800, 200, 800, 200, 800, 200, 800],
  // Vibra como un teléfono mientras suena.
  llamada: [0, ...Array.from({ length: 26 }, () => [900, 700]).flat()],
};

export type CanalAndroid = {
  id: CanalExtra;
  name: string;
  importance: number;
  sound: string | null;
  vibrationPattern?: number[];
  enableVibrate?: boolean;
  bypassDnd?: boolean;
};

/**
 * Los canales extra que trae una app (de `extra.canalesAvisos`). Un id desconocido o un sonido que no
 * es texto se ignoran. `importancias`: la máxima para lo urgente y la normal para lo común.
 */
export function canalesExtra(
  extra: Record<string, unknown> | null | undefined,
  importancias: { max: number; normal: number },
): CanalAndroid[] {
  const pedidos = extra?.canalesAvisos;
  if (!pedidos || typeof pedidos !== 'object') return [];
  const lista: CanalAndroid[] = [];
  for (const id of CANALES_EXTRA) {
    const sonido = new Map(Object.entries(pedidos)).get(id) as unknown;
    if (typeof sonido !== 'string' || !sonido) continue;
    const vibracion = new Map(Object.entries(VIBRACION_CANAL)).get(id);
    lista.push({
      id,
      name: new Map(Object.entries(NOMBRE_CANAL)).get(id) ?? id,
      importance:
        id === 'avisos' || id === 'llamada_perdida' ? importancias.normal : importancias.max,
      sound: sonido === 'ninguno' ? null : sonido,
      ...(vibracion ? { vibrationPattern: vibracion, enableVibrate: true } : {}),
      ...(id === 'panico' ? { bypassDnd: true } : {}),
    });
  }
  return lista;
}

/**
 * El canal y el sonido con que le llega un aviso a UN teléfono, según lo que ese teléfono declaró.
 * Sin la capacidad, lo de siempre (canal `pedidos` y el sonido del aviso o el del teléfono).
 */
export function canalParaAparato(
  aviso: { canal?: CanalAviso; sonido?: string },
  capacidades: readonly string[],
): { channelId: string; sound: string | null } {
  if (aviso.canal && capacidades.includes(capacidadCanal(aviso.canal)))
    return { channelId: aviso.canal, sound: SONIDO_CANAL[aviso.canal] };
  // Lo común en una app que trae su canal de lo común (Restaurants): tono normal, no la alarma.
  const comun = capacidades.includes(capacidadCanal('avisos'));
  if (comun && !aviso.sonido) return { channelId: 'avisos', sound: 'default' };
  return { channelId: CANAL_AVISOS, sound: aviso.sonido ?? 'default' };
}

/**
 * Lo que una app crea y declara al registrar el teléfono. En iPhone no hay canales, pero el sonido va
 * en el aviso: se declaran igual (los archivos van en la app) salvo que la app diga
 * `canalesSoloAndroid` (Restaurants: en iPhone se queda exactamente como está).
 */
export function capacidadesDeCanales(
  extra: Record<string, unknown> | null | undefined,
  plataforma: string,
  importancias: { max: number; normal: number },
): { crear: CanalAndroid[]; capacidades: string[] } {
  const canales = canalesExtra(extra, importancias);
  const declara =
    plataforma === 'android' || (plataforma === 'ios' && extra?.canalesSoloAndroid !== true);
  return {
    crear: plataforma === 'android' ? canales : [],
    capacidades: declara ? canales.map((c) => capacidadCanal(c.id)) : [],
  };
}
