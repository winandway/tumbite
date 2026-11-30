/**
 * C-AGREGA-TU-VEHICULO (27 nov 2026, orden de Richard) — todos los países. Qué vehículos puede
 * registrar un conductor, sin React para probarlo en node. Desde el 29 nov se ofrecen los cinco
 * siempre; lo que no sirve para sus servicios de hoy se resuelve con un aviso y un toque.
 */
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
): string[] {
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
