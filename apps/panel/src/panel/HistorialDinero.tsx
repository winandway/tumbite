import { useEffect, useState } from 'react';
import { type BonoBienvenida, type Idioma, ErrorApi, formatearMonto } from '@tumbite/compartido';
import { Wallet } from 'lucide-react';
import { pedir } from './api';
import { BonoBienvenidaLinea } from './BonoBienvenida';
import { MarcaVerificado } from './MarcaVerificado';
import { ReenviarCodigoCelular } from './ReenviarCodigoCelular';
import { usePermisos } from './permisosPanel';
import './cabeceraFicha.css';
import './historialDinero.css';

/**
 * C-HISTORIAL-DINERO y C-FICHA-CLIENTE-SALDO (2 dic 2026, Richard por Gerencia). El historial completo
 * de dinero de una persona (en su ficha) o de todas (en Reportes), con su descarga en CSV; y la cabecera
 * de saldo de la ficha del cliente: su Saldo Divoox, su regalo de bienvenida y los chulitos de celular y
 * correo. Solo lee (`GET /datos/admin/historial-dinero`, `GET /datos/admin/saldo-clientes/:id`).
 */
export type FilaHistorial = {
  fecha: string;
  tipo: 'viaje' | 'pedido' | 'flete' | 'recarga' | 'regalo' | 'ajuste';
  id: string;
  servicio: string | null;
  origen: string | null;
  destino: string | null;
  cliente: string | null;
  conductor: string | null;
  moneda: string;
  total: number;
  metodo: string | null;
  saldoRegalo: number;
  saldoPrepago: number;
  pagoMovil: number | null;
  comisionDivoox: number | null;
  comisionGerente: number | null;
  conductorRecibe: number | null;
  /** Solo en un flete de Camiones: dónde está su comisión. */
  comisionFlete?: { estado: 'apartada' | 'cobrada' | 'devuelta'; monto: number } | null;
};
type Respuesta = {
  desde: string;
  hasta: string;
  filas: FilaHistorial[];
  faltan: { comisionGerente: string };
  recortado: boolean;
};

const T = {
  es: {
    faltaGerente:
      'La parte del Gerente de Zona aparece cuando se liquida la semana (cada lunes); en la semana en curso, y en viajes de conductores sin Gerente, va vacía.',
    titulo: 'Historial de dinero',
    tituloTotal: 'Historial de dinero de todos',
    desde: 'Desde',
    hasta: 'Hasta',
    descargar: 'Descargar historial (CSV)',
    vacio: 'No hay movimientos en estas fechas.',
    cargando: 'Cargando el historial…',
    recortado: 'Se muestran los 200 más nuevos; el CSV trae hasta 5000.',
    tipos: {
      viaje: 'Viaje',
      pedido: 'Pedido',
      flete: 'Flete de Camiones',
      recarga: 'Recarga',
      regalo: 'Regalo',
      ajuste: 'Ajuste hecho por el equipo',
    },
    metodo: 'Pago',
    regalo: 'Del regalo',
    recargado: 'Del saldo recargado',
    pagoMovil: 'Pago Móvil',
    comision: 'Comisión Divoox',
    gerente: 'Gerente de Zona',
    conductor: 'Recibió el conductor',
    noGuardado: 'al cerrar la semana',
    comisionFlete: {
      apartada: 'Comisión apartada del saldo del conductor',
      devuelta: 'Comisión devuelta al saldo del conductor',
    },
    cliente: 'Cliente',
    quienConduce: 'Conductor',
  },
  en: {
    // El texto viene del servidor solo en español: el panel lo dice en el idioma de la pantalla.
    faltaGerente:
      'The Zone Manager’s share shows once the week is settled (every Monday); during the current week, and on rides by drivers without a Zone Manager, it is blank.',
    titulo: 'Money history',
    tituloTotal: 'Money history for everyone',
    desde: 'From',
    hasta: 'To',
    descargar: 'Download history (CSV)',
    vacio: 'No activity in these dates.',
    cargando: 'Loading the history…',
    recortado: 'Showing the 200 newest; the CSV has up to 5000.',
    tipos: {
      viaje: 'Ride',
      pedido: 'Order',
      flete: 'Truck haul',
      recarga: 'Top-up',
      regalo: 'Gift',
      ajuste: 'Adjustment made by the team',
    },
    metodo: 'Payment',
    regalo: 'From gift',
    recargado: 'From topped-up balance',
    pagoMovil: 'Pago Móvil',
    comision: 'Divoox commission',
    gerente: 'Zone Manager',
    conductor: 'Driver received',
    noGuardado: 'when the week closes',
    comisionFlete: {
      apartada: 'Commission held from the driver’s balance',
      devuelta: 'Commission returned to the driver’s balance',
    },
    cliente: 'Customer',
    quienConduce: 'Driver',
  },
};

/** Los conceptos del libro del conductor, en palabras (nunca el nombre interno). */
const CONCEPTOS = new Map<string, { es: string; en: string }>([
  ['carga_regalo_nuevo', { es: 'Regalo de arranque', en: 'Starter gift' }],
  ['carga_regalo_restaurante', { es: 'Regalo de comercio', en: 'Merchant gift' }],
  ['carga_manual', { es: 'Carga del equipo', en: 'Top-up by the team' }],
  // C-PROMO-PASADA-A-SALDO: ganancias transferidas al saldo para comisiones.
  [
    'carga_regalo_a_saldo',
    {
      es: 'De sus ganancias al saldo para comisiones',
      en: 'From earnings to their balance for commissions',
    },
  ],
  // C-DEVOLVER-A-GANANCIAS: la excepción del equipo; salió de su saldo y volvió a sus ganancias.
  [
    'devolucion_a_ganancias',
    {
      es: 'Devuelto de su saldo a sus ganancias (excepción del equipo)',
      en: 'Moved back from their balance to their earnings (team exception)',
    },
  ],
  ['recarga_codigo', { es: 'Recarga con código', en: 'Top-up with a code' }],
]);
export const conceptoEnPalabras = (c: string, idioma: Idioma) =>
  CONCEPTOS.get(c)?.[idioma === 'en' ? 'en' : 'es'] ??
  (/^(carga|recarga)_/.test(c) ? (idioma === 'en' ? 'Balance top-up' : 'Carga de saldo') : c);

const METODOS: Record<string, { es: string; en: string }> = {
  efectivo: { es: 'Efectivo', en: 'Cash' },
  pago_movil: { es: 'Pago Móvil', en: 'Pago Móvil' },
  tarjeta: { es: 'Tarjeta', en: 'Card' },
  saldo_divoox: { es: 'Saldo Divoox', en: 'Divoox balance' },
  saldo_conductor: { es: 'Saldo del conductor', en: 'Driver balance' },
  entre_ellos: { es: 'Entre ellos, por pago móvil', en: 'Between them, by mobile payment' },
  transferencia_repartidor: { es: 'Transferencia', en: 'Transfer' },
};

const hoy = () => new Date().toISOString().slice(0, 10);
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);

export function HistorialDinero({
  persona,
  idioma,
  datosFijos,
}: {
  /** Sin persona: el historial de todos (Reportes). */
  persona?: string;
  idioma: Idioma;
  datosFijos?: Respuesta;
}) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const puede = usePermisos().puedeVer('dinero.ver');
  const [desde, setDesde] = useState(hace(29));
  const [hasta, setHasta] = useState(hoy());
  const [datos, setDatos] = useState<Respuesta | null>(datosFijos ?? null);
  const [error, setError] = useState('');
  const q = new URLSearchParams({ desde, hasta });
  if (persona) q.set('persona', persona);
  const consulta = q.toString();
  useEffect(() => {
    if (datosFijos || !puede) return;
    let vivo = true;
    pedir<Respuesta>('GET', `/datos/admin/historial-dinero?${consulta}`)
      .then(
        (d) =>
          vivo &&
          Array.isArray(d?.filas) &&
          d.filas.every((f) => typeof f?.fecha === 'string' && typeof f?.tipo === 'string') &&
          (setDatos(d), setError('')),
      )
      .catch((e: unknown) => vivo && setError(e instanceof ErrorApi ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [consulta, datosFijos, puede]);
  if (!puede && !datosFijos) return null;
  const m = (c: number | null, moneda: string) =>
    c == null ? null : formatearMonto(c, moneda, idioma);
  return (
    <section
      className="tarjeta-form historial-dinero"
      id="historial-dinero"
      data-testid="historial-dinero"
    >
      <h2>{persona ? t.titulo : t.tituloTotal}</h2>
      <div className="hd-filtros">
        <label>
          {t.desde}
          <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label>
          {t.hasta}
          <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
        </label>
        <a
          className="boton secundario"
          href={`/datos/admin/historial-dinero?${consulta}&formato=csv`}
          download
          data-testid="historial-csv"
        >
          {t.descargar}
        </a>
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !datos ? (
        <p role="status">{t.cargando}</p>
      ) : datos.filas.length === 0 ? (
        <p>{t.vacio}</p>
      ) : (
        <>
          <ul className="hd-lista">
            {datos.filas.map((f) => (
              <li key={`${f.tipo}-${f.id}`} data-testid="historial-fila">
                <div className="hd-cabeza">
                  <strong>
                    {t.tipos[f.tipo]}
                    {f.servicio ? ` · ${conceptoEnPalabras(f.servicio, idioma)}` : ''}
                  </strong>
                  <span className="hd-total">{m(f.total, f.moneda)}</span>
                </div>
                <p className="hd-dato">
                  <time>{f.fecha.slice(0, 16).replace('T', ' ')}</time>
                  {f.origen || f.destino ? ` · ${f.origen ?? '—'} → ${f.destino ?? '—'}` : ''}
                </p>
                {f.tipo === 'viaje' || f.tipo === 'pedido' || f.tipo === 'flete' ? (
                  <dl className="hd-numeros">
                    {persona ? null : (
                      <>
                        <dt>{t.cliente}</dt>
                        <dd>{f.cliente ?? '—'}</dd>
                        <dt>{t.quienConduce}</dt>
                        <dd>{f.conductor ?? '—'}</dd>
                      </>
                    )}
                    <dt>{t.metodo}</dt>
                    <dd>
                      {f.metodo
                        ? (METODOS[f.metodo]?.[idioma === 'en' ? 'en' : 'es'] ?? f.metodo)
                        : '—'}
                    </dd>
                    {f.saldoRegalo ? (
                      <>
                        <dt>{t.regalo}</dt>
                        <dd>{m(f.saldoRegalo, f.moneda)}</dd>
                      </>
                    ) : null}
                    {f.saldoPrepago ? (
                      <>
                        <dt>{t.recargado}</dt>
                        <dd>{m(f.saldoPrepago, f.moneda)}</dd>
                      </>
                    ) : null}
                    {f.pagoMovil ? (
                      <>
                        <dt>{t.pagoMovil}</dt>
                        <dd>{m(f.pagoMovil, f.moneda)}</dd>
                      </>
                    ) : null}
                    {f.comisionFlete && f.comisionFlete.estado !== 'cobrada' ? (
                      <>
                        <dt>{t.comisionFlete[f.comisionFlete.estado]}</dt>
                        <dd>{m(f.comisionFlete.monto, f.moneda)}</dd>
                      </>
                    ) : null}
                    <dt>{t.comision}</dt>
                    <dd>{m(f.comisionDivoox, f.moneda) ?? '—'}</dd>
                    <dt>{t.gerente}</dt>
                    <dd className="hd-falta">
                      {m(f.comisionGerente, f.moneda) ??
                        // De un flete sin cobrar todavía no hay parte que esperar.
                        (f.tipo === 'flete' && f.comisionFlete?.estado !== 'cobrada'
                          ? '—'
                          : t.noGuardado)}
                    </dd>
                    <dt>{t.conductor}</dt>
                    <dd>{m(f.conductorRecibe, f.moneda) ?? '—'}</dd>
                  </dl>
                ) : (
                  <p className="hd-dato">
                    {f.cliente ?? f.conductor ?? ''}
                    {f.metodo
                      ? ` · ${METODOS[f.metodo]?.[idioma === 'en' ? 'en' : 'es'] ?? f.metodo}`
                      : ''}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {datos.recortado ? <p className="hd-nota">{t.recortado}</p> : null}
          <p className="hd-nota">{datos.faltan.comisionGerente ? t.faltaGerente : null}</p>
        </>
      )}
    </section>
  );
}

type SaldoCliente = { saldo: number; regalo: number; prepago: number; moneda: string };

/**
 * C-FICHA-CLIENTE-SALDO: la cabecera de la ficha del cliente, como la del conductor: su Saldo Divoox
 * (de regalo y recargado), su regalo de bienvenida, los chulitos de celular y correo, y el acceso a su
 * historial de dinero.
 */
export function CabeceraCliente({
  id,
  idioma,
  bono,
  celular,
  correo,
}: {
  id: string;
  idioma: Idioma;
  bono?: BonoBienvenida | null;
  celular?: boolean;
  correo?: boolean;
}) {
  const en = idioma === 'en';
  const puede = usePermisos().puedeVer('dinero.ver');
  const [saldo, setSaldo] = useState<SaldoCliente | null>(null);
  useEffect(() => {
    if (!puede) return;
    let vivo = true;
    pedir<SaldoCliente>('GET', `/datos/admin/saldo-clientes/${encodeURIComponent(id)}`)
      .then((s) => vivo && typeof s?.saldo === 'number' && setSaldo(s))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [id, puede]);
  return (
    <div className="cab-saldo-bono cabecera-cliente" data-testid="cabecera-cliente">
      <p className="cab-marcas">
        <span>
          {en ? 'Phone' : 'Celular'}{' '}
          <MarcaVerificado tipo="celular" verificado={celular ?? false} idioma={idioma} />
        </span>
        <span>
          {en ? 'Email' : 'Correo'}{' '}
          <MarcaVerificado tipo="correo" verificado={correo ?? false} idioma={idioma} />
        </span>
      </p>
      {saldo ? (
        <div className="cab-saldo" data-testid="cabecera-saldo-cliente">
          <span className="cab-dato-icono" aria-hidden="true">
            <Wallet size={15} />
          </span>
          <span>
            {en ? 'Divoox balance' : 'Saldo Divoox'}:{' '}
            <strong>{formatearMonto(saldo.saldo, saldo.moneda, idioma)}</strong>{' '}
            <small>
              ({en ? 'gift' : 'de regalo'} {formatearMonto(saldo.regalo, saldo.moneda, idioma)} ·{' '}
              {en ? 'topped up' : 'recargado'} {formatearMonto(saldo.prepago, saldo.moneda, idioma)}
              )
            </small>
          </span>
          <a className="enlace" href="#historial-dinero">
            {en ? 'See balance activity' : 'Ver movimientos de saldo'}
          </a>
        </div>
      ) : null}
      <BonoBienvenidaLinea bono={bono} idioma={idioma} />
      {/* C-BONO-FALTA-CELULAR: el bono espera su celular: Soporte le reenvía el código. */}
      {bono?.estado === 'pendiente' && bono.motivo === 'falta_celular' && !celular ? (
        <ReenviarCodigoCelular id={id} idioma={idioma} />
      ) : null}
    </div>
  );
}
