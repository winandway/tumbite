import { useEffect, useState } from 'react';
import { type BonoBienvenida, type Idioma, ErrorApi } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { Tarjeta, TarjetaMetrica } from './armazon/Piezas';
import { BonoBienvenidaLinea } from './BonoBienvenida';
import { Insignia } from './diseno/Insignia';
import { MarcaVerificado } from './MarcaVerificado';
import { ReenviarCodigoCelular } from './ReenviarCodigoCelular';
import './clientesNuevos.css';

/**
 * C-CLIENTES-PANEL (1 dic 2026, Richard por Gerencia: «que Richard vea la actividad de un vistazo,
 * también en el celular»). Arriba de «Clientes»: cuántos clientes nuevos hubo hoy, ayer, esta semana,
 * este mes y el mes pasado, por ciudad, y la lista de los nuevos (30 días) con su ciudad, su origen,
 * el chulito del celular confirmado, sus 5 USD de bienvenida (fecha o motivo), si está activo y su
 * primer pedido. Lee `GET /datos/admin/clientes-nuevos` con los días de quien mira. Panel interno.
 */
type Contadores = { hoy: number; ayer: number; semana: number; mes: number; mesPasado: number };
type Origen = 'meta' | 'codigo' | 'directo';
export type DatosClientesNuevos = {
  periodos: { hoy: string; ayer: string; semana: string; mes: string; mesPasado: string };
  total: Contadores;
  porCiudad: ({
    zonaId: string | null;
    ciudad: string | null;
    sinServicio?: boolean;
  } & Contadores)[];
  /** C-CLIENTES-CIUDAD-REAL: clientes de los últimos 7 días sin ningún dato de ciudad. */
  sinCiudad7d?: number;
  /** C-BONO-FALTA-CELULAR: clientes de los últimos 30 días que no han confirmado su celular. */
  sinCelular30d?: number;
  lista: {
    id: string;
    nombre: string;
    alta: string;
    zonaId: string | null;
    ciudad: string | null;
    sinServicio?: boolean;
    origen: Origen;
    celularVerificado: boolean;
    activo: boolean;
    primerPedido: string | null;
    bono: BonoBienvenida;
  }[];
};

const MESES = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
} as const;

/** «2026-12-01 21:15:00» (ya en la hora de quien mira) → «1 dic · 9:15 p. m.» / «Dec 1 · 9:15 PM». */
function cuando(f: string, idioma: Idioma, conHora = true): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f);
  if (!m) return f;
  const en = idioma === 'en';
  const mes = (en ? MESES.en : MESES.es)[Number(m[2]) - 1] ?? m[2];
  const dia = en ? `${mes} ${Number(m[3])}` : `${Number(m[3])} ${mes}`;
  const hm = /^.{10}[ T](\d{2}):(\d{2})/.exec(f);
  if (!conHora || !hm) return dia;
  const h = Number(hm[1]);
  const h12 = h % 12 || 12;
  const ampm = en ? (h < 12 ? 'AM' : 'PM') : h < 12 ? 'a. m.' : 'p. m.';
  return `${dia} · ${h12}:${hm[2]} ${ampm}`;
}

const T = {
  es: {
    titulo: 'Clientes nuevos',
    hoy: 'Hoy',
    ayer: 'Ayer',
    semana: 'Esta semana',
    mes: 'Este mes',
    mesPasado: 'Mes pasado',
    desde: (d: string) => `desde el ${d}`,
    porCiudad: 'Por ciudad',
    sinCiudad: 'Sin ciudad (se le pregunta al abrir la app)',
    sinServicio: 'sin servicio',
    alarma: (n: number) =>
      `${n === 1 ? '1 cliente nuevo' : `${n} clientes nuevos`} de esta semana sin ningún dato de ciudad: revisa el registro.`,
    lista: 'Los últimos 30 días',
    vacio: 'No hay clientes nuevos en los últimos 30 días.',
    sinCiudades: 'Todavía no hay clientes nuevos este mes ni el anterior.',
    cargando: 'Cargando los clientes nuevos…',
    origen: { meta: 'Anuncio de Meta', codigo: 'Código de Gerente', directo: 'Directo' },
    activo: 'Activo',
    nuevoHoy: 'Nuevo hoy',
    inactivo: 'Suspendido',
    primerPedido: (d: string) => `Primer pedido: ${d}`,
    sinPedido: 'Sin pedidos todavía',
    alta: 'Alta',
    sinCelular: (n: number) => `Sin celular confirmado: ${n}`,
    sinCelularAyuda: 'No han recibido su bono: tócalo para ver la lista.',
    todos: 'Ver todos los clientes nuevos',
    listaSinCelular: 'Sin celular confirmado (últimos 30 días)',
    vacioSinCelular: 'Todos los clientes nuevos confirmaron su celular.',
  },
  en: {
    titulo: 'New customers',
    hoy: 'Today',
    ayer: 'Yesterday',
    semana: 'This week',
    mes: 'This month',
    mesPasado: 'Last month',
    desde: (d: string) => `since ${d}`,
    porCiudad: 'By city',
    sinCiudad: 'No city (asked when they open the app)',
    sinServicio: 'no service yet',
    alarma: (n: number) =>
      `${n === 1 ? '1 new customer' : `${n} new customers`} this week with no city at all: check sign-up.`,
    lista: 'Last 30 days',
    vacio: 'No new customers in the last 30 days.',
    sinCiudades: 'No new customers this month or last month yet.',
    cargando: 'Loading new customers…',
    origen: { meta: 'Meta ad', codigo: 'Zone Manager code', directo: 'Direct' },
    activo: 'Active',
    nuevoHoy: 'New today',
    inactivo: 'Suspended',
    primerPedido: (d: string) => `First order: ${d}`,
    sinPedido: 'No orders yet',
    alta: 'Joined',
    sinCelular: (n: number) => `Phone not confirmed: ${n}`,
    sinCelularAyuda: 'They haven’t received their bonus: tap to see the list.',
    todos: 'See all new customers',
    listaSinCelular: 'Phone not confirmed (last 30 days)',
    vacioSinCelular: 'Every new customer confirmed their phone.',
  },
};

export function ClientesNuevos({
  base,
  idioma,
  zona,
  datosFijos,
}: {
  base: string;
  idioma: Idioma;
  zona?: string;
  /** Para las pruebas y el candado visual: datos ya armados, sin pedir nada. */
  datosFijos?: DatosClientesNuevos;
}) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const [datos, setDatos] = useState<DatosClientesNuevos | null>(datosFijos ?? null);
  const [error, setError] = useState('');
  /** C-BONO-FALTA-CELULAR: la lista solo con quienes no han confirmado su celular. */
  const [sinCelular, setSinCelular] = useState(false);
  useEffect(() => {
    if (datosFijos) return;
    let vivo = true;
    const q = new URLSearchParams({ tz: String(new Date().getTimezoneOffset()) });
    if (zona) q.set('zona', zona);
    if (sinCelular) q.set('sinCelular', '1');
    pedir<DatosClientesNuevos>('GET', `/datos/admin/clientes-nuevos?${q}`)
      // Una respuesta sin contadores (otra versión del servidor) no tumba la pantalla de Clientes.
      .then((d) => vivo && d?.total && Array.isArray(d.lista) && (setDatos(d), setError('')))
      .catch((e: unknown) => vivo && setError(e instanceof ErrorApi ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [zona, datosFijos, sinCelular]);

  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!datos)
    return (
      <p className="clientes-nuevos-cargando" role="status">
        {t.cargando}
      </p>
    );
  const p = datos.periodos;
  const tot = datos.total;
  // Con datos fijos (pruebas y capturas) el filtro se hace aquí; con el servidor, lo hace él.
  const lista =
    sinCelular && datosFijos ? datos.lista.filter((c) => !c.celularVerificado) : datos.lista;
  return (
    <div className="clientes-nuevos" data-testid="clientes-nuevos">
      <h2 className="clientes-nuevos-titulo">{t.titulo}</h2>
      {datos.sinCiudad7d ? (
        <p className="error-general" role="alert" data-testid="alarma-sin-ciudad">
          {t.alarma(datos.sinCiudad7d)}
        </p>
      ) : null}
      <ul className="pd-metricas cn-metricas">
        <TarjetaMetrica
          etiqueta={t.hoy}
          valor={tot.hoy}
          icono="customers"
          tono={tot.hoy > 0 ? 'exito' : 'neutro'}
          detalle={cuando(p.hoy, idioma, false)}
        />
        <TarjetaMetrica
          etiqueta={t.ayer}
          valor={tot.ayer}
          icono="customers"
          detalle={cuando(p.ayer, idioma, false)}
        />
        <TarjetaMetrica
          etiqueta={t.semana}
          valor={tot.semana}
          icono="customers"
          detalle={t.desde(cuando(p.semana, idioma, false))}
        />
        <TarjetaMetrica
          etiqueta={t.mes}
          valor={tot.mes}
          icono="customers"
          detalle={t.desde(cuando(p.mes, idioma, false))}
        />
        <TarjetaMetrica etiqueta={t.mesPasado} valor={tot.mesPasado} icono="customers" />
      </ul>
      {datos.sinCelular30d ? (
        <button
          type="button"
          className={`cn-sin-celular${sinCelular ? ' activo' : ''}`}
          data-testid="clientes-sin-celular"
          aria-pressed={sinCelular}
          onClick={() => setSinCelular((v) => !v)}
        >
          <strong>{t.sinCelular(datos.sinCelular30d)}</strong>
          <span>{sinCelular ? t.todos : t.sinCelularAyuda}</span>
        </button>
      ) : null}
      <Tarjeta titulo={t.porCiudad}>
        {/* Una fila por ciudad con sus cinco números: a 375 cabe sin barra de lado a lado. */}
        {datos.porCiudad.length === 0 ? (
          <p className="clientes-nuevos-vacio">{t.sinCiudades}</p>
        ) : (
          <ul className="cn-ciudades">
            {datos.porCiudad.map((c) => (
              <li key={c.zonaId ?? 'sin-ciudad'} data-testid="cliente-ciudad">
                <strong className="cn-ciudad">
                  {c.ciudad
                    ? c.sinServicio
                      ? `${c.ciudad} · ${t.sinServicio}`
                      : c.ciudad
                    : t.sinCiudad}
                </strong>
                <dl className="cn-numeros">
                  {(
                    [
                      [t.hoy, c.hoy],
                      [t.ayer, c.ayer],
                      [t.semana, c.semana],
                      [t.mes, c.mes],
                      [t.mesPasado, c.mesPasado],
                    ] as const
                  ).map(([etiqueta, n]) => (
                    <div key={etiqueta}>
                      <dt>{etiqueta}</dt>
                      <dd>{n}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
      <Tarjeta titulo={sinCelular ? t.listaSinCelular : t.lista}>
        {lista.length === 0 ? (
          <p className="clientes-nuevos-vacio">{sinCelular ? t.vacioSinCelular : t.vacio}</p>
        ) : (
          <ul className="clientes-nuevos-lista">
            {lista.map((c) => (
              <li key={c.id} data-testid="cliente-nuevo">
                <div className="cn-cabeza">
                  <Enlace a={`${base}/customers/${c.id}`} className="cn-nombre">
                    {c.nombre}
                  </Enlace>
                  {c.alta.slice(0, 10) === p.hoy ? (
                    <Insignia tono="hecho" testId="cliente-nuevo-hoy">
                      {t.nuevoHoy}
                    </Insignia>
                  ) : null}
                  <MarcaVerificado
                    tipo="celular"
                    verificado={c.celularVerificado}
                    idioma={idioma}
                  />
                  <Insignia tono={c.activo ? 'hecho' : 'problema'} testId="cliente-activo">
                    {c.activo ? t.activo : t.inactivo}
                  </Insignia>
                </div>
                <p className="cn-datos">
                  {t.alta} {cuando(c.alta, idioma)} ·{' '}
                  {c.ciudad
                    ? c.sinServicio
                      ? `${c.ciudad} · ${t.sinServicio}`
                      : c.ciudad
                    : t.sinCiudad}{' '}
                  · <span className={`cn-origen cn-origen-${c.origen}`}>{t.origen[c.origen]}</span>
                </p>
                <BonoBienvenidaLinea bono={c.bono} idioma={idioma} />
                {c.bono.estado === 'pendiente' &&
                c.bono.motivo === 'falta_celular' &&
                !c.celularVerificado ? (
                  <ReenviarCodigoCelular id={c.id} idioma={idioma} />
                ) : null}
                <p className="cn-pedido">
                  {c.primerPedido ? t.primerPedido(cuando(c.primerPedido, idioma)) : t.sinPedido}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
