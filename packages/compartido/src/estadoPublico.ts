/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia) — todos los países. La página pública de estado
 * (https://divoox.com/status y /es/estado), como status.cloudflare.com o githubstatus.com
 * (Atlassian Statuspage): franja grande arriba, componentes con su estado, barras de 90 días e
 * incidentes con sus actualizaciones. Ficha: docs/investigaciones-rea/2026-12-15-pagina-de-estado.md.
 *
 * Una sola pieza para el servidor, la página pública y la pantalla «Estado público» del superadmin.
 * Nada de aquí nombra tablas, proveedores ni piezas internas: todo es texto público.
 */

/** Los componentes públicos, en el orden en que se muestran. */
export const COMPONENTES_ESTADO = [
  'clientes',
  'driver',
  'restaurantes',
  'pagos',
  'web',
  'notificaciones',
] as const;
export type ComponenteEstado = (typeof COMPONENTES_ESTADO)[number];

export const NOMBRES_COMPONENTES: Readonly<
  Record<ComponenteEstado, { es: string; en: string; detalleEs: string; detalleEn: string }>
> = {
  clientes: {
    es: 'App de clientes',
    en: 'Customer app',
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
    es: 'Restaurantes (Merchant)',
    en: 'Restaurants (Merchant)',
    detalleEs: 'La app y el panel de los comercios.',
    detalleEn: 'The app and dashboard for merchants.',
  },
  pagos: {
    es: 'Pagos',
    en: 'Payments',
    detalleEs: 'Cobros con tarjeta, saldo y pagos a conductores.',
    detalleEn: 'Card payments, balance and driver payouts.',
  },
  web: {
    es: 'Web y paneles',
    en: 'Website and dashboards',
    detalleEs: 'divoox.com, Docs y los paneles en el navegador.',
    detalleEn: 'divoox.com, Docs and the dashboards in your browser.',
  },
  notificaciones: {
    es: 'Notificaciones',
    en: 'Notifications',
    detalleEs: 'Avisos al celular, correos y mensajes de texto.',
    detalleEn: 'Push notifications, emails and text messages.',
  },
};

/** El estado de un componente ahora (de mejor a peor; «mantenimiento» va aparte). */
export const NIVELES_ESTADO = ['operativo', 'mantenimiento', 'degradado', 'caida'] as const;
export type NivelEstado = (typeof NIVELES_ESTADO)[number];

export const NOMBRES_NIVEL: Readonly<Record<NivelEstado, { es: string; en: string }>> = {
  operativo: { es: 'Funciona', en: 'Operational' },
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
 * Desde este día hay registro (el primer incidente es el del 15 dic 2026). Los días anteriores salen
 * en gris «Sin registros»: no se pinta de verde lo que no se midió (empresa grande no es inventar).
 */
export const PRIMER_DIA_ESTADO = '2026-12-15';

/** Un día en la barra de un componente. */
export type DiaEstado = { fecha: string; nivel: NivelEstado | 'sin_datos'; minutos: number };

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
  /** Desde cuándo dura el problema actual (null si todo funciona). */
  desde: string | null;
  componentes: {
    clave: ComponenteEstado;
    nivel: NivelEstado;
    dias: DiaEstado[];
    disponibilidad: number | null;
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
