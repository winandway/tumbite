/**
 * C-AGREGA-TU-VEHICULO (27 nov 2026, orden de Richard) — todos los países. Qué vehículos puede
 * registrar un conductor, sin React para probarlo en node. Desde el 29 nov se ofrecen los cinco
 * siempre; lo que no sirve para sus servicios de hoy se resuelve con un aviso y un toque.
 */
import {
  CARROCERIAS,
  CARROCERIAS_CARGA,
  type Carroceria,
  carroceriaHaceCarga,
  carroceriaRecibePasajeros,
  esCarroceria,
  esMotocarga,
  esMotocarro,
  MOTOCARGA,
  MOTOCARRO,
  plazasPorDefecto,
} from '@tumbite/compartido';

export type TipoVehiculo = 'carro' | 'moto' | 'scooter' | 'bicicleta' | 'a_pie';

export const TODOS_LOS_TIPOS: readonly TipoVehiculo[] = [
  'moto',
  'carro',
  'scooter',
  'bicicleta',
  'a_pie',
];

const CON_MOTOR: ReadonlySet<string> = new Set(['carro', 'moto', 'scooter']);

/** Con motor se piden placa y papeles; bicicleta y a pie solo se guardan. */
export const esMotorizado = (tipo: string): boolean => CON_MOTOR.has(tipo);

/**
 * C-AGREGA-TU-VEHICULO (29 nov 2026, orden de Richard tras el reclamo de Yuswaldo en Ciudad
 * Guayana: «solo veo carro y moto»): los cinco tipos se ofrecen SIEMPRE, sin esconder ninguno, sean
 * cuales sean sus servicios. Si elige uno que no sirve para lo que hace hoy, la pantalla le avisa y le
 * ofrece encender esos servicios en un toque (`serviciosParaActivar`), nunca un callejón sin salida.
 */
export function tiposDisponibles(): TipoVehiculo[] {
  return [...TODOS_LOS_TIPOS];
}

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia; Venezuela): «Motocarga» (moto de tres
 * ruedas con cajón de carga) es una tarjeta propia; se guarda como moto con la marca
 * `carroceria = 'motocarga'` y hace el servicio Motocarga (nunca viajes de pasajeros de Moto).
 *
 * C-MOTOCARRO (13 dic 2026, misma orden): «Motocarro» (tres ruedas cerrada, con techo) es la otra
 * tarjeta; se guarda como moto con la marca `carroceria = 'motocarro'` y sus puestos, y hace
 * Motocarro (pasajeros), Motocarga y envíos. Reemplaza al «Motorratón», que se retiró: una moto
 * pequeña es simplemente «Moto».
 */
export type OpcionVehiculo = TipoVehiculo | 'motocarga' | 'motocarro';

/**
 * Las tarjetas de la primera pantalla: los cinco tipos SIEMPRE (C-AGREGA-TU-VEHICULO) y, si su país
 * lo ofrece (`perfil.motocarro`, `perfil.motocarga`), «Motocarro» (donde estaba el motorratón) y
 * «Motocarga» justo después de «Moto», en ese orden.
 */
export function opcionesDeVehiculo(conMotocarro: boolean, conMotocarga = false): OpcionVehiculo[] {
  const tipos: OpcionVehiculo[] = tiposDisponibles();
  const extra: OpcionVehiculo[] = [
    ...(conMotocarro ? (['motocarro'] as const) : []),
    ...(conMotocarga ? (['motocarga'] as const) : []),
  ];
  if (!extra.length) return tipos;
  const i = tipos.indexOf('moto');
  return [...tipos.slice(0, i + 1), ...extra, ...tipos.slice(i + 1)];
}

/** El tipo que se guarda para una opción (la motocarga y el motocarro son motos). */
export const tipoDeOpcion = (opcion: string): string =>
  opcion === 'motocarga' || opcion === 'motocarro' ? 'moto' : opcion;

/** La opción que corresponde a un vehículo ya guardado (un motorratón viejo es una moto). */
export const opcionDeVehiculo = (v: { tipo: string; carroceria?: string | null }): string =>
  esMotocarga(v) ? 'motocarga' : esMotocarro(v) ? 'motocarro' : v.tipo;

/** Con qué servicios trabaja cada vehículo. */
const SIRVE_PARA: Readonly<Record<TipoVehiculo, readonly string[]>> = {
  moto: ['moto', 'envios', 'comida'],
  carro: ['carro', 'envios', 'comida'],
  scooter: ['envios', 'comida'],
  bicicleta: ['envios', 'comida'],
  a_pie: ['envios', 'comida'],
};

/**
 * Los servicios que habría que encender para que el vehículo elegido le sirva: vacío si ya sirve
 * para alguno de los suyos (o si no se saben sus servicios). Moto y carro ofrecen su viaje de
 * pasajeros; scooter, bicicleta y a pie, envíos y comida.
 */
export function serviciosParaActivar(
  tipo: string,
  servicios: readonly string[] | undefined,
  /**
   * C-CAMIONETA: un carro de carga se registra, pero no ofrece viajes de pasajeros. C-MOTOCARGA: en
   * una moto, «motocarga» ofrece Motocarga y no Moto. C-MOTOCARRO: «motocarro», Motocarro y Motocarga.
   */
  carroceria?: string,
): string[] {
  // C-AMBULANCIA (17 dic 2026): una ambulancia no hace repartos ni viajes: no hay servicio que encender.
  if (tipo === 'carro' && carroceria === 'ambulancia') return [];
  // C-MOTOCARGA (13 dic 2026): la motocarga trabaja en Motocarga (además de Comida y Envíos), nunca
  // en viajes de pasajeros de Moto. Se ofrece Motocarga si todavía no la tiene.
  if (tipo === 'moto' && carroceria === MOTOCARGA) {
    if (!servicios?.length) return [];
    return servicios.includes('motocarga') ? [] : ['motocarga'];
  }
  // C-MOTOCARRO (13 dic 2026): el motocarro trabaja en Motocarro (pasajeros) y Motocarga; nunca en
  // viajes de pasajeros de Moto. Se ofrece lo principal que le falte.
  if (tipo === 'moto' && carroceria === MOTOCARRO) {
    if (!servicios?.length) return [];
    return ['motocarro', 'motocarga'].filter((s) => !servicios.includes(s));
  }
  // C-CARGA (8 dic 2026): pick-up, van y camiones hacen «Carga y mudanzas»; la van y la pick-up
  // doble cabina además llevan pasajeros. Se ofrece lo principal que le falte (Carro y Carga).
  if (tipo === 'carro' && carroceriaHaceCarga(carroceria)) {
    if (!servicios?.length) return [];
    const principales = carroceriaRecibePasajeros(carroceria) ? ['carro', 'carga'] : ['carga'];
    return principales.filter((s) => !servicios.includes(s));
  }
  const sirve = new Map(Object.entries(SIRVE_PARA)).get(tipo);
  if (!sirve || !servicios?.length) return [];
  if (sirve.some((s) => servicios.includes(s))) return [];
  if (tipo === 'moto' || tipo === 'carro') return [tipo];
  return ['envios', 'comida'];
}

/** Los papeles que se piden con la foto del frente y la de la placa (lista del país o la básica). */
export function papelesDeAlta(
  delPais: readonly string[] | undefined,
  tipo: string,
  porDefecto: readonly string[],
): string[] {
  const base =
    delPais ?? (tipo === 'moto' || tipo === 'carro' ? porDefecto : ['registro', 'seguro']);
  return [
    'foto_frente',
    'foto_placa',
    ...base.filter((p) => p !== 'foto_frente' && p !== 'foto_placa'),
  ];
}

/** Lo que falta de las dos fotos que obligan a terminar. */
export function fotosQueFaltan(
  documentos: readonly { tipo: string; estado: string }[],
): ('foto_frente' | 'foto_placa')[] {
  const subida = (tipo: string) =>
    documentos.some(
      (d) => d.tipo === tipo && (d.estado === 'pendiente' || d.estado === 'aprobado'),
    );
  return (['foto_frente', 'foto_placa'] as const).filter((t) => !subida(t));
}

/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Las carrocerías que se
 * eligen dentro de «Carro», siempre todas (lista única de packages/compartido/src/carrocerias.ts).
 */
export function carroceriasDelCarro(): Carroceria[] {
  return [...CARROCERIAS];
}

/** Pick-up de cabina sencilla y camiones: solo carga (C-CARGA), nunca pasajeros. La pick-up doble cabina y la van llevan pasajeros además de carga. */
export const esDeCarga = (c: string | undefined | null): boolean =>
  esCarroceria(c) && CARROCERIAS_CARGA.includes(c);

/**
 * Las plazas para pasajeros al cambiar de carrocería: si la persona no las había tocado (vacías o
 * las de la carrocería anterior), toman las de la nueva; si las escribió ella, se respetan.
 */
export function plazasAlElegir(nueva: Carroceria, plazas: string, anterior: string): string {
  const previas = esCarroceria(anterior) ? String(plazasPorDefecto(anterior)) : '';
  if (!plazas || plazas === previas) return String(plazasPorDefecto(nueva));
  return plazas;
}
