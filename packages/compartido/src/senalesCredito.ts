/**
 * C-CREDITO-SOLO-GRAVES (26 dic 2026, Richard por Gerencia: «Acepto») — todos los países.
 *
 * LA lista de qué apaga el crédito de un conductor. La tabla de alertas nació para el fraude con
 * regalos y hoy también guarda los avisos de operación de un viaje («Llegué» lejos, el pasajero se
 * bajó antes, un paso guardado sin señal…). Antes CUALQUIER fila apagaba el crédito 30 días: 116
 * conductores lo tenían en cero por avisos normales.
 *
 * - `grave`: señal de fraude o de abuso. Apaga el crédito `DIAS_SENAL_GRAVE` días.
 * - `aviso`: aviso de operación. Queda anotado para que el equipo lo revise y NO toca el crédito.
 *
 * Un tipo que no esté aquí no apaga nada, y el candado (`senalesCredito.test.ts` del servidor) no
 * deja publicar una alerta nueva sin clasificarla en esta lista.
 */
export type ClaseSenal = 'grave' | 'aviso';

export type SenalConductor = { clase: ClaseSenal; es: string; en: string };

/** Cuántos días apaga el crédito una señal grave. */
export const DIAS_SENAL_GRAVE = 30;

export const SENALES_CONDUCTOR: Readonly<Record<string, SenalConductor>> = {
  // ── Graves: fraude con regalos y saldo de regalo
  propio: {
    clase: 'grave',
    es: 'Usó su propio regalo como conductor',
    en: 'Used their own gift as the driver',
  },
  tope_diario: {
    clase: 'grave',
    es: 'Pasó el tope diario de viajes con regalo',
    en: 'Went over the daily cap of gift rides',
  },
  misma_pareja: {
    clase: 'grave',
    es: 'Regalos repetidos entre el mismo cliente y el mismo conductor',
    en: 'Repeated gifts between the same rider and the same driver',
  },
  cuentas_mismo_dia: {
    clase: 'grave',
    es: 'Regalos con cuentas creadas el mismo día',
    en: 'Gifts from accounts created on the same day',
  },
  sin_moverse: {
    clase: 'grave',
    es: 'Viaje con regalo terminado sin moverse',
    en: 'Gift ride completed without moving',
  },
  muy_corto: {
    clase: 'grave',
    es: 'Viaje con regalo demasiado corto',
    en: 'Gift ride that was too short',
  },
  lejos_destino: {
    clase: 'grave',
    es: 'Viaje con regalo terminado lejos del destino',
    en: 'Gift ride completed far from the drop-off',
  },
  sin_ubicacion: {
    clase: 'grave',
    es: 'Viaje con regalo terminado sin ubicación',
    en: 'Gift ride completed with no location',
  },
  pasajero_lejos: {
    clase: 'grave',
    es: 'El pasajero no iba con el conductor',
    en: 'The rider was not with the driver',
  },
  pasajero_no_abordo: {
    clase: 'grave',
    es: 'El pasajero avisó que no iba en el vehículo',
    en: 'The rider reported they were not in the vehicle',
  },
  saldo_propio: {
    clase: 'grave',
    es: 'Cobró un viaje pagado con su propio saldo de regalo',
    en: 'Took a ride paid with their own gift balance',
  },
  saldo_tope_diario: {
    clase: 'grave',
    es: 'Pasó el tope diario de viajes pagados con saldo de regalo',
    en: 'Went over the daily cap of rides paid with gift balance',
  },
  promo_gerente_repetido: {
    clase: 'grave',
    es: 'Recibió saldo promocional repetido del mismo Gerente',
    en: 'Got repeated promotional balance from the same manager',
  },
  // ── Graves: fraude con invitados y clientes propios
  referido_propio: {
    clase: 'grave',
    es: 'Se invitó a sí mismo',
    en: 'Invited themselves',
  },
  referido_entre_ellos: {
    clase: 'grave',
    es: 'Viajes solo entre quien invita y su invitado',
    en: 'Rides only between the inviter and their invitee',
  },
  referido_mismo_pasajero: {
    clase: 'grave',
    es: 'Los viajes del invitado son todos con el mismo pasajero',
    en: 'All of the invitee’s rides are with the same rider',
  },
  clientes_conductor_trampa: {
    clase: 'grave',
    es: 'Clientes propios que resultaron ser la misma persona',
    en: 'Own customers who turned out to be the same person',
  },
  clientes_conductor_muchos: {
    clase: 'grave',
    es: 'Demasiados clientes propios en poco tiempo',
    en: 'Too many own customers in a short time',
  },
  clientes_conductor_viajes_cortos: {
    clase: 'grave',
    es: 'Viajes muy cortos con sus clientes propios',
    en: 'Very short rides with their own customers',
  },
  // ── Grave: cobro de un viaje que antes tuvo otro conductor
  cargo_reofrecido: {
    clase: 'grave',
    es: 'Marcó «No se presentó» en un viaje que antes tuvo otro conductor',
    en: 'Marked “No-show” on a ride another driver had before',
  },

  // ── Avisos de operación de un viaje: se anotan, no tocan el crédito
  fin_fuera_destino: {
    clase: 'aviso',
    es: 'Viaje terminado fuera del destino',
    en: 'Ride completed away from the drop-off',
  },
  inicio_fuera_recogida: {
    clase: 'aviso',
    es: 'Viaje iniciado lejos de la recogida',
    en: 'Ride started far from the pickup',
  },
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: olvidar «Iniciar viaje» no es fraude y nunca toca el crédito.
  rodando_sin_iniciar: {
    clase: 'aviso',
    es: 'Marcó «Llegué» y va rodando sin iniciar el viaje',
    en: 'Marked “Arrived” and is driving without starting the ride',
  },
  inicio_tarde: {
    clase: 'aviso',
    es: 'Llegó a la recogida y olvidó iniciar el viaje',
    en: 'Reached the pickup and forgot to start the ride',
  },
  // El pasajero no contestó «¿Ya vas en el viaje?»: el viaje espera al equipo, pero no contestar no
  // es una trampa del conductor (si dice que no iba, eso sí es `pasajero_no_abordo`, grave).
  inicio_sin_confirmar: {
    clase: 'aviso',
    es: 'El pasajero no confirmó que iba en el viaje',
    en: 'The rider didn’t confirm they were on the ride',
  },
  cobro_viaje_en_revision: {
    clase: 'aviso',
    es: 'Cobro de un viaje en revisión',
    en: 'Ride payment under review',
  },
  llegue_fuera_recogida: {
    clase: 'aviso',
    es: '«Llegué» marcado lejos de la recogida',
    en: '“Arrived” marked far from the pickup',
  },
  paso_sin_senal: {
    clase: 'aviso',
    es: 'Paso del viaje guardado sin conexión',
    en: 'Ride step saved offline',
  },
  cargo_en_revision: {
    clase: 'aviso',
    es: 'Cargo por espera o cancelación en revisión',
    en: 'Wait or cancellation fee under review',
  },
  // «No se presentó» sin prueba de haber estado en el punto. Para que apague el crédito basta
  // cambiar aquí `aviso` por `grave`: las filas viejas se reconocen por `MARCAS_CARGO_VIEJO`.
  cargo_sin_prueba: {
    clase: 'aviso',
    es: 'Marcó «No se presentó» sin prueba de estar en el punto de recogida',
    en: 'Marked “No-show” with no proof of being at the pickup',
  },
  viaje_hecho_sin_iniciar: {
    clase: 'aviso',
    es: 'Viaje hecho sin poder iniciarse en la app',
    en: 'Ride done without being started in the app',
  },
  // ── Avisos internos del equipo (fallos y presupuestos nuestros, no del conductor)
  bono_conductor_atascado: {
    clase: 'aviso',
    es: 'Su bono de bienvenida sigue pendiente',
    en: 'Their welcome bonus is still pending',
  },
  canario_regalo_fallo: {
    clase: 'aviso',
    es: 'Falló la comprobación diaria de los regalos',
    en: 'The daily gift check failed',
  },
  regalo_80: {
    clase: 'aviso',
    es: 'El presupuesto de regalos pasó el 80 %',
    en: 'The gift budget passed 80%',
  },
  regalo_cupo_lleno: {
    clase: 'aviso',
    es: 'Se llenó el cupo del regalo',
    en: 'The gift quota is full',
  },
  regalo_firma: {
    clase: 'aviso',
    es: 'Regalo de la zona que espera firma',
    en: 'Zone gift waiting for sign-off',
  },
  saldo_bienvenida_repetida: {
    clase: 'aviso',
    es: 'Bienvenida pedida dos veces por un cliente',
    en: 'Welcome balance requested twice by a rider',
  },
  saldo_bienvenida_sin_presupuesto: {
    clase: 'aviso',
    es: 'Bienvenida sin presupuesto',
    en: 'Welcome balance with no budget',
  },
  saldo_fidelidad_sin_presupuesto: {
    clase: 'aviso',
    es: 'Premio de fidelidad sin presupuesto',
    en: 'Loyalty reward with no budget',
  },
  referido_sin_premio: {
    clase: 'aviso',
    es: 'Invitación sin premio por falta de presupuesto',
    en: 'Invite with no reward for lack of budget',
  },
  clientes_conductor_sin_presupuesto: {
    clase: 'aviso',
    es: 'Clientes propios sin presupuesto',
    en: 'Own customers with no budget',
  },
};

/** Los tipos que apagan el crédito. Sale de la lista: nunca se escribe a mano en otra parte. */
export const SENALES_GRAVES: readonly string[] = Object.entries(SENALES_CONDUCTOR)
  .filter(([, s]) => s.clase === 'grave')
  .map(([tipo]) => tipo);

const POR_TIPO = new Map(Object.entries(SENALES_CONDUCTOR));

/** La señal de un tipo de alerta (undefined si nadie la clasificó). */
export const senalConductor = (tipo: string): SenalConductor | undefined => POR_TIPO.get(tipo);

/** ¿Este tipo de alerta apaga el crédito? Un tipo desconocido no apaga nada. */
export const esSenalGrave = (tipo: string) => senalConductor(tipo)?.clase === 'grave';

/** El nombre de una señal en el idioma del panel (el propio tipo si nadie la clasificó). */
export function nombreSenal(tipo: string, idioma: 'es' | 'en'): string {
  const s = senalConductor(tipo);
  return s ? (idioma === 'en' ? s.en : s.es) : tipo;
}

/**
 * Las alertas de «cargo en revisión» anteriores a esta regla guardaban el viaje reofrecido con el
 * mismo tipo que los demás cargos, y solo el detalle lo distingue. Desde el 26 dic 2026 el servidor
 * lo anota con su propio tipo (`cargo_reofrecido`); esta marca reconoce las filas viejas.
 */
export const MARCA_CARGO_REOFRECIDO = 'antes tuvo otro conductor';
/** Lo mismo para «No se presentó» sin prueba del punto (`cargo_sin_prueba`). */
export const MARCA_CARGO_SIN_PRUEBA = 'sin prueba de estar en el punto';

/**
 * Las filas viejas de `cargo_en_revision` y el tipo que les toca según la frase de su detalle. La
 * clase de cada una (grave o aviso) sale de `SENALES_CONDUCTOR`, igual que la de las filas nuevas.
 */
export const MARCAS_CARGO_VIEJO: readonly { marca: string; tipo: string }[] = [
  { marca: MARCA_CARGO_REOFRECIDO, tipo: 'cargo_reofrecido' },
  { marca: MARCA_CARGO_SIN_PRUEBA, tipo: 'cargo_sin_prueba' },
];

/** Por qué un conductor tiene el crédito apagado (lo que ve el equipo y su Gerente de Zona). */
export type MotivoCreditoApagado =
  'retiro_pendiente' | 'senal_grave' | 'regalo_en_revision' | 'pausa_flota';

export const TEXTO_MOTIVO_CREDITO: Readonly<
  Record<MotivoCreditoApagado, { es: string; en: string }>
> = {
  retiro_pendiente: {
    es: 'Tiene un retiro por pago móvil pendiente. El crédito vuelve cuando el retiro se pague o se anule.',
    en: 'They have a pending mobile-payment withdrawal. Credit comes back once it is paid or voided.',
  },
  senal_grave: {
    es: 'Tiene una señal grave en revisión.',
    en: 'They have a serious flag under review.',
  },
  regalo_en_revision: {
    es: 'Tiene un viaje con regalo en revisión. El crédito vuelve cuando el equipo lo resuelva, salvo que ese viaje haya dejado además una señal grave.',
    en: 'They have a gift ride under review. Credit comes back once the team resolves it, unless that ride also left a serious flag.',
  },
  pausa_flota: {
    es: 'Está en pausa por el corte semanal de su flota. El crédito vuelve cuando pague lo de la semana.',
    en: 'They are paused by their fleet’s weekly cut-off. Credit comes back once the week is paid.',
  },
};

const POR_MOTIVO = new Map(Object.entries(TEXTO_MOTIVO_CREDITO));

/** El texto de un motivo en el idioma del panel. */
export function textoMotivoCredito(motivo: string, idioma: 'es' | 'en'): string {
  const t = POR_MOTIVO.get(motivo);
  return t ? (idioma === 'en' ? t.en : t.es) : motivo;
}
