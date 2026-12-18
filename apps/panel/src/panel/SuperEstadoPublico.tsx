/* eslint-disable security/detect-object-injection -- las claves son componentes, niveles, gravedades y estados de las listas cerradas de la página de estado (validadas con zod en el servidor) */
import { useEffect, useState } from 'react';
import {
  COMPONENTES_ESTADO,
  ESTADOS_INCIDENTE,
  ESTADOS_MANTENIMIENTO,
  ErrorApi,
  GRAVEDADES_INCIDENTE,
  LARGO_ESTADO,
  NOMBRES_COMPONENTES,
  NOMBRES_ESTADO_INCIDENTE,
  NOMBRES_GRAVEDAD,
  NOMBRES_NIVEL,
  type ComponenteEstado,
  type EstadoIncidente,
  type EstadoPublico,
  type GravedadIncidente,
  type NivelEstado,
  type Idioma,
  almacenNavegador,
  duracionLegible,
  enIdioma,
  esEstadoCerrado,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { Dialogo } from './SuperRezagados';
import { pedir } from './api';
import { horaLocal, horaUtc } from '../sitio/Estado';
import './superEstadoPublico.css';

/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia) — todos los países. «Estado público» del
 * superadmin (grupo Operación): cómo se ve ahora la página pública (divoox.com/status), lo que detecta
 * el sistema solo, y los incidentes y mantenimientos que escribe el equipo. Se crea un incidente, se
 * publica cada actualización («qué estamos haciendo ahora») y se marca resuelto: la franja vuelve a
 * verde y queda en el historial con su duración. El servidor frena las palabras internas.
 */
type Tipo = 'incidente' | 'mantenimiento';
type Incidente = {
  id: string;
  tipo: Tipo;
  origen: 'equipo' | 'automatico' | 'publicacion';
  tituloEs: string;
  tituloEn: string;
  componentes: ComponenteEstado[];
  gravedad: GravedadIncidente;
  estado: EstadoIncidente;
  inicio: string;
  fin: string | null;
  finPrevisto: string | null;
  actualizaciones: {
    estado: EstadoIncidente;
    textoEs: string;
    textoEn: string;
    en: string;
    delEquipo: boolean;
  }[];
};
type Datos = {
  publico: EstadoPublico;
  /** C-ESTADO-MEDIDO: la última medición con sus números (solo para el equipo). */
  /** C-ESTADO-SIN-DESPLIEGUES: las publicaciones recientes; solo el equipo las ve. */
  publicaciones?: { version: string; en: string }[];
  medicion: {
    en: string;
    niveles: Record<ComponenteEstado, NivelEstado>;
    detalle: Record<ComponenteEstado, string>;
  } | null;
  incidentes: Incidente[];
};

const T = {
  es: {
    titulo: 'Estado público',
    ayuda:
      'Lo que ve el público en divoox.com/status. Escribe cada incidente en español y en inglés, en palabras simples y sin nada interno (ni proveedores, ni tablas, ni nombres del equipo).',
    ahora: 'Así se ve ahora',
    abrirEn: 'Abrir en inglés',
    abrirEs: 'Abrir en español',
    deteccion: 'Lo que mide el sistema cada 10 minutos',
    sinDatos: 'Todavía no hay mediciones: la página dice «Sin datos».',
    medido: 'Medido',
    publicaciones: 'Publicaciones recientes (solo para el equipo; no salen en la página pública)',
    nuevo: 'Nuevo incidente o mantenimiento',
    tipo: 'Tipo',
    tipos: { incidente: 'Incidente', mantenimiento: 'Mantenimiento programado' },
    tituloEs: 'Título en español',
    tituloEn: 'Título en inglés',
    componentes: 'Componentes afectados',
    gravedad: 'Gravedad',
    paso: 'Paso',
    inicio: 'Empezó (tu hora)',
    inicioMant: 'Empieza (tu hora)',
    finPrevisto: 'Termina (tu hora)',
    textoEs: 'Qué pasa y qué estamos haciendo (español)',
    textoEn: 'Qué pasa y qué estamos haciendo (inglés)',
    publicar: 'Publicar en la página',
    publicando: 'Publicando…',
    publicado: 'Publicado. La página se actualiza en menos de un minuto.',
    abiertos: 'En curso y programados',
    nadaAbierto: 'No hay nada en curso. La franja está en verde.',
    actualizar: 'Publicar actualización',
    historial: 'Historial (90 días)',
    nadaHistorial: 'Sin incidentes en los últimos 90 días.',
    duracion: 'Duración',
    corregir: 'Corregir título y horas',
    borrar: 'Borrar',
    confirmarBorrar: 'Se borra de la página pública con todas sus actualizaciones. ¿Seguro?',
    siBorrar: 'Sí, borrar',
    cancelar: 'Cancelar',
    guardar: 'Guardar',
    fin: 'Terminó (tu hora)',
    horaPaso: 'Hora de esta actualización (tu hora; vacía = ahora)',
    origen: {
      equipo: 'Del equipo',
      automatico: 'Abierto por el sistema',
      publicacion: 'Publicación de la plataforma',
    },
    plantillas: 'Textos de ejemplo',
    plantilla: {
      investigando: [
        'Estamos investigando errores en {c}. Algunas pantallas pueden tardar o mostrar un error.',
        'We are investigating errors in {c}. Some screens may load slowly or show an error.',
      ],
      identificado: [
        'Encontramos la causa y estamos aplicando el arreglo.',
        'We have identified the cause and are applying a fix.',
      ],
      vigilando: [
        'Aplicamos el arreglo. Seguimos vigilando que todo funcione con normalidad.',
        'A fix has been applied. We are monitoring to make sure everything works normally.',
      ],
      resuelto: [
        'Todo funciona con normalidad. Gracias por tu paciencia.',
        'Everything is working normally. Thank you for your patience.',
      ],
    } as Partial<Record<EstadoIncidente, [string, string]>>,
  },
  en: {
    titulo: 'Public status',
    ayuda:
      'What the public sees at divoox.com/status. Write each incident in Spanish and English, in plain words and with nothing internal (no providers, tables or team names).',
    ahora: 'What it looks like now',
    abrirEn: 'Open in English',
    abrirEs: 'Open in Spanish',
    deteccion: 'What the system measures every 10 minutes',
    sinDatos: 'No measurements yet: the page says “No data”.',
    medido: 'Measured',
    publicaciones: 'Recent releases (team only; not shown on the public page)',
    nuevo: 'New incident or maintenance',
    tipo: 'Type',
    tipos: { incidente: 'Incident', mantenimiento: 'Scheduled maintenance' },
    tituloEs: 'Title in Spanish',
    tituloEn: 'Title in English',
    componentes: 'Affected components',
    gravedad: 'Severity',
    paso: 'Step',
    inicio: 'Started (your time)',
    inicioMant: 'Starts (your time)',
    finPrevisto: 'Ends (your time)',
    textoEs: 'What is happening and what we are doing (Spanish)',
    textoEn: 'What is happening and what we are doing (English)',
    publicar: 'Publish on the page',
    publicando: 'Publishing…',
    publicado: 'Published. The page updates in under a minute.',
    abiertos: 'Ongoing and scheduled',
    nadaAbierto: 'Nothing ongoing. The banner is green.',
    actualizar: 'Publish update',
    historial: 'History (90 days)',
    nadaHistorial: 'No incidents in the last 90 days.',
    duracion: 'Duration',
    corregir: 'Fix title and times',
    borrar: 'Delete',
    confirmarBorrar: 'It is removed from the public page with all its updates. Are you sure?',
    siBorrar: 'Yes, delete',
    cancelar: 'Cancel',
    guardar: 'Save',
    fin: 'Ended (your time)',
    horaPaso: 'Time of this update (your time; empty = now)',
    origen: {
      equipo: 'By the team',
      automatico: 'Opened by the system',
      publicacion: 'Platform update',
    },
    plantillas: 'Sample texts',
    plantilla: {
      investigando: [
        'Estamos investigando errores en {c}. Algunas pantallas pueden tardar o mostrar un error.',
        'We are investigating errors in {c}. Some screens may load slowly or show an error.',
      ],
      identificado: [
        'Encontramos la causa y estamos aplicando el arreglo.',
        'We have identified the cause and are applying a fix.',
      ],
      vigilando: [
        'Aplicamos el arreglo. Seguimos vigilando que todo funcione con normalidad.',
        'A fix has been applied. We are monitoring to make sure everything works normally.',
      ],
      resuelto: [
        'Todo funciona con normalidad. Gracias por tu paciencia.',
        'Everything is working normally. Thank you for your patience.',
      ],
    } as Partial<Record<EstadoIncidente, [string, string]>>,
  },
};

/** «2026-12-15T16:27» en la hora de quien escribe (lo que pide la casilla de fecha y hora). */
const aCasilla = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const deCasilla = (v: string) => (v ? new Date(v).toISOString() : '');

type Formulario = {
  tipo: Tipo;
  tituloEs: string;
  tituloEn: string;
  componentes: string;
  gravedad: GravedadIncidente;
  estado: EstadoIncidente;
  inicio: string;
  finPrevisto: string;
  hora: string;
  textoEs: string;
  textoEn: string;
};
const VACIO: Formulario = {
  tipo: 'incidente',
  tituloEs: '',
  tituloEn: '',
  componentes: '',
  gravedad: 'menor',
  estado: 'investigando',
  inicio: '',
  finPrevisto: '',
  hora: '',
  textoEs: '',
  textoEn: '',
};

/**
 * C-ESTADO-HORA-ACTUALIZACION: la hora en que pasó cada actualización (vacía = ahora), con su hora UTC al
 * lado para copiar sin errores una línea de tiempo escrita en UTC.
 */
function HoraPaso({
  etiqueta,
  valor,
  idioma,
  alCambiar,
}: {
  etiqueta: string;
  valor: string;
  idioma: Idioma;
  alCambiar: (v: string) => void;
}) {
  return (
    <label className="campo">
      <span>
        {etiqueta}
        {valor ? <small className="ep-cuenta"> = {horaUtc(deCasilla(valor), idioma)}</small> : null}
      </span>
      <input
        type="datetime-local"
        value={valor}
        max={aCasilla(new Date().toISOString())}
        onChange={(e) => alCambiar(e.target.value)}
      />
    </label>
  );
}

const pasosDe = (tipo: Tipo) => (tipo === 'incidente' ? ESTADOS_INCIDENTE : ESTADOS_MANTENIMIENTO);

function Texto({
  etiqueta,
  valor,
  max,
  largo,
  alCambiar,
}: {
  etiqueta: string;
  valor: string;
  max: number;
  largo?: boolean;
  alCambiar: (v: string) => void;
}) {
  return (
    <label className="campo">
      <span>
        {etiqueta} <small className="ep-cuenta">{`${valor.length}/${max}`}</small>
      </span>
      {largo ? (
        <textarea
          value={valor}
          maxLength={max}
          rows={3}
          onChange={(e) => alCambiar(e.target.value)}
        />
      ) : (
        <input value={valor} maxLength={max} onChange={(e) => alCambiar(e.target.value)} />
      )}
    </label>
  );
}

function Actualizar({
  i,
  idioma,
  alListo,
}: {
  i: Incidente;
  idioma: Idioma;
  alListo: (msg: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const pasos = pasosDe(i.tipo);
  const siguiente =
    pasos[Math.min(pasos.indexOf(i.estado as never) + 1, pasos.length - 1)] ?? i.estado;
  const [estado, setEstado] = useState<EstadoIncidente>(siguiente);
  const [textoEs, setTextoEs] = useState('');
  const [textoEn, setTextoEn] = useState('');
  const [hora, setHora] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const plantilla = t.plantilla[estado];
  return (
    <form
      className="ep-actualizar"
      onSubmit={(e) => {
        e.preventDefault();
        setEnviando(true);
        setError('');
        pedir('POST', `/datos/admin/estado-publico/${i.id}/actualizacion`, {
          estado,
          textoEs,
          textoEn,
          ...(hora ? { en: deCasilla(hora) } : {}),
        })
          .then(() => {
            setTextoEs('');
            setTextoEn('');
            setHora('');
            alListo(t.publicado);
          })
          .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
          .finally(() => setEnviando(false));
      }}
    >
      <label className="campo">
        <span>{t.paso}</span>
        <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoIncidente)}>
          {pasos.map((p) => (
            <option key={p} value={p}>
              {enIdioma(NOMBRES_ESTADO_INCIDENTE[p], idioma)}
            </option>
          ))}
        </select>
      </label>
      <HoraPaso etiqueta={t.horaPaso} valor={hora} idioma={idioma} alCambiar={setHora} />
      {plantilla ? (
        <button
          type="button"
          className="boton secundario ep-plantilla"
          onClick={() => {
            setTextoEs(plantilla[0]);
            setTextoEn(plantilla[1]);
          }}
        >
          {t.plantillas}
        </button>
      ) : null}
      <Texto
        etiqueta={t.textoEs}
        valor={textoEs}
        max={LARGO_ESTADO.texto}
        largo
        alCambiar={setTextoEs}
      />
      <Texto
        etiqueta={t.textoEn}
        valor={textoEn}
        max={LARGO_ESTADO.texto}
        largo
        alCambiar={setTextoEn}
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={enviando || textoEs.trim().length < 3 || textoEn.trim().length < 3}
      >
        {enviando ? t.publicando : t.actualizar}
      </button>
    </form>
  );
}

function Corregir({
  i,
  idioma,
  alCerrar,
  alListo,
}: {
  i: Incidente;
  idioma: Idioma;
  alCerrar: () => void;
  alListo: (msg: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [v, setV] = useState({
    tituloEs: i.tituloEs,
    tituloEn: i.tituloEn,
    gravedad: i.gravedad,
    componentes: i.componentes,
    inicio: aCasilla(i.inicio),
    fin: i.fin ? aCasilla(i.fin) : '',
    finPrevisto: i.finPrevisto ? aCasilla(i.finPrevisto) : '',
  });
  const [error, setError] = useState('');
  return (
    <Dialogo titulo={t.corregir} alCerrar={alCerrar}>
      <form
        className="formulario"
        onSubmit={(e) => {
          e.preventDefault();
          pedir('PUT', `/datos/admin/estado-publico/${i.id}`, {
            tituloEs: v.tituloEs,
            tituloEn: v.tituloEn,
            gravedad: v.gravedad,
            componentes: v.componentes,
            inicio: deCasilla(v.inicio),
            fin: v.fin ? deCasilla(v.fin) : null,
            finPrevisto: v.finPrevisto ? deCasilla(v.finPrevisto) : null,
          })
            .then(() => {
              alListo(t.publicado);
              alCerrar();
            })
            .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
        }}
      >
        <Texto
          etiqueta={t.tituloEs}
          valor={v.tituloEs}
          max={LARGO_ESTADO.titulo}
          alCambiar={(x) => setV({ ...v, tituloEs: x })}
        />
        <Texto
          etiqueta={t.tituloEn}
          valor={v.tituloEn}
          max={LARGO_ESTADO.titulo}
          alCambiar={(x) => setV({ ...v, tituloEn: x })}
        />
        <label className="campo">
          <span>{t.inicio}</span>
          <input
            type="datetime-local"
            value={v.inicio}
            onChange={(e) => setV({ ...v, inicio: e.target.value })}
          />
        </label>
        {esEstadoCerrado(i.estado) ? (
          <label className="campo">
            <span>{t.fin}</span>
            <input
              type="datetime-local"
              value={v.fin}
              onChange={(e) => setV({ ...v, fin: e.target.value })}
            />
          </label>
        ) : null}
        {i.tipo === 'mantenimiento' ? (
          <label className="campo">
            <span>{t.finPrevisto}</span>
            <input
              type="datetime-local"
              value={v.finPrevisto}
              onChange={(e) => setV({ ...v, finPrevisto: e.target.value })}
            />
          </label>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="ep-botones">
          <button type="button" className="boton secundario" onClick={alCerrar}>
            {t.cancelar}
          </button>
          <button type="submit">{t.guardar}</button>
        </div>
      </form>
    </Dialogo>
  );
}

export function SuperEstadoPublico({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState<Incidente | null>(null);
  const [borrando, setBorrando] = useState<Incidente | null>(null);
  const b = useBorrador<Formulario>({
    formulario: 'estado-publico',
    cuenta: 'superadmin',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setOk('');
    setError('');
    b.cambiar(campo, valor);
  };
  const elegidos = v.componentes ? (v.componentes.split(',') as ComponenteEstado[]) : [];

  // Cada cambio sube la vuelta y la lista se vuelve a leer.
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    const cargar = () => {
      pedir<Datos>('GET', '/datos/admin/estado-publico')
        .then(setDatos)
        .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
    };
    cargar();
    const r = window.setInterval(cargar, 60_000);
    return () => window.clearInterval(r);
  }, [vuelta]);
  const listo = (msg: string) => {
    setOk(msg);
    setVuelta((n) => n + 1);
  };

  const abiertos = datos?.incidentes.filter((i) => !esEstadoCerrado(i.estado)) ?? [];
  const cerrados = datos?.incidentes.filter((i) => esEstadoCerrado(i.estado)) ?? [];
  const plantilla = t.plantilla[v.estado];
  const nombres = elegidos.map((c) => NOMBRES_COMPONENTES[c]);

  const menu = (i: Incidente) => (
    <MenuTresPuntos
      etiqueta={i.tituloEs}
      opciones={[
        { texto: t.corregir, alTocar: () => setCorrigiendo(i) },
        { texto: t.borrar, peligro: true, alTocar: () => setBorrando(i) },
      ]}
    />
  );

  const tarjeta = (i: Incidente, abierto: boolean) => (
    <article key={i.id} className="ep-incidente" data-testid="ep-incidente">
      <div className="ep-incidente-cabeza">
        <div>
          <h3>{idioma === 'en' ? i.tituloEn : i.tituloEs}</h3>
          <p className="pista">
            {enIdioma(NOMBRES_ESTADO_INCIDENTE[i.estado], idioma)} ·{' '}
            {enIdioma(NOMBRES_GRAVEDAD[i.gravedad], idioma)} · {t.origen[i.origen]}
            <br />
            {horaLocal(i.inicio, idioma)} ({horaUtc(i.inicio, idioma)})
            {i.fin
              ? ` · ${t.duracion}: ${duracionLegible(Date.parse(i.fin) - Date.parse(i.inicio))}`
              : ''}
            <br />
            {i.componentes
              .map((c) =>
                enIdioma({ es: NOMBRES_COMPONENTES[c].es, en: NOMBRES_COMPONENTES[c].en }, idioma),
              )
              .join(', ')}
          </p>
        </div>
        {menu(i)}
      </div>
      <ol className="ep-actualizaciones">
        {i.actualizaciones.map((a) => (
          <li key={`${a.en}-${a.estado}`}>
            <span className="ep-paso">
              <strong>{enIdioma(NOMBRES_ESTADO_INCIDENTE[a.estado], idioma)}</strong>
              <small>{horaLocal(a.en, idioma)}</small>
            </span>
            <span>{idioma === 'en' ? a.textoEn : a.textoEs}</span>
          </li>
        ))}
      </ol>
      {abierto ? <Actualizar i={i} idioma={idioma} alListo={listo} /> : null}
    </article>
  );

  return (
    <section className="super estado-publico-super" data-testid="estado-publico">
      <div className="ep-cabecera">
        <h1>{t.titulo}</h1>
        <AyudaAqui guia="public-status" idioma={idioma} />
      </div>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}

      {datos ? (
        <div className="ep-ahora">
          <div className={`ep-franja est-${datos.publico.general}`}>
            <strong>{enIdioma(NOMBRES_NIVEL[datos.publico.general], idioma)}</strong>
            {datos.publico.desde ? (
              <span>
                {' · '}
                {horaLocal(datos.publico.desde, idioma)} ({horaUtc(datos.publico.desde, idioma)})
              </span>
            ) : null}
          </div>
          <p className="ep-enlaces">
            <a href="/status" target="_blank" rel="noopener noreferrer">
              {t.abrirEn}
            </a>
            <a href="/es/status" target="_blank" rel="noopener noreferrer">
              {t.abrirEs}
            </a>
          </p>
          <h2>{t.deteccion}</h2>
          {datos.medicion ? (
            <p className="ep-medido">
              {t.medido}: {horaLocal(datos.medicion.en, idioma)} ·{' '}
              {horaUtc(datos.medicion.en, idioma)}
            </p>
          ) : (
            <p className="error-general">{t.sinDatos}</p>
          )}
          <ul className="ep-deteccion">
            {datos.publico.componentes.map((c) => (
              <li key={c.clave}>
                <span>
                  {enIdioma(
                    { es: NOMBRES_COMPONENTES[c.clave].es, en: NOMBRES_COMPONENTES[c.clave].en },
                    idioma,
                  )}
                  {datos.medicion?.detalle[c.clave] ? (
                    <small className="ep-detalle">{datos.medicion.detalle[c.clave]}</small>
                  ) : null}
                </span>
                <span className={`ep-n est-n-${c.nivel}`}>
                  {enIdioma(NOMBRES_NIVEL[c.nivel], idioma)}
                </span>
              </li>
            ))}
          </ul>
          {datos.publicaciones?.length ? (
            <>
              <h2>{t.publicaciones}</h2>
              <ul className="ep-publicaciones">
                {datos.publicaciones.slice(0, 10).map((p) => (
                  <li key={p.version}>
                    <code>{p.version}</code> · {horaLocal(p.en, idioma)} · {horaUtc(p.en, idioma)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="ep-rejilla">
        <form
          className="formulario tarjeta-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setEnviando(true);
            setError('');
            pedir<{ id: string }>('POST', '/datos/admin/estado-publico', {
              tipo: v.tipo,
              tituloEs: v.tituloEs,
              tituloEn: v.tituloEn,
              componentes: elegidos,
              gravedad: v.gravedad,
              estado: v.estado,
              ...(v.inicio ? { inicio: deCasilla(v.inicio) } : {}),
              ...(v.finPrevisto ? { finPrevisto: deCasilla(v.finPrevisto) } : {}),
              ...(v.hora ? { en: deCasilla(v.hora) } : {}),
              textoEs: v.textoEs,
              textoEn: v.textoEn,
            })
              .then(() => {
                b.limpiar();
                listo(t.publicado);
              })
              .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
              .finally(() => setEnviando(false));
          }}
        >
          <h2>{t.nuevo}</h2>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo">
            <span>{t.tipo}</span>
            <select
              value={v.tipo}
              onChange={(e) => {
                const tipo = e.target.value as Tipo;
                cambiar('tipo', tipo);
                cambiar('estado', pasosDe(tipo)[0]);
              }}
            >
              <option value="incidente">{t.tipos.incidente}</option>
              <option value="mantenimiento">{t.tipos.mantenimiento}</option>
            </select>
          </label>
          <Texto
            etiqueta={t.tituloEs}
            valor={v.tituloEs}
            max={LARGO_ESTADO.titulo}
            alCambiar={(x) => cambiar('tituloEs', x)}
          />
          <Texto
            etiqueta={t.tituloEn}
            valor={v.tituloEn}
            max={LARGO_ESTADO.titulo}
            alCambiar={(x) => cambiar('tituloEn', x)}
          />
          <fieldset className="ep-componentes">
            <legend>{t.componentes}</legend>
            {COMPONENTES_ESTADO.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={elegidos.includes(c)}
                  onChange={(e) =>
                    cambiar(
                      'componentes',
                      COMPONENTES_ESTADO.filter((x) =>
                        x === c ? e.target.checked : elegidos.includes(x),
                      ).join(','),
                    )
                  }
                />{' '}
                {enIdioma({ es: NOMBRES_COMPONENTES[c].es, en: NOMBRES_COMPONENTES[c].en }, idioma)}
              </label>
            ))}
          </fieldset>
          <label className="campo">
            <span>{t.gravedad}</span>
            <select
              value={v.gravedad}
              onChange={(e) => cambiar('gravedad', e.target.value as GravedadIncidente)}
            >
              {GRAVEDADES_INCIDENTE.map((g) => (
                <option key={g} value={g}>
                  {enIdioma(NOMBRES_GRAVEDAD[g], idioma)}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>{t.paso}</span>
            <select
              value={v.estado}
              onChange={(e) => cambiar('estado', e.target.value as EstadoIncidente)}
            >
              {pasosDe(v.tipo).map((p) => (
                <option key={p} value={p}>
                  {enIdioma(NOMBRES_ESTADO_INCIDENTE[p], idioma)}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>{v.tipo === 'incidente' ? t.inicio : t.inicioMant}</span>
            <input
              type="datetime-local"
              value={v.inicio}
              onChange={(e) => cambiar('inicio', e.target.value)}
            />
          </label>
          <HoraPaso
            etiqueta={t.horaPaso}
            valor={v.hora}
            idioma={idioma}
            alCambiar={(x) => cambiar('hora', x)}
          />
          {v.tipo === 'mantenimiento' ? (
            <label className="campo">
              <span>{t.finPrevisto}</span>
              <input
                type="datetime-local"
                value={v.finPrevisto}
                onChange={(e) => cambiar('finPrevisto', e.target.value)}
              />
            </label>
          ) : null}
          {plantilla ? (
            <button
              type="button"
              className="boton secundario ep-plantilla"
              onClick={() => {
                const lista = (i: 0 | 1) => nombres.map((n) => (i ? n.en : n.es)).join(', ') || '—';
                cambiar('textoEs', plantilla[0].replace('{c}', lista(0)));
                cambiar('textoEn', plantilla[1].replace('{c}', lista(1)));
              }}
            >
              {t.plantillas}
            </button>
          ) : null}
          <Texto
            etiqueta={t.textoEs}
            valor={v.textoEs}
            max={LARGO_ESTADO.texto}
            largo
            alCambiar={(x) => cambiar('textoEs', x)}
          />
          <Texto
            etiqueta={t.textoEn}
            valor={v.textoEn}
            max={LARGO_ESTADO.texto}
            largo
            alCambiar={(x) => cambiar('textoEn', x)}
          />
          <button
            type="submit"
            disabled={
              enviando ||
              !elegidos.length ||
              v.tituloEs.trim().length < 3 ||
              v.tituloEn.trim().length < 3 ||
              v.textoEs.trim().length < 3 ||
              v.textoEn.trim().length < 3 ||
              (v.tipo === 'mantenimiento' && !v.finPrevisto)
            }
          >
            {enviando ? t.publicando : t.publicar}
          </button>
        </form>

        <div>
          <h2>{t.abiertos}</h2>
          {abiertos.length ? (
            abiertos.map((i) => tarjeta(i, true))
          ) : (
            <p className="pista">{t.nadaAbierto}</p>
          )}
          <h2>{t.historial}</h2>
          {cerrados.length ? (
            cerrados.map((i) => tarjeta(i, false))
          ) : (
            <p className="pista">{t.nadaHistorial}</p>
          )}
        </div>
      </div>

      {corrigiendo ? (
        <Corregir
          i={corrigiendo}
          idioma={idioma}
          alCerrar={() => setCorrigiendo(null)}
          alListo={listo}
        />
      ) : null}
      {borrando ? (
        <Dialogo titulo={t.borrar} alCerrar={() => setBorrando(null)}>
          <p>{t.confirmarBorrar}</p>
          <p>
            <strong>{borrando.tituloEs}</strong>
          </p>
          <div className="ep-botones">
            <button type="button" className="boton secundario" onClick={() => setBorrando(null)}>
              {t.cancelar}
            </button>
            <button
              type="button"
              className="peligro"
              onClick={() =>
                pedir('DELETE', `/datos/admin/estado-publico/${borrando.id}`)
                  .then(() => {
                    setBorrando(null);
                    listo(t.publicado);
                  })
                  .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
              }
            >
              {t.siBorrar}
            </button>
          </div>
        </Dialogo>
      ) : null}
    </section>
  );
}
