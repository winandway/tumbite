/* eslint-disable security/detect-object-injection -- las claves son componentes, niveles, gravedades y estados de las listas cerradas de la página de estado (validadas con zod en el servidor) */
import { useEffect, useId, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, CircleHelp, TriangleAlert, Wrench } from 'lucide-react';
import {
  type ComponenteEstado,
  type DiaEstado,
  type EstadoPublico,
  type Idioma,
  type IncidentePublico,
  type NivelEstado,
  DIAS_HISTORIAL_ESTADO,
  NOMBRES_COMPONENTES,
  NOMBRES_ESTADO_INCIDENTE,
  NOMBRES_NIVEL,
  duracionLegible,
  enIdioma,
} from '@tumbite/compartido';
import { api } from '../panel/api';
import { Enlace } from '../Enlace';
import './estado.css';

/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia) — todos los países. La página pública de estado
 * (/status en inglés, /es/estado en español), con la estructura de Atlassian Statuspage [OBS]:
 * franja grande (verde, amarilla, roja o gris en mantenimiento) con la hora de inicio y un contador
 * que corre solo; los incidentes en curso con cada actualización; el mantenimiento programado; los
 * componentes con sus barras de 90 días; y el historial por fecha. Las horas, en la zona del visitante
 * y en UTC. Ficha: docs/investigaciones-rea/2026-12-15-pagina-de-estado.md.
 */
export const TEXTOS_ESTADO = {
  es: {
    titulo: 'Estado de Divoox',
    intro:
      'El estado de la app Divoox, Divoox Driver, Merchant, los pagos, la web y las notificaciones, en tiempo real.',
    franja: {
      operativo: 'Todos los sistemas funcionan',
      degradado: 'Rendimiento degradado en algunos servicios',
      caida: 'Incidente en curso',
      mantenimiento: 'Mantenimiento en curso',
      sin_datos: 'Estado desconocido: sin datos recientes',
    } satisfies Record<NivelEstado, string>,
    comprobado: 'Última comprobación',
    hace: 'hace {t}',
    sinComprobar: 'Todavía no hay comprobaciones',
    leyenda: 'Operativo · Degradado · Interrupción · Mantenimiento · Sin datos',
    cobertura: 'medido {m} de {d} min',
    desde: 'Desde el',
    lleva: 'Lleva',
    tuHora: 'tu hora',
    enCurso: 'Incidentes en curso',
    programados: 'Mantenimiento programado',
    componentes: 'Componentes',
    hace90: `Hace ${DIAS_HISTORIAL_ESTADO} días`,
    hace30: 'Hace 30 días',
    hoy: 'Hoy',
    medidoDesde: '{p} % · medido desde el {f}',
    midiendoDesde: 'Midiendo desde el {f}',
    sinRegistros: 'Sin registros',
    sinIncidentes: 'Sin problemas medidos',
    historial: 'Incidentes anteriores',
    historialVacio: 'No hubo incidentes en los últimos 90 días.',
    duracion: 'Duración',
    afecta: 'Afecta a',
    actualizado: 'Actualizado',
    zona: 'Las horas se muestran en tu zona horaria ({zona}) y en UTC.',
    cargando: 'Cargando el estado…',
    falla: 'No pudimos cargar el estado en este momento. Vuelve a intentarlo en unos segundos.',
    reintentar: 'Reintentar',
    ayuda: '¿Necesitas ayuda con un pedido o un viaje?',
    soporte: 'Escríbele a soporte',
    termina: 'Termina',
    verAnteriores: 'Ver las {n} actualizaciones anteriores',
    verAnterior: 'Ver la actualización anterior',
    ocultarAnteriores: 'Ocultar las anteriores',
    encoger: 'Encoger',
    abrir: 'Abrir',
    hastaAhora: 'hasta ahora',
    disponible: 'disponible',
    sinDatosTodavia: 'Sin datos todavía',
    sinFallas: 'Sin fallas medidas',
    minDegradado: '{n} min con errores o lentitud',
    minCaido: '{n} min de interrupción',
    medidoMin: 'Medido {m} de 1440 min',
    cerrar: 'Cerrar',
  },
  en: {
    titulo: 'Divoox Status',
    intro:
      'Real-time status of the Divoox app, Divoox Driver, Merchant, payments, the website and notifications.',
    franja: {
      operativo: 'All systems operational',
      degradado: 'Degraded performance in some services',
      caida: 'Incident in progress',
      mantenimiento: 'Maintenance in progress',
      sin_datos: 'Status unknown: no recent data',
    } satisfies Record<NivelEstado, string>,
    comprobado: 'Last checked',
    hace: '{t} ago',
    sinComprobar: 'No checks yet',
    leyenda: 'Operational · Degraded · Outage · Maintenance · No data',
    cobertura: 'measured {m} of {d} min',
    desde: 'Since',
    lleva: 'Ongoing for',
    tuHora: 'your time',
    enCurso: 'Active incidents',
    programados: 'Scheduled maintenance',
    componentes: 'Components',
    hace90: `${DIAS_HISTORIAL_ESTADO} days ago`,
    hace30: '30 days ago',
    hoy: 'Today',
    medidoDesde: '{p} % uptime · measured since {f}',
    midiendoDesde: 'Measuring since {f}',
    sinRegistros: 'No data',
    sinIncidentes: 'No measured issues',
    historial: 'Past incidents',
    historialVacio: 'No incidents in the last 90 days.',
    duracion: 'Duration',
    afecta: 'Affects',
    actualizado: 'Updated',
    zona: 'Times are shown in your time zone ({zona}) and in UTC.',
    cargando: 'Loading status…',
    falla: "We couldn't load the status right now. Please try again in a few seconds.",
    reintentar: 'Try again',
    ayuda: 'Need help with an order or a ride?',
    soporte: 'Contact support',
    termina: 'Ends',
    verAnteriores: 'See the {n} earlier updates',
    verAnterior: 'See the earlier update',
    ocultarAnteriores: 'Hide earlier updates',
    encoger: 'Collapse',
    abrir: 'Expand',
    hastaAhora: 'so far',
    disponible: 'uptime',
    sinDatosTodavia: 'No data yet',
    sinFallas: 'No measured issues',
    minDegradado: '{n} min with errors or slow responses',
    minCaido: '{n} min of outage',
    medidoMin: 'Measured {m} of 1440 min',
    cerrar: 'Close',
  },
};

const local = (idioma: Idioma) => (idioma === 'en' ? 'en-US' : 'es');

/** «Dec 15, 2026, 4:27 PM» en la zona del visitante. */
/** «16 dic» / «Dec 16» de una fecha «AAAA-MM-DD» (día UTC, como las barras). */
export const diaCorto = (fecha: string, idioma: Idioma) =>
  new Intl.DateTimeFormat(local(idioma), { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(`${fecha}T12:00:00Z`))
    .replace('.', '');

/** 100 % se escribe «100»; lo demás con dos decimales, como Statuspage («99.98»). */
const porcentaje = (p: number) => (p >= 100 ? '100' : p.toFixed(2));

export const horaLocal = (iso: string, idioma: Idioma) =>
  new Intl.DateTimeFormat(local(idioma), { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
/** «21:27 UTC». */
export const horaUtc = (iso: string, idioma: Idioma) =>
  `${new Intl.DateTimeFormat(local(idioma), {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))} UTC`;

const fechaDia = (fecha: string, idioma: Idioma) =>
  new Intl.DateTimeFormat(local(idioma), { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${fecha}T12:00:00Z`),
  );

function Hora({ iso, idioma }: { iso: string; idioma: Idioma }) {
  return (
    <time dateTime={iso} className="est-hora">
      {horaLocal(iso, idioma)} <span className="est-utc">· {horaUtc(iso, idioma)}</span>
    </time>
  );
}

/** El contador de la franja: corre solo, cada segundo, sin volver a pedir nada. */
function Contador({ desde, idioma }: { desde: string; idioma: Idioma }) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  return (
    <p className="est-contador" aria-live="off">
      {t.lleva} <strong>{duracionLegible(ahora - Date.parse(desde))}</strong>
    </p>
  );
}

/**
 * C-ESTADO-MEDIDO: la hora de la última medición, a la vista («hace 40 s»), con su hora local y UTC.
 * Corre sola cada segundo; si la medición se queda vieja, la franja ya dice «Sin datos».
 */
function Comprobado({ iso, idioma }: { iso: string | null; idioma: Idioma }) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  if (!iso) return <p className="est-franja-sub est-comprobado">{t.sinComprobar}</p>;
  return (
    <p className="est-franja-sub est-comprobado">
      {t.comprobado}: {t.hace.replace('{t}', duracionLegible(Math.max(0, ahora - Date.parse(iso))))}{' '}
      <span className="est-utc">
        ({horaLocal(iso, idioma)} · {horaUtc(iso, idioma)})
      </span>
    </p>
  );
}

function Franja({ e, idioma }: { e: EstadoPublico; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  const principal = e.activos.find((i) => i.tipo === 'incidente') ?? e.activos[0];
  const titulo =
    e.general !== 'operativo' && principal
      ? idioma === 'en'
        ? principal.tituloEn
        : principal.tituloEs
      : t.franja[e.general];
  return (
    <section className={`est-franja est-${e.general}`} role="status" aria-live="polite">
      <div className="est-franja-icono" aria-hidden="true">
        {e.general === 'operativo' ? (
          <CircleCheck size={36} />
        ) : e.general === 'mantenimiento' ? (
          <Wrench size={36} />
        ) : e.general === 'degradado' ? (
          <TriangleAlert size={36} />
        ) : e.general === 'sin_datos' ? (
          <CircleHelp size={36} />
        ) : (
          <CircleAlert size={36} />
        )}
      </div>
      <div>
        <h2>{titulo}</h2>
        {e.general !== 'operativo' && principal ? (
          <p className="est-franja-sub">{t.franja[e.general]}</p>
        ) : null}
        <Comprobado iso={e.comprobado} idioma={idioma} />
        {e.desde ? (
          <>
            <p className="est-franja-sub">
              {t.desde} <Hora iso={e.desde} idioma={idioma} />
            </p>
            <Contador desde={e.desde} idioma={idioma} />
          </>
        ) : null}
      </div>
    </section>
  );
}

const nombreComponente = (c: ComponenteEstado, idioma: Idioma) =>
  idioma === 'en' ? NOMBRES_COMPONENTES[c].en : NOMBRES_COMPONENTES[c].es;

/** C-ESTADO-NACE-ABIERTO: cuántas actualizaciones se ven de entrada (las más nuevas). */
export const ACTUALIZACIONES_A_LA_VISTA = 3;

/**
 * C-ESTADO-NACE-ABIERTO (16 dic 2026, Richard por Gerencia: «no hay una indicación para darle
 * clic… Nace abierto y el cliente es el que lo encoge… Unas flechas para cerrarlo»). Cada tarjeta de
 * incidente nace ABIERTA, con «Afecta a», la duración y las tres actualizaciones más nuevas a la
 * vista; las más viejas, detrás de un botón claro «Ver las N anteriores». La flecha a la derecha del
 * título encoge y vuelve a abrir la tarjeta (gira al cerrar), con teclado y lector de pantalla
 * (aria-expanded). Antes nacía cerrada y nadie sabía que se abría.
 */
function Incidente({ i, idioma }: { i: IncidentePublico; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  const [abierta, setAbierta] = useState(true);
  const [todas, setTodas] = useState(false);
  const idCuerpo = useId();
  const fin = i.fin ?? null;
  const vista = i.actualizaciones.slice(0, ACTUALIZACIONES_A_LA_VISTA);
  const anteriores = i.actualizaciones.slice(ACTUALIZACIONES_A_LA_VISTA);
  const paso = (a: (typeof i.actualizaciones)[number]) => (
    <li key={`${a.en}-${a.estado}`}>
      <strong>{enIdioma(NOMBRES_ESTADO_INCIDENTE[a.estado], idioma)}</strong>
      <span>{idioma === 'en' ? a.textoEn : a.textoEs}</span>
      <Hora iso={a.en} idioma={idioma} />
    </li>
  );
  const titulo = idioma === 'en' ? i.tituloEn : i.tituloEs;
  const cerrado = i.estado === 'resuelto' || i.estado === 'completado';
  return (
    <article
      id={`incidente-${i.id}`}
      className={`est-incidente est-g-${cerrado ? 'cerrado' : i.gravedad}${abierta ? '' : ' est-encogida'}`}
    >
      <div className="est-inc-cabeza">
        <div className="est-inc-datos">
          <h3 className="est-titulo-incidente">{titulo}</h3>
          {/* En los activos el paso ya se lee en la actualización de arriba; en los anteriores, el chip. */}
          {cerrado ? (
            <>
              <span className="est-chip-estado">
                {enIdioma(NOMBRES_ESTADO_INCIDENTE[i.estado], idioma)}
              </span>
              <Hora iso={i.inicio} idioma={idioma} />
            </>
          ) : null}
        </div>
        <button
          type="button"
          className="est-flecha"
          aria-expanded={abierta}
          aria-controls={idCuerpo}
          aria-label={`${abierta ? t.encoger : t.abrir}: ${titulo}`}
          onClick={() => setAbierta((a) => !a)}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M6 9l6 6 6-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <div id={idCuerpo} className="est-inc-cuerpo" hidden={!abierta}>
        <p className="est-afecta">
          {t.afecta}: {i.componentes.map((c) => nombreComponente(c, idioma)).join(', ')}
          {fin ? (
            <>
              {' · '}
              {t.duracion}: {duracionLegible(Date.parse(fin) - Date.parse(i.inicio))}
            </>
          ) : null}
          {i.tipo === 'mantenimiento' && i.finPrevisto && !fin ? (
            <>
              {' · '}
              {t.termina}: {horaLocal(i.finPrevisto, idioma)}
            </>
          ) : null}
        </p>
        {/* La más nueva primero (como los grandes). */}
        <ol className="est-actualizaciones">
          {vista.map(paso)}
          {todas ? anteriores.map(paso) : null}
        </ol>
        {anteriores.length ? (
          <button
            type="button"
            className="est-ver-anteriores"
            aria-expanded={todas}
            onClick={() => setTodas((v) => !v)}
          >
            {todas
              ? t.ocultarAnteriores
              : anteriores.length === 1
                ? t.verAnterior
                : t.verAnteriores.replace('{n}', String(anteriores.length))}
          </button>
        ) : null}
      </div>
    </article>
  );
}

/** C-ESTADO-VENTANITA-DIA: el porcentaje de un día, con dos decimales (100 se escribe «100»). */
const porcentajeDia = (p: number) => (p >= 100 ? '100' : p.toFixed(2));

function etiquetaDia(d: DiaEstado, idioma: Idioma, hoy: boolean) {
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  const fecha = `${fechaDia(d.fecha, idioma)}${hoy ? ` (${t.hastaAhora})` : ''}`;
  if (d.disponibilidad === null) return `${fecha}: ${t.sinDatosTodavia}`;
  return `${fecha}: ${porcentajeDia(d.disponibilidad)} % ${t.disponible}`;
}

/**
 * C-ESTADO-VENTANITA-DIA (16 dic 2026, Richard por Gerencia, como status.claude.com [REA]): al pasar
 * el mouse por una barra (o al tocarla en el celular) sale una ventanita oscura con la fecha, la
 * disponibilidad medida de ese día en negrita y el detalle: minutos con errores o lentitud, minutos
 * de interrupción y los incidentes de ese día con su enlace. Sin medición: «Sin datos todavía», nunca
 * un porcentaje. Todo sale de lo que ya vino del servidor: mirar no escribe nada.
 */
function Barras({
  dias,
  idioma,
  incidentes,
}: {
  dias: DiaEstado[];
  idioma: Idioma;
  incidentes: Map<string, IncidentePublico>;
}) {
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  const [abierto, setAbierto] = useState<{ k: number; x: number; fijo: boolean } | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto?.fijo) return;
    const fuera = (ev: PointerEvent) => {
      if (caja.current && !caja.current.contains(ev.target as Node)) setAbierto(null);
    };
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setAbierto(null);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto?.fijo]);
  const abrir = (k: number, boton: HTMLElement, fijo: boolean) => {
    const c = caja.current?.getBoundingClientRect();
    const b = boton.getBoundingClientRect();
    const x = c && c.width ? (b.left + b.width / 2 - c.left) / c.width : k / dias.length;
    setAbierto({ k, x, fijo });
  };
  const d = abierto ? dias[abierto.k] : undefined;
  const ultimo = dias.length - 1;
  const idVentana = useId();
  return (
    <div
      className="est-barras-caja"
      ref={caja}
      onMouseLeave={() => setAbierto((a) => (a?.fijo ? a : null))}
    >
      <div className="est-barras" role="list">
        {dias.map((dia, k) => (
          <button
            type="button"
            role="listitem"
            key={dia.fecha}
            className={`est-barra est-b-${dia.nivel}${abierto?.k === k ? ' est-barra-activa' : ''}`}
            aria-label={etiquetaDia(dia, idioma, k === ultimo)}
            aria-describedby={abierto?.k === k ? idVentana : undefined}
            onMouseEnter={(ev) => {
              if (!abierto?.fijo) abrir(k, ev.currentTarget, false);
            }}
            onFocus={(ev) => {
              if (!abierto?.fijo) abrir(k, ev.currentTarget, false);
            }}
            onClick={(ev) => {
              if (abierto?.fijo && abierto.k === k) setAbierto(null);
              else abrir(k, ev.currentTarget, true);
            }}
          />
        ))}
      </div>
      {d && abierto ? (
        <div
          id={idVentana}
          role="tooltip"
          className="est-ventanita"
          style={{ left: `${Math.min(Math.max(abierto.x * 100, 0), 100)}%` }}
          data-lado={abierto.x < 0.25 ? 'izq' : abierto.x > 0.75 ? 'der' : 'centro'}
        >
          <p className="est-v-fecha">
            {fechaDia(d.fecha, idioma)}
            {abierto.k === ultimo ? ` · ${t.hastaAhora}` : ''}
          </p>
          {d.disponibilidad === null ? (
            <p className="est-v-sin">{t.sinDatosTodavia}</p>
          ) : (
            <>
              <p className={`est-v-pct est-v-${d.nivel}`}>
                <strong>{porcentajeDia(d.disponibilidad)} %</strong> {t.disponible}
              </p>
              <ul className="est-v-detalle">
                {d.caidos > 0 ? <li>{t.minCaido.replace('{n}', String(d.caidos))}</li> : null}
                {d.degradados > 0 ? (
                  <li>{t.minDegradado.replace('{n}', String(d.degradados))}</li>
                ) : null}
                {d.caidos === 0 && d.degradados === 0 && !d.incidentes.length ? (
                  <li>{t.sinFallas}</li>
                ) : null}
                {d.incidentes.map((id) => {
                  const i = incidentes.get(id);
                  return i ? (
                    <li key={id}>
                      <a href={`#incidente-${id}`}>{idioma === 'en' ? i.tituloEn : i.tituloEs}</a>
                    </li>
                  ) : null;
                })}
                {d.medidos > 0 && d.medidos < 1440 && abierto.k !== ultimo ? (
                  <li className="est-v-cobertura">
                    {t.medidoMin.replace('{m}', String(d.medidos))}
                  </li>
                ) : null}
              </ul>
            </>
          )}
          {abierto.fijo ? (
            <button type="button" className="est-v-cerrar" onClick={() => setAbierto(null)}>
              {t.cerrar}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Los incidentes cerrados, agrupados por el día (en la zona del visitante) en que empezaron. */
function porDia(lista: IncidentePublico[], idioma: Idioma) {
  const grupos = new Map<string, IncidentePublico[]>();
  const f = new Intl.DateTimeFormat(local(idioma), { dateStyle: 'long' });
  for (const i of lista) {
    const k = f.format(new Date(i.inicio));
    grupos.set(k, [...(grupos.get(k) ?? []), i]);
  }
  return [...grupos.entries()];
}

/** El estado que el servidor puso dentro de la página al servirla (null si no vino). */
export function estadoInicial(): EstadoPublico | null {
  if (typeof document === 'undefined') return null;
  const nodo = document.getElementById('estado-inicial');
  if (!nodo?.textContent) return null;
  try {
    const v = JSON.parse(nodo.textContent) as EstadoPublico;
    return Array.isArray(v.componentes) ? v : null;
  } catch {
    return null;
  }
}

export function Estado({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_ESTADO, idioma);
  // C-ESTADO-MEDIDO: la página llega con el estado dentro (lo pone el servidor): nunca «Cargando…».
  const [e, setE] = useState<EstadoPublico | null>(estadoInicial);
  const [falla, setFalla] = useState(false);
  // C-ESTADO-VENTANITA-DIA: los incidentes por id, para enlazarlos desde la ventanita de cada día.
  const porId = new Map(
    [...(e?.activos ?? []), ...(e?.historial ?? [])].map((i) => [i.id, i] as const),
  );
  // «Reintentar» sube la vuelta y la página se vuelve a leer.
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    const cargar = () => {
      api
        .pedir<EstadoPublico>('GET', '/datos/estado-publico')
        .then((r) => {
          setE(r);
          setFalla(false);
        })
        .catch(() => setFalla(true));
    };
    cargar();
    // Cada minuto (el servidor la guarda 45 s: mirar no carga la base).
    const r = window.setInterval(cargar, 60_000);
    return () => window.clearInterval(r);
  }, [vuelta]);
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <main className="estado-pagina">
      <h1>{t.titulo}</h1>
      <p className="est-intro">{t.intro}</p>
      {!e && !falla ? (
        <p className="est-cargando" role="status">
          {t.cargando}
        </p>
      ) : null}
      {falla && !e ? (
        <section className="est-franja est-sin" role="alert">
          <div>
            <h2>{t.falla}</h2>
            <button
              type="button"
              className="est-reintentar"
              onClick={() => setVuelta((n) => n + 1)}
            >
              {t.reintentar}
            </button>
          </div>
        </section>
      ) : null}
      {e ? (
        <>
          <Franja e={e} idioma={idioma} />

          {e.activos.length ? (
            <section className="est-seccion">
              <h2>{t.enCurso}</h2>
              {e.activos.map((i) => (
                <Incidente key={i.id} i={i} idioma={idioma} />
              ))}
            </section>
          ) : null}

          {e.mantenimientos.length ? (
            <section className="est-seccion">
              <h2>{t.programados}</h2>
              {e.mantenimientos.map((i) => (
                <article key={i.id} className="est-incidente est-g-mantenimiento">
                  <h3>{idioma === 'en' ? i.tituloEn : i.tituloEs}</h3>
                  <p className="est-afecta">
                    <Hora iso={i.inicio} idioma={idioma} />
                    {i.finPrevisto ? (
                      <>
                        {' → '}
                        <Hora iso={i.finPrevisto} idioma={idioma} />
                      </>
                    ) : null}
                  </p>
                  <p>
                    {idioma === 'en'
                      ? i.actualizaciones[0]?.textoEn
                      : i.actualizaciones[0]?.textoEs}
                  </p>
                </article>
              ))}
            </section>
          ) : null}

          <section className="est-seccion">
            <h2>{t.componentes}</h2>
            <ul className="est-componentes">
              {e.componentes.map((c) => (
                <li key={c.clave} className="est-componente">
                  <div className="est-componente-cabeza">
                    <div>
                      <h3>{nombreComponente(c.clave, idioma)}</h3>
                      <p>
                        {idioma === 'en'
                          ? NOMBRES_COMPONENTES[c.clave].detalleEn
                          : NOMBRES_COMPONENTES[c.clave].detalleEs}
                      </p>
                    </div>
                    <span className={`est-nivel est-n-${c.nivel}`}>
                      {enIdioma(NOMBRES_NIVEL[c.nivel], idioma)}
                    </span>
                  </div>
                  <Barras dias={c.dias} idioma={idioma} incidentes={porId} />
                  <div className="est-barras-pie">
                    {/* En el celular, como los grandes, se ven los últimos 30 días. */}
                    <span className="est-solo-ancho">{t.hace90}</span>
                    <span className="est-solo-angosto">{t.hace30}</span>
                    {/* C-ESTADO-DISPONIBILIDAD-MEDIDA: el porcentaje solo sobre lo medido y diciendo desde cuándo. */}
                    {c.medidoDesde ? (
                      <span className="est-medido-desde">
                        {c.disponibilidad !== null
                          ? t.medidoDesde
                              .replace('{p}', porcentaje(c.disponibilidad))
                              .replace('{f}', diaCorto(c.medidoDesde, idioma))
                          : t.midiendoDesde.replace('{f}', diaCorto(c.medidoDesde, idioma))}
                      </span>
                    ) : null}
                    <span>{t.hoy}</span>
                  </div>
                </li>
              ))}
            </ul>
            <ul className="est-leyenda" aria-label={t.leyenda}>
              {(['operativo', 'degradado', 'caida', 'mantenimiento', 'sin_datos'] as const).map(
                (n) => (
                  <li key={n}>
                    <i className={`est-b-${n}`} aria-hidden="true" />
                    {enIdioma(NOMBRES_NIVEL[n], idioma)}
                  </li>
                ),
              )}
            </ul>
          </section>

          <section className="est-seccion">
            <h2>{t.historial}</h2>
            {e.historial.length ? (
              porDia(e.historial, idioma).map(([dia, lista]) => (
                <div key={dia} className="est-dia">
                  <h3 className="est-dia-titulo">{dia}</h3>
                  {lista.map((i) => (
                    <Incidente key={i.id} i={i} idioma={idioma} />
                  ))}
                </div>
              ))
            ) : (
              <p className="est-vacio">{t.historialVacio}</p>
            )}
          </section>

          <p className="est-nota">
            {t.zona.replace('{zona}', zona)} {t.actualizado}:{' '}
            <Hora iso={e.generado} idioma={idioma} />
          </p>
          <p className="est-nota">
            {t.ayuda} <Enlace a="/support">{t.soporte}</Enlace>
          </p>
        </>
      ) : null}
    </main>
  );
}
