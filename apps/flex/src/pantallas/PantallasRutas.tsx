/* eslint-disable security/detect-object-injection -- índices sobre los textos fijos de la pantalla */
import { Insignia } from '../../../panel/src/panel/diseno/Insignia';
import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  almacenNavegador,
  enIdiomaFlex,
  fechaHoraLocal,
  formatearMonto,
  idiomaBase,
  montoEscrito,
  perfilFlex,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../../../panel/src/Enlace';
import { Campo } from '../../../panel/src/panel/CampoClave';
import { crear, pedir } from '../../../panel/src/panel/api';
import { BotonExportar } from './Exportar';
import { RecorridoCalles } from './RecorridoCalles';
import { BASE_FLEX, type Contexto, mensajeDe } from './PanelEmpresa';
import { CapacidadAlAsignar, SugerenciaOrden } from './PantallasFase3';
import { AjusteBloquesAbiertos, BloqueAbiertoRuta } from './BloquesAbiertos';
import { DATOS } from '../sitio';

/**
 * Divoox Flex · Fase 2 en el panel de la empresa: rutas operativas (lista con filtros y detalle
 * con asignación, progreso, paradas, incidencias, pruebas y resumen), devoluciones e incidencias.
 * El seguimiento se hace con consultas controladas (cada 20 s y solo con la ruta activa).
 */

type FilaRuta = {
  id: string;
  nombre: string;
  estado: string;
  centro: string | null;
  conductor: string | null;
  bloqueDesde: string | null;
  creadoEn: string;
  ofertaVenceEn: string | null;
  paradas: number;
  paradasResueltas: number;
  paquetes: number;
  entregados: number;
  incidencias: number;
};
type Paquete = {
  id: string;
  codigoSeguimiento: string;
  estado: string;
  cargado: boolean;
  excluido: boolean;
  entregadoAlCentro: boolean;
};
type Parada = {
  id: string;
  orden: number;
  estado: string;
  envioId: string;
  direccion: string;
  referenciaExterna: string | null;
  destinatarioNombre: string | null;
  sinCoordenadas: boolean;
  paquetes: Paquete[];
};
type Detalle = {
  ruta: {
    id: string;
    nombre: string;
    estado: string;
    modalidad: string | null;
    ofertaVenceEn: string | null;
    ofertaVencida: boolean;
    bloqueDesde: string | null;
    bloqueHasta: string | null;
    pagoBloque?: number | null;
    moneda?: string;
    iniciadaEn: string | null;
    cerradaEn: string | null;
    conductor: { id: string; nombre: string } | null;
    ubicacion: { lat: number; lng: number; en: string | null } | null;
    resumen: Record<string, number | string | null> | null;
    progreso: {
      total: number;
      cargados: number;
      entregados: number;
      fallidos: number;
      enDevolucion: number;
      devueltos: number;
      paradas: number;
      paradasResueltas: number;
      excluidos: number;
    };
    paradas: Parada[];
  };
  incidencias: {
    id: string;
    codigoSeguimiento: string;
    motivo: string;
    observaciones: string;
    proximaAccion: string;
    estado: string;
    reintentoAutorizado: boolean;
    pruebaId: string | null;
    creadoEn: string;
  }[];
  pruebas: { id: string; paradaId: string | null; tipo: string; creadoEn: string }[];
};
type Conductor = { usuarioId: string; nombre: string; vinculo: string; estado: string };

const ACTIVAS = ['ofrecida', 'asignada', 'aceptada', 'en_carga', 'en_curso'];

function Error_({ error }: { error: string }) {
  return error ? (
    <p className="error-general" role="alert">
      {error}
    </p>
  ) : null;
}

/** Barra de progreso: lo hecho va en verde (regla de la casa: el éxito nunca en rojo). */
function Barra({ valor, total, etiqueta }: { valor: number; total: number; etiqueta: string }) {
  const pct = total ? Math.round((valor / total) * 100) : 0;
  return (
    <div
      className="flex-barra"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={etiqueta}
    >
      <div className="flex-barra-llena" style={{ width: `${pct}%` }} />
      <span>
        {valor}/{total} {etiqueta}
      </span>
    </div>
  );
}

export function RutasOperativas({ ctx }: { ctx: Contexto }) {
  const { t, empresa, raiz } = ctx;
  const [lista, setLista] = useState<FilaRuta[] | null>(null);
  const [centros, setCentros] = useState<{ id: string; nombre: string }[]>([]);
  const [conductores, setConductores] = useState<Conductor[]>([]);
  const [f, setF] = useState({ estado: '', centroId: '', conductorId: '', fecha: '' });
  const [error, setError] = useState('');
  useEffect(() => {
    void pedir<{ centros: { id: string; nombre: string }[] }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/centros`,
    )
      .then((r) => setCentros(r.centros))
      .catch(() => undefined);
    if (ctx.permisos.includes('conductores.gestionar'))
      void pedir<{ conductores: Conductor[] }>(
        'GET',
        `${BASE_FLEX}/empresas/${empresa.id}/conductores`,
      )
        .then((r) => setConductores(r.conductores))
        .catch(() => undefined);
  }, [empresa.id, ctx.permisos]);
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    pedir<{ rutas: FilaRuta[] }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/rutas-operativas?${p.toString()}`,
    )
      .then((r) => setLista(r.rutas))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id, f]);
  return (
    <section className="super">
      <header className="flex-encabezado">
        <h1>{t.rutasOperativas}</h1>
        {/* C-FLEX-RUTAS-UNA: crear, asignar y seguir, todo desde «Rutas». */}
        {ctx.permisos.includes('lotes.gestionar') ? (
          <Enlace a={`${ctx.raiz}/routes`} className="boton">
            {t.crearRuta}
          </Enlace>
        ) : null}
      </header>
      <p className="pista">{t.rutasOperativasAyuda}</p>
      <AjusteBloquesAbiertos ctx={ctx} />
      <Error_ error={error} />
      <div className="flex-filtros" aria-label={t.filtros}>
        <BotonExportar ctx={ctx} tipo="rutas" filtros={f} />
        <select
          aria-label={t.estado}
          value={f.estado}
          onChange={(e) => setF({ ...f, estado: e.target.value })}
        >
          <option value="">{t.todos}</option>
          {Object.entries(t.estadosRuta).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label={t.centro}
          value={f.centroId}
          onChange={(e) => setF({ ...f, centroId: e.target.value })}
        >
          <option value="">{t.todosCentros}</option>
          {centros.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <select
          aria-label={t.conductor}
          value={f.conductorId}
          onChange={(e) => setF({ ...f, conductorId: e.target.value })}
        >
          <option value="">{t.todosConductores}</option>
          {conductores.map((c) => (
            <option key={c.usuarioId} value={c.usuarioId}>
              {c.nombre}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label={t.fecha}
          value={f.fecha}
          onChange={(e) => setF({ ...f, fecha: e.target.value })}
        />
      </div>
      {lista === null ? (
        <p>{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinRutas}</p>
      ) : (
        <ul className="super-lista">
          {lista.map((r) => (
            <li key={r.id}>
              <Enlace a={`${raiz}/operativas/${r.id}`}>
                <strong>{r.nombre || r.id.slice(0, 8)}</strong>
              </Enlace>{' '}
              · <Insignia estado={r.estado}>{t.estadosRuta[r.estado] ?? r.estado}</Insignia>
              {r.conductor ? ` · ${r.conductor}` : ''}
              {r.centro ? ` · ${r.centro}` : ''} · {r.entregados} {t.entregadosDe} {r.paquetes} ·{' '}
              {r.paradasResueltas}/{r.paradas} {t.paradasResueltas}
              {r.incidencias ? ` · ${r.incidencias} ${t.incidencias.toLowerCase()}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DetalleRutaOperativa({ ctx, rutaId }: { ctx: Contexto; rutaId: string }) {
  const { t, empresa } = ctx;
  const [d, setD] = useState<Detalle | null>(null);
  const [error, setError] = useState('');
  const [conductores, setConductores] = useState<Conductor[]>([]);
  // Lo escrito se guarda solo (regla: ningún formulario pierde lo escrito).
  const borradorAsig = useBorrador({
    formulario: `flex-asignar-${empresa.id}-${rutaId}`,
    inicial: {
      conductorId: '',
      bloqueDesde: '',
      bloqueHasta: '',
      minutos: '60',
      vehiculoId: '',
      pagoBloque: '',
    },
    almacen: almacenNavegador,
  });
  const asig = borradorAsig.valores;
  const setAsig = (v: typeof asig) => borradorAsig.setValores(v);
  const [confirmarCapacidad, setConfirmarCapacidad] = useState(false);
  const [menu, setMenu] = useState(false);
  const puede = ctx.permisos.includes('lotes.gestionar');
  const cargar = useCallback(() => {
    pedir<Detalle>('GET', `${BASE_FLEX}/empresas/${empresa.id}/rutas/${rutaId}/detalle`)
      .then(setD)
      .catch((x: unknown) =>
        setError(x instanceof ErrorApi && x.estado === 404 ? t.noExiste : mensajeDe(x)),
      );
  }, [empresa.id, rutaId, t.noExiste]);
  useEffect(cargar, [cargar]);
  // Seguimiento: una consulta cada 20 s, solo mientras la ruta está activa.
  const activa = d ? ACTIVAS.includes(d.ruta.estado) : false;
  useEffect(() => {
    if (!activa) return;
    const reloj = setInterval(cargar, 20_000);
    return () => clearInterval(reloj);
  }, [activa, cargar]);
  useEffect(() => {
    if (ctx.permisos.includes('conductores.gestionar'))
      void pedir<{ conductores: Conductor[] }>(
        'GET',
        `${BASE_FLEX}/empresas/${empresa.id}/conductores`,
      )
        .then((r) => setConductores(r.conductores.filter((c) => c.estado === 'activo')))
        .catch(() => undefined);
  }, [empresa.id, ctx.permisos]);
  if (!d) return <p role={error ? 'alert' : 'status'}>{error || t.cargando}</p>;
  const r = d.ruta;
  const base = `${BASE_FLEX}/empresas/${empresa.id}/rutas/${r.id}`;
  async function hacer(sub: string, cuerpo: unknown, idem = false) {
    setError('');
    try {
      if (idem) await crear<Detalle>(`${base}/${sub}`, cuerpo);
      else await pedir<Detalle>('POST', `${base}/${sub}`, cuerpo);
      if (sub === 'asignar' || sub === 'ofrecer') await borradorAsig.limpiar();
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function mover(i: number, delta: number) {
    const ids = r.paradas.map((p) => p.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
    try {
      await pedir('PUT', `${base}/orden`, { paradaIds: ids });
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  // C-FLEX-ASIGNAR-A-LA-VISTA (1 nov 2026): con un solo clic. El primer conductor activo queda
  // elegido para que «Asignar» u «Ofrecer» se vean de entrada (antes la lista empezaba vacía y
  // los botones no aparecían hasta elegir: no se veía cómo asignar la ruta).
  const conductorId = asig.conductorId || (conductores[0]?.usuarioId ?? '');
  const elegido = conductores.find((c) => c.usuarioId === conductorId);
  const puedeAsignar = elegido && elegido.vinculo !== 'red';
  const puedeOfrecer = elegido && elegido.vinculo !== 'propio';
  const conFecha = (v: string) => (v ? v.replace('T', ' ') : null);
  // C-FLEX-PAGO-BLOQUE: lo escrito en la moneda de la empresa, a centavos (vacío = sin pago fijado).
  const centavosDe = (v: string) => (v.trim() ? montoEscrito(v, empresa.moneda) || null : null);
  const reordenable =
    puede && ['borrador', 'ofrecida', 'asignada', 'aceptada', 'en_carga'].includes(r.estado);
  return (
    <section className="super">
      <h1>
        {t.detalleRuta}: {r.nombre || r.id.slice(0, 8)}
      </h1>
      <p>
        <Insignia estado={r.estado}>{t.estadosRuta[r.estado] ?? r.estado}</Insignia>
        {r.conductor ? ` · ${t.conductor}: ${r.conductor.nombre}` : ''}
        {r.estado === 'ofrecida' && r.ofertaVenceEn
          ? ` · ${t.ofertaVence}: ${fechaHoraLocal(r.ofertaVenceEn, ctx.idioma)}`
          : ''}
      </p>
      {r.ofertaVencida ? <p className="pista">{t.ofertaVencida}</p> : null}
      <Error_ error={error} />
      <h2>{t.progreso}</h2>
      <Barra
        valor={r.progreso.entregados}
        total={r.progreso.total}
        etiqueta={t.resumen.entregados.toLowerCase()}
      />
      <Barra
        valor={r.progreso.paradasResueltas}
        total={r.progreso.paradas}
        etiqueta={t.paradasResueltas}
      />
      {r.estado === 'en_carga' ? (
        <Barra valor={r.progreso.cargados} total={r.progreso.total} etiqueta={t.cargadosTexto} />
      ) : null}
      {r.pagoBloque != null ? (
        <p>
          {t.pagoBloque}:{' '}
          <strong>
            {formatearMonto(r.pagoBloque, r.moneda ?? empresa.moneda, idiomaBase(ctx.idioma))}
          </strong>
        </p>
      ) : null}
      {r.ubicacion ? (
        <p>
          {t.ubicacionConductor}: {r.ubicacion.en ?? ''} ·{' '}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${r.ubicacion.lat},${r.ubicacion.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.verMapa}
          </a>
        </p>
      ) : null}
      {puede && r.estado === 'borrador' ? (
        conductores.length === 0 ? (
          <p className="pista">{t.sinConductoresRuta}</p>
        ) : (
          <div className="flex-form flex-inline" data-testid="asignar-ruta">
            <h2>{t.asignarRutaTitulo}</h2>
            <div className="campo">
              <label htmlFor="flex-conductor">{t.conductor}</label>
              <select
                id="flex-conductor"
                value={conductorId}
                onChange={(e) => {
                  setConfirmarCapacidad(false);
                  setAsig({ ...asig, conductorId: e.target.value, vehiculoId: '' });
                }}
              >
                {conductores.map((c) => (
                  <option key={c.usuarioId} value={c.usuarioId}>
                    {c.nombre} · {t.vinculos[c.vinculo] ?? c.vinculo}
                  </option>
                ))}
              </select>
            </div>
            {borradorAsig.recuperado && (
              <p className="aviso-borrador">
                {t.recuperado}{' '}
                <button
                  type="button"
                  className="enlace"
                  onClick={() => void borradorAsig.empezarDeNuevo()}
                >
                  {t.empezarDeNuevo}
                </button>
              </p>
            )}
            <Campo
              etiqueta={t.bloqueDesde}
              tipo="datetime-local"
              valor={asig.bloqueDesde}
              cambiar={(v) => setAsig({ ...asig, bloqueDesde: v })}
            />
            <Campo
              etiqueta={t.bloqueHasta}
              tipo="datetime-local"
              valor={asig.bloqueHasta}
              cambiar={(v) => setAsig({ ...asig, bloqueHasta: v })}
            />
            <p className="ayuda">{t.bloqueDuracionAyuda}</p>
            <Campo
              etiqueta={`${t.pagoBloque} (${empresa.moneda})`}
              tipo="number"
              valor={asig.pagoBloque}
              cambiar={(v) => setAsig({ ...asig, pagoBloque: v })}
            />
            <p className="ayuda">{t.pagoBloqueAyuda}</p>
            <CapacidadAlAsignar
              ctx={ctx}
              rutaId={r.id}
              conductorId={conductorId}
              vehiculoId={asig.vehiculoId}
              cambiarVehiculo={(v) => setAsig({ ...asig, vehiculoId: v })}
              confirmada={confirmarCapacidad}
              confirmar={setConfirmarCapacidad}
            />
            {puedeOfrecer ? (
              <Campo
                etiqueta={t.minutosOferta}
                tipo="number"
                valor={asig.minutos}
                cambiar={(v) => setAsig({ ...asig, minutos: v })}
              />
            ) : null}
            <div className="fila-botones">
              {puedeAsignar ? (
                <button
                  type="button"
                  className="boton"
                  onClick={() =>
                    void hacer(
                      'asignar',
                      {
                        conductorId,
                        bloqueDesde: conFecha(asig.bloqueDesde),
                        bloqueHasta: conFecha(asig.bloqueHasta),
                        pagoBloque: centavosDe(asig.pagoBloque),
                        vehiculoId: asig.vehiculoId || null,
                        confirmarCapacidad,
                      },
                      true,
                    )
                  }
                >
                  {t.asignar}
                </button>
              ) : null}
              {puedeOfrecer ? (
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() =>
                    void hacer(
                      'ofrecer',
                      {
                        conductorId,
                        minutos: Number(asig.minutos) || 60,
                        bloqueDesde: conFecha(asig.bloqueDesde),
                        bloqueHasta: conFecha(asig.bloqueHasta),
                        pagoBloque: centavosDe(asig.pagoBloque),
                        vehiculoId: asig.vehiculoId || null,
                        confirmarCapacidad,
                      },
                      true,
                    )
                  }
                >
                  {t.ofrecer}
                </button>
              ) : null}
            </div>
          </div>
        )
      ) : null}
      {puede && r.estado === 'borrador' ? (
        <BloqueAbiertoRuta ctx={ctx} rutaId={r.id} cambio={cargar} />
      ) : null}
      {puede && ['borrador', 'ofrecida', 'asignada', 'aceptada', 'en_carga'].includes(r.estado) ? (
        <div className="menu-tres-puntos">
          <button
            type="button"
            className="boton secundario"
            aria-label={t.masOpciones}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            ⋮
          </button>
          {menu ? (
            <div role="menu" className="cuenta-menu">
              {['ofrecida', 'asignada', 'aceptada'].includes(r.estado) ? (
                <button type="button" role="menuitem" onClick={() => void hacer('retirar', {})}>
                  {t.retirarRuta}
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                className="peligro"
                onClick={() => {
                  if (window.confirm(t.confirmarCancelar)) void hacer('cancelar', {});
                }}
              >
                {t.cancelarRuta}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <h2>{t.listaParadas}</h2>
      <RecorridoCalles
        ctx={ctx}
        rutaId={r.id}
        nombres={r.paradas.map((p) => ({
          id: p.id,
          // La lista ya va numerada (<ol>): el nombre sin «1.» delante.
          nombre: p.referenciaExterna ?? p.destinatarioNombre ?? '',
        }))}
        puedeCalcular={ctx.permisos.includes('lotes.gestionar')}
      />
      {reordenable ? <p className="pista">{t.ordenAyuda}</p> : null}
      {reordenable && r.paradas.length > 1 ? (
        <SugerenciaOrden ctx={ctx} rutaId={r.id} paradas={r.paradas} aplicado={cargar} />
      ) : null}
      <ul className="flex-paradas">
        {r.paradas.map((p, i) => (
          <li key={p.id}>
            <strong>
              {p.orden}. {p.referenciaExterna ?? '—'}
            </strong>{' '}
            · {p.destinatarioNombre} · {p.direccion} ·{' '}
            <Insignia estado={p.estado}>{t.estadosParada[p.estado] ?? p.estado}</Insignia>
            {p.sinCoordenadas ? (
              <span className="insignia insignia-rechazado">{t.sinCoordenadas}</span>
            ) : null}
            {reordenable ? (
              <>
                {' '}
                <button
                  type="button"
                  className="enlace"
                  aria-label={`${t.subir} ${p.orden}`}
                  onClick={() => void mover(i, -1)}
                >
                  ↑
                </button>{' '}
                <button
                  type="button"
                  className="enlace"
                  aria-label={`${t.bajar} ${p.orden}`}
                  onClick={() => void mover(i, 1)}
                >
                  ↓
                </button>
              </>
            ) : null}
            <ul>
              {p.paquetes
                .filter((q) => !q.excluido)
                .map((q) => (
                  <li key={q.id}>
                    <code>{q.codigoSeguimiento}</code> · {t.estadosPaquete[q.estado] ?? q.estado}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
      <h2>{t.incidencias}</h2>
      {d.incidencias.length === 0 ? (
        <p className="pista">{t.sinIncidencias}</p>
      ) : (
        <ul className="super-lista">
          {d.incidencias.map((i) => (
            <li key={i.id}>
              <code>{i.codigoSeguimiento}</code> · {t.motivos[i.motivo] ?? i.motivo} ·{' '}
              {t.acciones[i.proximaAccion] ?? i.proximaAccion} ·{' '}
              {t.estadosIncidencia[i.estado] ?? i.estado}
              {i.observaciones ? ` · ${i.observaciones}` : ''}
              {i.pruebaId ? (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href={`${DATOS}${BASE_FLEX}/empresas/${empresa.id}/pruebas/${i.pruebaId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.verPrueba}
                  </a>
                </>
              ) : null}{' '}
              {i.estado === 'abierta' &&
              puede &&
              !i.reintentoAutorizado &&
              r.estado === 'en_curso' ? (
                <button
                  type="button"
                  className="enlace"
                  onClick={() =>
                    void pedir(
                      'POST',
                      `${BASE_FLEX}/empresas/${empresa.id}/incidencias/${i.id}/autorizar-reintento`,
                      {},
                    )
                      .then(cargar)
                      .catch((x: unknown) => setError(mensajeDe(x)))
                  }
                >
                  {t.autorizarReintento}
                </button>
              ) : i.reintentoAutorizado ? (
                <span className="insignia insignia-aprobado">{t.reintentoAutorizado}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {d.pruebas.length ? (
        <>
          <h2>{t.pruebasEntrega}</h2>
          <div className="flex-pruebas">
            {d.pruebas.map((p) => (
              <a
                key={p.id}
                href={`${DATOS}${BASE_FLEX}/empresas/${empresa.id}/pruebas/${p.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={`${DATOS}${BASE_FLEX}/empresas/${empresa.id}/pruebas/${p.id}`}
                  alt={`${t.tiposPrueba[p.tipo] ?? p.tipo} ${fechaHoraLocal(p.creadoEn, ctx.idioma)}`}
                  width={120}
                  height={120}
                  loading="lazy"
                />
                <span>{t.tiposPrueba[p.tipo] ?? p.tipo}</span>
              </a>
            ))}
          </div>
        </>
      ) : null}
      {perfilFlex(empresa.pais).cobroContraEntrega ? (
        <CajaRuta ctx={ctx} rutaId={r.id} cambio={r.progreso.entregados} />
      ) : null}
      {r.resumen ? (
        <>
          <h2>{t.resumenRuta}</h2>
          <ul className="super-tarjetas">
            {Object.entries(t.resumenCampos).map(([k, texto]) => (
              <li className="super-tarjeta" key={k}>
                <span>{texto}</span>
                <strong>{String(r.resumen?.[k] ?? 0)}</strong>
              </li>
            ))}
          </ul>
          <p>
            {String(r.resumen.inicio ?? '')} → {String(r.resumen.fin ?? '')}
          </p>
        </>
      ) : null}
    </section>
  );
}

export const TEXTOS_CAJA = {
  es: {
    titulo: 'Caja de la ruta',
    ayuda:
      'Lo que el conductor cobró al entregar. Cuando te entregue el efectivo en el centro, márcalo recibido.',
    cobrado: 'Cobrado',
    efectivo: 'Efectivo en manos del conductor',
    porCobrar: 'Envíos por cobrar',
    recibir: 'Recibí el efectivo',
    recibido: 'Efectivo recibido. Queda en el historial de la empresa.',
    nada: 'Nada',
    enDolares: 'Todo en dólares',
    tasa: (t: string, f: string, oficial: boolean, hoy: boolean) =>
      `Tasa ${oficial ? 'oficial del BCV' : 'de tu empresa'}: ${t} Bs por dólar, del ${f}${hoy ? '' : ' (la última disponible)'}.`,
    sinTasa: 'Sin la tasa del día todavía: escribe la tuya abajo.',
    tuTasa: 'Tu tasa de hoy (Bs por dólar)',
    guardarTasa: 'Guardar tasa',
  },
  en: {
    titulo: 'Route cash',
    ayuda:
      'What the driver collected on delivery. When they hand you the cash at the center, mark it received.',
    cobrado: 'Collected',
    efectivo: 'Cash held by the driver',
    porCobrar: 'Shipments to collect',
    recibir: 'I received the cash',
    recibido: 'Cash received. It stays in the company history.',
    nada: 'None',
    enDolares: 'All in dollars',
    tasa: (t: string, f: string, oficial: boolean, hoy: boolean) =>
      `${oficial ? 'Official BCV' : 'Your company’s'} rate: ${t} Bs per dollar, from ${f}${hoy ? '' : ' (latest available)'}.`,
    sinTasa: 'No daily rate yet: enter yours below.',
    tuTasa: 'Your rate today (Bs per dollar)',
    guardarTasa: 'Save rate',
  },
  zh: {
    titulo: '线路现金',
    ayuda: '司机在派送时代收的款项。司机在集散中心将现金交给您后，请标记为已收款。',
    cobrado: '已代收',
    efectivo: '司机手中的现金',
    porCobrar: '待代收运单',
    recibir: '我已收到现金',
    recibido: '现金已收讫，记录已保存在公司历史中。',
    nada: '无',
    enDolares: '折合美元合计',
    tasa: (t: string, f: string, oficial: boolean, hoy: boolean) =>
      `${oficial ? '委内瑞拉央行（BCV）官方' : '贵公司'}汇率：1 美元兑 ${t} 玻利瓦尔，日期 ${f}${hoy ? '' : '（最新可用汇率）'}。`,
    sinTasa: '暂无当日汇率，请在下方填写贵公司的汇率。',
    tuTasa: '今日汇率（1 美元兑玻利瓦尔）',
    guardarTasa: '保存汇率',
  },
};

type TotalesCaja = {
  cobrado: Record<string, number>;
  efectivoEnMano: Record<string, number>;
  pendientes: number;
  enDolares?: number | null;
  tasa?: { tasa: number; fecha: string; fuente: string; deHoy: boolean } | null;
};

/** Fase 6 (C-FLEX-COBRO, Venezuela): lo cobrado en la ruta y el «recibí el efectivo». */
function CajaRuta({ ctx, rutaId, cambio }: { ctx: Contexto; rutaId: string; cambio: number }) {
  const { empresa } = ctx;
  const tc = enIdiomaFlex(TEXTOS_CAJA, ctx.idioma);
  const [tot, setTot] = useState<TotalesCaja | null>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [tasaTexto, setTasaTexto] = useState('');
  const cargar = useCallback(() => {
    pedir<{ totales: TotalesCaja }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/cobros?rutaId=${encodeURIComponent(rutaId)}`,
    )
      .then((r) => setTot(r.totales))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id, rutaId]);
  // Se vuelve a pedir cuando cambia lo entregado (el detalle se consulta cada 20 s).
  useEffect(cargar, [cargar, cambio]);
  if (!tot) return error ? <p role="alert">{error}</p> : null;
  const montos = (m: Record<string, number>) =>
    Object.entries(m)
      .map(([moneda, monto]) => formatearMonto(monto, moneda, idiomaBase(ctx.idioma)))
      .join(' · ') || tc.nada;
  const hayEfectivo = Object.keys(tot.cobrado).length > 0;
  const puede =
    ctx.permisos.includes('devoluciones.recibir') || ctx.permisos.includes('finanzas.gestionar');
  async function guardarTasa() {
    setError('');
    const n = Number(tasaTexto.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return setError(tc.tuTasa);
    try {
      await pedir('POST', `${BASE_FLEX}/empresas/${empresa.id}/tasa`, { tasa: n });
      setTasaTexto('');
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function recibir() {
    setError('');
    setEnviando(true);
    try {
      await crear(`${BASE_FLEX}/empresas/${empresa.id}/rutas/${rutaId}/cobros/recibir`, {});
      setAviso(tc.recibido);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setEnviando(false);
    }
  }
  if (!hayEfectivo && !tot.pendientes) return null;
  return (
    <div className="flex-caja" data-testid="caja-ruta">
      <h2>{tc.titulo}</h2>
      <p className="pista">{tc.ayuda}</p>
      <ul className="super-tarjetas">
        <li className="super-tarjeta">
          <span>{tc.cobrado}</span>
          <strong>{montos(tot.cobrado)}</strong>
        </li>
        <li className="super-tarjeta">
          <span>{tc.efectivo}</span>
          <strong>{montos(tot.efectivoEnMano)}</strong>
        </li>
        <li className="super-tarjeta">
          <span>{tc.porCobrar}</span>
          <strong>{tot.pendientes}</strong>
        </li>
        {tot.enDolares != null ? (
          <li className="super-tarjeta">
            <span>{tc.enDolares}</span>
            <strong>{formatearMonto(tot.enDolares, 'USD', idiomaBase(ctx.idioma))}</strong>
          </li>
        ) : null}
      </ul>
      {/* C-FLEX-TASA: la tasa con la que se ve todo en dólares, y la propia de la empresa. */}
      <p className="pista" data-testid="tasa-del-dia">
        {tot.tasa
          ? tc.tasa(
              tot.tasa.tasa.toLocaleString(
                enIdiomaFlex({ es: 'es-VE', en: 'en-US', zh: 'zh-CN' }, ctx.idioma),
                {
                  maximumFractionDigits: 4,
                },
              ),
              tot.tasa.fecha,
              tot.tasa.fuente === 'bcv',
              tot.tasa.deHoy,
            )
          : tc.sinTasa}
      </p>
      {ctx.permisos.includes('finanzas.gestionar') ? (
        <div className="fila-botones">
          <Campo etiqueta={tc.tuTasa} valor={tasaTexto} cambiar={setTasaTexto} placeholder="0,00" />
          <button type="button" className="boton secundario" onClick={() => void guardarTasa()}>
            {tc.guardarTasa}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}
      {puede && Object.keys(tot.efectivoEnMano).length > 0 ? (
        <button type="button" className="boton" disabled={enviando} onClick={() => void recibir()}>
          {tc.recibir}
        </button>
      ) : null}
    </div>
  );
}

type Devolucion = {
  paqueteId: string;
  codigoSeguimiento: string;
  codigoEtiqueta: string;
  ruta: string;
  conductor: string | null;
  referenciaExterna: string | null;
  motivo: string | null;
  proximaAccion: string | null;
  entregadoAlCentro: boolean;
};

export function Devoluciones({ ctx }: { ctx: Contexto }) {
  const { t, empresa } = ctx;
  const [lista, setLista] = useState<Devolucion[] | null>(null);
  // Lo escrito se guarda solo (regla: ningún formulario pierde lo escrito).
  const b = useBorrador({
    formulario: `flex-devolucion-${empresa.id}`,
    inicial: { codigo: '', destino: 'centro' },
    almacen: almacenNavegador,
  });
  const codigo = b.valores.codigo;
  const destino = b.valores.destino as 'centro' | 'remitente';
  const setCodigo = (v: string) => b.cambiar('codigo', v);
  const setDestino = (v: 'centro' | 'remitente') => b.cambiar('destino', v);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const puede = ctx.permisos.includes('devoluciones.recibir');
  const cargar = useCallback(() => {
    pedir<{ devoluciones: Devolucion[] }>('GET', `${BASE_FLEX}/empresas/${empresa.id}/devoluciones`)
      .then((r) => setLista(r.devoluciones))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id]);
  useEffect(cargar, [cargar]);
  async function recibir(c: string, dest: 'centro' | 'remitente') {
    setError('');
    setOk('');
    try {
      await pedir('POST', `${BASE_FLEX}/empresas/${empresa.id}/devoluciones/recibir`, {
        codigo: c,
        destino: dest,
      });
      setOk(`${c} · ${t.recibido}`);
      await b.limpiar();
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  return (
    <section className="super">
      <h1>{t.devoluciones}</h1>
      <p className="pista">{t.devolucionesAyuda}</p>
      <div className="flex-filtros">
        <BotonExportar ctx={ctx} tipo="devoluciones" filtros={{}} />
      </div>
      <Error_ error={error} />
      {ok ? <p className="aviso-borrador">{ok}</p> : null}
      {puede ? (
        <form
          className="flex-form flex-inline"
          onSubmit={(e) => {
            e.preventDefault();
            if (codigo.trim()) void recibir(codigo.trim(), destino);
          }}
        >
          <Campo
            etiqueta={t.codigoPaquete}
            valor={codigo}
            cambiar={setCodigo}
            placeholder="dvx:ABCDEFGHJKMN"
          />
          <div className="campo">
            <label htmlFor="flex-destino">{t.destino}</label>
            <select
              id="flex-destino"
              value={destino}
              onChange={(e) => setDestino(e.target.value as 'centro' | 'remitente')}
            >
              <option value="centro">{t.destinos.centro}</option>
              <option value="remitente">{t.destinos.remitente}</option>
            </select>
          </div>
          <button type="submit" className="boton">
            {t.recibir}
          </button>
        </form>
      ) : null}
      {lista === null ? (
        <p>{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinDevoluciones}</p>
      ) : (
        <ul className="super-lista">
          {lista.map((x) => (
            <li key={x.paqueteId}>
              <code>{x.codigoSeguimiento}</code> · {x.referenciaExterna ?? '—'} · {x.ruta}
              {x.conductor ? ` · ${x.conductor}` : ''} ·{' '}
              {x.motivo ? (t.motivos[x.motivo] ?? x.motivo) : '—'} ·{' '}
              <Insignia tono={x.entregadoAlCentro ? 'hecho' : 'pendiente'}>
                {x.entregadoAlCentro ? t.entregadoAlCentro : t.enCamino}
              </Insignia>{' '}
              {puede ? (
                <button
                  type="button"
                  className="enlace"
                  onClick={() =>
                    void recibir(
                      x.codigoEtiqueta,
                      x.proximaAccion === 'devolver' ? 'remitente' : 'centro',
                    )
                  }
                >
                  {t.recibir}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Incidencias({ ctx }: { ctx: Contexto }) {
  const { t, empresa, raiz } = ctx;
  const [lista, setLista] = useState<
    (Detalle['incidencias'][number] & { rutaId: string; ruta: string; conductor: string })[] | null
  >(null);
  const [estado, setEstado] = useState('abierta');
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<{ incidencias: NonNullable<typeof lista> }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/incidencias${estado ? `?estado=${estado}` : ''}`,
    )
      .then((r) => setLista(r.incidencias))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, [empresa.id, estado]);
  return (
    <section className="super">
      <h1>{t.incidencias}</h1>
      <Error_ error={error} />
      <div className="flex-filtros">
        <BotonExportar ctx={ctx} tipo="incidencias" filtros={{ estado }} />
        <select aria-label={t.estado} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">{t.todos}</option>
          {Object.entries(t.estadosIncidencia).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {lista === null ? (
        <p>{t.cargando}</p>
      ) : lista.length === 0 ? (
        <p className="pista">{t.sinIncidencias}</p>
      ) : (
        <ul className="super-lista">
          {lista.map((i) => (
            <li key={i.id}>
              <code>{i.codigoSeguimiento}</code> · {t.motivos[i.motivo] ?? i.motivo} ·{' '}
              {t.acciones[i.proximaAccion] ?? i.proximaAccion} ·{' '}
              {t.estadosIncidencia[i.estado] ?? i.estado} · {i.conductor} ·{' '}
              <Enlace a={`${raiz}/operativas/${i.rutaId}`}>{i.ruta || t.verRuta}</Enlace>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Pruebas que pide la empresa en cada entrega (en el perfil; solo quien puede editar la empresa). */
export function ConfigEntrega({ ctx }: { ctx: Contexto }) {
  const { t, empresa } = ctx;
  const [cfg, setCfg] = useState<Record<string, boolean> | null>(null);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void pedir<{ config: Record<string, boolean> }>(
      'GET',
      `${BASE_FLEX}/empresas/${empresa.id}/config-entrega`,
    )
      .then((r) => setCfg(r.config))
      .catch(() => undefined);
  }, [empresa.id]);
  if (!cfg) return null;
  const puede = ctx.permisos.includes('empresa.editar');
  async function guardar() {
    setError('');
    try {
      await pedir('PUT', `${BASE_FLEX}/empresas/${empresa.id}/config-entrega`, cfg);
      setOk(true);
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  return (
    <fieldset className="campo flex-config">
      <legend>{t.configEntrega}</legend>
      {Object.entries(t.configCampos).map(([k, texto]) => (
        <label key={k} className="flex-check">
          <input
            type="checkbox"
            disabled={!puede}
            checked={Boolean(cfg[k])}
            onChange={(e) => setCfg({ ...cfg, [k]: e.target.checked })}
          />{' '}
          {texto}
        </label>
      ))}
      <Error_ error={error} />
      {puede ? (
        <button type="button" className="boton secundario" onClick={() => void guardar()}>
          {t.guardar}
        </button>
      ) : null}
      {ok ? <span className="insignia insignia-aprobado">✓</span> : null}
    </fieldset>
  );
}

/** En el detalle del envío: PIN del destinatario (se ve una vez) y corregir la ubicación. */
export function HerramientasEnvio({
  ctx,
  envioId,
  sinCoordenadas,
  alCambiar,
}: {
  ctx: Contexto;
  envioId: string;
  sinCoordenadas: boolean;
  alCambiar: () => void;
}) {
  const { t, empresa } = ctx;
  const [pin, setPin] = useState<string | null>(null);
  const b = useBorrador({
    formulario: `flex-ubicacion-${envioId}`,
    inicial: { lat: '', lng: '' },
    almacen: almacenNavegador,
  });
  const { lat, lng } = b.valores;
  const setLat = (v: string) => b.cambiar('lat', v);
  const setLng = (v: string) => b.cambiar('lng', v);
  const [error, setError] = useState('');
  if (!ctx.permisos.includes('envios.crear')) return null;
  async function generar() {
    setError('');
    try {
      setPin(
        (
          await pedir<{ pin: string }>(
            'POST',
            `${BASE_FLEX}/empresas/${empresa.id}/envios/${envioId}/pin`,
            {},
          )
        ).pin,
      );
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function ubicar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await pedir('PATCH', `${BASE_FLEX}/empresas/${empresa.id}/envios/${envioId}`, {
        lat: Number(lat),
        lng: Number(lng),
      });
      alCambiar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  return (
    <div className="flex-herramientas">
      <Error_ error={error} />
      {sinCoordenadas ? (
        <form onSubmit={ubicar} className="flex-form flex-inline">
          <p className="pista">{t.sinCoordenadas}</p>
          <Campo etiqueta={t.latitud} valor={lat} cambiar={setLat} placeholder="25.7743" />
          <Campo etiqueta={t.longitud} valor={lng} cambiar={setLng} placeholder="-80.1937" />
          <button type="submit" className="boton secundario">
            {t.guardarUbicacion}
          </button>
        </form>
      ) : null}
      {pin ? (
        <p className="flex-clave-nueva" role="status">
          PIN: <strong>{pin}</strong> · {t.pinAviso}
        </p>
      ) : (
        <button type="button" className="boton secundario" onClick={() => void generar()}>
          {t.generarPin}
        </button>
      )}
    </div>
  );
}
