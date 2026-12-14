import { useCallback, useEffect, useState } from 'react';
import {
  type ColorSemaforo,
  type Idioma,
  type MotivoSemaforo,
  textoSemaforo,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { ErrorApi } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import {
  EncabezadoPagina,
  Esqueleto,
  EsqueletoTabla,
  Metricas,
  Pastilla,
  Tarjeta,
  TarjetaMetrica,
  type Tono,
} from './armazon/Piezas';
import { usePermisos } from './permisosPanel';
import { MarcaVerificado } from './MarcaVerificado';
import { ViajesSinConductorAhora } from './ViajesSinConductorAhora';

/**
 * C-EN-VIVO-ZONA (roadmap 0.5b-1) y C-PILOTO-TABLERO (roadmap P4), 30 nov 2026, Richard vía
 * Gerencia — todos los países. «En vivo»: cada zona con su semáforo (verde, amarillo, rojo), sus
 * conductores aprobados, conectados, libres y ocupados, los clientes con la app abierta, los pedidos
 * por minuto, la espera y lo que se quedó sin conductor. Al elegir una zona se ve su prueba piloto:
 * las carreras de las últimas 24 horas con sus tiempos y fallos, y la lista de clientes piloto con su
 * saldo de regalo (y el alta de uno nuevo). Se refresca sola cada 15 segundos, solo con la pestaña
 * a la vista (no gasta lecturas en una pestaña escondida).
 */
const T = {
  es: {
    titulo: 'En vivo',
    detalle: 'Cada zona en este momento: conductores, clientes, pedidos y espera.',
    cargando: 'Cargando…',
    actualizado: (h: string) => `Actualizado ${h} · se refresca cada 15 segundos`,
    error: 'No se pudo leer el tablero en vivo. Se vuelve a intentar solo.',
    sinZonas: 'No hay zonas activas en tu alcance.',
    piloto: 'Modo piloto',
    color: { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo' } as Record<ColorSemaforo, string>,
    aprobados: 'Conductores aprobados',
    conectados: 'Conectados',
    libres: 'Libres',
    ocupados: 'Ocupados',
    pausados: (n: number) => `${n} en pausa`,
    clientes: 'Clientes con la app abierta',
    clientesDetalle: 'Abrieron la app o cotizaron en 15 min',
    porMinuto: 'Pedidos por minuto',
    ultimaHora: (n: number) => `${n} en la última hora`,
    espera: 'Espera hasta tener conductor',
    esperaDetalle: 'Promedio de la última hora',
    sinDato: 'Sin datos',
    esperando: 'Esperando conductor ahora',
    masLarga: (s: string) => `El que más espera: ${s}`,
    sinConductor: 'Sin conductor (última hora)',
    ver: 'Ver la prueba de esta zona',
    prueba: (z: string) => `Prueba en ${z}`,
    pruebaDetalle: 'Últimas 24 horas, todas las cuentas (es la prueba).',
    pedidas: 'Carreras pedidas',
    hechas: 'Hechas',
    enCurso: 'En curso',
    canceladas: 'Canceladas',
    noShow: 'No se presentó',
    tAsignar: 'Hasta tener conductor',
    tLlegar: 'Hasta que llega el conductor',
    tViaje: 'Duración del viaje',
    ultimas: 'Últimas carreras',
    hora: 'Hora',
    estado: 'Estado',
    cliente: 'Cliente',
    conductor: 'Conductor',
    sinCarreras: 'Todavía no hay carreras en las últimas 24 horas.',
    estados: {
      buscando: 'Buscando',
      asignado: 'Asignada',
      conductor_llego: 'Conductor llegó',
      en_curso: 'En curso',
      terminado: 'Terminada',
      cancelado: 'Cancelada',
      no_show: 'No se presentó',
      sin_conductor: 'Sin conductor',
    } as Record<string, string>,
    clientesPiloto: 'Clientes piloto',
    clientesPilotoDetalle:
      'Cuentas de prueba de esta ciudad: los reportes las dejan fuera. El saldo es en dólares.',
    sinClientes: 'Todavía no hay clientes piloto en esta zona.',
    nombre: 'Nombre y apellido',
    celular: 'Celular',
    saldo: 'Saldo',
    regalo: 'Regalo',
    nuevo: 'Agregar cliente piloto',
    regaloCampo: 'Saldo de regalo (dólares, opcional)',
    consentimiento: 'La persona aceptó participar en la prueba y que la contactemos',
    crear: 'Crear cliente piloto',
    creando: 'Creando…',
    creado: (n: string) => `Listo: ${n} ya es cliente piloto.`,
    regaloCargado: 'Su regalo quedó cargado.',
    regaloNo: (e: string) => `La cuenta quedó creada, pero el regalo no se cargó: ${e}`,
    sinPermisoAlta: 'Para crear clientes piloto hace falta el permiso de cargar saldo.',
  },
  en: {
    titulo: 'Live',
    detalle: 'Every zone right now: drivers, customers, requests and wait time.',
    cargando: 'Loading…',
    actualizado: (h: string) => `Updated ${h} · refreshes every 15 seconds`,
    error: 'We couldn’t read the live board. It will retry on its own.',
    sinZonas: 'There are no active zones in your scope.',
    piloto: 'Pilot mode',
    color: { verde: 'Green', amarillo: 'Yellow', rojo: 'Red' } as Record<ColorSemaforo, string>,
    aprobados: 'Approved drivers',
    conectados: 'Online',
    libres: 'Free',
    ocupados: 'Busy',
    pausados: (n: number) => `${n} paused`,
    clientes: 'Customers with the app open',
    clientesDetalle: 'Opened the app or got a quote in 15 min',
    porMinuto: 'Requests per minute',
    ultimaHora: (n: number) => `${n} in the last hour`,
    espera: 'Wait until a driver is assigned',
    esperaDetalle: 'Average over the last hour',
    sinDato: 'No data',
    esperando: 'Waiting for a driver now',
    masLarga: (s: string) => `Longest wait: ${s}`,
    sinConductor: 'No driver found (last hour)',
    ver: 'See this zone’s pilot',
    prueba: (z: string) => `Pilot in ${z}`,
    pruebaDetalle: 'Last 24 hours, all accounts (this is the pilot).',
    pedidas: 'Rides requested',
    hechas: 'Completed',
    enCurso: 'In progress',
    canceladas: 'Canceled',
    noShow: 'No-show',
    tAsignar: 'Until a driver is assigned',
    tLlegar: 'Until the driver arrives',
    tViaje: 'Ride duration',
    ultimas: 'Latest rides',
    hora: 'Time',
    estado: 'Status',
    cliente: 'Customer',
    conductor: 'Driver',
    sinCarreras: 'No rides in the last 24 hours yet.',
    estados: {
      buscando: 'Searching',
      asignado: 'Assigned',
      conductor_llego: 'Driver arrived',
      en_curso: 'In progress',
      terminado: 'Completed',
      cancelado: 'Canceled',
      no_show: 'No-show',
      sin_conductor: 'No driver',
    } as Record<string, string>,
    clientesPiloto: 'Pilot customers',
    clientesPilotoDetalle:
      'Test accounts for this city: reports leave them out. Balance is in US dollars.',
    sinClientes: 'There are no pilot customers in this zone yet.',
    nombre: 'First and last name',
    celular: 'Cell phone',
    saldo: 'Balance',
    regalo: 'Gift',
    nuevo: 'Add a pilot customer',
    regaloCampo: 'Gift balance (US dollars, optional)',
    consentimiento: 'The person agreed to take part in the pilot and to be contacted',
    crear: 'Create pilot customer',
    creando: 'Creating…',
    creado: (n: string) => `Done: ${n} is now a pilot customer.`,
    regaloCargado: 'Their gift was loaded.',
    regaloNo: (e: string) => `The account was created, but the gift wasn’t loaded: ${e}`,
    sinPermisoAlta: 'Creating pilot customers needs the permission to load balance.',
  },
};

type Zona = {
  id: string;
  nombre: string;
  pais: string;
  piloto: boolean;
  conductores: {
    aprobados: number;
    conectados: number;
    libres: number;
    ocupados: number;
    pausados: number;
  };
  clientesAppAbierta: number;
  pedidosPorMinuto: number;
  pedidosUltimaHora: number;
  esperando: number;
  esperaMasLargaS: number;
  esperaPromedioS: number | null;
  sinConductorHora: number;
  semaforo: { color: ColorSemaforo; motivo: MotivoSemaforo };
};

const nombreColor = (c: Record<ColorSemaforo, string>, x: ColorSemaforo) =>
  x === 'verde' ? c.verde : x === 'amarillo' ? c.amarillo : c.rojo;
const tonoDe = (c: ColorSemaforo): Tono =>
  c === 'verde' ? 'exito' : c === 'amarillo' ? 'espera' : 'problema';

/** «1 min 30 s» / «45 s». */
export function duracion(s: number | null, idioma: Idioma): string | null {
  if (s == null) return null;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  if (m === 0) return `${r} s`;
  if (m >= 60)
    return idioma === 'en'
      ? `${Math.floor(m / 60)} h ${m % 60} min`
      : `${Math.floor(m / 60)} h ${m % 60} min`;
  return r ? `${m} min ${r} s` : `${m} min`;
}

/** Pide una ruta cada 15 segundos mientras la pestaña está a la vista. */
function useEnVivo<T>(ruta: string | null) {
  const [x, setX] = useState<T | null>(null);
  const [fallo, setFallo] = useState(false);
  const [en, setEn] = useState<Date | null>(null);
  const leer = useCallback(() => {
    if (!ruta) return;
    pedir<T>('GET', ruta)
      .then((r) => {
        setX(r);
        setFallo(false);
        setEn(new Date());
      })
      .catch(() => setFallo(true));
  }, [ruta]);
  useEffect(() => {
    leer();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') leer();
    }, 15_000);
    const alVolver = () => {
      if (document.visibilityState === 'visible') leer();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [leer]);
  return { x, fallo, en, leer };
}

export function EnVivo({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { x, fallo, en } = useEnVivo<{ zonas: Zona[] }>('/datos/admin/en-vivo');
  const [elegida, setElegida] = useState<string | null>(null);
  const zona = x?.zonas.find((z) => z.id === elegida) ?? null;
  const hora = en?.toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
  return (
    <section className="super en-vivo">
      <EncabezadoPagina titulo={t.titulo} detalle={hora ? t.actualizado(hora) : t.detalle}>
        <AyudaAqui guia="live-board" idioma={idioma} />
      </EncabezadoPagina>
      {/* C-ASISTENTE-BUSQUEDA: los viajes que llevan buscando, con su motivo, arriba de todo. */}
      <ViajesSinConductorAhora idioma={idioma} />
      {fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : null}
      {!x ? (
        <EsqueletoTabla filas={4} etiqueta={t.cargando} />
      ) : x.zonas.length === 0 ? (
        <p className="suave">{t.sinZonas}</p>
      ) : (
        <div className="pd-rejilla">
          {x.zonas.map((z) => (
            <TarjetaZona
              key={z.id}
              z={z}
              idioma={idioma}
              elegida={z.id === elegida}
              alElegir={() => setElegida(z.id === elegida ? null : z.id)}
            />
          ))}
        </div>
      )}
      {zona ? <PruebaZona key={zona.id} zona={zona} idioma={idioma} /> : null}
    </section>
  );
}

function TarjetaZona({
  z,
  idioma,
  elegida,
  alElegir,
}: {
  z: Zona;
  idioma: Idioma;
  elegida: boolean;
  alElegir: () => void;
}) {
  const t = enIdioma(T, idioma);
  const espera = duracion(z.esperaPromedioS, idioma);
  const larga = duracion(z.esperaMasLargaS, idioma);
  return (
    <Tarjeta titulo={z.nombre} className="pd-ancho-6">
      <p className="en-vivo-semaforo">
        <Pastilla tono={tonoDe(z.semaforo.color)}>
          {nombreColor(t.color, z.semaforo.color)}
        </Pastilla>{' '}
        <span>{textoSemaforo(idioma, z.semaforo.motivo)}</span>
        {z.piloto ? (
          <>
            {' '}
            <Pastilla tono="suave">{t.piloto}</Pastilla>
          </>
        ) : null}
      </p>
      <dl className="en-vivo-datos">
        <div>
          <dt>{t.aprobados}</dt>
          <dd>{z.conductores.aprobados}</dd>
        </div>
        <div>
          <dt>{t.conectados}</dt>
          <dd>
            {z.conductores.conectados}
            {z.conductores.pausados ? <small> · {t.pausados(z.conductores.pausados)}</small> : null}
          </dd>
        </div>
        <div>
          <dt>{t.libres}</dt>
          <dd>{z.conductores.libres}</dd>
        </div>
        <div>
          <dt>{t.ocupados}</dt>
          <dd>{z.conductores.ocupados}</dd>
        </div>
        <div>
          <dt title={t.clientesDetalle}>{t.clientes}</dt>
          <dd>{z.clientesAppAbierta}</dd>
        </div>
        <div>
          <dt>{t.porMinuto}</dt>
          <dd>
            {z.pedidosPorMinuto.toLocaleString(idioma === 'en' ? 'en-US' : 'es')}
            <small> · {t.ultimaHora(z.pedidosUltimaHora)}</small>
          </dd>
        </div>
        <div>
          <dt title={t.esperaDetalle}>{t.espera}</dt>
          <dd>{espera ?? t.sinDato}</dd>
        </div>
        <div>
          <dt>{t.esperando}</dt>
          <dd>
            {z.esperando}
            {z.esperando && larga ? <small> · {t.masLarga(larga)}</small> : null}
          </dd>
        </div>
        <div>
          <dt>{t.sinConductor}</dt>
          <dd>{z.sinConductorHora}</dd>
        </div>
      </dl>
      <button type="button" className="enlace" aria-pressed={elegida} onClick={alElegir}>
        {t.ver}
      </button>
    </Tarjeta>
  );
}

type Tablero = {
  carreras: {
    pedidas: number;
    hechas: number;
    enCurso: number;
    canceladas: number;
    sinConductor: number;
    noShow: number;
  };
  tiempos: { asignarS: number | null; llegarS: number | null; viajeS: number | null };
  ultimas: {
    id: string;
    estado: string;
    creadoEn: string;
    cliente: string;
    conductor: string | null;
    asignarS: number | null;
  }[];
};

type ClientePiloto = {
  id: string;
  nombre: string;
  telefono: string | null;
  /** C-CELULAR-VERIFICADO: si su celular está verificado con el código. */
  telefonoVerificado?: boolean;
  saldo: number;
  regalo: number;
};

function PruebaZona({ zona, idioma }: { zona: Zona; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const q = encodeURIComponent(zona.id);
  const { x } = useEnVivo<Tablero>(`/datos/admin/piloto/tablero?zona=${q}`);
  const lista = useEnVivo<{ clientes: ClientePiloto[] }>(`/datos/admin/piloto/clientes?zona=${q}`);
  const v = (n: number | undefined) => (n === undefined ? <Esqueleto etiqueta={t.cargando} /> : n);
  const d = (s: number | null | undefined) =>
    s === undefined ? <Esqueleto etiqueta={t.cargando} /> : (duracion(s, idioma) ?? t.sinDato);
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  return (
    <>
      <h2>{t.prueba(zona.nombre)}</h2>
      <p className="suave">{t.pruebaDetalle}</p>
      <Metricas>
        <TarjetaMetrica icono="rides" etiqueta={t.pedidas} valor={v(x?.carreras.pedidas)} />
        <TarjetaMetrica
          icono="rides"
          tono="exito"
          etiqueta={t.hechas}
          valor={v(x?.carreras.hechas)}
        />
        <TarjetaMetrica icono="rides" etiqueta={t.enCurso} valor={v(x?.carreras.enCurso)} />
        <TarjetaMetrica
          icono="rides"
          tono={x && x.carreras.sinConductor > 0 ? 'problema' : 'neutro'}
          etiqueta={t.sinConductor.replace(/ \(.*\)$/, '')}
          valor={v(x?.carreras.sinConductor)}
        />
        <TarjetaMetrica
          icono="rides"
          tono={x && x.carreras.canceladas > 0 ? 'espera' : 'neutro'}
          etiqueta={t.canceladas}
          valor={v(x?.carreras.canceladas)}
          detalle={x?.carreras.noShow ? `${t.noShow}: ${x.carreras.noShow}` : undefined}
        />
        <TarjetaMetrica icono="rides" etiqueta={t.tAsignar} valor={d(x?.tiempos.asignarS)} />
        <TarjetaMetrica icono="rides" etiqueta={t.tLlegar} valor={d(x?.tiempos.llegarS)} />
        <TarjetaMetrica icono="rides" etiqueta={t.tViaje} valor={d(x?.tiempos.viajeS)} />
      </Metricas>
      <h3>{t.ultimas}</h3>
      {!x ? (
        <EsqueletoTabla etiqueta={t.cargando} />
      ) : x.ultimas.length === 0 ? (
        <p className="suave">{t.sinCarreras}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla">
            <thead>
              <tr>
                <th>{t.hora}</th>
                <th>{t.estado}</th>
                <th>{t.cliente}</th>
                <th>{t.conductor}</th>
                <th>{t.tAsignar}</th>
              </tr>
            </thead>
            <tbody>
              {x.ultimas.map((u) => (
                <tr key={u.id}>
                  <td>
                    {new Date(`${u.creadoEn.replace(' ', 'T')}Z`).toLocaleTimeString(
                      idioma === 'en' ? 'en-US' : 'es',
                      { hour: 'numeric', minute: '2-digit' },
                    )}
                  </td>
                  <td>
                    <Pastilla
                      tono={
                        u.estado === 'terminado'
                          ? 'exito'
                          : ['sin_conductor', 'cancelado', 'no_show'].includes(u.estado)
                            ? 'problema'
                            : 'neutro'
                      }
                    >
                      {t.estados[u.estado] ?? u.estado}
                    </Pastilla>
                  </td>
                  <td>{u.cliente}</td>
                  <td>{u.conductor ?? '—'}</td>
                  <td>{duracion(u.asignarS, idioma) ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3>{t.clientesPiloto}</h3>
      <p className="suave">{t.clientesPilotoDetalle}</p>
      {!lista.x ? (
        <EsqueletoTabla etiqueta={t.cargando} />
      ) : lista.x.clientes.length === 0 ? (
        <p className="suave">{t.sinClientes}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla">
            <thead>
              <tr>
                <th>{t.nombre}</th>
                <th>{t.celular}</th>
                <th>{t.saldo}</th>
                <th>{t.regalo}</th>
              </tr>
            </thead>
            <tbody>
              {lista.x.clientes.map((c) => (
                <tr key={c.id}>
                  <td>{c.nombre}</td>
                  <td>
                    {c.telefono ?? '—'}
                    {c.telefono ? (
                      <MarcaVerificado
                        tipo="celular"
                        verificado={c.telefonoVerificado}
                        idioma={idioma}
                      />
                    ) : null}
                  </td>
                  <td>{dinero(c.saldo)}</td>
                  <td>{dinero(c.regalo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AltaClientePiloto zonaId={zona.id} idioma={idioma} alCrear={lista.leer} />
    </>
  );
}

function AltaClientePiloto({
  zonaId,
  idioma,
  alCrear,
}: {
  zonaId: string;
  idioma: Idioma;
  alCrear: () => void;
}) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('dinero.reembolsar');
  // Lo escrito no se pierde si se cierra la página (regla de los formularios).
  const b = useBorrador({
    formulario: `cliente-piloto-${zonaId}`,
    cuenta: 'superadmin',
    inicial: { nombre: '', telefono: '', regalo: '', consentimiento: false },
    almacen: almacenNavegador,
  });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState('');
  if (!puede) return <p className="suave">{t.sinPermisoAlta}</p>;
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setError('');
    setHecho('');
    const regalo = Math.round(Number(b.valores.regalo.replace(',', '.')) * 100);
    try {
      const r = await pedir<{
        nombre: string;
        regalo: { estado: string; error?: string } | null;
      }>('POST', '/datos/admin/saldo-clientes/piloto', {
        zonaId,
        nombre: b.valores.nombre,
        telefono: b.valores.telefono,
        idioma,
        consentimiento: b.valores.consentimiento,
        ...(regalo > 0 ? { regalo } : {}),
      });
      setHecho(
        [
          t.creado(r.nombre),
          r.regalo?.estado === 'cargado'
            ? t.regaloCargado
            : r.regalo
              ? t.regaloNo(r.regalo.error ?? '')
              : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      b.limpiar();
      alCrear();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form className="formulario en-vivo-alta" onSubmit={(e) => void crear(e)}>
      <h4>{t.nuevo}</h4>
      <label>
        {t.nombre}
        <input
          value={b.valores.nombre}
          autoComplete="off"
          maxLength={80}
          required
          onChange={(e) => b.cambiar('nombre', e.target.value)}
        />
      </label>
      <label>
        {t.celular}
        <input
          type="tel"
          inputMode="tel"
          maxLength={20}
          required
          value={b.valores.telefono}
          onChange={(e) => b.cambiar('telefono', e.target.value)}
        />
      </label>
      <label>
        {t.regaloCampo}
        <input
          inputMode="decimal"
          maxLength={8}
          value={b.valores.regalo}
          onChange={(e) => b.cambiar('regalo', e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </label>
      <label className="casilla">
        <input
          type="checkbox"
          checked={b.valores.consentimiento}
          onChange={(e) => b.cambiar('consentimiento', e.target.checked)}
        />{' '}
        {t.consentimiento}
      </label>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {hecho ? <p role="status">{hecho}</p> : null}
      <button type="submit" className="boton" disabled={ocupado}>
        {ocupado ? t.creando : t.crear}
      </button>
    </form>
  );
}
