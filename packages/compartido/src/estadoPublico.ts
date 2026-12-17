/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia) — todos los países. La página pública de estado
 * (https://divoox.com/status y /es/estado), como status.cloudflare.com o githubstatus.com
 * (Atlassian Statuspage): franja grande arriba, componentes con su estado, barras de 90 días e
 * incidentes con sus actualizaciones. Ficha: docs/investigaciones-rea/2026-12-15-pagina-de-estado.md.
 *
 * Una sola pieza para el servidor, la página pública y la pantalla «Estado público» del superadmin.
 * Nada de aquí nombra tablas, proveedores ni piezas internas: todo es texto público.
 */

/**
 * Los componentes públicos, en el orden en que se muestran. C-ESTADO-MEDIDO (16 dic 2026, Richard):
 * toda la infraestructura que toca a la gente, cada uno con su medición real (apps/servidor/src/
 * estadoPublico.ts, `medir`). Los incidentes viejos guardan claves de esta misma lista.
 */
export const COMPONENTES_ESTADO = [
  'clientes',
  'driver',
  'restaurantes',
  'flex',
  'despacho',
  'pagos',
  'gps',
  'notificaciones',
  'web',
  'base',
] as const;
export type ComponenteEstado = (typeof COMPONENTES_ESTADO)[number];

export const NOMBRES_COMPONENTES: Readonly<
  Record<ComponenteEstado, { es: string; en: string; detalleEs: string; detalleEn: string }>
> = {
  clientes: {
    es: 'App Divoox',
    en: 'Divoox app',
    detalleEs: 'Pedidos de comida, viajes y envíos desde la app Divoox.',
    detalleEn: 'Food orders, rides and deliveries from the Divoox app.',
  },
  driver: {
    es: 'Divoox Driver',
    en: 'Divoox Driver',
    detalleEs: 'La app de conductores y repartidores.',
    detalleEn: 'The app for drivers and couriers.',
  },
  restaurantes: {
    es: 'Divoox Merchant',
    en: 'Divoox Merchant',
    detalleEs: 'La app y el panel de los comercios.',
    detalleEn: 'The app and dashboard for merchants.',
  },
  flex: {
    es: 'Divoox Flex',
    en: 'Divoox Flex',
    detalleEs: 'Logística de paquetes para empresas y sus integraciones.',
    detalleEn: 'Package logistics for businesses and their integrations.',
  },
  despacho: {
    es: 'Pedidos y asignación',
    en: 'Orders and dispatch',
    detalleEs: 'Que cada pedido y cada viaje le llegue a un conductor.',
    detalleEn: 'Getting every order and ride to a driver.',
  },
  pagos: {
    es: 'Pagos y billetera',
    en: 'Payments and wallet',
    detalleEs: 'Cobros con tarjeta, saldo y pagos a conductores.',
    detalleEn: 'Card payments, balance and driver payouts.',
  },
  gps: {
    es: 'GPS y seguimiento',
    en: 'GPS and tracking',
    detalleEs: 'La ubicación de los conductores y el seguimiento en el mapa.',
    detalleEn: 'Driver locations and live tracking on the map.',
  },
  notificaciones: {
    es: 'Notificaciones',
    en: 'Notifications',
    detalleEs: 'Avisos al celular, correos y mensajes de texto.',
    detalleEn: 'Push notifications, emails and text messages.',
  },
  web: {
    es: 'Web y API',
    en: 'Website and API',
    detalleEs: 'divoox.com, los paneles en el navegador y la API.',
    detalleEn: 'divoox.com, the dashboards in your browser and the API.',
  },
  base: {
    es: 'Base de datos',
    en: 'Database',
    detalleEs: 'Donde se guardan pedidos, cuentas y pagos; todo lo demás depende de ella.',
    detalleEn: 'Where orders, accounts and payments are stored; everything else depends on it.',
  },
};

/**
 * El estado de un componente ahora, de mejor a peor. C-ESTADO-MEDIDO: «sin_datos» = la medición
 * falta o está vieja; nunca se pinta de verde lo que no se midió.
 */
export const NIVELES_ESTADO = [
  'operativo',
  'sin_datos',
  'mantenimiento',
  'degradado',
  'caida',
] as const;
export type NivelEstado = (typeof NIVELES_ESTADO)[number];

export const NOMBRES_NIVEL: Readonly<Record<NivelEstado, { es: string; en: string }>> = {
  operativo: { es: 'Funciona', en: 'Operational' },
  sin_datos: { es: 'Sin datos', en: 'No data' },
  mantenimiento: { es: 'En mantenimiento', en: 'Under maintenance' },
  degradado: { es: 'Rendimiento degradado', en: 'Degraded performance' },
  caida: { es: 'Interrupción', en: 'Outage' },
};

/** El peor de dos niveles (la franja general es el peor de todos los componentes). */
export const peorNivel = (a: NivelEstado, b: NivelEstado): NivelEstado =>
  NIVELES_ESTADO.indexOf(a) >= NIVELES_ESTADO.indexOf(b) ? a : b;

/** La gravedad de un incidente decide de qué color sale el componente afectado. */
export const GRAVEDADES_INCIDENTE = ['menor', 'mayor', 'critica'] as const;
export type GravedadIncidente = (typeof GRAVEDADES_INCIDENTE)[number];
export const NIVEL_DE_GRAVEDAD: Readonly<Record<GravedadIncidente, NivelEstado>> = {
  menor: 'degradado',
  mayor: 'caida',
  critica: 'caida',
};
export const NOMBRES_GRAVEDAD: Readonly<Record<GravedadIncidente, { es: string; en: string }>> = {
  menor: { es: 'Menor (rendimiento degradado)', en: 'Minor (degraded performance)' },
  mayor: { es: 'Mayor (interrupción parcial)', en: 'Major (partial outage)' },
  critica: { es: 'Crítica (interrupción total)', en: 'Critical (full outage)' },
};

/** Los pasos de un incidente, como Statuspage: Investigando → Identificado → Vigilando → Resuelto. */
export const ESTADOS_INCIDENTE = ['investigando', 'identificado', 'vigilando', 'resuelto'] as const;
/** Los pasos de un mantenimiento: Programado → En curso → Completado. */
export const ESTADOS_MANTENIMIENTO = ['programado', 'en_curso', 'completado'] as const;
export type EstadoIncidente =
  (typeof ESTADOS_INCIDENTE)[number] | (typeof ESTADOS_MANTENIMIENTO)[number];

export const NOMBRES_ESTADO_INCIDENTE: Readonly<
  Record<EstadoIncidente, { es: string; en: string }>
> = {
  investigando: { es: 'Investigando', en: 'Investigating' },
  identificado: { es: 'Identificado', en: 'Identified' },
  vigilando: { es: 'Vigilando', en: 'Monitoring' },
  resuelto: { es: 'Resuelto', en: 'Resolved' },
  programado: { es: 'Programado', en: 'Scheduled' },
  en_curso: { es: 'En curso', en: 'In progress' },
  completado: { es: 'Completado', en: 'Completed' },
};

/** Un estado que cierra el incidente o el mantenimiento (la franja vuelve a verde). */
export const esEstadoCerrado = (e: EstadoIncidente) => e === 'resuelto' || e === 'completado';

export const LARGO_ESTADO = { titulo: 140, texto: 1500 } as const;

/** Días que muestran las barras (como Statuspage). */
export const DIAS_HISTORIAL_ESTADO = 90;

/**
 * C-ESTADO-MEDIDO: la medición más reciente vale este tiempo. Más vieja (o ausente) = «Sin datos».
 * Cuatro minutos: la vuelta corre cada minuto y salta los minutos 20, 30 y 40 (C-PAGINA-ESTADO-MINUTOS).
 */
/** C-ESTADO-DISPONIBILIDAD-MEDIDA: minutos observados que hacen falta para dar un porcentaje. */
export const MINUTOS_PARA_DISPONIBILIDAD = 24 * 60;

/**
 * C-ESTADO-MEDICION-10-MIN (16 dic 2026, Gerencia): se mide cada 10 minutos; la página pasa a gris
 * («sin datos») recién cuando la última medición tiene más de 30 (tres seguidas sin poder medir).
 */
export const MINUTOS_ENTRE_MEDICIONES = 10;
export const MS_MEDICION_VIGENTE = 30 * 60_000;

/**
 * Un día en la barra de un componente. `minutos`: minutos con problema (medidos o de un incidente);
 * `medidos`: minutos que de verdad se midieron ese día (la cobertura). Sin medición ni incidente =
 * «sin_datos» (C-ESTADO-MEDIDO: el historial nunca se fabrica).
 */
export type DiaEstado = {
  fecha: string;
  nivel: NivelEstado;
  minutos: number;
  medidos: number;
  /**
   * C-ESTADO-VENTANITA-DIA: la disponibilidad de ESE día, solo sobre lo observado (null si nada se
   * observó). El color de la barra sale de su rango, como status.claude.com [REA]: ≥ 99,5 % verde,
   * 99 a 99,5 % amarillo, menos de 99 % rojo.
   */
  disponibilidad: number | null;
  /** Minutos medidos con rendimiento degradado (errores o lentitud) y con interrupción. */
  degradados: number;
  caidos: number;
  /** Los incidentes publicados que tocaron ese día (su id, para enlazarlos). */
  incidentes: string[];
};

/**
 * Estado por región: escrito y APAGADO (16 dic 2026, Gerencia). Hoy hay una sola base; se enciende
 * solo con orden escrita de Richard cuando cada región tenga su base y su medición. Plan en
 * docs/CENTRO-TRANSPARENCIA-MATRIZ.md («Estado por región»).
 */
export const ESTADO_POR_REGION_ACTIVO = false;

/** C-ESTADO-VENTANITA-DIA: la disponibilidad de un día a partir de la cual la barra deja de ser verde. */
export const RANGOS_DISPONIBILIDAD = { verde: 99.5 } as const;

/**
 * C-ESTADO-BARRA-SOSTENIDA (17 dic 2026, Richard): el ROJO de una barra diaria es solo para una caída
 * grave, confirmada y sostenida de un servicio central. Es el estándar de Atlassian Statuspage (GitHub,
 * Cloudflare): el color del día sale del impacto del peor incidente confirmado, no de sumar minutos
 * sueltos. Servicios centrales = pedir, pagar, despachar y que las apps respondan.
 */
export const COMPONENTES_CENTRALES: readonly ComponenteEstado[] = [
  'clientes',
  'driver',
  'restaurantes',
  'despacho',
  'pagos',
  'web',
  'base',
];
/** Minutos de interrupción confirmada, en un mismo día, para que la barra sea roja (tres mediciones). */
export const MINUTOS_CAIDA_SOSTENIDA = 30;

/**
 * El color de la barra de un día. Verde: sin incidente y con 99,5 % o más. Rojo: un servicio central con
 * {@link MINUTOS_CAIDA_SOSTENIDA} minutos o más de interrupción confirmada (medida o de un incidente
 * «mayor»). Todo lo demás con algo que contar (lentitud, una caída corta, un servicio no central, un
 * incidente menor) es amarillo. Sin observación ni incidente, gris.
 */
export function nivelDelDia(d: {
  disponibilidad: number | null;
  central: boolean;
  minutosCaida: number;
  hayIncidente: boolean;
}): NivelEstado {
  if (d.central && d.minutosCaida >= MINUTOS_CAIDA_SOSTENIDA) return 'caida';
  if (d.disponibilidad === null) return d.hayIncidente ? 'degradado' : 'sin_datos';
  if (d.hayIncidente || d.disponibilidad < RANGOS_DISPONIBILIDAD.verde) return 'degradado';
  return 'operativo';
}

export type ActualizacionPublica = {
  estado: EstadoIncidente;
  textoEs: string;
  textoEn: string;
  en: string;
};

export type IncidentePublico = {
  id: string;
  tipo: 'incidente' | 'mantenimiento';
  tituloEs: string;
  tituloEn: string;
  gravedad: GravedadIncidente;
  estado: EstadoIncidente;
  componentes: ComponenteEstado[];
  inicio: string;
  fin: string | null;
  /** Solo mantenimientos: cuándo se espera que termine. */
  finPrevisto: string | null;
  actualizaciones: ActualizacionPublica[];
};

export type EstadoPublico = {
  generado: string;
  general: NivelEstado;
  /** C-ESTADO-MEDIDO: la hora de la última medición (null si nunca se midió). */
  comprobado: string | null;
  /** Desde cuándo dura el problema actual (null si todo funciona). */
  desde: string | null;
  componentes: {
    clave: ComponenteEstado;
    nivel: NivelEstado;
    dias: DiaEstado[];
    /**
     * C-ESTADO-DISPONIBILIDAD-MEDIDA: el porcentaje sale SOLO de los minutos observados, y es null
     * mientras haya menos de 24 horas observadas (la página dice «Midiendo desde…»).
     */
    disponibilidad: number | null;
    /** Primer día con algo observado (medición o incidente registrado), «AAAA-MM-DD»; null si ninguno. */
    medidoDesde: string | null;
  }[];
  activos: IncidentePublico[];
  mantenimientos: IncidentePublico[];
  historial: IncidentePublico[];
};

/** «1 h 05 min», «3 min 08 s», «2 d 4 h» (el contador de la franja roja; igual en los dos idiomas). */
export function duracionLegible(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(s / 60);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (min > 0) return `${m} min ${String(s % 60).padStart(2, '0')} s`;
  return `${s} s`;
}
